// Scene timeline: turns native vertical scroll into a normalised time `t` per scene and
// exposes it to CSS as custom properties. No wheel hijacking, no smoothing lag.
//
// Scenes after the first overlap the previous one (negative margin) so they can cross-fade
// over it with no dead scroll. Per scene:
//   --in   0→1 while the stage fades in over the previous scene (the first `xin` px of its pin)
//   t = 0  fully in: the scene's own choreography starts
//   t = 1  the next scene starts fading in on top; tracks freeze at their final values
// so every exit beat (a glow, a closing journal) is visible before the hand-over.
//
// Each scene declares named tracks { name: [from, to, ease] } that map t to 0..1 and are
// written as --name on the scene element. Elements marked data-at="from,to" are only
// "live" (clickable) inside that window; keyboard focus landing on one outside its window
// scrolls the story to where it is visible.
import { useEffect, useLayoutEffect } from "react";
import { createStore } from "../lib/store.js";
import { requestFrame } from "./frame.js";
import { isCine, motionStore } from "./preferences.js";

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;
const scenes = new Map(); // id -> scene
let vh = 800;
let started = false;

export const chapterStore = createStore({ id: "wanderer", progress: 0 });

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const ease = {
  linear: (x) => x,
  smooth: (x) => x * x * (3 - 2 * x),
  out: (x) => 1 - (1 - x) * (1 - x),
  in: (x) => x * x,
};

function measure() {
  vh = window.innerHeight;
  const y = window.scrollY;
  const cine = isCine();
  const list = [...scenes.values()];
  for (const s of list) {
    const r = s.el.getBoundingClientRect();
    s.top = r.top + y;
    s.height = r.height;
    // cross-fade overlap with the previous scene (negative margin beyond one viewport)
    const mt = parseFloat(getComputedStyle(s.el).marginTop) || 0;
    s.xin = cine ? Math.max(0, -mt - vh) : 0;
  }
  list.sort((a, b) => a.top - b.top);
  list.forEach((s, i) => {
    s.xnext = list[i + 1]?.xin ?? 0;
    s.dur = Math.max(1, s.height - vh - s.xin - s.xnext); // the scene's own scroll time
  });
  for (const s of list) {
    s.stage = s.el.querySelector(":scope > .stage");
    s.stageLive = null;
    s.windows = [...s.el.querySelectorAll("[data-at]")].map((node) => {
      const [from, to] = node.dataset.at.split(",").map(Number);
      return { node, from, to: Number.isFinite(to) ? to : 9, live: null };
    });
    s.last = null;
    s.onMeasure?.(s);
  }
}

function update() {
  const y = window.scrollY;
  const cine = isCine();
  let active = null;
  for (const s of scenes.values()) {
    const rel = y - s.top;
    const t = clamp((rel - s.xin) / s.dur, -3, 4);
    s.t = t;
    if (y + vh * 0.4 >= s.top + s.xin * 0.6) active = s;
    if (!cine) continue;
    const onScreen = rel > -vh && rel < s.height;
    if (!onScreen && s.last !== null && s.lastOff) continue;
    s.lastOff = !onScreen;
    if (s.last !== null && Math.abs(s.last - t) < 0.0004) continue;
    s.last = t;
    const style = s.el.style;
    style.setProperty("--t", t.toFixed(4));
    style.setProperty("--in", s.xin ? clamp(rel / s.xin).toFixed(4) : "1");
    for (const name in s.tracks) {
      const [from, to, kind = "smooth"] = s.tracks[name];
      const v = ease[kind](clamp((t - from) / (to - from)));
      style.setProperty(`--${name}`, v.toFixed(4));
    }
    const stageLive = rel >= s.xin * 0.5 && rel <= s.height - vh - s.xnext * 0.5;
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
  if (active) {
    const progress = clamp(active.t);
    const prev = chapterStore.get();
    if (prev.id !== active.id || Math.abs(prev.progress - progress) > 0.02)
      chapterStore.set({ id: active.id, progress });
  }
}

const schedule = () => requestFrame(update);
const remeasure = () =>
  requestFrame(() => {
    measure();
    update();
  });

function clearVars() {
  for (const s of scenes.values()) {
    s.el.style.removeProperty("--t");
    s.el.style.removeProperty("--in");
    for (const name in s.tracks) s.el.style.removeProperty(`--${name}`);
    s.stage?.removeAttribute("data-live");
    s.stageLive = null;
    for (const w of s.windows || []) w.node.removeAttribute("data-live");
    s.onReset?.(s);
  }
}

function onFocusIn(e) {
  if (!isCine()) return;
  const target = e.target;
  for (const s of scenes.values()) {
    if (!s.el.contains(target)) continue;
    // custom handler first (e.g. the archive track)
    if (s.onFocus?.(target, s)) return;
    const holder = target.closest("[data-at]");
    const [from, to] = holder ? holder.dataset.at.split(",").map(Number) : [0, 1];
    const t = s.t ?? 0;
    const hi = Math.min(1, Number.isFinite(to) ? to : 1);
    const lo = Math.max(0, from);
    if (t < lo || t > hi) scrollToScene(s.id, Math.min(lo + 0.02, (lo + hi) / 2));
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
  if (a && !e.defaultPrevented) requestFrame(() => land(hashId(a.getAttribute("href"))));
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
  let wasCine = isCine();
  motionStore.subscribe(() => {
    const cine = isCine();
    if (wasCine && !cine) clearVars();
    wasCine = cine;
    remeasure();
  });
}

/** Register a scene element. Returns nothing; unregisters on unmount. */
export function useScene(ref, id, tracks = {}, handlers = {}) {
  useIso(() => {
    const el = ref.current;
    if (!el) return undefined;
    start();
    const s = { id, el, tracks, t: -1, last: null, windows: [], ...handlers };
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

export function getScene(id) {
  return scenes.get(id);
}

export const remeasureScenes = remeasure;
