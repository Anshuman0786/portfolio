// Camera math for the painted plates. Pure functions, no DOM: shared by the scroll reel, object
// focus, pointer→world mapping, portals and the dev overlay, and unit-tested in tests/unit.
//
// Every plate lives in its native art space (W×H = 1672×941). A camera is { k, tx, ty }: a world
// point (x, y) lands on screen at (k·x + tx, k·y + ty). It is applied to the world wrapper as
// CSS matrix(k,0,0,k,tx,ty) with transform-origin 0 0, so the painting, live surfaces and hit
// targets inside it can never drift apart.

export const ART_W = 1672;
export const ART_H = 941;

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};
export const smoother = (t) => {
  t = clamp(t, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
/** Map v from [a, b] to 0..1, clamped. */
export const range = (v, a, b) => (b === a ? (v >= b ? 1 : 0) : clamp((v - a) / (b - a), 0, 1));

export const coverK = (W, H, vw, vh) => Math.max(vw / W, vh / H);

/**
 * Cover camera centred on (x, y) at `zoom` × cover scale. Translation is clamped so the art always
 * fills the viewport (the target may then sit off-centre, never outside-image pixels).
 */
export function camera(W, H, vw, vh, { x = W / 2, y = H / 2, zoom = 1, sx = vw / 2, sy = vh / 2 } = {}) {
  const k = coverK(W, H, vw, vh) * Math.max(1, zoom);
  return { k, tx: clamp(sx - k * x, vw - k * W, 0), ty: clamp(sy - k * y, vh - k * H, 0) };
}

/** Unclamped camera: world point (x, y) at screen (sx, sy) with scale k. Only for portal-clipped views. */
export const freeCamera = (k, x, y, sx, sy) => ({ k, tx: sx - k * x, ty: sy - k * y });

/**
 * Fit a whole source rect { x, y, width, height } into the viewport minus padding (and an optional
 * reserved top band for the header). Stops at maxZoom × cover so the painting never turns to mush.
 */
export function focusCamera(W, H, vw, vh, r, { padding = 32, top = 0, maxZoom = 2.5 } = {}) {
  const base = coverK(W, H, vw, vh);
  const availW = Math.max(1, vw - 2 * padding);
  const availH = Math.max(1, vh - top - 2 * padding);
  const kFit = Math.min(availW / r.width, availH / r.height);
  const zoom = clamp(kFit / base, 1, maxZoom);
  return camera(W, H, vw, vh, { x: r.x + r.width / 2, y: r.y + r.height / 2, zoom, sy: top + (vh - top) / 2 });
}

export const project = (c, x, y) => ({ x: c.k * x + c.tx, y: c.k * y + c.ty });
export const unproject = (c, x, y) => ({ x: (x - c.tx) / c.k, y: (y - c.ty) / c.k });
export const projectRect = (c, r) => ({ x: c.k * r.x + c.tx, y: c.k * r.y + c.ty, width: c.k * r.width, height: c.k * r.height });

export const mixCamera = (a, b, p, ease = smooth) => {
  const t = ease(p);
  return { k: lerp(a.k, b.k, t), tx: lerp(a.tx, b.tx, t), ty: lerp(a.ty, b.ty, t) };
};

/**
 * Interpolate in "look-at" space rather than raw matrix space: the screen-centre target moves
 * linearly while scale changes geometrically, which reads as a physical dolly instead of a
 * swoop. Endpoints are exact.
 */
export function dollyCamera(a, b, p, vw, vh, ease = smooth) {
  const t = ease(p);
  if (t <= 0) return a;
  if (t >= 1) return b;
  const ca = unproject(a, vw / 2, vh / 2);
  const cb = unproject(b, vw / 2, vh / 2);
  const k = a.k * Math.pow(b.k / a.k, t);
  const cx = lerp(ca.x, cb.x, t);
  const cy = lerp(ca.y, cb.y, t);
  return { k, tx: vw / 2 - k * cx, ty: vh / 2 - k * cy };
}

export const cssMatrix = (c) => `matrix(${c.k.toFixed(5)},0,0,${c.k.toFixed(5)},${c.tx.toFixed(2)},${c.ty.toFixed(2)})`;

/** Camera for a keyframed shot list [{ t, x, y, zoom }] at scene time t (smoothstep between keys). */
export function shotPose(shots, t) {
  if (!shots.length) return { x: ART_W / 2, y: ART_H / 2, zoom: 1 };
  if (t <= shots[0].t) return shots[0];
  for (let i = 1; i < shots.length; i++) {
    const a = shots[i - 1];
    const b = shots[i];
    if (t <= b.t) {
      const u = smooth((t - a.t) / (b.t - a.t || 1));
      return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), zoom: lerp(a.zoom ?? 1, b.zoom ?? 1, u) };
    }
  }
  return shots[shots.length - 1];
}

