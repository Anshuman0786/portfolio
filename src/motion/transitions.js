// The six seams of the reel. Each is a pure function of q (0..1 across the overlap): it moves the
// outgoing and incoming cameras and returns how the incoming stage is shown.
//
// There are no invented occluders here: no stone piers, paper slabs or film strips are laid over
// the paintings. Four seams have a bridge shot: a painting made to join the two chapters, which
// lies over the outgoing stage for the length of the seam (components/experience/Bridge.jsx) and
// is played by the same camera maths as the Pocket Cut (motion/bridges.js).
//
//   01 → 02  across the plain to the observatory, up its steps, through the door as it swings
//            open, and across the room to the notebook (motion/gate.js: three paintings)
//   02 → 03  along one desk, from the notebook to the keyboard (desk-bridge)
//   03 → 04  past the bench and under the stone arch (archive-threshold)
//   04 → 05  the far double door, close: both leaves swing, the camera walks through
//            (archive-door-close)
//   05 → 06  into the photograph of the booth pinned at the end of the wall (same image)
//   06 → 07  up to the cinema's screen until its picture is the frame (projection-close)
//
// A bridge is brought in over something both paintings show (the arch behind the computer, the
// door at the end of the aisle, the screen across the booth): the outgoing camera goes to that
// thing, the bridge is held to it at the same place and size, and thins in over it.
//
// A seam returns { clip, mask, opacity } for the incoming stage (any may be omitted):
//   clip     CSS clip-path that follows a painted opening exactly
//   mask     a soft edge travelling with the camera across matched material
//   opacity  a dissolve, only ever while both cameras are moving through matched material
// Scrubbing backwards replays the same geometry in reverse.
import {
  ART_W as W,
  ART_H as H,
  camera,
  dollyCamera,
  clampCamera,
  project,
  projectQuad,
  lerpQuad,
  quadBounds,
  polygon,
  iris,
  range,
  smooth,
  easeInOut,
  lerp,
} from "./camera.js";
import { gateFrame, CUTS } from "./gate.js";
import { journey, HANDOFF } from "../world3d/state.js";
import { gatePlates, paintGate } from "./gateCanvas.js";
import { PLATES, cameraFor, throughPose, pinPose, dolly, poseMatrix, toStage, span, swallows, doorOpening, DOOR as LEAVES, DOOR_INNER, SCREEN as MATTE, THRESHOLD, LEAF_DEPTH } from "./bridges.js";

const HIDDEN = { clip: "inset(50% 50% 50% 50%)" };
const rectPts = (r) => [
  [r.x, r.y],
  [r.x + r.width, r.y],
  [r.x + r.width, r.y + r.height],
  [r.x, r.y + r.height],
];

// ─── bridge shots ───────────────────────────────────────────────────────────
// the bridge layer of an outgoing stage: shown at `opacity`, its painting posed as the camera
function plate(A, pose, opacity = 1, mask = null) {
  const layer = A.props.bridge;
  const art = A.props.bridgePlate;
  if (!layer || !art) return;
  const on = opacity > 0.001;
  layer.style.visibility = on ? "visible" : "";
  if (!on) return;
  layer.style.opacity = opacity >= 0.999 ? "" : opacity.toFixed(3);
  layer.style.maskImage = layer.style.webkitMaskImage = mask || "";
  art.style.transform = poseMatrix(pose);
}
function noPlate(A) {
  const layer = A.props.bridge;
  if (!layer) return;
  layer.style.visibility = layer.style.opacity = layer.style.maskImage = layer.style.webkitMaskImage = "";
}
// A thing both paintings show: its centre in the chapter's painting (`a`), in the bridge (`b`),
// and how many times larger the bridge draws it (`ratio`).
/** The chapter camera that puts its thing exactly under the bridge's, for a bridge pose. */
const over = (pose, { a, b, ratio }) => {
  const k = pose.s * ratio;
  return { k, tx: pose.s * b[0] + pose.tx - k * a[0], ty: pose.s * b[1] + pose.ty - k * a[1] };
};
/** The bridge pose that puts its thing exactly over the chapter's, for a chapter camera. */
const under = (cam, { a, b, ratio }) => {
  const s = cam.k / ratio;
  return { s, tx: cam.k * a[0] + cam.tx - s * b[0], ty: cam.k * a[1] + cam.ty - s * b[1] };
};
// While a bridge is smaller than the frame it is only its middle, feathered into the painting it
// rides on; the feather opens as it grows, and is gone once the bridge covers the frame.
function feather(pose, { W: pw, H: ph }, centre, open) {
  if (open >= 2.2) return null;
  const [x, y] = toStage(pose, centre[0], centre[1]);
  return iris(x, y, pose.s * (pw / 2) * open, pose.s * (ph / 2) * open, 0.42);
}
// The incoming painting behind an opening: framed as its own first shot, in the part of the
// opening that is on screen. Once the opening has swallowed the frame this is simply its shot.
function holdBehind(B, r, vw, vh) {
  if (!B.pose) return;
  const x = Math.max(0, r.x);
  const y = Math.max(0, r.y);
  const w = Math.min(vw, r.x + r.width) - x;
  const h = Math.min(vh, r.y + r.height) - y;
  if (w < 2 || h < 2) return;
  const c = camera(W, H, w, h, B.pose);
  B.cam = { k: c.k, tx: c.tx + x, ty: c.ty + y };
}
const wipe = (x, f) => `linear-gradient(90deg, transparent ${x.toFixed(1)}px, #000 ${(x + f).toFixed(1)}px)`;

