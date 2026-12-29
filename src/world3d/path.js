// The camera's one journey from the desert outcrop to the notebook, as a pure function of P (0…1).
// No DOM and no three.js: a frame is the same going backwards, after a pause, or on returning to
// the tab, because it is computed from P and the stage's shape alone.
//
// Axes are glTF's (the exporter converts): +Y up, the observatory door faces +Z, metres.
// Positions of the first three stations are the Blender cameras' own (scatter.json → cameras).
//
//   A  0.00–0.26  establishing: the outcrop, the plain, the observatory far off. A slow creep.
//   B  0.26–0.60  the journey: up over the foreground rocks and across the basin
//   C  0.60–0.72  approach: the whole building, its steps and shut door
//   D  0.72–0.78  up the steps; the camera comes to rest before the door
//   E  0.78–0.90  the leaf swings in on its hinge; through the doorway
//   F  0.90–1.00  the study: to the desk, down to the notebook (world3d/study.js sets these keys)
export const BEATS = { journey: 0.26, approach: 0.6, steps: 0.72, rest: 0.775, open: [0.78, 0.862], through: 0.9 };
// the leaf swings right round until it lies against the inside of the wall, clear of the doorway
export const SWING_MAX = (158 * Math.PI) / 180;

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (x) => x * x * (3 - 2 * x);
const tanHalf = (lens, sensor = 36) => sensor / 2 / lens; // horizontal half-angle tangent of a 36 mm frame

/** Ground height (m) at glTF (x, z) from the exported grid; the grid is in Blender x, y = x, −z. */
export function groundAt(g, x, z) {
  const fx = clamp((x - g.x0) / g.step, 0, g.nx - 1.001);
  const fy = clamp((-z - g.y0) / g.step, 0, g.ny - 1.001);
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const u = fx - i;
  const v = fy - j;
  const h = (a, b) => g.cm[b * g.nx + a] / 100;
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}

/**
 * The stations. Each: p, pos, target (what the lens is pointed at), tan (horizontal half-angle
 * tangent on a 16:9 frame), and optionally rest (the camera is still here) or cx/cy/th (an
 * off-axis frame: see frameAt). `study` supplies the last stations, inside the room.
 */
export function stations(meta, study = [], portrait = false) {
  const c1 = meta.cameras.CAM_01_Establishing.pos;
  const c2 = meta.cameras.CAM_02_Approach.pos;
  const c3 = meta.cameras.CAM_03_Gate.pos;
  const sill = meta.sill;
  const g = (x, z, up) => [x, groundAt(meta.ground, x, z) + up, z];
  // the establishing camera looks NNE with the observatory right of centre, as in the painting
  const az = (73.6 * Math.PI) / 180;
  const dir = [Math.cos(az), 0.026, -Math.sin(az)];
  const far = (d, lift = 0) => [c1[0] + dir[0] * d, c1[1] + dir[1] * d + lift, c1[2] + dir[2] * d];
  const dome = [0, meta.plateau + 4.6, 0];
  const up = meta.plateau;
  // upright screens see a narrow slice: point straight at the building and stand further back
  const view0 = portrait ? [-6, meta.plateau + 1.5, 0] : far(260);
  const w = portrait ? 1.0 : 1; // lens scale (the frame's own aspect widens it; see frameAt)
  const keys = [
    { p: 0, pos: c1, target: view0, tan: tanHalf(96) * w, rest: true },
    { p: BEATS.journey, pos: far(2.6, 0.25), target: view0, tan: tanHalf(92) * w },
    // across the basin the lens stays above the plateau's rim, so the building is never lost
    { p: 0.38, pos: [-72, up + 4.5, 200], target: [-8, up + 2, 0], tan: tanHalf(60) },
    { p: 0.48, pos: [-40, up + 7, 124], target: dome, tan: tanHalf(46) },
    { p: 0.55, pos: [-13, up + 5.2, 66], target: dome, tan: tanHalf(38) },
    // the last stretch comes up the trodden path from due south, which the scatter keeps clear
    { p: 0.605, pos: [-0.6, up + 2.6, 32], target: [0, up + 4.4, 0], tan: tanHalf(32) },
    { p: 0.655, pos: c2, target: [0, meta.plateau + 4.3, 0], tan: tanHalf(30) },
    { p: 0.715, pos: c3, target: [0, meta.plateau + 2.3, 3.9], tan: tanHalf(36) },
    { p: BEATS.rest, pos: [0, sill + 1.46, 7.0], target: [0, sill + 1.55, 3.45], tan: tanHalf(25), rest: true },
    { p: 0.81, pos: [0, sill + 1.46, 6.8], target: [0, sill + 1.45, 3.45], tan: tanHalf(26) },
    ...study,
  ];
  // between stations the curve may dip: outdoors the lens never goes nearer the ground than this
  keys.floor = (x, z) => (z > 7.2 ? groundAt(meta.ground, x, z) + 1.25 : -Infinity);
  return keys;
}

