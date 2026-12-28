// The open notebook in journal.webp as two curved surfaces. Pure functions, no DOM.
//
// Each page is described by its real top and bottom edges, traced from the painting (native art
// pixels): they arc gently across the page and sink into the gutter at the spine. A point of a
// page is written in page-local "ink" units (x across 0..PAGE_W from the page's outer edge to the
// spine for the left page, spine to outer edge for the right; y down 0..PAGE_H) and mapped onto
// the painting by lofting between the two edges, with the rows spaced for the page's perspective
// (the near edge of the book is wider than the far one). Ink, tabs, controls and the turning leaf
// all go through this one map, so they lie on the paper as painted.
export const PAGE_W = 400;
export const PAGE_H = 300;

// measured edges (x, y) in art px, left to right
const LEFT_TOP = [[480, 528], [520, 518], [560, 517], [600, 518], [640, 513], [680, 509], [720, 505], [760, 507], [800, 514], [820, 523], [830, 529], [838, 540]];
const LEFT_BOTTOM = [[370, 787], [440, 787], [480, 787], [520, 784], [560, 779], [600, 779], [640, 773], [680, 770], [720, 768], [760, 771], [800, 779], [820, 786], [830, 791], [846, 798]];
const RIGHT_TOP = [[840, 540], [848, 527], [856, 522], [870, 516], [900, 508], [940, 504], [980, 505], [1020, 509], [1060, 514], [1100, 517], [1140, 518], [1180, 519], [1204, 524]];
const RIGHT_BOTTOM = [[848, 800], [856, 799], [870, 791], [900, 780], [940, 774], [980, 774], [1020, 777], [1060, 779], [1100, 785], [1140, 789], [1180, 789], [1260, 791], [1316, 793]];
const INSET = 4; // art px kept clear of the painted edge, top and bottom
const RHO = 1.31; // width of the near (bottom) edge over the far (top) edge: the page's perspective

export const SPINE = { top: [839, 540], bottom: [847, 799] };

const lerp = (a, b, t) => a + (b - a) * t;
function yAt(samples, x) {
  if (x <= samples[0][0]) return samples[0][1];
  for (let i = 1; i < samples.length; i++) {
    const [x0, y0] = samples[i - 1];
    const [x1, y1] = samples[i];
    if (x <= x1) return lerp(y0, y1, (x - x0) / (x1 - x0));
  }
  return samples[samples.length - 1][1];
}
// rows: evenly spaced on the paper, so closer together toward the far edge on screen
const rowAt = (v) => v / (RHO - (RHO - 1) * v);

function makeSurface(top, bottom, xt0, xt1, xb0, xb1) {
  return (x, y) => {
    const u = x / PAGE_W;
    const s = rowAt(y / PAGE_H);
    const tx = lerp(xt0, xt1, u);
    const bx = lerp(xb0, xb1, u);
    return [lerp(tx, bx, s), lerp(yAt(top, tx) + INSET, yAt(bottom, bx) - INSET, s)];
  };
}

/** Left page: local x runs from the outer edge (0) to the spine (PAGE_W). */
export const leftPage = makeSurface(LEFT_TOP, LEFT_BOTTOM, 486, 836, 378, 844);
/** Right page: local x runs from the spine (0) to the outer edge (PAGE_W). */
export const rightPage = makeSurface(RIGHT_TOP, RIGHT_BOTTOM, 843, 1200, 851, 1310);

/**
 * CSS matrix(a,b,c,d,e,f) that lays a small flat box whose top-left is at local (x, y) onto the
 * page: the surface's own local frame there (position, slope of the line, size of a unit).
 * Good for anything short compared with the page's curvature: a word, a tab.
 */
export function frameAt(surface, x, y, h = 6) {
  const p = surface(x, y);
  const px = surface(x + h, y);
  const py = surface(x, y + h);
  return [(px[0] - p[0]) / h, (px[1] - p[1]) / h, (py[0] - p[0]) / h, (py[1] - p[1]) / h, p[0], p[1]];
}
export const cssFrame = (m) => `matrix(${m.map((v) => +v.toFixed(5)).join(",")})`;

