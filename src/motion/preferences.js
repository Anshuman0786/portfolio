// Motion preference: system `prefers-reduced-motion` plus a persisted visitor override.
// "cine" = the full pinned/scroll-choreographed layout. It needs motion allowed and a
// viewport big enough to hold a pinned stage; otherwise scenes fall back to native flow.
// The same rules run before first paint in index.html, so there is no layout flash.
import { createStore, storage, KEYS } from "../lib/store.js";

const CINE_QUERY = "(min-width: 761px) and (min-height: 601px) and (min-aspect-ratio: 1/1)";
const isBrowser = typeof window !== "undefined";

export const motionStore = createStore({ reduced: false, override: null, cine: false });

function compute(override) {
  const system = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const reduced = override ? override === "reduce" : system;
  const cine = !reduced && matchMedia(CINE_QUERY).matches;
  return { reduced, override, cine };
}

function apply(state) {
  const c = document.documentElement.classList;
  c.toggle("reduced", state.reduced);
  c.toggle("cine", state.cine);
  motionStore.set((prev) =>
    prev.reduced === state.reduced && prev.cine === state.cine && prev.override === state.override ? prev : state,
  );
}

let started = false;
export function startPreferences() {
  if (!isBrowser || started) return;
  started = true;
  const saved = storage.get(KEYS.motion);
  const override = saved === "reduce" || saved === "full" ? saved : null;
  apply(compute(override));
  const refresh = () => apply(compute(motionStore.get().override));
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", refresh);
  matchMedia(CINE_QUERY).addEventListener?.("change", refresh);
}

// Toggle from the settings drawer; persisted so it survives reloads.
export function setReducedMotion(reduce) {
  const override = reduce ? "reduce" : "full";
  storage.set(KEYS.motion, override);
  apply(compute(override));
}

export const isReduced = () => motionStore.get().reduced;
export const isCine = () => motionStore.get().cine;