// ─── 01 → 02 · across the plain, up the steps, through the door, to the notebook ───
// One camera journey over five paintings (motion/gate.js). Its first shot is this chapter's own
// painting and its last is the next one's, so those are played by the two stages' real cameras:
// the figure, the dust and the notebook's ink are the live ones. The three paintings between
// (the approach, the door with its swinging leaf, the room) are drawn on the canvas that lies
// over the outgoing stage. Every change of painting is a match cut on something both show; the
// incoming stage is hidden until its cut, then it is simply there.
const DOME = [1347, 437]; // the observatory in the desert painting
const DESK_BOOK = [843, 660, 1048]; // the open notebook in the desk painting: centre, width
const asPose = (c) => ({ s: c.k, tx: c.tx, ty: c.ty });
const asCam = (p) => ({ k: p.s, tx: p.tx, ty: p.ty });
// the figure stands close to the lens: as the camera goes forward he grows and slides out of the
// frame to the right of it, far faster than the land behind him
function passFigure(A, zoom, vw, vh) {
  const el = A.props.figure;
  if (!el) return;
  if (zoom <= 1.0005) {
    el.style.transform = "";
    return;
  }
  const s = Math.pow(zoom, 1.9);
  const fx = vw * 0.4;
  const fy = vh * 0.16;
  const x0 = el.offsetLeft + el.offsetWidth / 2;
  const y0 = el.offsetTop + el.offsetHeight;
  el.style.transform = `translate(${((x0 - fx) * (s - 1)).toFixed(1)}px, ${((y0 - fy) * (s - 1)).toFixed(1)}px) scale(${(s * 1.02).toFixed(4)})`;
}
function wandererToOrigins(q, A, B, { vw, vh }) {
  // the real-time world (src/world3d) films this whole seam itself: the door is a mesh on a hinge
  // and the camera walks through it. The stage it arrives at is hidden until the world's last
  // frame, which is that stage's own picture.
  if (journey.active) {
    A.props.gate && (A.props.gate.style.visibility = "");
    A.stage?.classList.toggle("is-leaving", q > 0.095);
    passFigure(A, q <= 0 || q >= 1 ? 1 : 1 + 2.4 * Math.min(1, q / 0.16) ** 2, vw, vh);
    return q > 0 && q < HANDOFF ? HIDDEN : null;
  }
  const canvas = A.props.gate;
  const show = (on) => canvas && (canvas.style.visibility = on ? "visible" : "");
  // the opening's words do not move: they thin out as the camera starts, then are out of the way
  A.stage?.classList.toggle("is-leaving", q > 0.095);
  if (!A.baseCam || !B.baseCam || q <= 0 || q >= 1) {
    show(false);
    passFigure(A, 1, vw, vh);
    return null;
  }
  const art = gatePlates();
  const shots = {
    hero: { W, H, dome: DOME, ratio: 4.15, maxZoom: 4.6, start: asPose(A.baseCam) },
    desk: { W, H, book: DESK_BOOK, cut: asPose(camera(W, H, vw, vh, { x: 836, y: 470, zoom: 1 })), end: asPose(B.baseCam) },
  };
  let f = gateFrame(q, vw, vh, shots);
  if (f.shot === "desk") {
    show(false);
    B.cam = asCam(f.pose);
    return null;
  }
  // until the paintings between have arrived, the desert holds its last frame and the desk cuts in
  if (f.shot !== "hero" && (!art.ready || !canvas)) f = gateFrame(CUTS.approach - 1e-6, vw, vh, shots);
  if (f.shot === "hero") {
    show(false);
    A.cam = asCam(f.pose);
    passFigure(A, f.pose.s / A.baseCam.k, vw, vh);
    return HIDDEN;
  }
  paintGate(canvas, f, vw, vh, art);
  show(true);
  return HIDDEN;
}

