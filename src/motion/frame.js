// One requestAnimationFrame loop for the whole page.
// - `loops`: continuous animators (particles, game render). They run only while registered
//   and the tab is visible.
// - `once`: callbacks to run on the next frame only (scroll/resize updates), deduplicated.
//
// Every callback is isolated: one that throws is reported once (console + an
// "unfinished:frame-error" event on window) and, if it was a continuous loop, removed. It can
// never take the other jobs of that frame, or the scheduling of the next frame, down with it.
// The clock restarts after the tab has been hidden, so nothing simulates the time spent away.
const loops = new Set();
const once = new Set();
let raf = 0;
let last = 0;
let ticking = false;
const browser = typeof document !== "undefined";
const visible = () => browser && !document.hidden;

function report(error, fn, kind) {
  console.error("[unfinished:frame]", kind, error);
  if (!browser) return;
  // the listener is a fallback path: it must never throw back into the scheduler
  window.dispatchEvent(new CustomEvent("unfinished:frame-error", { detail: { error, kind, callback: fn.name || "anonymous" } }));
}

function wake() {
  if (visible() && !raf && !ticking && (once.size || loops.size)) raf = requestAnimationFrame(tick);
}

function invoke(fn, now, dt, kind) {
  try {
    fn(now, dt);
  } catch (error) {
    if (kind === "loop") loops.delete(fn);
    try {
      report(error, fn, kind);
    } catch {
      /* keep the unrelated jobs alive */
    }
  }
}

function tick(now) {
  raf = 0;
  if (!visible()) {
    last = 0;
    return;
  }
  ticking = true;
  const dt = Math.max(0, Math.min(0.05, last ? (now - last) / 1000 : 1 / 60));
  last = now;
  try {
    const jobs = [...once];
    once.clear();
    // a job cancelled by an earlier job of this same frame (a scene unmounting) does not run
    const cancelled = (tick.cancelled = new Set());
    for (const fn of jobs) if (!cancelled.has(fn)) invoke(fn, now, dt, "once");
    tick.cancelled = null;
    // iterate a snapshot: a loop that unregisters and re-registers during this frame must not be
    // revisited, or the frame never ends. Loops removed mid-frame are skipped.
    for (const fn of [...loops]) {
      if (!visible()) break;
      if (loops.has(fn)) invoke(fn, now, dt, "loop");
    }
  } finally {
    ticking = false;
    tick.cancelled = null;
    if (once.size || loops.size) wake();
    else last = 0;
  }
}
tick.cancelled = null;

/** Run `fn(now, dt)` on the next frame (once, however often it is requested). Returns a cancel. */
export function requestFrame(fn) {
  once.add(fn);
  wake();
  return () => {
    once.delete(fn);
    tick.cancelled?.add(fn);
  };
}

/** Run `fn(now, dt)` every frame while the tab is visible. Returns the function that stops it. */
export function addLoop(fn) {
  loops.add(fn);
  wake();
  return () => loops.delete(fn);
}

/** For tests and diagnostics: what is scheduled right now. */
export const frameStats = () => ({ loops: loops.size, once: once.size, scheduled: raf !== 0 });

if (browser) {
  document.addEventListener("visibilitychange", () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
    if (visible()) wake();
  });
  // back/forward cache restores and tab discards: start the clock again and repaint
  window.addEventListener("pageshow", () => {
    last = 0;
    wake();
  });
}