const lerp = (a, b, t) => a + (b - a) * t;
function hermite(k, i, u, get) {
  // cubic Hermite between station i and i+1; tangents by finite differences over p, zero at a rest
  const a = k[i];
  const b = k[i + 1];
  const dp = b.p - a.p;
  const tan = (j) => {
    const s = k[j];
    if (s.rest) return null;
    const l = k[Math.max(j - 1, 0)];
    const r = k[Math.min(j + 1, k.length - 1)];
    return { l, r, d: r.p - l.p };
  };
  const ta = tan(i);
  const tb = tan(i + 1);
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return (n) => {
    const va = get(a, n);
    const vb = get(b, n);
    const ma = ta ? ((get(ta.r, n) - get(ta.l, n)) / ta.d) * dp : 0;
    const mb = tb ? ((get(tb.r, n) - get(tb.l, n)) / tb.d) * dp : 0;
    return h00 * va + h10 * ma + h01 * vb + h11 * mb;
  };
}

/**
 * The camera at P: { pos, target, th, cx, cy }.
 *   th      tangent of the vertical half-angle of the frame
 *   cx, cy  the frame's centre on the plane one unit in front of the lens (0, 0 = on the axis).
 *           Only the last station is off-axis: it is the crop of the notebook painting that the
 *           next chapter's own camera shows, so the two pictures are the same picture.
 * `aspect` is the stage's width / height. Stations give a horizontal angle for a 16:9 frame;
 * narrower stages keep the vertical angle that frame would have had, and upright ones open up.
 */
export function frameAt(keys, P, aspect) {
  P = clamp(P);
  let i = 0;
  while (i < keys.length - 2 && P > keys[i + 1].p) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const u = clamp((P - a.p) / (b.p - a.p));
  const th = (s) => s.th ?? (s.tan / (16 / 9)) * (aspect < 1 ? Math.min(1.9, 1.05 / aspect) : Math.max(1, 16 / 9 / aspect));
  const f = hermite(keys, i, u, (s, n) => (n < 3 ? s.pos[n] : n < 6 ? s.target[n - 3] : n === 6 ? th(s) : n === 7 ? (s.cx ?? 0) : (s.cy ?? 0)));
  const out = { pos: [f(0), f(1), f(2)], target: [f(3), f(4), f(5)], th: f(6), cx: f(7), cy: f(8), seg: i, u };
  // a lens never overshoots into a wider or narrower one than its two stations
  out.th = clamp(out.th, Math.min(th(a), th(b)), Math.max(th(a), th(b)));
  if (keys.floor) out.pos[1] = Math.max(out.pos[1], keys.floor(out.pos[0], out.pos[2]));
  return out;
}

/** How far the door leaf has swung (radians, inward) at P. */
export const gateAngle = (P) => SWING_MAX * smooth(clamp((P - BEATS.open[0]) / (BEATS.open[1] - BEATS.open[0])));

/** 0 while the hero's words are anchored, 1 once the journey has taken them. */
export const heroGone = (P) => clamp((P - BEATS.journey) / 0.03);

export { clamp, smooth, lerp, tanHalf };