// ─── 02 → 03 · along the desk to the bench ─────────────────────────────────
// One direction of travel over three paintings of the same desk: the notebook's, the bridge
// (notebook at its left end, mug and lamp in the middle, keyboard at its right) and the bench's.
// The bridge comes in from the side the camera is travelling toward, behind a soft edge that
// moves at the camera's own pace across bare wood; at its far end the bench's painting is
// registered on the computer both show.
function originsToWorkshop(q, A, B, { vw, vh }) {
  if (!A.baseCam || !B.baseCam) return null;
  if (q <= 0 || q >= 1) {
    noPlate(A);
    return null; // each chapter is on its own shot
  }
  // the notebook's shot looks down and right, toward the end of its desk
  A.cam = dollyCamera(A.baseCam, camera(W, H, vw, vh, { x: 1330, y: 720, zoom: 1.7 }), range(q, 0, 0.36), vw, vh, easeInOut);
  const soft = vw * 0.16;
  const edge = (from, to) => lerp(vw, -soft, smooth(range(q, from, to)));
  const x1 = edge(0.08, 0.36);
  const pose = cameraFor("desk", range(q, 0.08, 0.8), vw, vh);
  plate(A, pose, 1, x1 > 0.5 - soft ? wipe(x1, soft) : null);
  // the far end of the bridge is the bench's own computer: the bench is held to it, keyboard on
  // keyboard, and thins in over it; then the camera rises from the keys to the whole machine
  B.cam = dollyCamera(clampCamera(over(pose, KEYS), vw, vh), B.baseCam, range(q, 0.76, 1), vw, vh, easeInOut);
  const o = smooth(range(q, 0.6, 0.76));
  return o <= 0 ? HIDDEN : o >= 1 ? null : { opacity: o };
}
// the left end of the computer's base, where the keyboard's top row meets it
const KEYS = { a: [525, 735], b: [1290, 600], ratio: 1.3 };

// ─── 03 → 04 · past the bench, under the stone arch ─────────────────────────
// The workshop's camera goes to the dark arch behind the computer; the bridge (the same bench,
// a real stone arch and the corridor through it) is held to that arch and thins in over it.
// The camera walks to the arch and under it, and the last of the walk brings the aisle's
// vanishing point onto the corridor painting's own, where the chapter's shot takes over.
const ARCH = { a: [1272, 325], b: [853, 488], ratio: 3.1 };
function workshopToArchives(q, A, B, { vw, vh }) {
  if (q <= 0 || q >= 1) {
    noPlate(A);
    return null;
  }
  let pose = cameraFor("arch", range(q, 0.2, 0.8), vw, vh);
  if (B.baseCam) {
    const vp = project(B.baseCam, 837.5, 570);
    const end = pinPose(PLATES.arch.W, PLATES.arch.H, vw, vh, THRESHOLD.vx, THRESHOLD.vy, vp.x, vp.y, 2.25);
    pose = dolly(pose, end, span(q, 0.6, 0.97), vw, vh);
  }
  if (A.baseCam) A.cam = dollyCamera(A.baseCam, over(pose, ARCH), range(q, 0, 0.32), vw, vh, easeInOut);
  plate(A, pose, smooth(range(q, 0.18, 0.32)));
  const o = smooth(range(q, 0.76, 0.95));
  return o <= 0 ? HIDDEN : o >= 1 ? null : { opacity: o };
}

