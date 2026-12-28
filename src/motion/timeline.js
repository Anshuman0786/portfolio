// The reel: one scroll driver for the whole film (V2 §3.1, §4).
//
// Native vertical scroll only (no wheel hijack, no smoothing). Each chapter is a <section> whose
// sticky stage overlaps the previous one by its transition length (--xf). Per scene:
//   t      own time 0..1 (its shots and reading beats)
//   q      incoming transition progress 0..1 across the overlap with the previous chapter
// Every painted chapter has one `.world` in native art pixels; the reel computes its camera from
// the scene's shot list, blends in object focus, lets the boundary transition (motion/transitions)
// move both cameras and cut the incoming stage to a physical portal, then writes one matrix per
// world. The incoming stage is never faded in: it is hidden until its portal opens.
//
// Named tracks { name: [from, to, ease] } still map t to CSS custom properties for local text
// beats. Elements marked data-at="from,to" are only clickable inside that window; keyboard focus
// landing on one outside its window scrolls the story to where it is visible.
import { useEffect, useLayoutEffect } from "react";
import { chapterStore } from "../lib/chapter.js";
import { requestFrame } from "./frame.js";
import { isCine, motionStore, disableFilm } from "./preferences.js";
import { hashId } from "../lib/hash.js";
import { ART_W, ART_H, camera, coverK, cssMatrix, dollyCamera, focusCamera, shotPose } from "./camera.js";
import { focusAmount, focusTarget, onFocusFrame, closeFocus, focusStore } from "./focus.js";
import { TRANSITIONS } from "./transitions.js";

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;
const scenes = new Map(); // id -> scene
let order = [];
let vw = 1280;
let vh = 800;
let navH = 56;
let started = false;
let activeIdx = -1;
let portrait = false;

// The film's playhead follows the scroll position through a short exponential filter, so a
// stepped mouse wheel or a flung touch scroll reads as one camera move with soft acceleration and
// deceleration, in both directions. Scrolling itself stays native: nothing is intercepted. Jumps
// (chapter links, deep links, Home/End) snap, so navigation never plays a long catch-up move.
const TAU = 0.11; // seconds
let play = 0;
let playReady = false;
export const playhead = () => play;
// tests wait for the camera to come to rest before measuring a frame
if (typeof window !== "undefined") window.__unfinishedPlayhead = playhead;
// things near the lens (depth layers, the figure, dust) drift a few pixels against a mouse pointer.
// The painting itself, and every hit target on it, never moves under the cursor.
const ptr = { x: 0, y: 0, tx: 0, ty: 0 };

export { chapterStore };

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const ease = {
  linear: (x) => x,
  smooth: (x) => x * x * (3 - 2 * x),
  out: (x) => 1 - (1 - x) * (1 - x),
  in: (x) => x * x,
};

export const viewport = () => ({ vw, vh, navH, portrait });
export const getScene = (id) => scenes.get(id);

