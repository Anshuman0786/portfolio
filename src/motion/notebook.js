// The open notebook of Origins as a physical book. Pure functions, no DOM.
//
// Six written pages, three spreads, two leaves that turn. Each painted page (the wide film's
// painting and the Pocket Cut's) is a curved surface traced from the art in native pixels: its
// real top and bottom edges arc across the page and sink into the gutter at the spine. A point of
// a page is written in page units (x across 0..pw, from the outer edge to the spine on the left
// page and from the spine to the outer edge on the right; y down 0..ph) and mapped onto the
// painting by lofting between the two edges, with the rows spaced for the page's perspective.
// Ink, links, controls and the turning leaf all go through this one map, so they lie on the paper
// as painted.
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (x) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};

function yAt(samples, x) {
  if (x <= samples[0][0]) return samples[0][1];
  for (let i = 1; i < samples.length; i++) {
    const [x0, y0] = samples[i - 1];
    const [x1, y1] = samples[i];
    if (x <= x1) return lerp(y0, y1, (x - x0) / (x1 - x0));
  }
  return samples[samples.length - 1][1];
}

// rho: width of the near (bottom) edge over the far (top) edge, the page's perspective. Rows are
// evenly spaced on the paper, so closer together toward the far edge on screen.
function makeSurface({ top, bottom, xt, xb, pw, ph, rho, inset = 0 }) {
  return (x, y) => {
    const u = x / pw;
    const v = y / ph;
    const s = v / (rho - (rho - 1) * v);
    const tx = lerp(xt[0], xt[1], u);
    const bx = lerp(xb[0], xb[1], u);
    return [lerp(tx, bx, s), lerp(yAt(top, tx) + inset, yAt(bottom, bx) - inset, s)];
  };
}

// ─── the wide film's painting (desktop/origins, 1672 × 941) ─────────────────
export const PAGE_W = 400;
export const PAGE_H = 300;
const LEFT_TOP = [[480, 528], [520, 518], [560, 517], [600, 518], [640, 513], [680, 509], [720, 505], [760, 507], [800, 514], [820, 523], [830, 529], [838, 540]];
const LEFT_BOTTOM = [[370, 787], [440, 787], [480, 787], [520, 784], [560, 779], [600, 779], [640, 773], [680, 770], [720, 768], [760, 771], [800, 779], [820, 786], [830, 791], [847, 799]];
const RIGHT_TOP = [[840, 540], [848, 527], [856, 522], [870, 516], [900, 508], [940, 504], [980, 505], [1020, 509], [1060, 514], [1100, 517], [1140, 518], [1180, 519], [1204, 524]];
const RIGHT_BOTTOM = [[847, 799], [856, 798], [870, 791], [900, 780], [940, 774], [980, 774], [1020, 777], [1060, 779], [1100, 785], [1140, 789], [1180, 789], [1260, 791], [1316, 793]];
const WIDE = { pw: PAGE_W, ph: PAGE_H, rho: 1.31, inset: 4 };
// the two pages meet on one line: the spine
const WIDE_SPINE = { t: 839, b: 847 };

// ─── the Pocket Cut's painting (mobile/origins, 1080 × 1440) ────────────────
const P_LEFT_TOP = [[62, 742], [131, 732], [215, 722], [300, 716], [380, 714], [455, 718], [505, 730], [540, 752]];
const P_LEFT_BOTTOM = [[47, 1151], [140, 1158], [250, 1154], [350, 1147], [460, 1144], [510, 1158], [540, 1180]];
const P_RIGHT_TOP = [[540, 752], [570, 730], [620, 716], [700, 709], [780, 712], [860, 722], [938, 742]];
const P_RIGHT_BOTTOM = [[540, 1180], [575, 1158], [625, 1148], [760, 1146], [860, 1150], [930, 1157], [1030, 1152]];
const TALL = { pw: PAGE_W, ph: 350, rho: 1.18, inset: 5 };

/**
 * A book: its painting's size, the two page surfaces, the size of a page in page units and the
 * box of the painting (art px) the turning leaf is drawn in (both pages and the air above them).
 */
export const BOOKS = {
  desktop: {
    W: 1672,
    H: 941,
    pw: WIDE.pw,
    ph: WIDE.ph,
    left: makeSurface({ ...WIDE, top: LEFT_TOP, bottom: LEFT_BOTTOM, xt: [486, WIDE_SPINE.t], xb: [378, WIDE_SPINE.b] }),
    right: makeSurface({ ...WIDE, top: RIGHT_TOP, bottom: RIGHT_BOTTOM, xt: [WIDE_SPINE.t, 1200], xb: [WIDE_SPINE.b, 1310] }),
    box: { x: 340, y: 150, w: 1000, h: 670 },
  },
  mobile: {
    W: 1080,
    H: 1440,
    pw: TALL.pw,
    ph: TALL.ph,
    left: makeSurface({ ...TALL, top: P_LEFT_TOP, bottom: P_LEFT_BOTTOM, xt: [131, 540], xb: [52, 540] }),
    right: makeSurface({ ...TALL, top: P_RIGHT_TOP, bottom: P_RIGHT_BOTTOM, xt: [540, 938], xb: [540, 1026] }),
    box: { x: 20, y: 330, w: 1040, h: 870 },
  },
};
/** Left page of the wide painting: local x runs from the outer edge (0) to the spine (PAGE_W). */
export const leftPage = BOOKS.desktop.left;
/** Right page of the wide painting: local x runs from the spine (0) to the outer edge (PAGE_W). */
export const rightPage = BOOKS.desktop.right;