// ─── 04 → 05 · the doors at the end of the corridor ─────────────────────────
// The camera walks down the aisle to the far double door. That door is 73 px wide in the
// corridor painting, so it has a painting of its own: the bridge rides on the painted door,
// feathered into the aisle while it is small, and is the whole frame by the time the camera is
// close. Then both leaves (the bridge's own door, cut along the seam, hung on their outer edges)
// swing away from the lens; the evidence room is seen through the gap between them, cut exactly
// to the arched doorway; the camera walks through the middle and the room is the frame.
// No iris, no glow, no fade: the next room is only ever seen through the doorway.
const FAR_DOOR = { a: [837.5, 569.5], b: [766.5, 511.5], ratio: 8.4 };
const DOOR_CLOSE = 0.24; // q at which the bridge covers the frame
export const DOOR_SWING = [0.3, 0.64]; // q range over which the leaves swing
/** Angle of the leaves (degrees) at seam progress q: 0 shut, 89 open. */
export const doorAngle = (q) => 89 * span(q, DOOR_SWING[0], DOOR_SWING[1]);
let doorHeard = 0; // which side of the opening the last frame was on (for the one creak)
function archivesToEvolution(q, A, B, { vw, vh }) {
  const { leafL, leafR } = A.props;
  const inside = q > 0 && q < 1;
  const deg = inside ? doorAngle(q) : 0;
  if (leafL) leafL.style.transform = deg ? `perspective(${LEAF_DEPTH}px) rotateY(${deg.toFixed(2)}deg)` : "";
  if (leafR) leafR.style.transform = deg ? `perspective(${LEAF_DEPTH}px) rotateY(-${deg.toFixed(2)}deg)` : "";
  if (leafL) leafL.style.filter = leafR.style.filter = deg ? `brightness(${(1 - 0.4 * (deg / 89)).toFixed(3)})` : "";
  if (!inside || !A.baseCam) {
    noPlate(A);
    B.domCam = null;
    doorHeard = q >= 1 ? 1 : 0;
    return null;
  }
  // down the aisle until the painted door is as large as the bridge draws it, then the bridge's
  // own walk: up to the door and through it
  // (eased in: the door stays in frame while its leaves swing, then the camera goes through)
  let pose = cameraFor("door", Math.pow(range(q, DOOR_CLOSE, 0.97), 1.7), vw, vh);
  if (q < DOOR_CLOSE) {
    A.cam = dollyCamera(A.baseCam, over(pose, FAR_DOOR), range(q, 0, DOOR_CLOSE), vw, vh, easeInOut);
    pose = under(A.cam, FAR_DOOR);
  } else A.cam = over(pose, FAR_DOOR);
  const open = q < DOOR_CLOSE ? lerp(0.5, 1, range(q, 0.08, DOOR_CLOSE)) : lerp(1, 2.2, range(q, DOOR_CLOSE, DOOR_CLOSE + 0.07));
  plate(A, pose, smooth(range(q, 0.08, 0.19)), feather(pose, PLATES.door, FAR_DOOR.b, open));
  // one creak as the leaves start to move, in either direction of travel
  const side = q >= DOOR_SWING[0] + 0.02 ? 1 : 0;
  if (side !== doorHeard) {
    doorHeard = side;
    A.onCue?.("door");
  }
  // the room beyond is far when first seen and comes to full size as the camera crosses the sill
  const sill = toStage(pose, LEAVES.seam, 610);
  const s = lerp(0.5, 1, easeInOut(range(q, DOOR_SWING[0], 0.92)));
  B.domCam = { k: s, tx: sill[0] * (1 - s), ty: sill[1] * (1 - s) };
  const opening = doorOpening(deg);
  if (!opening) return HIDDEN;
  // once the leaves are open and the frame is inside the doorway there is nothing left to cut
  if (deg >= 88.9 && swallows(pose, DOOR_INNER, vw, vh)) return null;
  return { clip: polygon(opening.map(([x, y]) => toStage(pose, x, y))) };
}

