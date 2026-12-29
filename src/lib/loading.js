// The loading screen (#loading in index.html): what it waits for, and when it lifts.
//
// Its bar is filled by real work only. Each part of getting the opening chapter ready (fonts,
// the figure, the 3D world's code, geometry, textures, compiled shaders and first drawn frame)
// has a share of the bar and reports how far along it is; there is no timer in the progress.
// When every part has reported done the screen fades and the story is revealed.
//
// It can never trap a visitor: if the parts have not all arrived after TIMEOUT it lifts anyway,
// onto whatever is ready (the painted opening is always there; the 3D world joins it when it
// finishes). index.html has its own 5 s failsafe for a script that never boots at all.
import { enterStory } from "./experience.js";

const TIMEOUT = 15000;
const html = typeof document === "undefined" ? null : document.documentElement;
let parts = null; // { name: { weight, done (0…1) } }
let timer = 0;
let lifted = false;
const waiting = [];

const el = () => document.getElementById("loading");
function paint() {
  const total = Object.values(parts).reduce((n, p) => n + p.weight, 0) || 1;
  const done = Object.values(parts).reduce((n, p) => n + p.weight * p.done, 0);
  const bar = el()?.querySelector(".loading-bar span");
  if (bar) bar.style.transform = `scaleX(${(done / total).toFixed(4)})`;
  window.__unfinishedLoad = { progress: done / total, parts: Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, p.done])), lifted };
  if (done >= total - 1e-6) lift();
}

/** Is the loading screen up? */
export const isLoading = () => !!html && html.classList.contains("intro-pending") && !lifted;

/** Start: `spec` is { part name: its share of the bar }. Does nothing if the screen is not up. */
export function startLoading(spec) {
  if (!html || !html.classList.contains("intro-pending")) return false;
  if (parts) return !lifted; // already started (an effect run twice): still up, nothing to redo
  parts = Object.fromEntries(Object.entries(spec).map(([k, weight]) => [k, { weight, done: 0 }]));
  timer = setTimeout(() => lift("timeout"), TIMEOUT);
  paint();
  return true;
}

/** Report a part: `fraction` 0…1 (1 = done). Unknown parts and late reports are ignored. */
export function loaded(name, fraction = 1) {
  if (!parts?.[name] || lifted) return;
  parts[name].done = Math.max(parts[name].done, Math.min(1, fraction));
  paint();
}

/** Run `fn` once the screen has lifted (at once if it is not up). */
export function whenLifted(fn) {
  if (!isLoading()) fn();
  else waiting.push(fn);
}

function lift(why) {
  if (lifted) return;
  lifted = true;
  clearTimeout(timer);
  if (why) console.warn(`[unfinished] the loading screen lifted on a ${why}; the rest arrives as it loads`);
  const node = el();
  node?.classList.add("is-leaving");
  enterStory(true); // the hero comes into focus as the screen clears
  setTimeout(() => {
    html.classList.remove("intro-pending");
    node?.classList.remove("is-leaving");
    if (window.__unfinishedLoad) window.__unfinishedLoad.lifted = true;
    waiting.splice(0).forEach((fn) => fn());
  }, 720);
}

/** The parts every cut waits for: the fonts the page's text uses and the pictures named by `selectors`. */
export function watchPage(selectors) {
  // (fonts.ready: the faces the page's own text asked for. Asking for the family by name instead
  // makes the browser fetch every script's file of it, Cyrillic and Vietnamese included.)
  const font = document.fonts?.ready ? document.fonts.ready.catch(() => {}) : Promise.resolve();
  font.then(() => loaded("fonts"));
  const imgs = selectors.map((s) => document.querySelector(s)).filter(Boolean);
  let n = 0;
  if (!imgs.length) loaded("pictures");
  for (const img of imgs) {
    const one = () => loaded("pictures", ++n / imgs.length);
    if (img.complete && img.naturalWidth) one();
    else img.decode().then(one, one);
  }
}
