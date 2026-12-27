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
import { createStore } from "../lib/store.js";
import { requestFrame } from "./frame.js";
import { isCine, motionStore } from "./preferences.js";
import { ART_W, ART_H, camera, cssMatrix, dollyCamera, focusCamera, shotPose } from "./camera.js";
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

export const chapterStore = createStore({ id: "wanderer", progress: 0 });

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const ease = {
  linear: (x) => x,
  smooth: (x) => x * x * (3 - 2 * x),
  out: (x) => 1 - (1 - x) * (1 - x),
  in: (x) => x * x,
};

export const viewport = () => ({ vw, vh, navH });
export const getScene = (id) => scenes.get(id);

function measure() {
  vh = window.innerHeight;
  vw = document.documentElement.clientWidth || window.innerWidth;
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
    s.occ = {};
    for (const o of s.stage?.querySelectorAll("[data-occ]") ?? []) s.occ[o.dataset.occ] = o;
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

function setClip(s, clip) {
  if (s.lastClip === clip || !s.stage) return;
  s.lastClip = clip;
  s.stage.style.clipPath = clip || "";
}

function update() {
  const y = window.scrollY;
  const cine = isCine();
  const view = { vw, vh, navH };
  const focus = focusTarget();
  const fa = focusAmount();

  // leaving a focused object by scrolling well away is an intentional exit, never a trap
  if (focus && Math.abs(y - focus.savedY) > vh * 0.45 && focusStore.get().state !== "leaving") closeFocus();

  for (const s of order) {
    const rel = y - s.top;
    s.rel = rel;
    s.t = clamp((rel - s.xin) / s.dur, -3, 4);
    s.q = s.xin ? clamp(rel / s.xin) : rel >= 0 ? 1 : 0;
    s.onScreen = rel > -vh && rel < s.height;
    if (!cine) continue;
    // story camera (scene time clamped: during its exit the scene holds its last shot)
    if (s.world && s.shots) {
      const tt = clamp(s.t);
      s.pose = shotPose(s.shots, tt);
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
      const clip = tr ? tr(q, A, B, view) : null;
      setClip(B, inside ? clip : null);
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

  updateActive(y, cine);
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
if (typeof window !== "undefined") {
  addEventListener("hashchange", () => (hashHold = performance.now()));
  const release = () => (hashHold = 0);
  for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(ev, release, { passive: true });
}

function syncHash(s) {
  const cur = decodeURIComponent(location.hash.slice(1));
  const el = cur && document.getElementById(cur);
  if (el && s.el.contains(el)) return; // a deep link inside this chapter (e.g. #file-preza) stays
  if (el && hashHold && performance.now() - hashHold < 2500) return; // still settling on a deep link
  const url = s.id === order[0]?.id ? location.pathname + location.search : `#${s.id}`;
  if (url === location.pathname + location.search && !location.hash) return;
  if (url === `#${cur}`) return;
  history.replaceState(history.state, "", url);
}

const schedule = () => requestFrame(update);
export const invalidate = schedule;
const remeasure = () =>
  requestFrame(() => {
    measure();
    update();
  });

function clearVars() {
  for (const s of scenes.values()) {
    s.el.style.removeProperty("--t");
    s.el.style.removeProperty("--in");
    s.el.style.removeProperty("--exit");
    for (const name in s.tracks) s.el.style.removeProperty(`--${name}`);
    s.stage?.removeAttribute("data-live");
    if (s.stage) {
      s.stage.style.clipPath = "";
      delete s.stage.dataset.vis;
    }
    if (s.world) s.world.style.transform = "";
    for (const o of Object.values(s.occ || {})) o.removeAttribute("style");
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

// Chapter jumps: the native anchor lands where a scene is fully in (t≈0). Scenes may declare a
// `land` beat where their main content is shown and interactive; nudge there, but only when the
// scroll position is still at the anchor's landing point (never fight the visitor's own scroll).
function land(id) {
  const s = scenes.get(id);
  if (!s?.land || !isCine()) return;
  requestFrame(() => {
    measure();
    const anchor = s.top + s.xin;
    if (Math.abs(window.scrollY - anchor) < window.innerHeight * 0.12) scrollToScene(id, s.land);
  });
}
const hashId = (href) => decodeURIComponent((href || "").split("#")[1] || "");
const onHashChange = () => land(hashId(location.hash));
function onHashClick(e) {
  const a = e.target.closest?.('a[href^="#"]');
  if (!a || e.defaultPrevented) return;
  closeFocus({ instant: true });
  requestFrame(() => land(hashId(a.getAttribute("href"))));
}

function start() {
  if (started) return;
  started = true;
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", remeasure);
  addEventListener("orientationchange", remeasure);
  addEventListener("load", remeasure);
  document.fonts?.ready.then(remeasure);
  new ResizeObserver(remeasure).observe(document.body);
  document.addEventListener("focusin", onFocusIn);
  addEventListener("hashchange", onHashChange);
  document.addEventListener("click", onHashClick);
  onFocusFrame(schedule);
  let wasCine = isCine();
  motionStore.subscribe(() => {
    const cine = isCine();
    if (wasCine !== cine) closeFocus({ instant: true });
    if (wasCine && !cine) clearVars();
    wasCine = cine;
    remeasure();
  });
}

/** Register a scene element. Unregisters on unmount. */
export function useScene(ref, id, tracks = {}, handlers = {}) {
  useIso(() => {
    const el = ref.current;
    if (!el) return undefined;
    start();
    const s = { id, el, tracks, t: -1, q: 0, last: null, windows: [], occ: {}, ...handlers };
    scenes.set(id, s);
    remeasure();
    if (hashId(location.hash) === id) land(id); // deep link
    return () => {
      scenes.delete(id);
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

/** Scroll position (px) of scene `id` at time `at`, for tests and the dev overlay. */
export function sceneY(id, at = 0) {
  const s = scenes.get(id);
  return s ? s.top + s.xin + clamp(at) * s.dur : 0;
}
