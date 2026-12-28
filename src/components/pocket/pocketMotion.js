import { addLoop } from "../../motion/frame.js";
import { motionStore } from "../../motion/preferences.js";
import { poseMatrix } from "../../motion/bridges.js";
import { BRIDGES, playBridge, playGate, onGatePlayable } from "./pocketBridges.js";
import { createFx } from "./pocketFx.js";

// THE POCKET CUT'S CAMERA
// One controller for every moving picture in the phone edition. It never moves the page: the
// page scrolls natively and this only reads how far each frame has travelled up the screen, and
// writes that as CSS custom properties on the frame. The styles (pocket.css, "the camera") turn
// those numbers into transforms, so every move is a pure function of the scroll position: it
// runs forwards and backwards, and stopping anywhere leaves a finished picture.
//
//   [data-pm]          a frame to follow. It gets
//     --pm             0 → 1 from the moment its top edge enters the screen to the moment its
//                      bottom edge leaves under the header
//     --pm-in          0 → 1 while it rises from the bottom of the screen to the header
//     --pm-out         0 → 1 while it leaves under the header
//     --pm-read        0 → 1 as the reading line (62 % of the way down the screen) crosses it
//     .pm-live         while any of it is on screen (atmosphere runs only then)
//   [data-pm-bridge]   a way in from the last chapter (pocketBridges.js). The frame is taller
//                      than its stage, which holds still while the frame scrolls past it; that
//                      travel is the move's progress (--pm-pass, 0 → 1). The controller poses the
//                      old scene's painting (.pm-plate) and the new chapter's picture (.pm-portal)
//                      for that progress, and the frame carries .pm-passed once only the new
//                      chapter is left. 01 → 02 is drawn on the stage's canvas instead (.pm-reel)
//   canvas[data-fx]    dust, rain, heat and water inside a frame (pocketFx.js): drawn by the one
//                      shared frame loop, and only while their frame is live
//
// Per scroll frame this reads a dozen boxes and writes only the numbers that changed, which is
// only ever those of the frames crossing the screen (everything else is clamped at 0 or 1 and
// stays put). With reduced motion, or if this never starts, html has no .pm-on and every picture
// is simply still and complete.
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function createPocketMotion(root, schedule) {
  const html = document.documentElement;
  const items = new Map();
  let on = false;
  let stopLoop = null;
  let scanQueued = false;

  const put = (it, name, value) => {
    const s = value.toFixed(4);
    if (it.vars[name] === s) return;
    it.vars[name] = s;
    it.el.style.setProperty(name, s);
  };

  const setLive = (it, live) => {
    if (it.live === live) return;
    it.live = live;
    it.el.classList.toggle("pm-live", live);
    if (!live) for (const fx of it.fx) fx.rest();
  };

  function scan() {
    scanQueued = false;
    const found = new Set(root.querySelectorAll("[data-pm]"));
    for (const [el, it] of items) {
      if (found.has(el)) continue;
      for (const fx of it.fx) fx.rest();
      items.delete(el);
    }
    for (const el of found) {
      let it = items.get(el);
      if (!it) {
        const bridge = BRIDGES[el.dataset.pmBridge] ?? null;
        it = { el, live: false, vars: {}, fx: [], canvases: [], bridge, passed: null, size: null, last: "" };
        if (bridge) {
          it.stage = el.querySelector(".pocket-shot-stage, .pocket-desk-stage");
          it.plate = el.querySelector(".pm-plate");
          it.dest = el.querySelector(".pm-portal");
          it.leaves = [...el.querySelectorAll(".pm-leaf")];
          it.reel = el.querySelector(".pm-reel");
        }
        items.set(el, it);
      }
      it.size = null; // a scene that re-renders may have changed how far its stage holds
      it.last = "";
      // the atmosphere canvases inside it (a scene that re-renders may have swapped them)
      const canvases = [...el.querySelectorAll("canvas[data-fx]")].filter((c) => c.closest("[data-pm]") === el);
      if (canvases.length !== it.canvases.length || canvases.some((c, i) => c !== it.canvases[i])) {
        for (const fx of it.fx) fx.rest();
        it.canvases = canvases;
        it.fx = canvases.map((c) => createFx(c));
      }
    }
    schedule();
  }
  const queueScan = () => {
    if (scanQueued) return;
    scanQueued = true;
    schedule();
  };
  const mo = "MutationObserver" in window ? new MutationObserver(queueScan) : null;

  const loop = (now, dt) => {
    for (const it of items.values()) {
      if (!it.live) continue;
      for (const fx of it.fx) fx.step(now, dt, Number(it.vars["--pm"] ?? 0.5));
    }
  };
  const syncLoop = () => {
    let need = false;
    if (on) for (const it of items.values()) if (it.live && it.fx.length) need = true;
    if (need && !stopLoop) stopLoop = addLoop(loop);
    else if (!need && stopLoop) {
      stopLoop();
      stopLoop = null;
    }
  };

  // Called from the page's one scroll job (usePocketScroll): `top` is the header's lower edge.
  function frame(top) {
    if (scanQueued) scan();
    if (!on) return;
    const vh = innerHeight;
    const span = Math.max(1, vh - top);
    // read every box first, then write: no layout is forced between the two
    const seen = [];
    for (const it of items.values()) seen.push(it, it.el.getBoundingClientRect());
    for (let i = 0; i < seen.length; i += 2) {
      const it = seen[i];
      const r = seen[i + 1];
      const h = Math.max(1, r.height);
      const rise = clamp((vh - r.top) / span);
      put(it, "--pm", clamp((vh - r.top) / (span + h)));
      put(it, "--pm-in", rise);
      put(it, "--pm-out", clamp((top - r.top) / h));
      put(it, "--pm-read", clamp((top + span * 0.62 - r.top) / h));
      if (it.bridge && it.stage) {
        // the stage's size and how far the frame travels past it (re-read after a resize)
        it.size ??= { vw: it.stage.clientWidth, vh: it.stage.clientHeight, travel: it.el.offsetHeight - it.stage.offsetHeight };
        const { vw: sw, vh: sh, travel } = it.size;
        const q = travel > 8 ? clamp((top - r.top) / travel) : 1;
        put(it, "--pm-pass", q);
        const key = `${q.toFixed(4)},${sw},${sh}`;
        if (key !== it.last && sw > 0 && sh > 0) {
          it.last = key;
          const f = it.bridge.kind === "gate" ? playGate(q, sw, sh, it.reel) : playBridge(it.bridge, q, sw, sh);
          if (it.plate) {
            it.plate.style.transform = poseMatrix(f.plate);
            it.plate.style.opacity = f.opacity >= 0.999 ? "" : f.opacity.toFixed(3);
          }
          if (it.dest) it.dest.style.transform = f.dest ? poseMatrix(f.dest) : "";
          if (it.leaves.length) {
            const deg = f.swing.toFixed(2);
            it.leaves[0].style.transform = f.swing ? `perspective(1500px) rotateY(${deg}deg)` : "";
            it.leaves[1].style.transform = f.swing ? `perspective(1500px) rotateY(-${deg}deg)` : "";
            put(it, "--swing", f.swing / 89);
          }
          if (f.passed !== it.passed) it.el.classList.toggle("pm-passed", (it.passed = f.passed));
        }
      }
      setLive(it, r.bottom > top && r.top < vh && r.width > 0);
    }
    syncLoop();
  }

  function setOn(next) {
    if (on === next) return;
    on = next;
    html.classList.toggle("pm-on", on);
    if (!on) {
      for (const it of items.values()) {
        setLive(it, false);
        for (const name of Object.keys(it.vars)) it.el.style.removeProperty(name);
        it.vars = {};
        it.el.classList.remove("pm-passed");
        it.passed = null;
        it.last = "";
        if (it.plate) it.plate.style.transform = it.plate.style.opacity = "";
        if (it.dest) it.dest.style.transform = "";
        if (it.reel) it.reel.style.visibility = "";
        for (const leaf of it.leaves ?? []) leaf.style.transform = "";
      }
      syncLoop();
    }
    schedule();
  }

  const onPrefs = () => setOn(!motionStore.get().reduced);
  const onSize = () => {
    for (const it of items.values()) {
      it.size = null;
      for (const fx of it.fx) fx.resize();
    }
    schedule();
  };
  // paintings that arrive after a stage was drawn without them: draw it again
  const offGate = onGatePlayable(() => {
    for (const it of items.values()) if (it.bridge?.kind === "gate") it.last = "";
    schedule();
  });
  const unsubscribe = motionStore.subscribe(onPrefs);
  addEventListener("resize", onSize);
  mo?.observe(root, { childList: true, subtree: true });
  scan();
  onPrefs();

  return {
    frame,
    stop() {
      unsubscribe();
      offGate();
      removeEventListener("resize", onSize);
      mo?.disconnect();
      setOn(false);
      items.clear();
    },
  };
}
