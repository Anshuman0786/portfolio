// Object focus state machine (V2 §3.3): story → entering → focused → leaving → story.
// One active object at a time. Focus is a camera move layered over the current scroll time: it
// never scrolls the page. The reel reads `focusAmount()` every frame and blends the scene camera
// toward a fitted view of the object's source rect.
import { createStore } from "../lib/store.js";
import { addLoop } from "./frame.js";
import { isReduced, motionStore } from "./preferences.js";

export const focusStore = createStore({ state: "story", id: null, scene: null });

const ENTER_MS = 850;
const LEAVE_MS = 600;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

let current = null; // { id, scene, rect, padding, maxZoom, opener, backLabel, onEntered, onExit, savedY, token }
let f = 0;
let tween = null; // { from, to, t0, dur, token, done }
let stopLoop = null;
let token = 0;
const listeners = new Set(); // reel invalidation

export const focusAmount = () => f;
export const focusTarget = () => current;
export const onFocusFrame = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const ping = () => listeners.forEach((fn) => fn());

function setState(state) {
  focusStore.set({ state, id: current?.id ?? null, scene: current?.scene ?? null });
  // CSS hook: story chrome (chapter copy, other hit targets) steps out of the shot while focused
  if (typeof document !== "undefined") {
    if (state === "story") delete document.documentElement.dataset.focus;
    else document.documentElement.dataset.focus = state;
  }
}

function animate(to, dur, done) {
  const my = ++token;
  if (isReduced() || dur <= 0) {
    f = to;
    tween = null;
    ping();
    done?.();
    return;
  }
  tween = { from: f, to, t0: performance.now(), dur, token: my, done };
  if (!stopLoop)
    stopLoop = addLoop((now) => {
      if (!tween) {
        stopLoop?.();
        stopLoop = null;
        return;
      }
      const u = Math.min(1, (now - tween.t0) / tween.dur);
      f = tween.from + (tween.to - tween.from) * easeInOut(u);
      ping();
      if (u >= 1) {
        const cb = tween.done;
        tween = null;
        stopLoop?.();
        stopLoop = null;
        cb?.();
      }
    });
}

function setInert(on) {
  const c = current;
  if (!c?.stage) return;
  for (const el of c.stage.querySelectorAll("[data-focus-dim]")) {
    if (c.surface && (c.surface.contains(el) || el.contains(c.surface))) continue;
    if (on) el.setAttribute("inert", "");
    else el.removeAttribute("inert");
  }
}

/**
 * Begin focusing an object. cfg: { id, scene, stage, surface, rect:{x,y,width,height} (art px),
 * padding, maxZoom, top, opener, backLabel, onEntered, onExit }.
 */
export function openFocus(cfg) {
  if (current && current.id === cfg.id && focusStore.get().state !== "leaving") return;
  if (current) finishClose(); // switching objects: drop the old one without a reverse move
  current = { ...cfg, savedY: window.scrollY };
  setInert(true);
  setState("entering");
  animate(1, ENTER_MS, () => {
    if (!current || current.id !== cfg.id) return;
    setState("focused");
    cfg.onEntered?.();
  });
}

function finishClose() {
  const c = current;
  if (!c) return;
  setInert(false);
  current = null;
  f = 0;
  tween = null;
  setState("story");
  ping();
  c.onExit?.();
  const o = c.opener;
  if (o && document.contains(o) && !o.closest("[inert]")) o.focus({ preventScroll: true });
}

/** Reverse the camera to the saved story pose. `instant` for navigation/reload paths. */
export function closeFocus({ instant = false } = {}) {
  if (!current) return;
  const st = focusStore.get().state;
  if (st === "leaving" && !instant) return;
  current.onLeave?.();
  setState("leaving");
  animate(0, instant ? 0 : LEAVE_MS, finishClose);
}

export const isFocused = (id) => current?.id === id && focusStore.get().state !== "story";

if (typeof window !== "undefined") {
  // Escape closes (components that own a deeper level, e.g. a running game, stop propagation first).
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || !current) return;
    if (document.querySelector("dialog[open]")) return; // a real modal (chapter drawer) owns Escape
    e.preventDefault();
    closeFocus();
  });
  addEventListener("hashchange", () => closeFocus({ instant: true }));
  addEventListener("pagehide", () => closeFocus({ instant: true }));
  motionStore.subscribe(() => {
    if (!current) return;
    // motion mode changed mid-move: settle instantly at the current end state
    if (tween) {
      const { to, done } = tween;
      tween = null;
      f = to;
      ping();
      done?.();
    }
  });
}