/** The four corners on the painting of the local rectangle (x, y, w, h): a row of controls. */
export const rowQuad = (surface, x, y, w, h) => [surface(x, y), surface(x + w, y), surface(x + w, y + h), surface(x, y + h)];

// ─── the turning leaf ───────────────────────────────────────────────────────
// A leaf of the left-hand stack turning on the spine. It never crosses to the right-hand page:
// it rises from its outer edge, stands up against the spine, and slips into the binding there
// (forward); backward, it comes out of the binding and lies down. The page under it is the next
// one, already written. `p` is 0 (lying flat, exactly the resting page) to 1 (gone into the spine).
//
// The paper bends: the outer edge leads, the part near the spine follows. Along the leaf, `d` is
// the distance from the spine (0..PAGE_W); the local lift angle is theta(d). Walking out from the
// spine gives each point's distance across the page (c) and height above it (z).
export const LEAF_STRIPS = 22;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export function leafProfile(p, strips = LEAF_STRIPS) {
  const t = ease(Math.min(1, Math.max(0, p)));
  const base = t * 1.52; // rad at the spine: just short of upright at the end
  const curl = Math.sin(Math.PI * t) * 0.95 + t * 0.12; // extra bend toward the free edge, mid-turn
  const pts = [{ d: 0, c: 0, z: 0, a: base }];
  const step = PAGE_W / strips;
  let c = 0;
  let z = 0;
  for (let i = 1; i <= strips; i++) {
    const d = i * step;
    const a = base + curl * Math.pow((d - step / 2) / PAGE_W, 1.6);
    c += Math.cos(a) * step;
    z += Math.sin(a) * step;
    pts.push({ d, c, z, a });
  }
  return pts;
}

// height above the page, as seen from where the painting was painted: the leaf comes toward the
// viewer (up the picture, and a little larger)
const LIFT = 0.62; // art px of rise per local unit of height
const NEAR = 0.0009; // growth per local unit of height

/**
 * The leaf as a strip mesh on the painting. Returns strips from the spine outward; each has its
 * four art-space corners [spineTop, outerTop, outerBottom, spineBottom], the local x range it
 * carries (texture coordinates, in left-page local x) and `a`, its lift angle (for shading; past
 * a right angle the underside faces the viewer).
 */
export function leafMesh(p, strips = LEAF_STRIPS) {
  const prof = leafProfile(p, strips);
  // once it stands edge-on against the spine the leaf slides down into the binding
  const s = Math.min(1, Math.max(0, (p - 0.82) / 0.18));
  const sink = 1 - s * s * (3 - 2 * s);
  const place = (pt, y) => {
    // where this point of the leaf would lie if flat at distance c from the spine, then lifted
    const flat = leftPage(PAGE_W - pt.c, y);
    const z = pt.z * sink;
    const grow = 1 + z * NEAR;
    const pivot = leftPage(PAGE_W, y);
    return [pivot[0] + (flat[0] - pivot[0]) * grow, pivot[1] + (flat[1] - pivot[1]) * grow - z * LIFT];
  };
  const out = [];
  for (let i = 1; i < prof.length; i++) {
    const a = prof[i - 1];
    const b = prof[i];
    out.push({
      quad: [place(a, 0), place(b, 0), place(b, PAGE_H), place(a, PAGE_H)],
      x0: PAGE_W - b.d,
      x1: PAGE_W - a.d,
      a: (a.a + b.a) / 2,
    });
  }
  return out;
}

/** Shadow the lifted leaf throws on the page beneath: 0..1 darkness and how far it reaches (local x from the spine). */
export function leafShadow(p) {
  const prof = leafProfile(p);
  const tip = prof[prof.length - 1];
  return { strength: Math.min(1, tip.z / 190) * (1 - Math.max(0, p - 0.8) * 5), reach: Math.max(0, tip.c) };
}
