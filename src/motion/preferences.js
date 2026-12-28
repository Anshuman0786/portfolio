// Motion preference: system `prefers-reduced-motion` plus a persisted visitor override.
// "cine" = the full pinned/scroll-choreographed layout. It needs motion allowed and a
// viewport big enough to hold a pinned stage; otherwise scenes fall back to native flow.
// There are two cuts of the film: the wide one (desktop, tablets in landscape) and a portrait one
// for phones held upright, with its own camera framing, navigation and controls ("portrait").
// Phones and upright tablets mount the Pocket Cut instead (lib/shell.js): a separate shell with
// native document flow, so neither film layout applies there, whatever the motion preference.
// The same rules run before first paint in index.html, so there is no layout flash.
import { createStore, storage, KEYS } from "../lib/store.js";
import { POCKET_QUERY } from "../lib/shell.js";

const CINE_QUERY = "(min-width: 761px) and (min-height: 601px) and (min-aspect-ratio: 1/1), (orientation: portrait) and (min-width: 320px) and (min-height: 560px)";
const PORTRAIT_QUERY = "(orientation: portrait)";
const isBrowser = typeof window !== "undefined";

export const motionStore = createStore({ reduced: false, override: null, cine: false, portrait: false });

// set when the film's renderer failed: the page stays in the reading layout for this visit
let filmOff = false;

function compute(override) {
  const system = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const reduced = override ? override === "reduce" : system;
  const cine = !filmOff && !reduced && !matchMedia(POCKET_QUERY).matches && matchMedia(CINE_QUERY).matches;
  return { reduced, override, cine, portrait: cine && matchMedia(PORTRAIT_QUERY).matches };
}

function apply(state) {
  const c = document.documentElement.classList;
  c.toggle("reduced", state.reduced);
  c.toggle("cine", state.cine);
  c.toggle("portrait", state.portrait);
  motionStore.set((prev) =>
    prev.reduced === state.reduced && prev.cine === state.cine && prev.override === state.override && prev.portrait === state.portrait ? prev : state,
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
  matchMedia(PORTRAIT_QUERY).addEventListener?.("change", refresh);
  matchMedia(POCKET_QUERY).addEventListener?.("change", refresh);
}

// Toggle from the settings drawer; persisted so it survives reloads.
export function setReducedMotion(reduce) {
  const override = reduce ? "reduce" : "full";
  storage.set(KEYS.motion, override);
  apply(compute(override));
}

/** The film's renderer failed: drop to the reading layout (ordinary flow) until the page reloads. */
export function disableFilm() {
  if (!isBrowser) return;
  filmOff = true;
  apply(compute(motionStore.get().override));
}

export const isReduced = () => motionStore.get().reduced;
export const isCine = () => motionStore.get().cine;
export const isPortrait = () => motionStore.get().portrait;