/**
 * CSS matrix(a,b,c,d,e,f) that lays a small flat box whose top-left is at local (x, y) onto the
 * page: the surface's own local frame there (position, slope of the line, size of a unit).
 * Good for anything short compared with the page's curvature: a word, a link.
 */
export function frameAt(surface, x, y, h = 6) {
  const p = surface(x, y);
  const px = surface(x + h, y);
  const py = surface(x, y + h);
  return [(px[0] - p[0]) / h, (px[1] - p[1]) / h, (py[0] - p[0]) / h, (py[1] - p[1]) / h, p[0], p[1]];
}
export const cssFrame = (m) => `matrix(${m.map((v) => +v.toFixed(5)).join(",")})`;

/** The four corners on the painting of the local rectangle (x, y, w, h). */
export const rowQuad = (surface, x, y, w, h) => [surface(x, y), surface(x + w, y), surface(x + w, y + h), surface(x, y + h)];

// ─── six pages, three spreads ───────────────────────────────────────────────
export const SPREADS = 3;
/** The two pages a spread shows: [left, right]. */
export const pagesOf = (spread) => [2 * spread, 2 * spread + 1];
/**
 * Turning between spread `low` and `low + 1` is one leaf. While it is in the air the left page
 * that stays is `left`, the right page lying beneath is `right`; the leaf's front (seen while it
 * is on the right) is `front` and its back (seen once it has come over) is `back`.
 */
export const leafFaces = (low) => ({ left: 2 * low, right: 2 * low + 3, front: 2 * low + 1, back: 2 * low + 2 });

export const TURN_MS = 680;
export const REWIND_MS = 350;
/**
 * The turns an action takes from spread `i`: "next", "prev", or "rewind" (back to the first
 * spread, leaf by leaf). Each is { from, to, low, reverse, ms }; none at either end of the book.
 */
export function turnsFor(i, action) {
  const to = action === "next" ? Math.min(SPREADS - 1, i + 1) : action === "prev" ? Math.max(0, i - 1) : 0;
  const dir = Math.sign(to - i);
  return Array.from({ length: Math.abs(to - i) }, (_, j) => {
    const from = i + j * dir;
    return { from, to: from + dir, low: Math.min(from, from + dir), reverse: dir < 0, ms: action === "rewind" ? REWIND_MS : TURN_MS };
  });
}

// ─── the turning leaf ───────────────────────────────────────────────────────
// A leaf is the whole right-hand page, hinged on the spine. `p` is 0 (lying on the right, exactly
// the resting page) to 1 (lying on the left, exactly the resting page there). It turns through
// half a circle; the paper bends, its free edge leading. Along the leaf, d is the distance from
// the spine (0..1); walking out from the spine at the local angle gives each point's distance
// across the book (c: positive over the right page, negative over the left) and its height (z).
export const LEAF_STRIPS = 28;
const LIFT = 0.72; // art px of rise per art px of page width, at full height
const NEAR = 0.085; // the leaf comes toward the viewer as it rises

export function leafProfile(p, n = LEAF_STRIPS) {
  const t = smooth(p);
  const base = Math.PI * t;
  const curl = 0.62 * Math.sin(Math.PI * t);
  const pts = [{ d: 0, c: 0, z: 0, a: base }];
  let c = 0;
  let z = 0;
  for (let i = 1; i <= n; i++) {
    const a = base + curl * Math.pow((i - 0.5) / n, 1.55);
    c += Math.cos(a) / n;
    z += Math.sin(a) / n;
    pts.push({ d: i / n, c, z, a });
  }
  return pts;
}

/**
 * The leaf as strips on the painting, far ones first. Each strip carries the part of the page
 * from d0 to d1 (distance from the spine, 0..1), says whether its underside faces the viewer
 * (`back`), and maps (u across the strip 0..1, y in page units) to the painting with `at`.
 */
export function leafMesh(p, book, n = LEAF_STRIPS) {
  const prof = leafProfile(p, n);
  const { pw } = book;
  const place = (c, z, y) => {
    const spine = book.right(0, y);
    const flat = c >= 0 ? book.right(clamp(c) * pw, y) : book.left((1 - clamp(-c)) * pw, y);
    const width = Math.abs(book.right(pw, y)[0] - spine[0]);
    const grow = 1 + Math.max(0, z) * NEAR;
    return [spine[0] + (flat[0] - spine[0]) * grow, flat[1] - z * width * LIFT];
  };
  const strips = [];
  for (let i = 1; i < prof.length; i++) {
    const a = prof[i - 1];
    const b = prof[i];
    const angle = (a.a + b.a) / 2;
    strips.push({
      d0: a.d,
      d1: b.d,
      angle,
      back: Math.cos(angle) < 0,
      z: (a.z + b.z) / 2,
      at: (u, y) => place(lerp(a.c, b.c, u), lerp(a.z, b.z, u), y),
    });
  }
  return strips.sort((s, r) => s.z - r.z);
}

/** Where the leaf's free edge is over the book (c, −1..1) and how high (z, 0..1): for its shadow. */
export function leafTip(p) {
  const prof = leafProfile(p);
  const tip = prof[prof.length - 1];
  return { c: tip.c, z: tip.z };
}
