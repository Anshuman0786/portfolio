// 01 → 02: one camera journey from the desert to the notebook, for both cuts of the film.
//
//   hero      the chapter's own painting: the camera closes on the distant observatory
//   approach  the whole building, its steps and its shut door; forward and up the steps
//   gate      the door, close. The camera stops at the threshold, the leaf swings inward on its
//             left hinge, and the room is seen only through the traced opening. Then through.
//   room      the study, wide; forward to the desk
//   desk      the chapter's own painting of the notebook, down to where Origins begins
//
// Every change of painting is a match cut: the camera is on something both paintings show (the
// dome, the door, the open notebook), at the same place and size in each, and is moving. Nothing
// is dissolved. Pure numbers, no DOM: a frame is a function of q (0…1) and the stage's size, so
// it is the same going backwards, after a pause, or on returning to the tab.
//
// Poses are { s, tx, ty } as in bridges.js: plate point (x, y) lands at (s·x + tx, s·y + ty).
import { clamp, ease, coverPose, dolly, heldTo } from "./bridges.js";

export const PLATE = { W: 1672, H: 941 }; // approach, gate and room are one size
export const GATE_FILES = { approach: "01-observatory-approach", gate: "01-observatory-gate", room: "01-observatory-room" };

// where each shot begins and ends (q)
export const CUTS = { approach: 0.25, gate: 0.43, room: 0.76, desk: 0.92 };
// the camera is at rest a little before the scroll runs out, so the chapter it arrives in is
// already still (and usable) through the last few pixels of the seam
export const ARRIVED = 0.985;

// ─── measured on the paintings (native pixels) ──────────────────────────────
// the wooden leaf of the close door: straight sides, a round head
export const LEAF = { left: 624, right: 1067, top: 81, spring: 278, bottom: 824 };
const bezier = (p0, p1, p2, p3, n) =>
  Array.from({ length: n }, (_, i) => {
    const t = (i + 1) / n;
    const u = 1 - t;
    return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
  });
/** The opening the leaf closes, as a polygon. */
export const APERTURE = [
  [LEAF.left, LEAF.bottom],
  [LEAF.left, LEAF.spring],
  ...bezier([LEAF.left, LEAF.spring], [626, 170], [724, LEAF.top], [837, LEAF.top], 10),
  ...bezier([837, LEAF.top], [949, LEAF.top], [1057, 170], [LEAF.right, LEAF.spring], 10),
  [LEAF.right, LEAF.bottom],
];
const APERTURE_BOX = { left: LEAF.left, top: LEAF.top, right: LEAF.right, bottom: LEAF.bottom };
// the part of the opening clear of the arch and of the open leaf standing at the hinge
export const CLEAR = { left: 668, top: 286, right: 1056, bottom: 812 };
export const SWING_MAX = 88; // degrees

// things two paintings share: centre in the first (a), in the second (b), and how many times
// larger the second draws it
const DOOR = { a: [838, 578], b: [845, 455], ratio: 2.55 }; // approach → gate: the door
const ROOM_BOOK = [855, 508, 407]; // the open notebook in the room: centre, width

/** The pose of plate A that puts its landmark exactly under plate B's, for B's pose. */
function under(poseB, { a, b, ratio }, limit = Infinity) {
  const s = Math.min(poseB.s * ratio, limit);
  return { s, tx: poseB.s * b[0] + poseB.tx - s * a[0], ty: poseB.s * b[1] + poseB.ty - s * a[1] };
}
/** Keep a plate covering the stage (a registered pose may ask for a little more than it has). */
function covering(p, W, H, vw, vh) {
  const s = Math.max(p.s, vw / W, vh / H);
  return { s, tx: clamp(p.tx, vw - W * s, 0), ty: clamp(p.ty, vh - H * s, 0) };
}
const seg = (q, a, b) => clamp((q - a) / (b - a));
const easeIn = (u) => u * u;
const easeOut = (u) => 1 - (1 - u) * (1 - u);
const carry = (u) => u * (1.6 - 0.6 * u); // arrives still moving, a little slower than it left

