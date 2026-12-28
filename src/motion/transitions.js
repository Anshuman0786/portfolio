// The six seams of the reel. Each is a pure function of q (0..1 across the overlap): it moves the
// outgoing and incoming cameras and returns how the incoming stage is shown.
//
// There are no invented occluders here: no stone piers, paper slabs, door jambs or film strips
// are laid over the paintings. Every seam uses something the two shots really share:
//
//   01 → 02  the desert sun becomes the desk lamp (a match dissolve on a light source)
//   02 → 03  along the shared desk: the notebook's desk and the workshop bench as one surface
//   03 → 04  through the arch painted behind the computer (a real opening)
//   04 → 05  down the corridor to the far doors, which open on the evidence room
//   05 → 06  into the photograph of the booth pinned at the end of the wall (same image)
//   06 → 07  through the projected film on the booth's screen (same image)
//
// A seam returns { clip, mask, opacity } for the incoming stage (any may be omitted):
//   clip     CSS clip-path that follows a painted opening exactly
//   mask     soft CSS mask (a feathered iris anchored on a painted light or doorway)
//   opacity  a dissolve, only ever while both cameras are moving through matched material
// Scrubbing backwards replays the same geometry in reverse.
import {
  ART_W as W,
  ART_H as H,
  camera,
  coverK,
  freeCamera,
  dollyCamera,
  clampCamera,
  coverRect,
  project,
  projectQuad,
  lerpQuad,
  quadBounds,
  polygon,
  iris,
  range,
  smooth,
  smoother,
  easeIn,
  easeOut,
  easeInOut,
  lerp,
  clamp,
} from "./camera.js";

const HIDDEN = { clip: "inset(50% 50% 50% 50%)" };
const rectPts = (r) => [
  [r.x, r.y],
  [r.x + r.width, r.y],
  [r.x + r.width, r.y + r.height],
  [r.x, r.y + r.height],
];

// ─── 01 → 02 · the sun sets into the desk lamp ──────────────────────────────
// The camera rises toward the low sun over the observatory while the desert falls into dusk;
// the lamp of the room inside sits exactly where the sun was, and its light opens the room.
export const SUN = { x: 1415, y: 280 };
export const LAMP = { x: 1338, y: 214 };
function wandererToOrigins(q, A, B, { vw, vh }) {
  const rise = camera(W, H, vw, vh, { x: 1345, y: 330, zoom: 1.7 });
  if (A.baseCam) A.cam = dollyCamera(A.baseCam, rise, range(q, 0, 0.56), vw, vh, smoother);
  if (q <= 0 || q >= 1) return null;
  const p = project(rise, SUN.x, SUN.y);
  if (B.baseCam) {
    // the lamp bulb where the sun's disc was, then the camera comes down to the desk
    const start = clampCamera(freeCamera(coverK(W, H, vw, vh) * 1.75, LAMP.x, LAMP.y, p.x, p.y), vw, vh);
    B.cam = dollyCamera(start, B.baseCam, range(q, 0.5, 1), vw, vh, smoother);
  }
  const u = range(q, 0.28, 0.76);
  if (u <= 0) return HIDDEN;
  if (u >= 1) return null;
  const lamp = B.cam ? project(B.cam, LAMP.x, LAMP.y) : p;
  const D = Math.hypot(vw, vh);
  const R = lerp(D * 0.1, D * 6, Math.pow(u, 2.2));
  return { mask: iris(lamp.x, lamp.y, R, R, 0.9), opacity: smooth(range(u, 0, 0.45)) };
}

