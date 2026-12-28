// The six seams of the reel. Each is a pure function of q (0..1 across the overlap): it moves the
// outgoing and incoming cameras and returns how the incoming stage is shown.
//
// There are no invented occluders here: no stone piers, paper slabs, door jambs or film strips
// are laid over the paintings. Every seam uses something the two shots really share:
//
//   01 → 02  the desert sun becomes the desk lamp (a match dissolve on a light source)
//   02 → 03  into the notebook's paper, out of the bench sketchbook's paper (push in / pull out)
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

// ─── 02 → 03 · through the paper ────────────────────────────────────────────
// The camera pushes into the notebook's open page until paper is all there is; it pulls back out
// of the sketchbook lying on the workshop bench and rises to the computer.
const PAGE = { x: 1052, y: 668 };
const SKETCH = { x: 296, y: 830 };
function originsToWorkshop(q, A, B, { vw, vh }) {
  const Z = 6.2;
  if (A.baseCam) A.cam = dollyCamera(A.baseCam, camera(W, H, vw, vh, { ...PAGE, zoom: Z }), range(q, 0, 0.58), vw, vh, easeIn);
  if (q <= 0 || q >= 1) return null;
  if (B.baseCam) B.cam = dollyCamera(camera(W, H, vw, vh, { ...SKETCH, zoom: Z }), B.baseCam, range(q, 0.42, 1), vw, vh, easeOut);
  const o = smooth(range(q, 0.42, 0.58));
  if (o <= 0) return HIDDEN;
  return o >= 1 ? null : { opacity: o };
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
// The camera travels down the aisle; the far doors open on a lamp-lit room and its light grows
// to meet the lens. The evidence wall comes forward at the same pace the corridor was passing.
const DOOR = { x: 839, y: 572, w: 80, h: 100 };
function archivesToEvolution(q, A, B, { vw, vh }) {
  const far = camera(W, H, vw, vh, { x: DOOR.x, y: 556, zoom: 2.7 });
  if (A.baseCam) A.cam = dollyCamera(A.baseCam, far, range(q, 0, 0.86), vw, vh, easeInOut);
  if (q <= 0 || q >= 1 || !A.cam) {
    B.domCam = null;
    return null;
  }
  const p = project(A.cam, DOOR.x, DOOR.y);
  const s = lerp(0.5, 1, easeInOut(range(q, 0.12, 0.96)));
  B.domCam = { k: s, tx: p.x * (1 - s), ty: p.y * (1 - s) };
  const u = range(q, 0.12, 0.9);
  if (u <= 0) return HIDDEN;
  if (u >= 1) return null;
  // the opening keeps the doors' proportions while it is small, and a firm edge: it is a doorway
  // with a lit room behind it, not a fade
  const D = Math.hypot(vw, vh);
  const g = Math.pow(u, 2.1);
  const rx = lerp((DOOR.w / 2) * A.cam.k * 1.2, D * 2.6, g);
  const ry = lerp((DOOR.h / 2) * A.cam.k * 1.2, D * 2.6, g);
  return { mask: iris(p.x, p.y, rx, ry, lerp(0.3, 0.6, smooth(range(u, 0.1, 0.8)))), opacity: smooth(range(u, 0, 0.14)) };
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
