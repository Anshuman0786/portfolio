// The bridge shots: four paintings that exist only to join two chapters (and two existing
// paintings used the same way), with the camera maths that plays them. Pure numbers, no DOM:
// the wide film (motion/transitions.js) and the Pocket Cut (components/pocket/pocketMotion.js)
// both drive their layers from these, so the two cuts make the same moves.
//
// Everything is in the plate's own pixels. A pose is { s, tx, ty }: plate point (x, y) lands on
// the stage at (s·x + tx, s·y + ty). Every pose is a pure function of progress q (0…1) and the
// stage size, so a move runs backwards exactly as it runs forwards.
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = (t) => {
  t = clamp(t);
  return t * t * (3 - 2 * t);
};
export const span = (t, a, b) => ease((t - a) / (b - a));

// (public/media/transitions: each file is numbered by the chapter it leads out of)
export const PLATES = {
  observatory: { file: "01-observatory-doorway", W: 992, H: 1586 }, // 01 → 02: the doorway and its steps
  desk: { file: "02-shared-desk", W: 1536, H: 1024 }, // 02 → 03: one desk, notebook to keyboard
  arch: { file: "03-archive-threshold", W: 1536, H: 1024 }, // 03 → 04: past the bench, through the stone arch
  door: { file: "04-archive-doors", W: 1536, H: 1024 }, // 04 → 05: the far double door, close
  screen: { file: "06-cinema-screen", W: 1536, H: 1024 }, // 06 → 07: the cinema screen, close
};

/** Cover the stage with a W×H plate, centred on (cx, cy) at `zoom` × cover: never an empty edge. */
export function coverPose(W, H, vw, vh, cx, cy, zoom = 1) {
  const s = Math.max(vw / W, vh / H) * Math.max(1, zoom);
  return { s, tx: clamp(vw / 2 - cx * s, vw - W * s, 0), ty: clamp(vh / 2 - cy * s, vh - H * s, 0) };
}
export const poseMatrix = (p) => `matrix(${p.s.toFixed(5)},0,0,${p.s.toFixed(5)},${p.tx.toFixed(2)},${p.ty.toFixed(2)})`;
export const toStage = (p, x, y) => [p.s * x + p.tx, p.s * y + p.ty];
export const boundsOf = (pts) => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
};

// ─── what was measured on the plates ────────────────────────────────────────
// the far door (archive-door-close): the two leaves' outline, the seam they meet on, and the
// rectangle inside it that is clear of the arch's curve (the camera is through once this
// rectangle is larger than the stage)
export const DOOR = { left: 433, right: 1100, top: 126, spring: 388, bottom: 897, seam: 768 };
export const DOOR_PATH = [[433, 897], [433, 389], [439, 344], [457, 295], [484, 251], [522, 213], [570, 179], [622, 154], [677, 136], [723, 128], [768, 126], [814, 128], [860, 138], [916, 158], [964, 181], [1007, 217], [1045, 254], [1072, 300], [1094, 350], [1100, 389], [1100, 897]];
export const DOOR_INNER = { left: 455, top: 405, right: 1080, bottom: 880 };
// the cinema screen's matte (projection-close)
export const SCREEN = { left: 306, top: 226, right: 1230, bottom: 701 };
// the stone arch (archive-threshold): where the aisle vanishes, and the far door there
export const THRESHOLD = { vx: 882, vy: 548 };

/** Cut a polygon along a vertical line and keep one side (a door leaf keeps its arched top). */
export function splitHalf(poly, x, left) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ia = left ? a[0] <= x : a[0] >= x;
    const ib = left ? b[0] <= x : b[0] >= x;
    if (ia) out.push(a);
    if (ia !== ib) {
      const t = (x - a[0]) / (b[0] - a[0]);
      out.push([x, mix(a[1], b[1], t)]);
    }
  }
  return out;
}
export const DOOR_LEAVES = [splitHalf(DOOR_PATH, DOOR.seam, true), splitHalf(DOOR_PATH, DOOR.seam, false)];
/** How far the leaves have swung at progress q, in degrees: 0 shut, just under 90 open. */
export const doorSwing = (q) => 89 * span(q, 0.22, 0.6);
// the leaves swing away from the lens on their outer edges (CSS perspective(LEAF_DEPTH) rotateY)
export const LEAF_DEPTH = 1500;
/** Where the two free edges are (plate x) when the leaves have swung `deg`: the gap between them. */
export function doorGap(deg) {
  const a = (deg * Math.PI) / 180;
  const edge = (w) => (w * Math.cos(a) * LEAF_DEPTH) / (LEAF_DEPTH + w * Math.sin(a));
  return [DOOR.left + edge(DOOR.seam - DOOR.left), DOOR.right - edge(DOOR.right - DOOR.seam)];
}
/** The part of the arched doorway seen between the leaves (plate px), or null while they are shut. */
export function doorOpening(deg) {
  const [x0, x1] = doorGap(deg);
  if (x1 - x0 < 0.5) return null;
  return splitHalf(splitHalf(DOOR_PATH, x0, false), x1, true);
}

