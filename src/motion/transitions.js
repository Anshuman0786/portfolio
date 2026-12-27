// The six seams of the reel (V2 §4). Each is a pure function of q (0..1 across the overlap):
// it moves the outgoing and incoming cameras, drives physical occluders (stone pier, paper leaf,
// door jambs, folder sheet, film strip, projection), and returns the CSS clip-path the incoming
// stage is cut to. Nothing here fades a whole scene: the incoming plate only ever appears through
// an aperture (doorway, page edge, arch, sheet, film frame, cinema screen), and every cut happens
// while an object covers the frame. Scrubbing backwards replays the same geometry in reverse.
import {
  ART_W as W,
  ART_H as H,
  camera,
  freeCamera,
  dollyCamera,
  project,
  projectQuad,
  lerpQuad,
  quadBounds,
  polygon,
  range,
  smooth,
  lerp,
  clamp,
} from "./camera.js";

const EMPTY = "inset(50% 50% 50% 50%)";
const easeIn = (t) => t * t;
const show = (el, on) => {
  if (el) el.style.visibility = on ? "visible" : "hidden";
};

// arched opening: rect bottom + semicircular top, as a screen-space point list
function archPoints(cx, cy, w, h, n = 14) {
  const r = w / 2;
  const bottom = cy + h / 2;
  const spring = cy - h / 2 + r;
  const pts = [[cx - r, bottom]];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + (Math.PI * i) / n;
    pts.push([cx + r * Math.cos(a), spring + r * Math.sin(a)]);
  }
  pts.push([cx + r, bottom]);
  return pts;
}
const scalePts = (pts, cx, cy, s, tx = cx, ty = cy) => pts.map(([x, y]) => [tx + (x - cx) * s, ty + (y - cy) * s]);
const rectPts = (x, y, w, h) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

// ─── 01 → 02 · walk toward the observatory, through a stone doorway ─────────
// No close-up plate of the observatory entrance exists yet, so the hidden cut is the specified
// fallback: a pier of the desert's own painted rock slides across the lens, carrying a dark
// doorway; the camera pushes through it into the lamp-lit room.
function wandererToOrigins(q, A, B, { vw, vh }) {
  const stone = A.occ.stone;
  const push = camera(W, H, vw, vh, { x: 1330, y: 470, zoom: 1.32 });
  if (A.baseCam) A.cam = dollyCamera(A.baseCam, push, range(q, 0, 0.55), vw, vh);
  const inside = q > 0 && q < 1;
  show(stone, inside && q > 0.08);
  const shade = B.occ.shade;
  if (!inside) {
    if (shade) shade.style.opacity = q >= 1 ? "0" : "1";
    return null;
  }

  // the pier enters from the right (foreground moves against the camera's forward/right drift)
  const slide = smooth(range(q, 0.08, 0.5));
  const left = lerp(vw * 1.02, -vw * 0.02, slide);
  const d0 = project(push, 1330, 470);
  // doorway: rests where the observatory sits on screen, then the camera pushes through it
  const thru = range(q, 0.5, 0.97);
  const S = Math.max((2.6 * vw) / (vw * 0.17), (2.4 * vh) / (vh * 0.5));
  const s = Math.pow(S, easeIn(thru));
  const cx0 = left + d0.x;
  const cy0 = clamp(d0.y + vh * 0.06, vh * 0.35, vh * 0.65);
  const cx = lerp(cx0, vw / 2, smooth(thru));
  const cy = lerp(cy0, vh / 2, smooth(thru));
  const door = scalePts(archPoints(cx0, cy0, vw * 0.17, vh * 0.5), cx0, cy0, s, cx, cy);
  const outer = s > 1.001 ? rectPts(-vw, -vh, vw * 3, vh * 3) : rectPts(left, -2, vw * 1.2, vh + 4);
  // the pier is a full-frame layer cut in screen space (clip-path applies before transforms, so
  // the element itself never moves); its painted rock texture slides and scales with the cut
  stone.style.clipPath = `polygon(evenodd,${[...outer, outer[0], ...door, door[0]].map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(",")})`;
  stone.style.setProperty("--sx", `${(cx - (cx0 - left) * s).toFixed(1)}px`);
  stone.style.setProperty("--sy", `${(cy - cy0 * s).toFixed(1)}px`);
  stone.style.setProperty("--ss", s.toFixed(4));

  // inside the doorway: the room, dark at first, pushing forward with the same velocity
  if (shade) shade.style.opacity = (1 - smooth(range(q, 0.55, 0.95))).toFixed(3);
  if (B.baseCam) {
    const kb = B.baseCam.k;
    const startB = freeCamera(kb * 0.9, 836, 560, cx0, cy0 + vh * 0.05);
    B.cam = dollyCamera(startB, B.baseCam, range(q, 0.3, 0.86), vw, vh);
  }
  return polygon(door);
}

