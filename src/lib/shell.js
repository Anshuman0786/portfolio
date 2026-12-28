// Which cut of the film is mounted: the wide Director's Cut ("desktop") or the Pocket Cut
// ("pocket"), a separate vertical presentation for phones and upright tablets.
// The choice depends on the viewport only. It never depends on the motion preference: a phone
// with reduced motion still gets the phone layout, just without its camera moves.
// The same query runs before first paint in index.html (keep the two strings identical; a unit
// test checks it), so the right markup is in place before anything is drawn.
import { createStore } from "./store.js";

export const POCKET_QUERY =
  "(max-width: 767px), (max-width: 1024px) and (orientation: portrait), (max-width: 1024px) and (max-height: 500px) and (orientation: landscape)";

const isBrowser = typeof window !== "undefined";

export const shellStore = createStore("desktop");

function apply() {
  const pocket = matchMedia(POCKET_QUERY).matches;
  document.documentElement.classList.toggle("pocket", pocket);
  shellStore.set(pocket ? "pocket" : "desktop");
}

let started = false;
export function startShell() {
  if (!isBrowser || started) return;
  started = true;
  apply();
  matchMedia(POCKET_QUERY).addEventListener?.("change", apply);
}

export const isPocket = () => shellStore.get() === "pocket";

// The two shells are separate chunks: a phone never downloads the wide film's camera and reel,
// and the wide film never downloads the phone scenes. The client entry supplies the lazy loaders
// (main.jsx); the prerenderer provides both components up front (entry-server.jsx).
let loaders = {};
const loaded = {};
export const setShellLoaders = (map) => (loaders = map);
export const getShell = (kind) => loaded[kind] ?? null;
export const provideShells = (shells) => Object.assign(loaded, shells);
export function loadShell(kind) {
  if (loaded[kind]) return Promise.resolve(loaded[kind]);
  if (!loaders[kind]) return Promise.reject(new Error(`no loader for the ${kind} cut`));
  return loaders[kind]().then((m) => (loaded[kind] = m.default));
}
