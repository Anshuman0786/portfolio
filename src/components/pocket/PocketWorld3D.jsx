import { useEffect, useRef } from "react";
import { journey, canDraw3D, HANDOFF, JOURNEY, INDOORS, DOOR_MOVES, qualityStore, startingQuality } from "../../world3d/state.js";
import { sfx, setScene } from "../../audio/audioEngine.js";
import { bookRest, warmGate } from "./pocketBridges.js";
import { ART } from "./geometry.js";

// The Pocket Cut's way in to Chapter 02, filmed in the same real-time world as the wide film's
// (src/world3d) with an upright framing and the lighter tier: fewer plants and far rocks, no
// multisampling, a smaller shadow map, at most 1.25 device pixels per CSS pixel and fewer still
// if frames run long. It lies on the stage in place of the painted reel. The stage's travel
// (pocketMotion.js) is its progress; the last frame is the stage's own notebook painting at rest.
// Without WebGL 2, or if the world fails, the painted journey plays as before.

/** The stage's travel (0…1) as journey progress: a short establishing hold, then the walk. */
const HOLD = 0.1;
export const pocketP = (q) => (q <= HOLD ? (q / HOLD) * JOURNEY : JOURNEY + (1 - JOURNEY) * Math.min(1, (q - HOLD) / (HANDOFF - HOLD)));

export default function PocketWorld3D() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const frameEl = canvas?.parentElement;
    if (!canvas || !frameEl || !canDraw3D() || journey.failed) return undefined;
    let world = null;
    let live = true;
    let raf = 0;
    let last = 0;
    let seen = false;
    const t0 = performance.now();
    // the part of the notebook painting the stage shows at rest: all its width, with the wall
    // above and the desk below it left to the stage's own ground
    const end = () => {
      const vw = frameEl.clientWidth || 390;
      const vh = frameEl.clientHeight || 700;
      const r = bookRest(vw, vh);
      return { left: -r.tx / r.s, top: -r.ty / r.s, width: vw / r.s, height: vh / r.s };
    };
    const size = () => world?.resize(frameEl.clientWidth, frameEl.clientHeight);
    const show = (on) => {
      canvas.style.visibility = on ? "visible" : "";
    };
    const cues = (was, now) => {
      if (Math.abs(now - was) > 0.2) return;
      if (was < DOOR_MOVES !== now < DOOR_MOVES) sfx(now >= DOOR_MOVES ? "drawer" : "thud");
      if (was < INDOORS !== now < INDOORS) setScene(now >= INDOORS ? "origins" : "wanderer");
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const q = journey.q ?? 0;
      if (!world || document.hidden || !seen || q >= HANDOFF) {
        if (world && q >= HANDOFF) show(false);
        return (last = 0);
      }
      const P = pocketP(q);
      cues(journey.P, P);
      journey.P = P;
      const ok = world.render(P, (now - t0) / 1000, last ? now - last : 0);
      last = now;
      if (ok) {
        if (!journey.active) {
          journey.active = true;
          window.dispatchEvent(new Event("scroll")); // the stage is posed again with the world on it
        }
        show(true);
      }
    };
    const fail = (error) => {
      if (error?.message === "cancelled") return;
      console.warn("[unfinished:world3d] falling back to the painted journey", error);
      journey.active = false;
      journey.failed = true;
      show(false);
      cancelAnimationFrame(raf);
      world?.dispose();
      world = null;
      warmGate(); // the painted journey's pictures, now that they are needed
      window.dispatchEvent(new Event("scroll"));
    };
    let lostTimer = 0;
    const onLost = (e) => {
      e.preventDefault();
      lostTimer = setTimeout(() => fail(new Error("WebGL context lost")), 4000);
    };
    const onRestored = () => clearTimeout(lostTimer);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    // nothing is fetched until the stage is within a screen and a half of being seen
    const io = new IntersectionObserver(
      (entries) => {
        seen = entries.some((e) => e.isIntersecting);
        if (seen && !world && !loading) load();
      },
      { rootMargin: "150% 0px" },
    );
    let loading = false;
    const load = () => {
      loading = true;
      import("../../world3d/world.js")
        .then((m) => {
          if (!live) throw new Error("cancelled"); // never two renderers on one canvas
          return m.createWorld(canvas, {
            tier: "lite",
            quality: qualityStore.get().choice === "auto" ? startingQuality("lite") : qualityStore.get().choice,
            auto: qualityStore.get().choice === "auto",
            onQuality: (current) => qualityStore.set((s) => (s.current === current ? s : { ...s, current })),
            size: [frameEl.clientWidth, frameEl.clientHeight],
            portrait: true,
            plate: "mobile",
            end,
          });
        })
        .then((w) => {
          if (!live) return w.dispose();
          world = w;
          size();
          raf = requestAnimationFrame(frame);
          if (import.meta.env.DEV || navigator.webdriver) window.__world3d = w; // read-only probe for tests
        })
        .catch(fail);
    };
    io.observe(frameEl);
    let chosen = qualityStore.get().choice;
    const offQuality = qualityStore.subscribe(() => {
      const { choice } = qualityStore.get();
      if (choice === chosen) return;
      chosen = choice;
      world?.setQuality(choice === "auto" ? startingQuality("lite") : choice, choice === "auto");
    });
    const ro = new ResizeObserver(size);
    ro.observe(frameEl);
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      clearTimeout(lostTimer);
      io.disconnect();
      offQuality();
      ro.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      journey.active = false;
      show(false);
      world?.dispose();
      world = null;
    };
  }, []);
  return <canvas ref={ref} className="pm-world3d" aria-hidden="true" />;
}
export { ART };