// ─── 02 → 03 · a page leaf sweeps past, the camera glides right across the desk ──────────
function originsToWorkshop(q, A, B, { vw, vh }) {
  const leaf = A.occ.leaf;
  if (A.baseCam) {
    const back = camera(W, H, vw, vh, { x: 900, y: 600, zoom: 1.08 });
    const glide = camera(W, H, vw, vh, { x: 1250, y: 560, zoom: 1.08 });
    A.cam = q < 0.3 ? dollyCamera(A.baseCam, back, range(q, 0, 0.3), vw, vh) : dollyCamera(back, glide, range(q, 0.3, 0.65), vw, vh);
  }
  const inside = q > 0 && q < 1;
  show(leaf, inside && q > 0.2);
  if (!inside) return null;
  // the leaf: 1.3 viewports wide, crossing right → left; it fully covers the frame mid-sweep
  const u = smooth(range(q, 0.22, 0.86));
  const lw = vw * 1.3;
  const x = lerp(vw * 1.05, -lw - vw * 0.05, u);
  const skew = lerp(-9, 6, u);
  leaf.style.transform = `translate3d(${x.toFixed(1)}px,0,0) skewX(${skew.toFixed(2)}deg)`;
  leaf.style.width = `${lw}px`;
  // the incoming room shows only to the right of the leaf's trailing (right) edge
  const slant = Math.tan((skew * Math.PI) / 180) * vh;
  const rTop = x + lw + slant * 0.5;
  const rBot = x + lw - slant * 0.5;
  if (B.baseCam) {
    const from = camera(W, H, vw, vh, { x: 560, y: 380, zoom: 1.1 });
    B.cam = dollyCamera(from, B.baseCam, range(q, 0.55, 1), vw, vh);
  }
  if (Math.min(rTop, rBot) >= vw) return EMPTY;
  return polygon([
    [rTop, -2],
    [vw + 2, -2],
    [vw + 2, vh + 2],
    [rBot, vh + 2],
  ]);
}

