import { useEffect, useRef } from "react";
import { journey, canDraw3D, HANDOFF, INDOORS, DOOR_MOVES, JOURNEY, qualityStore, startingQuality } from "../../world3d/state.js";
import { sfx } from "../../audio/audioEngine.js";
import { isLoading, loaded } from "../../lib/loading.js";
import { chapterStore } from "../../lib/chapter.js";
import { getScene, playhead } from "../../motion/timeline.js";
import { useStore } from "../../lib/store.js";
import { motionStore } from "../../motion/preferences.js";

// The real-time world behind the opening and all the way to the notebook (src/world3d). It is a
// canvas under the hero's figure and words. The painting stays in place until the world has
// loaded and drawn its first frame; where the world cannot be drawn (no WebGL 2, a lost context
// that does not come back, reduced motion) the painting and the painted journey remain.

/** The journey's progress from the reel: 0 at the top of the page, 1 where Origins takes over. */
export function journeyProgress() {
  const A = getScene("wanderer");
  const B = getScene("origins");
  if (!A || !B || !B.xin) return 0;
  // the opening (before the seam) is the establishing shot; the seam is the journey itself. The
  // two are joined at JOURNEY whatever the sections' lengths, so CSS can retime either freely.
  const y = playhead();
  if (y <= B.top) return JOURNEY * Math.min(1, Math.max(0, (y - A.top) / Math.max(1, B.top - A.top)));
  return JOURNEY + (1 - JOURNEY) * Math.min(1, (y - B.top) / (B.xin * HANDOFF));
}

/** The part of the notebook painting (its own pixels) that Origins' camera shows on arrival. */
function arrival() {
  const B = getScene("origins");
  const c = B?.baseCam;
  const { innerWidth: vw, innerHeight: vh } = window;
  if (!c) return null;
  return { left: -c.tx / c.k, top: -c.ty / c.k, width: vw / c.k, height: vh / c.k };
}

export default function World3D() {
  const ref = useRef(null);
  const cine = useStore(motionStore, (m) => m.cine);
  const portrait = useStore(motionStore, (m) => m.portrait);

  useEffect(() => {
    const canvas = ref.current;
    if (!cine || !canvas || !canDraw3D() || journey.failed) return undefined;
    const stage = canvas.closest(".stage");
    let world = null;
    let live = true;
    let raf = 0;
    let last = 0;
    const t0 = performance.now();

    const size = () => world?.resize(canvas.clientWidth, canvas.clientHeight);
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (!world || document.hidden) return (last = 0);
      // covered by the next chapter, or scrolled away: no work at all
      const vis = stage?.dataset.vis;
      if (vis === "away" || vis === "hidden") return (last = 0);
      const P = journeyProgress();
      cues(journey.P, P);
      journey.P = P;
      const ok = world.render(P, (now - t0) / 1000, last ? now - last : 0);
      last = now;
      if (ok && !journey.active) {
        journey.active = true;
        stage?.classList.add("has-world3d");
        window.dispatchEvent(new Event("scroll")); // the reel redraws this seam with the world in it
      }
    };
    // sound follows the door, once per crossing (never per frame): the latch as the leaf starts or
    // comes to, and the room's acoustics as the lens passes through. A jump (a chapter link) is
    // not a crossing.
    const cues = (was, now) => {
      if (Math.abs(now - was) > 0.2) return window.dispatchEvent(new Event("unfinished:door"));
      if (was < DOOR_MOVES !== now < DOOR_MOVES) sfx(now >= DOOR_MOVES ? "drawer" : "thud");
      if (was < INDOORS !== now < INDOORS) window.dispatchEvent(new Event("unfinished:door"));
    };
    const fail = (error) => {
      if (error?.message === "cancelled") return;
      for (const part of ["code", "geometry", "textures", "shaders", "frame"]) loaded(part); // the painted opening is what is shown
      console.warn("[unfinished:world3d] falling back to the painted journey", error);
      journey.active = false;
      journey.failed = true;
      stage?.classList.remove("has-world3d");
      cancelAnimationFrame(raf);
      world?.dispose();
      world = null;
      window.dispatchEvent(new Event("scroll"));
    };
    // a lost context that is restored carries on; one that is not, falls back
    let lostTimer = 0;
    const onLost = (e) => {
      e.preventDefault();
      lostTimer = setTimeout(() => fail(new Error("WebGL context lost")), 4000);
    };
    const onRestored = () => clearTimeout(lostTimer);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 200));
    const cancelIdle = window.cancelIdleCallback ?? clearTimeout;
    let loading = false;
    const load = () => {
      if (loading || world || !live || journey.failed) return;
      loading = true;
      import("../../world3d/world.js")
        .then((m) => {
          // (an effect that was torn down before its code arrived must not build a world: two
          // renderers on one canvas corrupt each other's state. React's development double-mount
          // does exactly this.)
          if (!live) throw new Error("cancelled");
          loaded("code");
          return m.createWorld(canvas, {
            size: [canvas.clientWidth, canvas.clientHeight],
            onProgress: loaded,
            tier: "full",
            quality: qualityStore.get().choice === "auto" ? startingQuality("full") : qualityStore.get().choice,
            auto: qualityStore.get().choice === "auto",
            onQuality: (current) => qualityStore.set((s) => (s.current === current ? s : { ...s, current })),
            portrait, end: arrival,
          });
        })
        .then(async (w) => {
          loading = false;
          if (!live || resting) return w.dispose();
          world = w;
          size();
          // behind the loading screen: settle the quality level before anything is seen
          if (isLoading()) await w.calibrate();
          loaded("frame");
          cancelAnimationFrame(raf);
          raf = requestAnimationFrame(frame);
          if (import.meta.env.DEV || navigator.webdriver) window.__world3d = w; // read-only probe for tests
        })
        .catch(fail);
    };
    // the opening shot: start now when the loading screen is waiting for it, else when idle
    const id = isLoading() ? (load(), 0) : idle(load);
    // Chapters 03 onward never show this world. A while after the story has moved on its GPU
    // memory (geometry, textures, the shadow map and render targets) is given back; coming
    // back to the first two chapters builds it again from the browser's cache.
    let resting = false;
    let restTimer = 0;
    const unload = () => {
      resting = true;
      cancelAnimationFrame(raf);
      journey.active = false;
      stage?.classList.remove("has-world3d");
      world?.dispose();
      world = null;
    };
    const onChapter = () => {
      const near = ["wanderer", "origins"].includes(chapterStore.get().id);
      clearTimeout(restTimer);
      if (near && resting) {
        resting = false;
        load();
      } else if (!near && !resting) restTimer = setTimeout(unload, 12000);
    };
    const offChapter = chapterStore.subscribe(onChapter);
    // the visitor's graphics choice (settings drawer) reaches a running world at once
    let chosen = qualityStore.get().choice;
    const offQuality = qualityStore.subscribe(() => {
      const { choice } = qualityStore.get();
      if (choice === chosen) return;
      chosen = choice;
      world?.setQuality(choice === "auto" ? startingQuality("full") : choice, choice === "auto");
    });
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    return () => {
      live = false;
      cancelIdle(id);
      cancelAnimationFrame(raf);
      clearTimeout(lostTimer);
      clearTimeout(restTimer);
      offChapter();
      offQuality();
      ro.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      journey.active = false;
      stage?.classList.remove("has-world3d");
      world?.dispose();
      world = null;
    };
  }, [cine, portrait]);

  return <canvas ref={ref} className="world3d" data-prop="world3d" aria-hidden="true" />;
}