/**
 * One frame of the journey.
 *   hero    { W, H, dome: [x, y], onto, ratio, maxZoom, start }   the chapter's painting; `start`
 *           its pose at q = 0; `dome` lands on the approach painting's point `onto`, where the
 *           building is drawn `ratio` times larger
 *   desk    { W, H, book: [x, y, width], cut, end }         the notebook's painting; `cut` its
 *           pose at the match cut and `end` its pose at q = 1
 * Returns { shot, pose } and, for the gate, { swing (degrees), room (the room's pose behind the
 * opening), through (the opening has swallowed the stage) }.
 */
export function gateFrame(q, vw, vh, { hero, desk }) {
  q = clamp(q);
  const { W, H } = PLATE;
  const wide = coverPose(W, H, vw, vh, 836, 470, 1);
  if (q < CUTS.approach) {
    const cover = Math.max(vw / hero.W, vh / hero.H);
    const end = covering(under(wide, { a: hero.dome, b: hero.onto ?? [836, 372], ratio: hero.ratio }, cover * hero.maxZoom), hero.W, hero.H, vw, vh);
    return { shot: "hero", pose: dolly(hero.start, end, easeIn(seg(q, 0, CUTS.approach)), vw, vh) };
  }
  if (q < CUTS.gate) {
    const end = covering(under(wide, DOOR), W, H, vw, vh);
    return { shot: "approach", pose: dolly(wide, end, easeOut(seg(q, CUTS.approach, CUTS.gate)), vw, vh) };
  }
  if (q < CUTS.room) {
    const u = seg(q, CUTS.gate, CUTS.room);
    // through: until the clear part of the opening is a little larger than the stage
    const s = 1.1 * Math.max(vw / (CLEAR.right - CLEAR.left), vh / (CLEAR.bottom - CLEAR.top));
    const end = { s, tx: vw / 2 - s * 862, ty: vh / 2 - s * ((CLEAR.top + CLEAR.bottom) / 2 + 4) };
    const pose = dolly(wide, end, easeIn(seg(u, 0.3, 1)), vw, vh);
    const held = heldTo(pose, APERTURE_BOX, vw, vh);
    const through = u >= 0.999;
    const room = through ? wide : { s: held.s * wide.s, tx: held.tx + held.s * wide.tx, ty: held.ty + held.s * wide.ty };
    return { shot: "gate", pose, room, swing: SWING_MAX * ease(seg(u, 0.02, 0.51)), through };
  }
  // the room's camera ends with its notebook exactly where the desk painting's is at the cut
  const [bx, by, bw] = desk.book;
  if (q < CUTS.desk) {
    const end = covering(under(desk.cut, { a: [ROOM_BOOK[0], ROOM_BOOK[1]], b: [bx, by], ratio: bw / ROOM_BOOK[2] }), W, H, vw, vh);
    return { shot: "room", pose: dolly(wide, end, carry(seg(q, CUTS.room, CUTS.desk)), vw, vh) };
  }
  return { shot: "desk", pose: dolly(desk.cut, desk.end, ease(seg(q, CUTS.desk, ARRIVED)), vw, vh) };
}

/**
 * The swung leaf as vertical strips of its own painted wood. Each is { sx, sw (source x, width in
 * the gate painting), dx, dw (where it is drawn), shrink (its height about the door's middle) }:
 * the hinge stays where it is, the free edge comes in and, being further away, gets smaller.
 */
export function leafStrips(deg, n = 24) {
  const a = (deg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const w = (LEAF.right - LEAF.left) / n;
  return Array.from({ length: n }, (_, i) => ({
    sx: LEAF.left + i * w,
    sw: w,
    dx: LEAF.left + i * w * cos,
    dw: w * cos,
    shrink: 1 - ((i + 0.5) / n) * sin * 0.075,
  }));
}
export const LEAF_MID = (LEAF.top + LEAF.bottom) / 2;