function measure() {
  vh = window.innerHeight;
  vw = document.documentElement.clientWidth || window.innerWidth;
  portrait = motionStore.get().portrait;
  navH = document.querySelector(".topbar")?.getBoundingClientRect().height || 56;
  const y = window.scrollY;
  const cine = isCine();
  const list = [...scenes.values()];
  for (const s of list) {
    const r = s.el.getBoundingClientRect();
    s.top = r.top + y;
    s.height = r.height;
    const mt = parseFloat(getComputedStyle(s.el).marginTop) || 0;
    s.xin = cine ? Math.max(0, -mt - vh) : 0;
  }
  list.sort((a, b) => a.top - b.top);
  order = list;
  list.forEach((s, i) => {
    s.prev = list[i - 1] ?? null;
    s.next = list[i + 1] ?? null;
    s.xnext = s.next?.xin ?? 0;
    s.dur = Math.max(1, s.height - vh - s.xin - s.xnext);
  });
  for (const s of list) {
    s.stage = s.el.querySelector(":scope > .stage");
    s.world = s.stage?.querySelector(":scope > .world") ?? null;
    s.dom = s.stage?.querySelector(":scope > .dom-cam") ?? null;
    s.depth = [...(s.stage?.querySelectorAll("[data-depth]") ?? [])].map((node) => ({
      node,
      d: Number(node.dataset.depth) || 0,
      inWorld: !!node.closest(".world"),
    }));
    s.lastDepth = "";
    s.lastDom = "";
    s.lastMask = null;
    s.lastOpacity = null;
    s.photo = null;
    s.occ = {};
    for (const o of s.stage?.querySelectorAll("[data-occ]") ?? []) s.occ[o.dataset.occ] = o;
    // moving parts of the painting itself (door leaves cut from the art): driven by the seams
    s.props = {};
    for (const o of s.stage?.querySelectorAll("[data-prop]") ?? []) s.props[o.dataset.prop] = o;
    s.stageLive = null;
    s.windows = [...s.el.querySelectorAll("[data-at]")].map((node) => {
      const [from, to] = node.dataset.at.split(",").map(Number);
      return { node, from, to: Number.isFinite(to) ? to : 9, live: null };
    });
    s.last = null;
    s.lastMatrix = "";
    s.lastClip = null;
    s.lastVis = null;
    s.lastQ = null;
    s.onMeasure?.(s);
  }
}

function setVis(s, vis) {
  if (s.lastVis === vis || !s.stage) return;
  s.lastVis = vis;
  s.stage.dataset.vis = vis;
}

// how an incoming stage is shown during its seam: cut to a painted opening (clip), opened by a
// soft iris of light (mask), or dissolved through matched material (opacity)
function setPortal(s, portal) {
  if (!s.stage) return;
  const clip = portal?.clip ?? null;
  const mask = portal?.mask ?? null;
  const opacity = portal?.opacity ?? null;
  const st = s.stage.style;
  if (s.lastClip !== clip) {
    s.lastClip = clip;
    st.clipPath = clip || "";
  }
  if (s.lastMask !== mask) {
    s.lastMask = mask;
    st.maskImage = mask || "";
    st.webkitMaskImage = mask || "";
  }
  const o = opacity === null || opacity >= 0.999 ? "" : opacity.toFixed(3);
  if (s.lastOpacity !== o) {
    s.lastOpacity = o;
    st.opacity = o;
  }
}

// A scene without a painted plate (the evidence wall) is moved as one DOM layer instead.
function setDomCam(s) {
  if (!s.dom) return;
  const c = s.domCam;
  const m = c ? `matrix(${c.k.toFixed(5)},0,0,${c.k.toFixed(5)},${c.tx.toFixed(2)},${c.ty.toFixed(2)})` : "";
  if (m === s.lastDom) return;
  s.lastDom = m;
  s.domApplied = c ?? null;
  s.dom.style.transform = m;
}

// The reel is rendered from (scroll position, viewport, focus) alone, so any frame can be
// reproduced by scrolling to it. If rendering ever throws, the film is not left half-drawn with a
// stage cut to a sliver or a lock in place: masks, cameras and focus are cleared, the pinned
// layout is switched off and the page reads as ordinary flow (ExperienceShell offers a retry).
let failures = 0;
let breakNext = false; // test hook only (see the end of this file)
function update(now, dt) {
  if (!started) return;
  try {
    if (breakNext) {
      breakNext = false;
      throw new Error("forced film failure (test)");
    }
    render(now, dt);
  } catch (error) {
    fail(error);
  }
}

function fail(error) {
  failures++;
  console.error("[unfinished:film] rendering failed; falling back to the reading layout", error);
  try {
    closeFocus({ instant: true });
    clearVars();
  } catch {
    /* recovery must not throw */
  }
  if (failures > 1) stop(); // it failed again even as plain flow: stop driving the page at all
  disableFilm();
  window.dispatchEvent(new CustomEvent("unfinished:film-failed", { detail: { error } }));
}

