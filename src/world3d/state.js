import { createStore, storage } from "../lib/store.js";

// Whether the real-time world is the one on screen. Tiny and free of three.js, so the reel
// (motion/transitions.js) and the Pocket Cut can ask without pulling the renderer in.
//   active   the world has loaded and drawn; the painted journey (motion/gate.js) stands down
//   P        the journey's progress as last drawn, 0…1
export const journey = { active: false, P: 0, failed: false };

// Graphics quality (world3d/world.js QUALITY). `choice` is the visitor's: "auto" (start from a
// guess for the device, then adapt to the frame rate) or a fixed "low" | "medium" | "high".
// `current` is the level actually being drawn. `?quality=low|medium|high|auto` sets it for a visit.
const GFX_KEY = "unfinished:v1:gfx";
const LEVELS = ["auto", "low", "medium", "high"];
function savedChoice() {
  if (typeof window === "undefined") return "auto";
  const q = new URLSearchParams(location.search).get("quality");
  if (LEVELS.includes(q)) return q;
  const v = storage.get(GFX_KEY);
  return LEVELS.includes(v) ? v : "auto";
}
export const qualityStore = createStore({ choice: "auto", current: null });
if (typeof window !== "undefined") qualityStore.set({ choice: savedChoice(), current: null });
export function setQualityChoice(choice) {
  if (!LEVELS.includes(choice)) return;
  storage.set(GFX_KEY, choice);
  qualityStore.set((s) => ({ ...s, choice }));
}
/** Where "auto" starts on this device, for the wide film's files (`full`) or the phone's (`lite`). */
export function startingQuality(tier) {
  const mem = navigator.deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency ?? 8;
  if (tier === "lite") return mem >= 6 && cores >= 8 ? "medium" : "low";
  return mem < 4 || cores <= 4 ? "medium" : "high";
}

/** Journey progress at which the establishing shot ends and the camera sets off (path.js BEATS.journey). */
export const JOURNEY = 0.26;
/** Journey progress at which the lens is through the door: the sound of the room changes here. */
export const INDOORS = 0.885;
/** Journey progress at which the leaf starts to move (world3d/path.js BEATS.open). */
export const DOOR_MOVES = 0.782;

/** q of the seam (0…1) at which the next chapter's own stage takes over from the world. */
export const HANDOFF = 0.985;

/**
 * Can this browser draw the world well? WebGL 2 on real graphics hardware: a software renderer
 * (no GPU, a blocked driver, most headless browsers) would run it at a few frames a second, so
 * it is treated as "no" and the painted journey plays instead. `?gl=off` / `?gl=on` override.
 * Checked once, on a throwaway canvas.
 */
let support = null;
export function canDraw3D() {
  if (support !== null) return support;
  if (typeof document === "undefined") return false;
  try {
    const want = new URLSearchParams(location.search).get("gl");
    if (want === "off" || window.__unfinishedNo3D) return (support = false); // (the flag: tests of the painted journey)
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2", { failIfMajorPerformanceCaveat: want !== "on" });
    support = !!gl;
    // browsers do not always own up to a software rasteriser: ask what is doing the drawing
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    if (want !== "on" && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)) support = false;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    support = false;
  }
  return support;
}