// ─── 02 → 03 · along the desk to the bench ─────────────────────────────────
// The notebook's desk and the workshop bench are the same warm wood under the same lamp light.
// The two paintings are laid side by side as one long desk (the bench begins where the desk's
// right-hand end is, with their front edges at the same height), and one camera travels it:
// down from the notebook to the desk's front edge, right along the wood, onto the bench past the
// sketchbook and the mug, then up to the computer. Nothing is laid over the paintings and the
// camera never fills the frame with blank paper: the only blend is a narrow band where the wood
// of one painting meets the wood of the other. Every frame is a function of q, both ways.
export const DESK_JOIN = {
  overlap: 120, // art px of desk the two paintings share at the join
  rise: -37, // the bench's front edge is 37 px lower in its painting than the desk's
};
const BENCH_X = W - DESK_JOIN.overlap; // where the bench painting begins, in desk coordinates
// the camera's path over the long desk: [q, x, y, zoom] (x, y in desk coordinates)
const DESK_PATH = (a, b) => [
  [0, a.x, a.y, a.z],
  [0.2, 960, 760, 1.6], // lower, to the notebook's near edge
  [0.42, 1420, 800, 2.3], // right, along the desk's front edge
  [0.6, BENCH_X + 420, 800, 2.3], // on to the bench: books, sketchbook, mug
  [0.8, BENCH_X + 640, 700, 1.7], // rising past the keyboard
  [1, BENCH_X + b.x, b.y + DESK_JOIN.rise, b.z],
];
// Catmull-Rom through the keys: the camera's speed carries through each key instead of stopping
function along(keys, q) {
  let i = 1;
  while (i < keys.length - 1 && q > keys[i][0]) i++;
  const p0 = keys[Math.max(0, i - 2)];
  const p1 = keys[i - 1];
  const p2 = keys[i];
  const p3 = keys[Math.min(keys.length - 1, i + 1)];
  const t = range(q, p1[0], p2[0]);
  const cr = (n) => {
    const v0 = n === 3 ? Math.log(p0[n]) : p0[n];
    const v1 = n === 3 ? Math.log(p1[n]) : p1[n];
    const v2 = n === 3 ? Math.log(p2[n]) : p2[n];
    const v3 = n === 3 ? Math.log(p3[n]) : p3[n];
    // tangents scaled by the keys' spacing in q, zero at the two ends (the shots rest there)
    const m1 = i - 2 < 0 ? 0 : ((v2 - v0) / (p2[0] - p0[0])) * (p2[0] - p1[0]);
    const m2 = i + 1 > keys.length - 1 ? 0 : ((v3 - v1) / (p3[0] - p1[0])) * (p2[0] - p1[0]);
    const t2 = t * t;
    const t3 = t2 * t;
    const v = (2 * t3 - 3 * t2 + 1) * v1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * v2 + (t3 - t2) * m2;
    return n === 3 ? Math.exp(v) : v;
  };
  return { x: cr(1), y: cr(2), z: cr(3) };
}
const centreOf = (c, vw, vh, k0) => ({ x: (vw / 2 - c.tx) / c.k, y: (vh / 2 - c.ty) / c.k, z: c.k / k0 });
function originsToWorkshop(q, A, B, { vw, vh }) {
  if (!A.baseCam || !B.baseCam) return null;
  if (q <= 0 || q >= 1) return null; // each chapter is on its own shot
  const k0 = coverK(W, H, vw, vh);
  const a = centreOf(A.baseCam, vw, vh, k0);
  const b = centreOf(B.baseCam, vw, vh, k0);
  const pose = along(DESK_PATH(a, b), q);
  const k = k0 * Math.max(1, pose.z);
  // the frame never looks past the top or the near edge of either painting
  const lowest = H + Math.min(0, DESK_JOIN.rise) - vh / (2 * k);
  const highest = Math.max(0, DESK_JOIN.rise) + vh / (2 * k);
  const cy = Math.min(lowest, Math.max(highest, pose.y));
  const tx = vw / 2 - k * pose.x;
  const ty = vh / 2 - k * cy;
  // one camera, two paintings: the desk as painted, and the bench set down at its right-hand end.
  // Near the two ends the paintings ease onto their own resting shots (exact at q = 0 and 1).
  const deskCam = { k, tx: Math.min(0, tx), ty };
  const benchCam = { k, tx: Math.max(vw - k * W, tx + k * BENCH_X), ty: ty + k * DESK_JOIN.rise };
  A.cam = dollyCamera(A.baseCam, deskCam, range(q, 0, 0.06), vw, vh, smooth);
  B.cam = dollyCamera(benchCam, B.baseCam, range(q, 0.94, 1), vw, vh, smooth);
  // the bench shows from where its painting begins; across the shared wood it blends in
  const x0 = k * BENCH_X + tx; // screen x of the bench painting's left edge
  const x1 = k * W + tx; // screen x of the desk painting's right edge
  if (x0 >= vw) return HIDDEN;
  // as the camera settles on the bench the last of the shared band slides out of frame, so the
  // seam ends on the workshop alone with nothing to snap away
  const out = (x1 + 2) * smooth(range(q, 0.8, 0.94));
  if (x1 - out <= 0) return null;
  return { mask: `linear-gradient(90deg, transparent ${(x0 - out).toFixed(1)}px, #000 ${(x1 - out).toFixed(1)}px)` };
}