function render(now, dt = 0.016) {
  const real = window.scrollY;
  const cine = isCine();
  const view = { vw, vh, navH, portrait };
  const focus = focusTarget();
  const fa = focusAmount();

  // leaving a focused object by scrolling well away is an intentional exit, never a trap
  if (focus && Math.abs(real - focus.savedY) > vh * 0.45 && focusStore.get().state !== "leaving") closeFocus();

  if (!playReady || !cine || Math.abs(real - play) > vh * 0.6) play = real;
  else {
    play += (real - play) * (1 - Math.exp(-dt / TAU));
    if (Math.abs(real - play) < 0.35) play = real;
  }
  playReady = true;
  const y = play;
  if (cine) {
    const a = 1 - Math.exp(-dt / 0.28);
    ptr.x += (ptr.tx - ptr.x) * a;
    ptr.y += (ptr.ty - ptr.y) * a;
    if (Math.abs(ptr.tx - ptr.x) < 0.002) ptr.x = ptr.tx;
    if (Math.abs(ptr.ty - ptr.y) < 0.002) ptr.y = ptr.ty;
  }

  for (const s of order) {
    const rel = y - s.top;
    s.rel = rel;
    s.t = clamp((rel - s.xin) / s.dur, -3, 4);
    s.q = s.xin ? clamp(rel / s.xin) : rel >= 0 ? 1 : 0;
    // a seam ends on a whole pixel of scroll: the last fraction of one counts as arrived
    if (s.xin && s.q > 1 - 1.5 / s.xin) s.q = 1;
    s.onScreen = rel > -vh && rel < s.height;
    if (!cine) continue;
    // story camera (scene time clamped: during its exit the scene holds its last shot)
    if (s.world && s.shots) {
      const tt = clamp(s.t);
      s.pose = shotPose((portrait && s.shotsPortrait) || s.shots, tt);
      s.baseCam = camera(ART_W, ART_H, vw, vh, s.pose);
      s.cam = s.baseCam;
      if (focus && focus.scene === s.id && fa > 0) {
        const fc = focusCamera(ART_W, ART_H, vw, vh, focus.rect, {
          padding: focus.padding ?? 24,
          top: navH + (focus.top ?? 44),
          maxZoom: focus.maxZoom ?? 2.2,
        });
        s.focusCam = fc;
        s.cam = dollyCamera(s.baseCam, fc, fa, vw, vh, (x) => x);
      }
    }
  }

  if (cine) {
    // boundary transitions: they move both cameras, drive the outgoing occluders and return the
    // portal the incoming stage is cut to. Called every frame inside the overlap and once more at
    // each clamped end so occluders reset when scrolling fast past a seam.
    for (const B of order) {
      const A = B.prev;
      if (!A || !B.xin) continue;
      const q = B.q;
      const inside = q > 0 && q < 1;
      if (!inside && B.lastQ === q) continue;
      B.lastQ = q;
      A.el.style.setProperty("--exit", q.toFixed(4));
      B.el.style.setProperty("--in", q.toFixed(4));
      const tr = TRANSITIONS[A.id];
      const portal = tr ? tr(q, A, B, view) : null;
      setPortal(B, inside ? portal : null);
      setDomCam(A);
      setDomCam(B);
    }
    // one visibility rule per stage: unopened and fully covered stages do no paint work
    for (const s of order) {
      let vis = "full";
      if (s.xin && s.q <= 0) vis = "hidden";
      else if (!s.onScreen || (s.next?.xin && s.next.q >= 1)) vis = "away";
      else if (s.xin && s.q < 1) vis = "portal";
      setVis(s, vis);
    }
  }

  // pointer drift for depth layers: off while an object is focused
  const lean = cine && !portrait ? 1 - fa : 0;
  const lx = ptr.x * lean;
  const ly = ptr.y * lean;
  for (const s of order) {
    if (!cine) continue;
    if (s.world && s.cam) {
      const m = cssMatrix(s.cam);
      if (m !== s.lastMatrix) {
        s.lastMatrix = m;
        s.world.style.transform = m;
        s.onCamera?.(s.cam, s);
      }
    }
    // depth: layers nearer the lens travel further than the painting behind them
    if (s.depth.length && s.onScreen) {
      const c = s.cam;
      const cx = c ? (vw / 2 - c.tx) / c.k - ART_W / 2 : 0;
      const cy = c ? (vh / 2 - c.ty) / c.k - ART_H / 2 : 0;
      const z = c ? c.k / coverK(ART_W, ART_H, vw, vh) : 1;
      // the portrait camera travels much further across each plate: keep the layers' drift small
      const damp = portrait ? 0.22 : 1;
      const key = `${cx.toFixed(1)},${cy.toFixed(1)},${z.toFixed(3)},${lx.toFixed(3)},${ly.toFixed(3)}`;
      if (key !== s.lastDepth) {
        s.lastDepth = key;
        for (const l of s.depth) {
          if (l.inWorld) {
            l.node.style.translate = `${(-(cx * l.d * damp) - (lx * 120 * l.d) / (c?.k || 1)).toFixed(2)}px ${(-(cy * l.d * damp) - (ly * 70 * l.d) / (c?.k || 1)).toFixed(2)}px`;
            l.node.style.scale = Math.pow(z, l.d * 0.6).toFixed(4);
          } else l.node.style.translate = `${(-lx * 34 * l.d).toFixed(2)}px ${(-ly * 20 * l.d).toFixed(2)}px`;
        }
      }
    }
    if (!s.onScreen && s.lastOff) continue;
    s.lastOff = !s.onScreen;
    const t = s.t;
    if (s.last !== null && Math.abs(s.last - t) < 0.0004) continue;
    s.last = t;
    const style = s.el.style;
    style.setProperty("--t", t.toFixed(4));
    for (const name in s.tracks) {
      const [from, to, kind = "smooth"] = s.tracks[name];
      const v = ease[kind](clamp((t - from) / (to - from)));
      style.setProperty(`--${name}`, v.toFixed(4));
    }
    const stageLive = s.q >= 1 && s.rel <= s.height - vh - s.xnext * 0.5;
    if (s.stage && stageLive !== s.stageLive) {
      s.stageLive = stageLive;
      s.stage.toggleAttribute("data-live", stageLive);
    }
    for (const w of s.windows) {
      const live = t >= w.from && t <= w.to;
      if (live !== w.live) {
        w.live = live;
        w.node.toggleAttribute("data-live", live);
      }
    }
    s.onUpdate?.(t, s);
  }

  updateActive(real, cine);
  if (cine && (play !== real || ptr.x !== ptr.tx || ptr.y !== ptr.ty)) schedule();
}

