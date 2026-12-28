// Pocket Cut: where things are on the paintings, and the camera maths that follows from it.
// Pure numbers (no DOM, no React): the scenes lay themselves out from these, the motion
// controller (pocketMotion.js) animates from them, and tests/unit/pocket-motion.test.mjs proves
// that no camera position ever shows the edge of a painting.

export const ART = {
  wanderer: { name: "wanderer", W: 992, H: 1586 },
  door: { name: "observatory-door", W: 992, H: 1586 },
  origins: { name: "origins", W: 1080, H: 1440 },
  workshop: { name: "workshop", W: 941, H: 1672 },
  archives: { name: "archives", W: 992, H: 1586 },
  evolution: { name: "evolution", W: 992, H: 1586 },
  cinema: { name: "cinema", W: 941, H: 1672 },
  epilogue: { name: "epilogue", W: 992, H: 1586 },
};

// ─── close shots cut from a painting ────────────────────────────────────────
// A frame that looks at part of a painting, enlarged: the painting is placed so that art point
// (cx, cy) sits at (fx, fy) of the frame, `zoom` times its fitted width. `at(x, y, w, h)` gives
// the CSS box (in % of the frame) of any art-pixel rectangle under that same view, so moving
// parts cut from the painting (a door leaf, a box lid) land exactly on their painted selves.
export function closeShot({ W, H, zoom, cx, cy, fx = 50, fy = 50, ratio }) {
  // ratio = frame height / frame width
  const sx = (zoom * 100) / W; // % of frame width per art px
  const sy = sx / ratio; // % of frame height per art px
  const at = (x, y, w, h) => ({ left: `${fx + (x - cx) * sx}%`, top: `${fy + (y - cy) * sy}%`, width: `${w * sx}%`, height: `${h * sy}%` });
  // a piece of the painting itself for a box at art rect (x, y, w, h): the box, and the style of
  // the (lazily loaded) painting inside it, placed so the box shows exactly that rect
  const piece = (x, y, w, h) => ({
    box: at(x, y, w, h),
    img: { left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%`, width: `${(W / w) * 100}%`, height: `${(H / h) * 100}%` },
  });
  return { at, piece, whole: at(0, 0, W, H) };
}

// The chapters' establishing shots: the painting fills the frame's width and is cropped to the
// frame's ratio (height / width), `pos` of the surplus above the frame. Everything drawn over a
// painting (rain on the window, a lamp's glow, the words on the notebook) is placed with at().
export const SHOTS = {
  origins: { art: ART.origins, ratio: 5 / 4, pos: 0.6 },
  archives: { art: ART.archives, ratio: 4 / 3, pos: 0.53 },
  evolution: { art: ART.evolution, ratio: 4 / 3, pos: 0.46 },
  cinema: { art: ART.cinema, ratio: 1672 / 941, pos: 0 },
  epilogue: { art: ART.epilogue, ratio: 4 / 3, pos: 0.58 },
};

export function coverShot({ art, ratio, pos }) {
  const top = (art.H / art.W - ratio) * pos; // in frame widths
  return closeShot({ W: art.W, H: art.H, zoom: 1, cx: 0, cy: 0, fx: 0, fy: (-top / ratio) * 100, ratio });
}

// a clip-path polygon from art-pixel points, relative to an element that shows art rect `box`
// ([x, y, w, h]; the whole painting by default)
export function clipOf(points, { W, H }, box = [0, 0, W, H]) {
  return points.map(([x, y]) => `${(((x - box[0]) / box[2]) * 100).toFixed(2)}% ${(((y - box[1]) / box[3]) * 100).toFixed(2)}%`).join(", ");
}
// the same painting with that polygon cut out of it (the opening one looks through)
export const holeOf = (points, art) => `polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, ${clipOf(points, art)}, ${clipOf([points[0]], art)})`;

const arch = (left, right, top, spring, floor, n = 10) => {
  const cx = (left + right) / 2;
  const rx = (right - left) / 2;
  const pts = [[left, floor]];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI - (Math.PI * i) / n;
    pts.push([cx + rx * Math.cos(a), spring - (spring - top) * Math.sin(a)]);
  }
  pts.push([right, floor]);
  return pts;
};

// ─── the six ways through ────────────────────────────────────────────────────
// Four of the six transitions are a walk through an opening painted in the scene being left: the
// observatory's doorway, the archive's far door, a photograph pinned to the evidence board, the
// cinema's screen. Each plays inside the next chapter's own frame, as that frame rises up the
// screen: the old scene (`art`) lies over the new one with the opening cut out of it, and the
// camera pushes into the opening until it is larger than the frame. The new chapter's picture is
// held to the opening the whole way (see portalAt), so by the end it simply is the frame.
//   view   art px at the frame's top-left corner when the move starts, at `zoom`
//   hole   the opening, art px
//   focus  the point of the new frame (%) that the opening closes in on
//   settle how far the camera has pushed in (× zoom) when the opening reaches `focus`
export const DOOR = { left: 585.5, right: 660.5, seam: 623, top: 725, spring: 761, floor: 849.5 };

const PORTAL_SPECS = {
  // 01 → 02: up the steps of the observatory, past the open door, into the room with the desk
  origins: {
    art: ART.door,
    ratio: SHOTS.origins.ratio,
    zoom: 1,
    view: [0, 150],
    hole: [[648, 1150], [648, 292], [672, 262], [705, 243], [745, 234], [790, 236], [828, 256], [858, 292], [878, 345], [886, 420], [886, 1150]],
    focus: [50, 50],
    settle: 3.5,
    window: [0.22, 0.98],
  },
  // 04 → 05: down the aisle to the far double door, which opens on the evidence room
  evolution: {
    art: ART.archives,
    ratio: SHOTS.evolution.ratio,
    zoom: 1,
    view: [0, 190],
    hole: arch(DOOR.left, DOOR.right, DOOR.top, DOOR.spring, DOOR.floor),
    focus: [50, 46],
    settle: 5,
    window: [0.2, 0.98],
  },
  // 05 → 06: a photograph pinned to the board is the projection room
  cinema: {
    art: ART.evolution,
    ratio: SHOTS.cinema.ratio,
    zoom: 1.15,
    view: [129, 0],
    hole: [[774, 297], [884, 318], [872, 428], [758, 412]],
    focus: [50.5, 40],
    settle: 5,
    window: [0.2, 0.97],
  },
  // 06 → 07: the lake is on the cinema's screen, then it is the frame
  epilogue: {
    art: ART.cinema,
    ratio: SHOTS.epilogue.ratio,
    zoom: 1,
    view: [0, 60],
    hole: [[218, 413], [732, 413], [732, 703], [218, 703]],
    focus: [50, 50],
    settle: 1.7,
    window: [0.2, 0.97],
  },
};

const inside = (pts, x, y) => {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
const FRAME_EDGE = [[0, 0], [50, 0], [100, 0], [100, 50], [100, 100], [50, 100], [0, 100], [0, 50]];

function portal(spec) {
  const { art, ratio, zoom, view, hole, focus, settle } = spec;
  const xs = hole.map((p) => p[0]);
  const ys = hole.map((p) => p[1]);
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  const cx = box[0] + box[2] / 2;
  const cy = box[1] + box[3] / 2;
  const sx = (zoom * 100) / art.W;
  const sy = sx / ratio;
  const start = [(cx - view[0]) * sx, (cy - view[1]) * sy]; // the opening's centre in the frame (%), as the move starts
  // camera scale (× zoom) at which the new picture, held to the opening, reaches its real size
  const fit = 1 / (zoom * Math.max(box[2] / art.W, box[3] / (art.W * ratio)));
  // …and at which the opening, centred on `focus`, has swallowed the whole frame
  let end = 1;
  const swallowed = (z) => FRAME_EDGE.every(([px, py]) => inside(hole, cx + (px - focus[0]) / (sx * z), cy + (py - focus[1]) / (sy * z)));
  while (!swallowed(end) && end < 400) end *= 1.02;
  end *= 1.06;
  return { ...spec, box, cx, cy, start, fit, end, shot: closeShot({ W: art.W, H: art.H, zoom, cx, cy, fx: start[0], fy: start[1], ratio }) };
}

export const PORTALS = Object.fromEntries(Object.entries(PORTAL_SPECS).map(([id, spec]) => [id, portal(spec)]));

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (t) => t * t * (3 - 2 * t);

// Where a portal's camera is at progress p (0: the old scene as it was; 1: through).
//   z  scale of the old scene's layer, about the opening
//   u  how far the opening has travelled from where it started to `focus`
//   d  scale of the new picture, about `focus`
export function portalAt(P, p) {
  const z = Math.pow(P.end, clamp01(p));
  const u = clamp01(Math.log(z) / Math.log(P.settle));
  return { z, u, d: Math.min(1, z / P.fit) };
}

// The old scene's layer in the frame (%), at progress p: [left, top, right, bottom]. Used by the
// unit test to prove the layer always covers the frame (or the opening already has).
export function portalBox(P, p) {
  const { z, u } = portalAt(P, p);
  const sx = (P.zoom * 100 * z) / P.art.W;
  const sy = sx / P.ratio;
  const hx = P.start[0] + (P.focus[0] - P.start[0]) * u;
  const hy = P.start[1] + (P.focus[1] - P.start[1]) * u;
  return [hx - P.cx * sx, hy - P.cy * sy, hx + (P.art.W - P.cx) * sx, hy + (P.art.H - P.cy) * sy];
}
