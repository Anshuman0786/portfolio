// One requestAnimationFrame loop for the whole page.
// - `loops`: continuous animators (particles, game render). They run only while registered
//   and the tab is visible.
// - `once`: callbacks to run on the next frame only (scroll/resize updates), deduplicated.
const loops = new Set();
const once = new Set();
let raf = 0;
let last = 0;

function tick(now) {
  raf = 0;
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
  last = now;
  const jobs = [...once];
  once.clear();
  for (const fn of jobs) fn(now, dt);
  if (!document.hidden) for (const fn of loops) fn(now, dt);
  if (loops.size && !document.hidden) raf = requestAnimationFrame(tick);
  else last = 0;
}

function wake() {
  if (!raf && typeof requestAnimationFrame !== "undefined") raf = requestAnimationFrame(tick);
}

export function requestFrame(fn) {
  once.add(fn);
  wake();
}

export function addLoop(fn) {
  loops.add(fn);
  wake();
  return () => loops.delete(fn);
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) wake();
  });
}
