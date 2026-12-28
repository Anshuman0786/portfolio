import { PLATES, cameraFor, throughPose, heldTo, swallows, span, dolly, pinPose, boundsOf, doorSwing, DOOR_PATH, DOOR_INNER, DOOR_LEAVES, DOOR, SCREEN, THRESHOLD } from "../../motion/bridges.js";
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
//
// plate    the painting of the scene being left: { src, W, H }
// hole     the opening, plate px; `clear` the rectangle inside it that is free of any curve
const rect = (r) => [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]];
const through = (plate, clear, from, to) => (q, vw, vh) => throughPose(plate.W, plate.H, vw, vh, clear, to, span(q, 0.04, 0.98), from);
const bridgePlate = (p) => ({ W: p.W, H: p.H, src: media.transition(p.file) });

const OBSERVATORY = bridgePlate(PLATES.observatory);
const BOARD = { W: ART.evolution.W, H: ART.evolution.H, src: media.mobile(ART.evolution.name) };
const PRINT = [[774, 297], [884, 318], [872, 428], [758, 412]]; // the photograph pinned top right

export const BRIDGES = {
  // 01 → 02: up to the observatory, past the open door, into the room with the desk
  origins: {
    kind: "through",
    plate: OBSERVATORY,
    hole: [[648, 1150], [648, 292], [672, 262], [705, 243], [745, 234], [790, 236], [828, 256], [858, 292], [878, 345], [886, 420], [886, 1150]],
    clear: { left: 656, top: 440, right: 880, bottom: 1140 },
    camera: through(OBSERVATORY, { left: 656, top: 440, right: 880, bottom: 1140 }, [540, 760], [768, 790]),
    inner: true, // the room the painter put behind the door thins out as the real one arrives
    focus: [0.5, 0.5],
  },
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