// ─── 03 → 04 · the computer recedes, the camera passes through the dark arch ───────────
const ARCH = { cx: 1274, top: 132, bottom: 470, w: 142 };
function workshopToArchives(q, A, B, { vw, vh }) {
  const jl = A.occ.jambL;
  const jr = A.occ.jambR;
  const near = camera(W, H, vw, vh, { x: ARCH.cx, y: 320, zoom: 1.85 });
  if (A.baseCam) A.cam = dollyCamera(A.baseCam, near, range(q, 0, 0.6), vw, vh);
  const inside = q > 0 && q < 1;
  show(jl, inside && q > 0.45);
  show(jr, inside && q > 0.45);
  if (!inside) return null;
  const c = A.cam;
  const h = ARCH.bottom - ARCH.top;
  const centre = project(c, ARCH.cx, (ARCH.top + ARCH.bottom) / 2);
  const w = ARCH.w * c.k;
  const hh = h * c.k;
  const base = archPoints(centre.x, centre.y, w, hh);
  const thru = range(q, 0.5, 0.95);
  const S = Math.max((2.4 * vw) / w, (2.2 * vh) / hh, 1);
  const s = Math.pow(S, easeIn(thru));
  const cx = lerp(centre.x, vw / 2, smooth(thru));
  const cy = lerp(centre.y, vh / 2, smooth(thru));
  const pts = scalePts(base, centre.x, centre.y, s, cx, cy);
  // the arch's stone thickness: jambs ride the aperture's edges outward past the lens
  const half = (w * s) / 2;
  const jw = Math.max(vw * 0.18, half * 0.35);
  jl.style.transform = `translate3d(${(cx - half - jw).toFixed(1)}px,0,0)`;
  jl.style.width = `${jw.toFixed(1)}px`;
  jr.style.transform = `translate3d(${(cx + half).toFixed(1)}px,0,0)`;
  jr.style.width = `${jw.toFixed(1)}px`;
  if (B.baseCam) {
    // the corridor's vanishing point sits in the arch; its far end fills the opening first
    const start = freeCamera(hh / 640, 836, 560, centre.x, centre.y + hh * 0.18);
    B.cam = dollyCamera(start, B.baseCam, range(q, 0.15, 0.9), vw, vh);
  }
  return polygon(pts);
}

// ─── 04 → 05 · the open folder's paper fills the frame and becomes a pinned note ─────────
function archivesToEvolution(q, A, B, { vw, vh }) {
  const sheet = A.occ.sheet;
  const thread = A.occ.thread;
  const pin = B.occ.sheet;
  if (q <= 0 || q >= 1) {
    show(sheet, false);
    show(thread, false);
    show(pin, false);
    A._from = null;
    B._to = null;
    return null;
  }
  if (!A._from) {
    const card = A.el.querySelector(".dossier-slot.is-current .dossier-card") || A.el.querySelector(".dossier-card");
    const r = card?.getBoundingClientRect();
    A._from = r && r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : { x: vw * 0.25, y: vh * 0.3, w: vw * 0.5, h: vh * 0.5 };
  }
  const f = A._from;
  // "most of the frame", never all of it: its edges, shadow and the room behind stay visible
  const full = { x: vw * 0.06, y: vh * 0.1, w: vw * 0.88, h: vh * 0.84 };
  if (q < 0.5) {
    const u = smooth(range(q, 0.05, 0.5));
    const r = { x: lerp(f.x, full.x, u), y: lerp(f.y, full.y, u), w: lerp(f.w, full.w, u), h: lerp(f.h, full.h, u) };
    show(sheet, true);
    show(pin, false);
    Object.assign(sheet.style, { transform: `translate3d(${r.x}px,${r.y}px,0)`, width: `${r.w}px`, height: `${r.h}px` });
    // the red thread runs from the folder tab toward the wall it will be pinned to
    show(thread, true);
    thread.style.setProperty("--draw", smooth(range(q, 0, 0.42)).toFixed(3));
    thread.style.setProperty("--x0", `${(r.x + r.w - 40).toFixed(1)}px`);
    thread.style.setProperty("--y0", `${(r.y + 6).toFixed(1)}px`);
    return EMPTY;
  }
  // second half: the full-frame paper is the evidence wall's first note; the camera pulls back
  show(sheet, false);
  show(thread, false);
  if (!B._to) {
    const n = B.el.querySelector(".note");
    const r = n?.getBoundingClientRect();
    B._to = r && r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : { x: vw * 0.1, y: vh * 0.4, w: vw * 0.22, h: vh * 0.3 };
  }
  const t = B._to;
  const u = smooth(range(q, 0.5, 0.96));
  const r = { x: lerp(full.x, t.x, u), y: lerp(full.y, t.y, u), w: lerp(full.w, t.w, u), h: lerp(full.h, t.h, u) };
  show(pin, true);
  Object.assign(pin.style, { transform: `translate3d(${r.x}px,${r.y}px,0)`, width: `${r.w}px`, height: `${r.h}px` });
  return "none";
}