// ─── 03 → 04 · through the arch behind the computer ─────────────────────────
// The painted arch is the portal: its outline is projected through the workshop camera every
// frame, so the corridor is only ever seen through the real opening while the camera walks in.
const ARCH = { cx: 1272, top: 137, bottom: 512, w: 156 };
function archPoints(c, n = 16) {
  const r = (ARCH.w / 2) * c.k;
  const cx = c.k * ARCH.cx + c.tx;
  const top = c.k * ARCH.top + c.ty;
  const bottom = c.k * ARCH.bottom + c.ty;
  const spring = top + r;
  const pts = [[cx - r, bottom]];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + (Math.PI * i) / n;
    pts.push([cx + r * Math.cos(a), spring + r * Math.sin(a)]);
  }
  pts.push([cx + r, bottom]);
  return pts;
}
function workshopToArchives(q, A, B, { vw, vh }) {
  const k0 = coverK(W, H, vw, vh);
  const kEnd = Math.max((1.5 * vw) / ARCH.w, (1.3 * vh) / (ARCH.bottom - ARCH.top));
  const through = freeCamera(kEnd, ARCH.cx, 330, vw / 2, vh / 2);
  if (A.baseCam) A.cam = dollyCamera(A.baseCam, through, range(q, 0, 0.94), vw, vh, (t) => Math.pow(t, 1.7));
  if (q <= 0 || q >= 1 || !A.cam) return null;
  const pts = archPoints(A.cam);
  const r = quadBounds(pts);
  if (B.baseCam) {
    // the corridor is far beyond the arch: it grows more slowly than the opening does, with its
    // vanishing point held in the middle of the arch
    const first = archPoints(A.baseCam);
    const h0 = quadBounds(first).height;
    const kB = (h0 / 600) * Math.pow(B.baseCam.k / (h0 / 600), easeInOut(range(q, 0.05, 0.86)));
    const held = coverRect(freeCamera(kB, 836, 520, r.x + r.width / 2, r.y + r.height * 0.56), r);
    B.cam = dollyCamera(held, B.baseCam, range(q, 0.7, 0.98), vw, vh, smooth);
  }
  const o = smooth(range(q, 0.03, 0.26));
  if (o <= 0) return HIDDEN;
  // once the opening is wider than the frame there is nothing left to cut
  const open = r.x <= 0 && r.x + r.width >= vw && pts[Math.floor(pts.length / 2)][1] <= 0 && r.y + r.height >= vh;
  return { clip: open ? null : polygon(pts), opacity: o };
}