/**
 * A push through an opening: from a cover view centred on `from` to one centred on `to`, zooming
 * geometrically until `rect` (the clear part of the opening) is 12 % larger than the stage.
 */
export function throughPose(W, H, vw, vh, rect, to, q, from) {
  const base = Math.max(vw / W, vh / H);
  const end = Math.max(1.12, (1.12 * Math.max(vw / (rect.right - rect.left), vh / (rect.bottom - rect.top))) / base);
  return coverPose(W, H, vw, vh, mix(from[0], to[0], q), mix(from[1], to[1], q), Math.exp(Math.log(end) * q));
}

/** The four new shots, exactly as the motion reference plays them. */
export function cameraFor(shot, q, vw, vh) {
  q = clamp(q);
  const p = ease(q);
  const portrait = vw / vh < 0.94;
  const { W, H } = PLATES[shot];
  if (shot === "desk") {
    // an upright stage travels further sideways: the desk and what stands on it pass the lens
    return coverPose(W, H, vw, vh, mix(portrait ? 285 : 465, portrait ? 1280 : 1080, p), mix(610, 510, p), portrait ? 1.22 : 1.65);
  }
  if (shot === "arch") return coverPose(W, H, vw, vh, mix(portrait ? 585 : 700, 883, p), mix(560, 512, p), mix(1, portrait ? 1.86 : 1.85, p));
  if (shot === "door") return throughPose(W, H, vw, vh, DOOR_INNER, [768, 642], span(q, 0.04, 0.98), [768, 520]);
  if (shot === "screen") return throughPose(W, H, vw, vh, SCREEN, [768, 463], span(q, 0.04, 0.98), [768, 510]);
  throw new Error(`unknown bridge shot ${shot}`);
}

/**
 * The picture seen through an opening. `box` is the opening's bounds in plate px and `cam` the
 * plate's pose; the result is the pose of a stage-sized picture (its own top-left at 0, 0) that
 *   · is no larger than life (scale ≤ 1),
 *   · always covers the part of the opening that is on the stage, and
 *   · is exactly the stage (scale 1, no offset) once the opening has swallowed the stage.
 * `focus` is the point of the picture (0…1) that sits behind the middle of the opening.
 */
export function heldTo(cam, box, vw, vh, focus = [0.5, 0.5]) {
  const l = Math.max(0, cam.s * box.left + cam.tx);
  const t = Math.max(0, cam.s * box.top + cam.ty);
  const r = Math.min(vw, cam.s * box.right + cam.tx);
  const b = Math.min(vh, cam.s * box.bottom + cam.ty);
  const w = Math.max(0, r - l);
  const h = Math.max(0, b - t);
  // as small as the whole opening would have it, but never too small for the part on stage
  const whole = Math.max((cam.s * (box.right - box.left)) / vw, (cam.s * (box.bottom - box.top)) / vh);
  const s = clamp(Math.max(whole, w / vw, h / vh), 0.02, 1);
  const cx = cam.s * (box.left + box.right) * 0.5 + cam.tx;
  const cy = cam.s * (box.top + box.bottom) * 0.5 + cam.ty;
  return {
    s,
    tx: clamp(cx - s * vw * focus[0], r - s * vw, l),
    ty: clamp(cy - s * vh * focus[1], b - s * vh, t),
  };
}

/** True once the rectangle, seen through `cam`, covers the whole stage. */
export const swallows = (cam, rect, vw, vh) =>
  cam.s * rect.left + cam.tx <= 0.5 && cam.s * rect.top + cam.ty <= 0.5 && cam.s * rect.right + cam.tx >= vw - 0.5 && cam.s * rect.bottom + cam.ty >= vh - 0.5;

/** A cover pose of a W×H picture that puts its point (px, py) as near stage point (sx, sy) as cover allows. */
export function pinPose(W, H, vw, vh, px, py, sx, sy, zoom = 1) {
  const s = Math.max(vw / W, vh / H) * Math.max(1, zoom);
  return { s, tx: clamp(sx - px * s, vw - W * s, 0), ty: clamp(sy - py * s, vh - H * s, 0) };
}

/** Geometric zoom, straight-line travel of the stage centre: a dolly between two poses. */
export function dolly(a, b, t, vw, vh) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const s = a.s * Math.pow(b.s / a.s, t);
  const ax = (vw / 2 - a.tx) / a.s;
  const ay = (vh / 2 - a.ty) / a.s;
  const bx = (vw / 2 - b.tx) / b.s;
  const by = (vh / 2 - b.ty) / b.s;
  return { s, tx: vw / 2 - s * mix(ax, bx, t), ty: vh / 2 - s * mix(ay, by, t) };
}

/** CSS polygon() points for plate-pixel points, as percentages of a box showing [x, y, w, h] of the plate. */
export const percentPoints = (pts, box) => pts.map(([x, y]) => `${(((x - box[0]) / box[2]) * 100).toFixed(2)}% ${(((y - box[1]) / box[3]) * 100).toFixed(2)}%`).join(", ");