// ─── 05 → 06 · the last pin's film strip unwinds across the lens; through one frame, the booth ─
function evolutionToCinema(q, A, B, { vw, vh }) {
  const strip = A.occ.strip;
  const inside = q > 0 && q < 1;
  show(strip, inside);
  if (B.baseCam) {
    const reel = camera(W, H, vw, vh, { x: 420, y: 330, zoom: 1.55 });
    B.cam = dollyCamera(reel, B.baseCam, range(q, 0.35, 1), vw, vh);
  }
  if (!inside) return null;
  // strip geometry (local units): frames 160×120 with sprocket bands; frame k centred at x=k*180
  const u = range(q, 0, 0.55);
  const v = range(q, 0.35, 1);
  const rot = lerp(-22, -5, smooth(u));
  const s0 = vh / 420;
  const s1 = Math.max(vw, vh) / 70;
  const sc = s0 * Math.pow(s1 / s0, easeIn(v));
  const ax = lerp(vw * 0.92, vw / 2, smooth(u));
  const ay = lerp(vh * 0.78, vh / 2, smooth(u));
  strip.style.transform = `translate3d(${ax.toFixed(1)}px,${ay.toFixed(1)}px,0) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
  strip.style.setProperty("--shift", `${(-u * 540).toFixed(1)}px`);
  if (q < 0.3) return EMPTY;
  // the centre frame's corners, through the same transform
  const a = (rot * Math.PI) / 180;
  const cos = Math.cos(a) * sc;
  const sin = Math.sin(a) * sc;
  const corner = ([x, y]) => [ax + x * cos - y * sin, ay + x * sin + y * cos];
  return polygon([
    [-80, -60],
    [80, -60],
    [80, 60],
    [-80, 60],
  ].map(corner));
}

// ─── 06 → 07 · through the projected movie ─────────────────────────────────────────────
// The lake is projected on the booth screen (the incoming stage cut to the screen quad, cover-
// fitted so its horizon matches), the camera pushes toward the screen, the quad straightens and
// grows until the projection is the frame. Same artwork, same crop, same horizon throughout.
export const SCREEN = [
  [1057, 145],
  [1413, 123],
  [1415, 283],
  [1058, 286],
];
export const LAKE_FOCUS = { x: 836, y: 470 };
function cinemaToEpilogue(q, A, B, { vw, vh }) {
  const push = camera(W, H, vw, vh, { x: 1236, y: 205, zoom: 2.6 });
  if (A.baseCam) A.cam = dollyCamera(A.baseCam, push, range(q, 0.2, 0.85), vw, vh);
  const proj = B.occ.projection;
  const inside = q > 0 && q < 1;
  if (proj) {
    proj.style.opacity = inside ? (1 - smooth(range(q, 0.7, 1))).toFixed(3) : "0";
    proj.style.setProperty("--lamp", smooth(range(q, 0, 0.22)).toFixed(3));
  }
  if (!inside) return null;
  const quadA = projectQuad(A.cam, SCREEN);
  const vp = rectPts(0, 0, vw, vh);
  const quad = lerpQuad(quadA, vp, smooth(range(q, 0.62, 1)));
  const r = quadBounds(quad);
  if (B.world) {
    const c = camera(W, H, r.width, r.height, LAKE_FOCUS);
    B.cam = { k: c.k, tx: c.tx + r.x, ty: c.ty + r.y };
  }
  return polygon(quad);
}

export const TRANSITIONS = {
  wanderer: wandererToOrigins,
  origins: originsToWorkshop,
  workshop: workshopToArchives,
  archives: archivesToEvolution,
  evolution: evolutionToCinema,
  cinema: cinemaToEpilogue,
};
