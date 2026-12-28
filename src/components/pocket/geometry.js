// Pocket Cut: where things are on the paintings, and the camera maths that follows from it.
// Pure numbers (no DOM, no React): the scenes lay themselves out from these, the motion
// controller (pocketMotion.js) animates from them, and tests/unit/pocket-motion.test.mjs proves
// that no camera position ever shows the edge of a painting.

export const ART = {
  wanderer: { name: "wanderer", W: 992, H: 1586 },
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

// The chapters' establishing shots. Each painting covers its frame whatever the frame's shape
// (a 4:5 picture in the still page, the whole screen while the camera is running); `focus` is
// the share of the surplus cropped off the left and the top. Everything drawn over a painting
// (rain on the window, a lamp's glow, the words on the notebook) is placed in the painting's own
// pixels with artBox(), inside the box that carries the painting, so it can never drift off it.
export const SHOTS = {
  origins: { art: ART.origins, focus: [0.5, 0.6] },
  archives: { art: ART.archives, focus: [0.9, 0.53] },
  evolution: { art: ART.evolution, focus: [0.6, 0.46] },
  cinema: { art: ART.cinema, focus: [0.5, 0] },
  epilogue: { art: ART.epilogue, focus: [0.58, 0.58] },
};
export const artBox =
  ({ W, H }) =>
  (x, y, w, h) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` });
/** Where art point (x, y) of a shot's painting is on a vw×vh stage, with the painting at rest. */
export function restPoint({ art, focus }, x, y, vw, vh) {
  const s = Math.max(vw / art.W, vh / art.H);
  return [(vw - art.W * s) * focus[0] + x * s, (vh - art.H * s) * focus[1] + y * s];
}

// a clip-path polygon from art-pixel points, relative to an element that shows art rect `box`
// ([x, y, w, h]; the whole painting by default)
export function clipOf(points, { W, H }, box = [0, 0, W, H]) {
  return points.map(([x, y]) => `${(((x - box[0]) / box[2]) * 100).toFixed(2)}% ${(((y - box[1]) / box[3]) * 100).toFixed(2)}%`).join(", ");
}
// the same painting with that polygon cut out of it (the opening one looks through)
export const holeOf = (points, art) => `polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, ${clipOf(points, art)}, ${clipOf([points[0]], art)})`;
