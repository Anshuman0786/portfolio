import { PLATES, cameraFor, coverPose, throughPose, heldTo, swallows, span, dolly, pinPose, boundsOf, doorSwing, DOOR_PATH, DOOR_INNER, DOOR_LEAVES, DOOR, SCREEN, THRESHOLD } from "../../motion/bridges.js";
import { gateFrame, ARRIVED } from "../../motion/gate.js";
import { journey, HANDOFF, canDraw3D } from "../../world3d/state.js";
import { gatePlates, paintGate, onGateReady } from "../../motion/gateCanvas.js";
import { media } from "../../lib/media.js";
import { ART, SHOTS, restPoint } from "./geometry.js";

// The Pocket Cut's six ways from one chapter to the next. Each plays on a stage that holds
// still for most of a screen of scrolling while the camera makes the move (pocket.css, "stages").
// Five of them play on the next chapter's own establishing shot, so when the move is over the
// stage simply is that chapter; the desk has a stage of its own between two chapters.
//
//   through   the scene being left is a painting with an opening in it. The camera pushes into
//             the opening; the next chapter's picture is held behind it (heldTo) and is exactly
//             the stage by the time the opening has swallowed it.
//   onto      the scene being left ends looking down the same corridor as the next chapter's
//             painting, and thins out over it with the two vanishing points together.
//   along     one painting, travelled from end to end.
//   gate      01 → 02 only: a journey over five paintings joined by match cuts (motion/gate.js).
//
// plate    the painting of the scene being left: { src, W, H }
// hole     the opening, plate px; `clear` the rectangle inside it that is free of any curve
const rect = (r) => [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]];
const through = (plate, clear, from, to) => (q, vw, vh) => throughPose(plate.W, plate.H, vw, vh, clear, to, span(q, 0.04, 0.98), from);
const bridgePlate = (p) => ({ W: p.W, H: p.H, src: media.transition(p.file) });

const BOARD = { W: ART.evolution.W, H: ART.evolution.H, src: media.mobile(ART.evolution.name) };
const PRINT = [[774, 297], [884, 318], [872, 428], [758, 412]]; // the photograph pinned top right

export const BRIDGES = {
  // 01 → 02: across the plain, up the steps, through the door as it opens, to the notebook
  // (motion/gate.js; drawn on the stage's canvas, see playGate below)
  origins: { kind: "gate" },
  // 03 → 04: past the bench and under the stone arch
  archives: {
    kind: "onto",
    plate: bridgePlate(PLATES.arch),
    camera(q, vw, vh) {
      const walk = cameraFor("arch", Math.min(1, q / 0.78), vw, vh);
      // the last of the walk brings the aisle's vanishing point onto the corridor painting's own
      const [sx, sy] = restPoint(SHOTS.archives, 623, 790, vw, vh);
      const end = pinPose(PLATES.arch.W, PLATES.arch.H, vw, vh, THRESHOLD.vx, THRESHOLD.vy, sx, sy, 2.3);
      return dolly(walk, end, span(q, 0.6, 1), vw, vh);
    },
    fade: [0.78, 0.985],
  },
  // 04 → 05: the far double door opens on the evidence room
  evolution: {
    kind: "through",
    plate: bridgePlate(PLATES.door),
    hole: DOOR_PATH,
    clear: DOOR_INNER,
    camera: (q, vw, vh) => cameraFor("door", q, vw, vh),
    pace: (q) => Math.min(1, q / 0.78), // an upright stage is narrow: the door is past it sooner
    leaves: DOOR_LEAVES,
    hinges: [DOOR.left, DOOR.right],
    swing: doorSwing,
    tint: true,
    focus: [0.5, 0.42],
  },
  // 05 → 06: a photograph on the board is the projection room
  cinema: {
    kind: "through",
    plate: BOARD,
    hole: PRINT,
    clear: { left: 780, top: 322, right: 868, bottom: 408 },
    camera: through(BOARD, { left: 780, top: 322, right: 868, bottom: 408 }, [610, 560], [824, 365]),
    tint: true,
    focus: [0.5, 0.36],
  },
  // 06 → 07: the lake is on the cinema's screen, then it is the stage
  epilogue: {
    kind: "through",
    plate: bridgePlate(PLATES.screen),
    hole: rect(SCREEN),
    clear: SCREEN,
    camera: (q, vw, vh) => cameraFor("screen", q, vw, vh),
    inner: true, // the bare screen, until the projector's picture is on it
    focus: [0.5, 0.5],
  },
  // 02 → 03: along the one desk, notebook to keyboard
  desk: {
    kind: "along",
    plate: bridgePlate(PLATES.desk),
    camera: (q, vw, vh) => cameraFor("desk", q, vw, vh),
  },
};
for (const B of Object.values(BRIDGES)) if (B.hole) B.box = boundsOf(B.hole);

/**
 * One frame of a bridge at progress q on a vw×vh stage:
 *   plate    pose of the scene being left      opacity  of that scene (an "onto" bridge thins out)
 *   dest     pose of the next chapter's picture, or null when it is simply at rest
 *   swing    degrees the door's leaves have turned
 *   passed   the move is over: only the next chapter is left
 */