// ─── quads and projective maps ─────────────────────────────────────────────
// A quad is four corners [[x,y] × 4] in order: top-left, top-right, bottom-right, bottom-left.

export const rectQuad = (r) => [
  [r.x, r.y],
  [r.x + r.width, r.y],
  [r.x + r.width, r.y + r.height],
  [r.x, r.y + r.height],
];
export const projectQuad = (c, q) => q.map(([x, y]) => [c.k * x + c.tx, c.k * y + c.ty]);
export const lerpQuad = (a, b, t) => a.map((p, i) => [lerp(p[0], b[i][0], t), lerp(p[1], b[i][1], t)]);
export const quadBounds = (q) => {
  const xs = q.map((p) => p[0]);
  const ys = q.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
};
export const polygon = (pts) => `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(",")})`;

function solve8(A, b) {
  // Gaussian elimination with partial pivoting on an 8×8 system.
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c];
    if (Math.abs(d) < 1e-12) return null;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / d;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/** 3×3 homography (row-major, h[8] = 1) mapping quad `src` onto quad `dst`. */
export function homography(src, dst) {
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solve8(A, b);
  return h ? [...h, 1] : [1, 0, 0, 0, 1, 0, 0, 0, 1];
}

export function applyH(h, x, y) {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
}

export function invertH(h) {
  const [a, b, c, d, e, f, g, i, j] = h;
  const A = e * j - f * i;
  const B = -(d * j - f * g);
  const C = d * i - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const m = [A, -(b * j - c * i), b * f - c * e, B, a * j - c * g, -(a * f - c * d), C, -(a * i - b * g), a * e - b * d];
  return m.map((v) => v / m[8]);
}

/** CSS matrix3d for an element of size w×h (origin 0 0) so its corners land on `quad`. */
export function quadMatrix3d(w, h, quad) {
  const H = homography(rectQuad({ x: 0, y: 0, width: w, height: h }), quad);
  // column-major 4×4 embedding of the 2-D projective map
  const m = [H[0], H[3], 0, H[6], H[1], H[4], 0, H[7], 0, 0, 1, 0, H[2], H[5], 0, H[8]];
  return `matrix3d(${m.map((v) => +v.toFixed(8)).join(",")})`;
}

/**
 * Screen point → local coordinates of an element mapped onto `quad` (world space) by quadMatrix3d,
 * seen through camera c. Used for drawing on the tilted journal page: never offsetX/Y.
 */
export function screenToQuadLocal(c, quad, w, h, sx, sy) {
  const p = unproject(c, sx, sy);
  const inv = invertH(homography(rectQuad({ x: 0, y: 0, width: w, height: h }), quad));
  return applyH(inv, p.x, p.y);
}

// ─── easing and portal helpers for the seams ──────────────────────────────
export const easeIn = (t) => t * t;
export const easeOut = (t) => 1 - (1 - t) * (1 - t);
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Keep a camera inside the plate (no outside-image pixels), scaling up to cover if it must. */
export function clampCamera(c, vw, vh, W = ART_W, H = ART_H) {
  const k = Math.max(c.k, coverK(W, H, vw, vh));
  // keep the same world point under the viewport centre when the scale had to change
  const cx = (vw / 2 - c.tx) / c.k;
  const cy = (vh / 2 - c.ty) / c.k;
  return { k, tx: clamp(vw / 2 - k * cx, vw - k * W, 0), ty: clamp(vh / 2 - k * cy, vh - k * H, 0) };
}

/** Make sure the plate seen through camera c covers the screen rect r (a portal's bounds). */
export function coverRect(c, r, W = ART_W, H = ART_H) {
  let { k, tx, ty } = c;
  const need = Math.max(r.width / W, r.height / H);
  if (k < need) {
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    const wx = (cx - tx) / k;
    const wy = (cy - ty) / k;
    k = need;
    tx = cx - k * wx;
    ty = cy - k * wy;
  }
  return { k, tx: clamp(tx, r.x + r.width - k * W, r.x), ty: clamp(ty, r.y + r.height - k * H, r.y) };
}

/** A soft elliptical iris (CSS mask) centred on a screen point: opaque core, feathered rim. */
export const iris = (x, y, rx, ry, soft = 0.6) =>
  `radial-gradient(ellipse ${rx.toFixed(1)}px ${ry.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px, #000 ${((1 - soft) * 100).toFixed(1)}%, transparent 100%)`;