// One canonical chapter index from measured progress, with a little hysteresis: the header label,
// its accessible name, the drawer's aria-current and the URL hash all derive from it.
function updateActive(y, cine) {
  if (!order.length) return;
  const edge = (s) => (cine ? s.top + s.xin * 0.5 : s.top - vh * 0.4);
  let idx = 0;
  for (let i = 0; i < order.length; i++) if (y >= edge(order[i])) idx = i;
  if (activeIdx >= 0 && idx !== activeIdx) {
    const b = edge(order[Math.max(idx, activeIdx)]);
    if (Math.abs(y - b) < 8) idx = activeIdx;
  }
  const s = order[idx];
  const progress = clamp(s.t);
  const prev = chapterStore.get();
  const changed = activeIdx !== -1 && idx !== activeIdx;
  activeIdx = idx;
  if (prev.id !== s.id || Math.abs(prev.progress - progress) > 0.02) chapterStore.set({ id: s.id, progress });
  if (changed) syncHash(s);
}

// A deep-linked hash is held while the page settles after load or a hash change: the browser's
// own fragment scroll can land in a neighbouring chapter before the target reveals itself, and
// rewriting the hash then would lose the link. Any visitor input ends the hold at once.
let hashHold = typeof performance !== "undefined" ? performance.now() : 0;