// ─── 05 → 06 · into the photograph ─────────────────────────────────────────
// The last thing pinned to the wall is a photograph of the projection booth. The camera moves in
// on it until the print is the frame: the booth inside is the live chapter, in the same framing.
function evolutionToCinema(q, A, B, { vw, vh }) {
  if (q <= 0 || q >= 1) {
    A.domCam = null;
    return null;
  }
  const el = A.photo ?? (A.photo = A.el.querySelector(".booth-print"));
  const cur = A.domApplied ?? { k: 1, tx: 0, ty: 0 };
  const b = el?.getBoundingClientRect();
  // the print's rectangle in the wall's own (untransformed) space
  const r =
    b && b.width
      ? { x: (b.left - cur.tx) / cur.k, y: (b.top - cur.ty) / cur.k, width: b.width / cur.k, height: b.height / cur.k }
      : { x: vw * 0.6, y: vh * 0.4, width: vw * 0.2, height: vh * 0.2 };
  const S = Math.max(vw / r.width, vh / r.height);
  const end = { k: S, tx: vw / 2 - S * (r.x + r.width / 2), ty: vh / 2 - S * (r.y + r.height / 2) };
  const c = dollyCamera({ k: 1, tx: 0, ty: 0 }, end, range(q, 0.06, 0.94), vw, vh, easeInOut);
  A.domCam = c;
  const R = { x: c.k * r.x + c.tx, y: c.k * r.y + c.ty, width: c.k * r.width, height: c.k * r.height };
  if (B.pose) {
    const f = camera(W, H, R.width, R.height, B.pose);
    B.cam = { k: f.k, tx: f.tx + R.x, ty: f.ty + R.y };
  }
  const covers = R.x <= 0 && R.y <= 0 && R.x + R.width >= vw && R.y + R.height >= vh;
  return covers ? null : { clip: polygon(rectPts(R)) };
}

// ─── 06 → 07 · the screen becomes the landscape ─────────────────────────────
// The lake is on the booth's screen (the incoming stage cut to the painted screen's quad, in the
// framing the epilogue opens with). The camera crosses the booth toward it; the bridge (the same
// screen, close, between its curtains) is held to the painted screen and thins in over it; then
// the camera goes on until the screen's matte is larger than the frame, and the picture on it is
// the chapter. The lake is only ever inside the screen: never over the curtains.
// the matte screen's inner corners measured on cinema.webp, inset 3 px: nothing projected on it
// can touch the curtains or the frame
export const SCREEN = [
  [1060, 148],
  [1408, 127],
  [1408, 280],
  [1061, 283],
];
export const LAKE_POSE = { x: 836, y: 470, zoom: 1.06 };
// the upright frame holds the bow and the low sun together
export const LAKE_POSE_PORTRAIT = { x: 962, y: 470, zoom: 1.06 };
const FAR_SCREEN = { a: [1234, 205], b: [768, 463.5], ratio: 2.85 };
const SCREEN_CLOSE = 0.3; // q at which the bridge covers the frame
const MATTE_QUAD = [[MATTE.left, MATTE.top], [MATTE.right, MATTE.top], [MATTE.right, MATTE.bottom], [MATTE.left, MATTE.bottom]];
function cinemaToEpilogue(q, A, B, { vw, vh }) {
  const proj = B.occ.projection;
  const inside = q > 0 && q < 1;
  if (proj) {
    proj.style.opacity = inside ? (1 - smooth(range(q, 0.72, 1))).toFixed(3) : "0";
    proj.style.setProperty("--lamp", smooth(range(q, 0.02, 0.2)).toFixed(3));
  }
  if (!inside || !A.baseCam) {
    noPlate(A);
    return null;
  }
  let pose = cameraFor("screen", range(q, SCREEN_CLOSE, 1), vw, vh);
  if (q < SCREEN_CLOSE) {
    A.cam = dollyCamera(A.baseCam, over(pose, FAR_SCREEN), range(q, 0, SCREEN_CLOSE), vw, vh, easeInOut);
    pose = under(A.cam, FAR_SCREEN);
  } else A.cam = over(pose, FAR_SCREEN);
  const open = q < SCREEN_CLOSE ? lerp(0.55, 1, range(q, 0.1, SCREEN_CLOSE)) : lerp(1, 2.2, range(q, SCREEN_CLOSE, SCREEN_CLOSE + 0.07));
  const seen = smooth(range(q, 0.12, 0.25));
  plate(A, pose, seen, feather(pose, PLATES.screen, FAR_SCREEN.b, open));
  // the picture is on the booth's painted screen first, then on the bridge's matte
  const quad = lerpQuad(projectQuad(A.cam, SCREEN), MATTE_QUAD.map(([x, y]) => toStage(pose, x, y)), seen);
  holdBehind(B, quadBounds(quad), vw, vh);
  if (swallows(pose, MATTE, vw, vh)) return null;
  return { clip: polygon(quad) };
}

export const TRANSITIONS = {
  wanderer: wandererToOrigins,
  origins: originsToWorkshop,
  workshop: workshopToArchives,
  archives: archivesToEvolution,
  evolution: evolutionToCinema,
  cinema: cinemaToEpilogue,
};