export function playBridge(B, at, vw, vh) {
  const q = B.pace ? B.pace(at) : at;
  const plate = B.camera(q, vw, vh);
  if (B.kind === "through") {
    const passed = q >= 0.985 && swallows(plate, B.clear, vw, vh);
    return { plate, opacity: 1, dest: passed ? null : heldTo(plate, B.box, vw, vh, B.focus), swing: B.swing ? B.swing(q) : 0, passed };
  }
  if (B.kind === "onto") {
    const opacity = 1 - span(q, B.fade[0], B.fade[1]);
    return { plate, opacity, dest: null, swing: 0, passed: opacity <= 0 };
  }
  return { plate, opacity: 1, dest: null, swing: 0, passed: false };
}

// ─── 01 → 02 on the phone ───────────────────────────────────────────────────
// The stage is Origins': when the journey is over it shows the open notebook, the whole spread
// across the screen's width (bookRest). The desert, the approach, the door and the room are drawn
// on the stage's canvas; the last shot is the stage's own painting, moved by the camera from the
// match cut to that resting place.
const DESERT = ART.wanderer;
const DESK = ART.origins;
const DOME = [793, 738];
const DESK_BOOK = [540, 950, 1064];
let desert = null; // { img, ok }: the phone's desert, decoded and held
/** Fetch and decode the journey's paintings ahead of the scroll that needs them. */
export function warmGate() {
  if (canDraw3D() && !journey.failed) return; // the world films it; these are fetched only if it fails
  gatePlates();
  if (desert || typeof Image === "undefined") return;
  const im = new Image();
  const mine = (desert = { img: im, ok: false });
  const done = () => {
    mine.ok = true;
    if (gatePlates({ fetch: false }).ready) replay.forEach((fn) => fn());
  };
  im.decoding = "async";
  // held as a bitmap where it can be, like the other paintings of the journey (gateCanvas.js)
  im.onload = () =>
    typeof createImageBitmap === "function"
      ? createImageBitmap(im).then(
          (bmp) => ((mine.img = bmp), done()),
          done,
        )
      : done();
  im.onerror = () => desert === mine && (desert = null); // tried again the next time it is asked for
  im.src = media.mobile(DESERT.name);
}
// a stage that drew its fallback is told when the journey can be played after all
const replay = new Set();
onGateReady(() => replay.forEach((fn) => fn()));
export function onGatePlayable(fn) {
  replay.add(fn);
  return () => replay.delete(fn);
}
/** Where the notebook's painting rests on a vw×vh stage: its whole width, 31 % of the spare height above it. */
export const bookRest = (vw, vh) => {
  const s = vw / DESK.W;
  return { s, tx: 0, ty: (vh - DESK.H * s) * 0.31 };
};
/** One of the two close reading poses: page 1 (left) or 2 (right) across the stage, as a pose of the painting. */
export function bookFocus(page, vw, vh) {
  const s = vw / 548;
  const x = page === 1 ? 292 : 788;
  return { s, tx: Math.max(vw - DESK.W * s, Math.min(0, vw / 2 - x * s)), ty: Math.max(vh - DESK.H * s, Math.min(0, vh / 2 - 940 * s)) };
}
/** The transform that takes the painting from its resting pose to `pose` (origin top left). */
export const fromRest = (pose, rest) => {
  const s = pose.s / rest.s;
  return { s, tx: pose.tx - s * rest.tx, ty: pose.ty - s * rest.ty };
};
const gateShots = (vw, vh) => ({
  hero: { W: DESERT.W, H: DESERT.H, dome: DOME, onto: [836, 250], ratio: 5, maxZoom: 5.6, start: coverPose(DESERT.W, DESERT.H, vw, vh, 496, 793, 1) },
  desk: { W: DESK.W, H: DESK.H, book: DESK_BOOK, cut: coverPose(DESK.W, DESK.H, vw, vh, 540, 720, 1), end: bookRest(vw, vh) },
});
export const gateAt = (q, vw, vh) => gateFrame(q, vw, vh, gateShots(vw, vh));
/**
 * Play 01 → 02 at progress q on a vw×vh stage, painting `canvas`. Returns { dest, passed } as
 * playBridge does. Until its paintings have arrived the stage is simply the chapter, at rest.
 */
export function playGate(q, vw, vh, canvas) {
  const still = { plate: null, opacity: 1, dest: null, swing: 0, passed: true };
  if (!canvas) return still;
  // the real-time world films this journey itself, on its own canvas (PocketWorld3D.jsx): this
  // only tells it how far the stage has travelled, and when the stage's own painting takes over
  journey.q = q;
  if (journey.active) {
    canvas.style.visibility = "";
    return { ...still, passed: q >= HANDOFF };
  }
  const art = gatePlates({ fetch: false });
  if (!art.ready || !desert?.ok || q >= ARRIVED) {
    canvas.style.visibility = "";
    return still;
  }
  const f = gateAt(q, vw, vh);
  if (f.shot === "desk") {
    canvas.style.visibility = "";
    return { ...still, dest: fromRest(f.pose, bookRest(vw, vh)), passed: false };
  }
  paintGate(canvas, f, vw, vh, { ...art, hero: desert.img, heroW: DESERT.W, heroH: DESERT.H }, 1.5);
  canvas.style.visibility = "visible";
  return { ...still, passed: false };
}