function syncHash(s) {
  const cur = hashId();
  const el = cur && document.getElementById(cur);
  if (el && s.el.contains(el)) return; // a deep link inside this chapter (e.g. #file-preza) stays
  if (el && hashHold && performance.now() - hashHold < 2500) return; // still settling on a deep link
  const url = s.id === order[0]?.id ? location.pathname + location.search : `#${s.id}`;
  if (url === location.pathname + location.search && !location.hash) return;
  if (url === `#${cur}`) return;
  history.replaceState(history.state, "", url);
}

let cancelUpdate = null;
let cancelMeasure = null;
const schedule = () => {
  if (started) cancelUpdate = requestFrame(update);
};
function measureAndUpdate() {
  if (!started) return;
  try {
    measure();
  } catch (error) {
    return fail(error);
  }
  update();
}
const remeasure = () => {
  if (started) cancelMeasure = requestFrame(measureAndUpdate);
};

function clearVars() {
  for (const s of scenes.values()) {
    s.el.style.removeProperty("--t");
    s.el.style.removeProperty("--in");
    s.el.style.removeProperty("--exit");
    for (const name in s.tracks) s.el.style.removeProperty(`--${name}`);
    s.stage?.removeAttribute("data-live");
    if (s.stage) {
      s.stage.style.clipPath = "";
      s.stage.style.maskImage = "";
      s.stage.style.webkitMaskImage = "";
      s.stage.style.opacity = "";
      delete s.stage.dataset.vis;
    }
    if (s.world) s.world.style.transform = "";
    if (s.dom) s.dom.style.transform = "";
    s.domCam = null;
    s.domApplied = null;
    s.lastDom = "";
    s.lastMask = null;
    s.lastOpacity = null;
    s.lastDepth = "";
    for (const l of s.depth || []) {
      l.node.style.translate = "";
      l.node.style.scale = "";
    }
    for (const o of Object.values(s.occ || {})) o.removeAttribute("style");
    for (const o of Object.values(s.props || {})) {
      o.style.transform = o.style.visibility = o.style.opacity = o.style.filter = o.style.maskImage = o.style.webkitMaskImage = "";
    }
    s.stageLive = null;
    s.lastMatrix = "";
    s.lastClip = null;
    s.lastVis = null;
    s.lastQ = null;
    for (const w of s.windows || []) w.node.removeAttribute("data-live");
    s.onReset?.(s);
  }
}

function onFocusIn(e) {
  if (!isCine()) return;
  const target = e.target;
  if (focusTarget()) return; // inside a focused object: the camera already frames it
  for (const s of scenes.values()) {
    if (!s.el.contains(target)) continue;
    if (s.onFocus?.(target, s)) return;
    const holder = target.closest("[data-at]");
    const [from, to] = holder ? holder.dataset.at.split(",").map(Number) : [0, 1];
    const t = s.t ?? 0;
    const hi = Math.min(1, Number.isFinite(to) ? to : 1);
    const lo = Math.max(0, from);
    if (t < lo || t > hi || s.q < 1) scrollToScene(s.id, Math.min(lo + 0.02, (lo + hi) / 2));
    return;
  }
}

// Chapter jumps: the native anchor lands about where a scene is fully in (t≈0). Scenes may declare a
// `land` beat where their main content is shown and interactive; nudge there, but only when the
// scroll position is still at the anchor's landing point (never fight the visitor's own scroll).
function land(id) {
  const s = scenes.get(id);
  if (!s || !isCine()) return;
  requestFrame(() => {
    measure();
    // (the browser stops a header's height short of the anchor, which is still inside the seam:
    // a chapter with no beat of its own lands exactly where its seam ends)
    const anchor = s.top + s.xin;
    if (Math.abs(window.scrollY - anchor) < window.innerHeight * 0.12) scrollToScene(id, s.land ?? 0);
  });
}
const onHashChange = () => land(hashId());
function onHashClick(e) {
  const a = e.target.closest?.('a[href^="#"]');
  if (!a || e.defaultPrevented) return;
  closeFocus({ instant: true });
  requestFrame(() => land(hashId(a.getAttribute("href"))));
}