// ─── 04 → 05 · the doors at the end of the corridor ─────────────────────────
// The far double door, measured on archive.webp: opening x 801–874, floor y 620, the arch springs
// at y 548 and tops out at y 519, the leaves meet at x 837.5. The camera walks down the aisle to
// it; the two real leaves (the painted door itself, cut in two and hung on their outer edges)
// swing inward; the evidence room is seen through the widening gap between them, cut exactly to
// the arched opening; then the camera passes through the middle and the room is the frame.
// No iris, no glow, no fade: the next room is only ever seen through the doorway.
export const DOOR = { left: 801, right: 874, seam: 837.5, top: 519, spring: 548, floor: 620 };
const LEAF_W = DOOR.seam - DOOR.left;
const DOOR_DEPTH = 600; // perspective distance of the swinging leaves (art px); matches the CSS
export const DOOR_OPEN = [0.28, 0.5]; // q range over which the leaves swing
/** Angle of the leaves (radians) at seam progress q: 0 closed, about 82° open. */
export const doorAngle = (q) => (82 * Math.PI) / 180 * easeInOut(range(q, DOOR_OPEN[0], DOOR_OPEN[1]));
/** Height of the arched opening's top edge at art x. */
export function doorArchY(x) {
  const u = clamp((x - DOOR.seam) / LEAF_W, -1, 1);
  return DOOR.spring - (DOOR.spring - DOOR.top) * Math.sqrt(1 - u * u);
}
/** The gap between the two free edges, in art px, for a leaf angle (0 when closed). */
export function doorGap(angle) {
  const f = DOOR_DEPTH / (DOOR_DEPTH + LEAF_W * Math.sin(angle)); // the free edge is further away
  const reach = LEAF_W * Math.cos(angle) * f;
  return [DOOR.left + reach, DOOR.right - reach];
}
/** The part of the arched opening seen between the leaves, as art-space points. */
export function doorOpening(angle, n = 14) {
  const [x0, x1] = doorGap(angle);
  if (x1 - x0 < 0.05) return null;
  const pts = [[x0, DOOR.floor]];
  for (let i = 0; i <= n; i++) {
    const x = lerp(x0, x1, i / n);
    pts.push([x, doorArchY(x) + 0.5]);
  }
  pts.push([x1, DOOR.floor]);
  return pts;
}
let doorHeard = 0; // which side of the opening the last frame was on (for the one creak)
function archivesToEvolution(q, A, B, { vw, vh }) {
  const leafL = A.props.doorL;
  const leafR = A.props.doorR;
  const dark = A.props.doorVoid;
  const inside = q > 0 && q < 1;
  const angle = inside ? doorAngle(q) : 0;
  // the real leaves swing on their outer edges; behind them the opening is the room's own shadow
  const deg = ((angle * 180) / Math.PI).toFixed(2);
  if (leafL) leafL.style.transform = angle ? `perspective(${DOOR_DEPTH}px) rotateY(${deg}deg)` : "";
  if (leafR) leafR.style.transform = angle ? `perspective(${DOOR_DEPTH}px) rotateY(-${deg}deg)` : "";
  for (const el of [leafL, leafR, dark, A.props.doorVoid2]) if (el) el.style.visibility = angle ? "visible" : "";
  // the walk: down the aisle to the door, then through the middle of the opening
  const close = camera(W, H, vw, vh, { x: DOOR.seam, y: 566, zoom: (0.46 * vh) / (DOOR.floor - DOOR.top) / coverK(W, H, vw, vh) });
  const through = freeCamera(Math.max(vw / 48, vh / 26), DOOR.seam, 592, vw / 2, vh / 2);
  if (A.baseCam) {
    A.cam =
      q <= 0.5
        ? dollyCamera(A.baseCam, close, range(q, 0, 0.5), vw, vh, easeInOut)
        : dollyCamera(close, through, range(q, 0.5, 0.86), vw, vh, (t) => Math.pow(t, 1.5));
  }
  if (!inside || !A.cam) {
    B.domCam = null;
    doorHeard = q >= 1 ? 1 : 0;
    return null;
  }
  // one creak as the leaves start to move, in either direction of travel
  const side = q >= DOOR_OPEN[0] + 0.02 ? 1 : 0;
  if (side !== doorHeard) {
    doorHeard = side;
    A.onCue?.("door");
  }
  // the room beyond is far when first seen and comes to full size as the camera crosses the sill
  const p = project(A.cam, DOOR.seam, 578);
  const s = lerp(0.5, 1, easeInOut(range(q, DOOR_OPEN[0], 0.9)));
  B.domCam = { k: s, tx: p.x * (1 - s), ty: p.y * (1 - s) };
  const opening = doorOpening(angle);
  if (!opening) return HIDDEN;
  // once the frame is wholly inside the gap and under the arch there is nothing left to cut
  const [x0, x1] = doorGap(angle);
  const tl = unprojectPt(A.cam, 0, 0);
  const br = unprojectPt(A.cam, vw, vh);
  if (tl.x >= x0 && br.x <= x1 && br.y <= DOOR.floor && tl.y >= Math.max(doorArchY(tl.x), doorArchY(br.x))) return null;
  return { clip: polygon(projectQuad(A.cam, opening)) };
}
const unprojectPt = (c, x, y) => ({ x: (x - c.tx) / c.k, y: (y - c.ty) / c.k });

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

// ─── 06 → 07 · through the projected film ──────────────────────────────────
// The lake is on the booth's screen (the incoming stage cut to the painted screen's quad, in the
// framing the epilogue opens with); the camera pushes in until the projection is the frame.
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
function cinemaToEpilogue(q, A, B, { vw, vh, portrait }) {
  const fill = Math.max(vw / 352, (vh / 140) * 0.72);
  const push = clampCamera(freeCamera(fill, 1236, 206, vw / 2, vh / 2), vw, vh);
  if (A.baseCam) A.cam = dollyCamera(A.baseCam, push, range(q, 0.1, 0.9), vw, vh, easeInOut);
  const proj = B.occ.projection;
  const inside = q > 0 && q < 1;
  if (proj) {
    proj.style.opacity = inside ? (1 - smooth(range(q, 0.72, 1))).toFixed(3) : "0";
    proj.style.setProperty("--lamp", smooth(range(q, 0, 0.18)).toFixed(3));
  }
  if (!inside || !A.cam) return null;
  const quad = lerpQuad(projectQuad(A.cam, SCREEN), rectPts({ x: 0, y: 0, width: vw, height: vh }), smooth(range(q, 0.7, 0.96)));
  const r = quadBounds(quad);
  if (B.world) {
    const c = camera(W, H, r.width, r.height, portrait ? LAKE_POSE_PORTRAIT : LAKE_POSE);
    B.cam = { k: c.k, tx: c.tx + r.x, ty: c.ty + r.y };
  }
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