// The reel belongs to the mounted wide film: it starts with the first registered scene and stops
// with the last (a change of cut, a StrictMode remount), removing every listener, cancelling its
// pending frame and forgetting its measurements. Nothing of it runs under the Pocket Cut.
let disposers = [];
let generation = 0;
function start() {
  if (started) return;
  started = true;
  failures = 0;
  const mine = ++generation;
  const on = (target, type, fn, opts) => {
    target.addEventListener(type, fn, opts);
    disposers.push(() => target.removeEventListener(type, fn, opts));
  };
  const passive = { passive: true };
  on(window, "scroll", schedule, passive);
  on(window, "resize", remeasure);
  on(window, "orientationchange", remeasure);
  on(window, "load", remeasure);
  on(window, "pageshow", remeasure);
  on(document, "visibilitychange", () => !document.hidden && remeasure());
  document.fonts?.ready.then(() => mine === generation && remeasure());
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(remeasure);
    ro.observe(document.body);
    disposers.push(() => ro.disconnect());
  }
  on(document, "focusin", onFocusIn);
  on(window, "hashchange", onHashChange);
  on(document, "click", onHashClick);
  hashHold = performance.now();
  on(window, "hashchange", () => (hashHold = performance.now()));
  const release = () => (hashHold = 0);
  for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) on(window, ev, release, passive);
  disposers.push(onFocusFrame(schedule));
  on(
    window,
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse" || !isCine()) return;
      ptr.tx = (e.clientX / vw) * 2 - 1;
      ptr.ty = (e.clientY / vh) * 2 - 1;
      schedule();
    },
    passive,
  );
  let wasCine = isCine();
  disposers.push(
    motionStore.subscribe(() => {
      const cine = isCine();
      if (wasCine !== cine) closeFocus({ instant: true });
      if (wasCine && !cine) clearVars();
      wasCine = cine;
      remeasure();
    }),
  );
}

function stop() {
  if (!started) return;
  started = false;
  generation++;
  for (const dispose of disposers.splice(0)) dispose();
  cancelUpdate?.();
  cancelMeasure?.();
  cancelUpdate = cancelMeasure = null;
  closeFocus({ instant: true });
  order = [];
  activeIdx = -1;
  playReady = false;
  ptr.x = ptr.y = ptr.tx = ptr.ty = 0;
}

/** Register a scene element. Unregisters on unmount. */
export function useScene(ref, id, tracks = {}, handlers = {}) {
  useIso(() => {
    const el = ref.current;
    if (!el) return undefined;
    start();
    const s = { id, el, tracks, t: -1, q: 0, last: null, windows: [], occ: {}, props: {}, depth: [], ...handlers };
    scenes.set(id, s);
    remeasure();
    if (hashId() === id) land(id); // deep link
    return () => {
      scenes.delete(id);
      if (!scenes.size) stop();
      else remeasure();
    };
    // tracks/handlers are static per scene
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, id]);
}

/** Scroll so scene `id` sits at normalised time `at` (0..1). */
export function scrollToScene(id, at = 0, behavior = "instant") {
  const s = scenes.get(id);
  if (!s) return;
  measure();
  const top = isCine() ? s.top + s.xin + clamp(at) * s.dur : s.top;
  window.scrollTo({ top: Math.round(top), behavior });
}

// test hooks (automation only; they cannot be reached by a visitor)
if (typeof window !== "undefined" && navigator.webdriver) {
  window.__unfinishedBreakFilm = () => {
    breakNext = true;
    schedule();
  };
  window.__unfinishedReel = () => ({
    started,
    scenes: scenes.size,
    active: order[activeIdx]?.id ?? null,
    q: Object.fromEntries(order.map((s) => [s.id, Number((s.q ?? 0).toFixed(3))])),
    t: Object.fromEntries(order.map((s) => [s.id, Number((s.t ?? 0).toFixed(3))])),
  });
}

/** Scroll position (px) of scene `id` at time `at`, for tests and the dev overlay. */
export function sceneY(id, at = 0) {
  const s = scenes.get(id);
  return s ? s.top + s.xin + clamp(at) * s.dur : 0;
}
