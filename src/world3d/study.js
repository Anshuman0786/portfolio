// The study behind the door, built as a real room: floor, walls, a window with rain on its glass,
// a desk 75 cm high, a chair with its seat at 45 cm, a brass desk lamp, a shelf of books, and the
// open notebook. Everything rests on the floor or on the desk and is lit in place (the lamp's
// warm pool, a little cool night from the window, daylight falling in through the door), so it
// holds from every point of the walk in, not from one viewpoint.
//
// The room is laid out from Chapter 02's own notebook painting. F is the camera that painting
// was drawn from (one per cut of the film: the wide plate and the Pocket Cut's upright one). The
// desk top, the wall and the things on them are placed where F's pixels land on a desk 75 cm
// high, which gives the notebook (64 × 45 cm, a ledger), the window above the desk (68 cm of
// glass) and the lamp, cup and papers their real sizes and places. As the lens settles into F
// over the last steps the painting itself is laid over the room, through F, on that same
// geometry: so the journey's last frame is Chapter 02's picture exactly, and what it is laid
// over already agrees with it. The notebook's pages wear the painting from the start: they are
// the one thing that must be the same object in both chapters.
//
// Room coordinates: floor y = 0 (the door sill), x right, z as in the world (door plane 3.45).
import * as THREE from "three";
import { clamp, smooth, tanHalf } from "./path.js";
import { media } from "../lib/media.js";

const WALL = -0.45; // the back wall
const DOOR = 3.45;
const HALF = 2.1; // half the room's width
const TOP = 2.7;
const DESK = { h: 0.75, l: -0.82, r: 0.82, front: 0.2, top: 0.04 };
const SEAT = 0.45;
// F: where each cut's notebook painting was "taken" from. `book`: the open notebook's cover in
// the painting (far-left, far-right, near-right, near-left). The Pocket Cut's is solved from the
// same notebook (3d/tools/calibrate_study.py describes the method; 4 px RMS on its corners).
const PLATES = {
  desktop: {
    url: () => media.desktop("origins"), W: 1672, H: 941, pos: [0, DESK.h + 0.677, WALL + 1.665], pitch: (-22 * Math.PI) / 180, f: 2000,
    book: [[450, 535], [1215, 535], [1368, 828], [320, 830]],
  },
  mobile: {
    url: () => media.mobile("origins"), W: 1080, H: 1440, pos: [0.003, 2.151, 1.535], pitch: -0.64, f: 3157.4,
    book: [[100, 756], [969, 741], [1068, 1191], [12, 1191]],
  },
};
// where the wide painting shows things (its pixels): they are stood where F sees them
const SEEN = { mug: [386, 522], cup: [1403, 540], lamp: [1520, 575], eraser: [1398, 700], papersL: [120, 575], papersR: [1100, 482], pencil: [300, 650],
  shade: [1505, 165], glassL: 465, glassR: 1233, glassBottom: 380, mullion: 940, shelf: [115, 300], towel: [1600, 150], chairTop: [120, 815] };
/** Journey progress over which the painting is laid over the room. */
const SETTLE = [0.972, 0.998];

const fwdOf = (c) => new THREE.Vector3(0, Math.sin(c.pitch), -Math.cos(c.pitch));
const rayOf = (c, px, py) => {
  const f = fwdOf(c);
  const up = new THREE.Vector3(1, 0, 0).cross(f);
  return f.clone().addScaledVector(new THREE.Vector3(1, 0, 0), (px - c.W / 2) / c.f).addScaledVector(up, -(py - c.H / 2) / c.f);
};
const onY = (c, [px, py], y) => {
  const d = rayOf(c, px, py);
  const t = (y - c.pos[1]) / d.y;
  return [c.pos[0] + d.x * t, y, c.pos[2] + d.z * t];
};
const onWall = (c, [px, py]) => {
  const d = rayOf(c, px, py);
  const t = (WALL - c.pos[2]) / d.z;
  return [c.pos[0] + d.x * t, c.pos[1] + d.y * t, WALL];
};
function projector(c, sill) {
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(c.pos[0], c.pos[1] + sill, c.pos[2]);
  cam.lookAt(cam.position.clone().add(fwdOf(c)));
  cam.updateMatrixWorld();
  const n = 0.1;
  const P = new THREE.Matrix4().makePerspective((-c.W / 2 / c.f) * n, (c.W / 2 / c.f) * n, (c.H / 2 / c.f) * n, (-c.H / 2 / c.f) * n, n, 100);
  return P.multiply(cam.matrixWorldInverse);
}

const VERT = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tF, tD, tWin;
uniform mat4 uPF;
uniform vec3 uColor, uColor2, uMean, uLamp, uLampCol, uDoorAt;
uniform float uMix, uTime, uTile, uEmit;
uniform vec4 uWinUv;
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
void main(){
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec4 f = uPF * vec4(vW, 1.0);
  vec2 uvF = f.xy / f.w * 0.5 + 0.5;
  vec3 paint = texture2D(tF, clamp(uvF, 0.001, 0.999)).rgb;
  float inF = step(0.0, f.w) * step(0.0, uvF.x) * step(uvF.x, 1.0) * step(0.0, uvF.y) * step(uvF.y, 1.0);
  #ifdef BOOK
    gl_FragColor = vec4(paint, 1.0);   // the notebook's pages: the painting's own, always
    return;
  #endif
  vec3 base;
  #if defined(GLASS)
    // the night outside, from the room painting's own window, and rain running down the panes
    vec3 outside = texture2D(tWin, mix(uWinUv.xy, uWinUv.zw, vUv)).rgb;
    float colm = floor(vUv.x * 34.0);
    float run = fract(vUv.y * (0.8 + h1(colm + 7.0)) + uTime * (0.3 + h1(colm) * 0.8) + h1(colm + 3.0));
    float streak = smoothstep(0.9, 1.0, run) * step(0.5, h1(colm + 11.0));
    vec3 g = outside * 0.92 + vec3(0.5, 0.58, 0.62) * streak * 0.22;
    gl_FragColor = vec4(mix(g, paint, uMix * inF), 1.0);
    return;
  #elif defined(WOOD)
    // planks (Poly Haven's weathered planks), laid from three sides, on this piece's own colour
    vec3 w = pow(abs(N), vec3(4.0)); w /= (w.x + w.y + w.z);
    vec3 d = texture2D(tD, vW.zy / uTile).rgb * w.x + texture2D(tD, vW.xz / uTile).rgb * w.y + texture2D(tD, vW.xy / uTile).rgb * w.z;
    vec3 rel = d / uMean;
    base = uColor * mix(vec3(1.0), mix(vec3(dot(rel, vec3(0.3, 0.55, 0.15))), rel, 0.4), 0.6);
    #ifdef BOARDS
      // floorboards running into the room: a seam every 14 cm, each board a little its own tone
      float bx = vW.x / 0.14;
      float seam = 1.0 - smoothstep(0.0, 0.035, abs(fract(bx) - 0.5) - 0.465);
      base *= (0.88 + 0.24 * h1(floor(bx))) * (1.0 - 0.55 * (1.0 - seam));
    #endif
  #elif defined(PLASTER)
    // old painted plaster: two close greens in soft patches, scuffed darker low down
    float p = vnoise(vW * 1.3) * 0.6 + vnoise(vW * 4.1) * 0.4;
    base = mix(uColor, uColor2, smoothstep(0.42, 0.6, p)) * (0.92 + 0.16 * vnoise(vW * 13.0));
  #else
    base = uColor * (0.93 + 0.14 * vnoise(vW * 22.0));
  #endif
  // the lamp: a warm pool thrown down from under its shade
  vec3 L = uLamp - vW;
  float d2 = dot(L, L);
  vec3 Ln = L * inversesqrt(d2);
  float under = smoothstep(-0.9, 0.5, Ln.y);
  vec3 lamp = uLampCol * (0.25 + 0.75 * max(dot(N, Ln), 0.0)) * under / (0.42 + d2 * 1.25);
  // a little cool night through the glass, and the room's own dim warmth
  vec3 night = vec3(0.1, 0.13, 0.16) * max(N.z, 0.0);
  vec3 amb = vec3(0.3, 0.26, 0.21) * (0.72 + 0.28 * N.y);
  // daylight in through the open door: it falls on what faces the doorway and fades into the room
  vec3 D = uDoorAt - vW;
  float dd = length(D);
  vec3 day = vec3(0.9, 0.76, 0.54) * (0.3 + 0.7 * max(dot(N, D / dd), 0.0)) * exp(-dd / 1.9) * 0.95;
  vec3 col = base * (amb + lamp + night + day) + uColor * uEmit;
  gl_FragColor = vec4(mix(col, paint, uMix * inF), 1.0);
}`;

/**
 * `tex(file)` returns a shared texture from public/media/3d/tex (world3d/materials.js);
 * `res` is "2k" | "1k". `plate`: which cut's notebook painting the journey ends on.
 */
export function buildStudy(meta, { end, plate = "desktop", manager, tex, res = "2k" } = {}) {
  // (3 cm above the sill: the level of the threshold stone, and clear of the drum's own plinth,
  // whose top would otherwise lie in the same plane as the floorboards)
  const sill = meta.sill + 0.03;
  const F = PLATES[plate] ?? PLATES.desktop;
  const WIDE = PLATES.desktop; // the room is laid out from the wide painting, for both cuts
  const group = new THREE.Group();
  group.name = "Study";
  group.position.y = sill;
  const loader = new THREE.TextureLoader(manager);
  const picture = (url) => {
    const t = loader.load(url);
    t.colorSpace = THREE.NoColorSpace; // painted in display colours, like everything here
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 8;
    return t;
  };
  const lampAt = onY(WIDE, SEEN.lamp, DESK.h);
  const onZ = (c, [px, py], z) => {
    const d = rayOf(c, px, py);
    const t = (z - c.pos[2]) / d.z;
    return [c.pos[0] + d.x * t, c.pos[1] + d.y * t, z];
  };
  const head = onZ(WIDE, SEEN.shade, lampAt[2] + 0.06); // the shade, where the painting has it
  const lampHead = new THREE.Vector3(head[0], head[1], head[2]);
  const common = {
    tF: { value: picture(F.url()) },
    tWin: { value: picture(media.world3d("study-room.webp")) },
    tD: { value: tex?.(`planks_d_${res}`) ?? null },
    uPF: { value: projector(F, sill) },
    uMix: { value: 0 },
    uTime: { value: 0 },
    uMean: { value: new THREE.Color(0.3137, 0.2627, 0.2314) },
    uLamp: { value: lampHead.clone().add(new THREE.Vector3(-0.02, sill - 0.05, 0.01)) },
    uLampCol: { value: new THREE.Color(1.0, 0.72, 0.4).multiplyScalar(0.62) },
    uDoorAt: { value: new THREE.Vector3(0, sill + 1.3, DOOR + 0.2) },
    // the room painting's window glass, as a rectangle of that picture (u0, v0, u1, v1; v up)
    uWinUv: { value: new THREE.Vector4(596 / 1672, 1 - 388 / 941, 1146 / 1672, 1 - 92 / 941) },
  };
  const made = [];
  const geos = [];
  const material = (kind, color, { color2, tile = 1.1, emit = 0, side = THREE.FrontSide, boards = false } = {}) => {
    const m = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      defines: { ...(kind ? { [kind]: 1 } : {}), ...(boards ? { BOARDS: 1 } : {}) },
      uniforms: { ...common, uColor: { value: new THREE.Color(...color) }, uColor2: { value: new THREE.Color(...(color2 ?? color)) }, uTile: { value: tile }, uEmit: { value: emit } },
      side,
    });
    made.push(m);
    return m;
  };
  const M = {
    wall: material("PLASTER", [0.33, 0.35, 0.26], { color2: [0.38, 0.39, 0.29] }),
    floor: material("WOOD", [0.44, 0.31, 0.19], { tile: 1.6, boards: true }),
    dark: material("WOOD", [0.33, 0.22, 0.13], { tile: 1.3 }),
    desk: material("WOOD", [0.5, 0.33, 0.19], { tile: 1.5 }),
    chair: material("WOOD", [0.46, 0.3, 0.17], { tile: 0.9 }),
    brass: material(null, [0.55, 0.47, 0.24]),
    bulb: material(null, [1.0, 0.82, 0.5], { emit: 1.5 }),
    paper: material(null, [0.85, 0.77, 0.6]),
    tin: material(null, [0.5, 0.5, 0.47]),
    clay: material(null, [0.72, 0.6, 0.46]),
    pencil: material(null, [0.78, 0.6, 0.2]),
    cloth: material(null, [0.6, 0.54, 0.44]),
    rug: material(null, [0.42, 0.33, 0.24]),
    glass: material("GLASS", [1, 1, 1]),
    book: material("BOOK", [1, 1, 1], { side: THREE.DoubleSide }),
    spines: [[0.42, 0.15, 0.12], [0.2, 0.27, 0.2], [0.44, 0.34, 0.17], [0.18, 0.2, 0.3], [0.36, 0.24, 0.17], [0.3, 0.14, 0.14]].map((c) => material(null, c)),
  };
  const add = (geo, mat, x, y, z, parent = group) => {
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  };
  // a box by its size and the centre of its base
  const box = (w, h, d, x, y, z, mat, parent) => add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z, parent);
  const tube = (r0, r1, h, x, y, z, mat, parent, seg = 16) => add(new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y + h / 2, z, parent);

  // ── the room ──
  const depth = DOOR - WALL;
  box(HALF * 2, 0.04, depth, 0, -0.04, (DOOR + WALL) / 2, M.floor);
  box(HALF * 2, TOP, 0.06, 0, 0, WALL - 0.03, M.wall);
  box(0.06, TOP, depth, -HALF - 0.03, 0, (DOOR + WALL) / 2, M.wall);
  box(0.06, TOP, depth, HALF + 0.03, 0, (DOOR + WALL) / 2, M.wall);
  box(HALF * 2, 0.06, depth, 0, TOP, (DOOR + WALL) / 2, M.wall);
  box(HALF * 2, 0.13, 0.03, 0, 0, WALL + 0.015, M.dark); // skirting
  box(0.03, 0.13, depth, -HALF + 0.015, 0, (DOOR + WALL) / 2, M.dark);
  box(0.03, 0.13, depth, HALF - 0.015, 0, (DOOR + WALL) / 2, M.dark);
  box(1.5, 0.012, 1.0, 0.05, 0, 1.25, M.rug);

  // ── the window: glass where the painting's is, in a wooden frame, a deep sill under it ──
  const gl = onWall(WIDE, [SEEN.glassL, SEEN.glassBottom]);
  const gr = onWall(WIDE, [SEEN.glassR, SEEN.glassBottom]);
  const gm = onWall(WIDE, [SEEN.mullion, SEEN.glassBottom])[0];
  const gb = gl[1];
  const gh = 0.78;
  const gw = gr[0] - gl[0];
  const pane = new THREE.PlaneGeometry(gw, gh);
  add(pane, M.glass, (gl[0] + gr[0]) / 2, gb + gh / 2, WALL + 0.012);
  const fr = 0.055;
  box(gw + fr * 2, fr, 0.05, (gl[0] + gr[0]) / 2, gb - fr, WALL + 0.025, M.dark);
  box(gw + fr * 2, fr, 0.05, (gl[0] + gr[0]) / 2, gb + gh, WALL + 0.025, M.dark);
  box(fr, gh, 0.05, gl[0] - fr / 2, gb, WALL + 0.025, M.dark);
  box(fr, gh, 0.05, gr[0] + fr / 2, gb, WALL + 0.025, M.dark);
  box(0.035, gh, 0.04, gm, gb, WALL + 0.025, M.dark);
  box(gw + 0.3, 0.03, 0.11, (gl[0] + gr[0]) / 2, gb - fr - 0.03, WALL + 0.055, M.dark);

  // ── the desk: 75 cm to its top; two pedestals, a kneehole between, drawers on the right ──
  const dw = DESK.r - DESK.l;
  const dd = DESK.front - WALL - 0.01;
  const dz = (DESK.front + WALL + 0.01) / 2;
  box(dw + 0.06, DESK.top, dd + 0.04, 0, DESK.h - DESK.top, dz + 0.01, M.desk);
  const body = DESK.h - DESK.top;
  for (const [x0, x1] of [[DESK.l, DESK.l + 0.46], [DESK.r - 0.46, DESK.r]]) {
    box(x1 - x0, body - 0.06, dd - 0.04, (x0 + x1) / 2, 0.06, dz - 0.01, M.desk);
    box(x1 - x0 + 0.01, 0.06, dd - 0.02, (x0 + x1) / 2, 0, dz - 0.01, M.dark); // plinth
  }
  box(dw - 0.92, 0.3, 0.02, 0, body - 0.36, WALL + 0.12, M.dark); // modesty panel
  for (let i = 0; i < 3; i++) {
    box(0.38, 0.17, 0.016, DESK.r - 0.23, 0.12 + i * 0.2, DESK.front - 0.022, M.dark);
    add(new THREE.SphereGeometry(0.014, 10, 8), M.brass, DESK.r - 0.23, 0.205 + i * 0.2, DESK.front - 0.006);
  }
  box(0.38, 0.56, 0.016, DESK.l + 0.23, 0.12, DESK.front - 0.022, M.dark);
  add(new THREE.SphereGeometry(0.014, 10, 8), M.brass, DESK.l + 0.39, 0.42, DESK.front - 0.006);

  // ── the chair: seat at 45 cm, back to 92, on four legs that stand on the floor; pushed in
  // under the desk and turned a little, where the painting shows its back rail ──
  const ct = onY(WIDE, SEEN.chairTop, 0.9);
  const chair = new THREE.Group();
  chair.position.set(ct[0] - 0.02, 0, ct[2] + 0.02);
  chair.rotation.y = 0.24;
  group.add(chair);
  const sw = 0.44;
  const sd = 0.42;
  box(sw, 0.035, sd, 0, SEAT - 0.035, -sd / 2, M.chair, chair);
  for (const [x, z, h] of [[-sw / 2 + 0.025, -sd + 0.025, SEAT - 0.035], [sw / 2 - 0.025, -sd + 0.025, SEAT - 0.035], [-sw / 2 + 0.025, -0.022, 0.92], [sw / 2 - 0.025, -0.022, 0.92]])
    box(0.04, h, 0.04, x, 0, z, M.chair, chair);
  box(sw - 0.05, 0.085, 0.028, 0, 0.835, -0.022, M.chair, chair); // top rail
  box(sw - 0.05, 0.045, 0.024, 0, 0.5, -0.022, M.chair, chair);
  for (let i = -1; i <= 1; i++) box(0.05, 0.3, 0.016, i * 0.105, 0.54, -0.022, M.chair, chair); // slats
  box(sw - 0.05, 0.03, 0.03, 0, 0.2, -sd + 0.025, M.chair, chair); // stretchers
  box(0.03, 0.03, sd - 0.05, -sw / 2 + 0.025, 0.16, -sd / 2, M.chair, chair);
  box(0.03, 0.03, sd - 0.05, sw / 2 - 0.025, 0.16, -sd / 2, M.chair, chair);

  // ── on the desk ──
  const b = F.book.map((p) => onY(F, p, DESK.h + 0.022)); // the pages, where THIS cut's painting has them
  const pages = new THREE.BufferGeometry();
  pages.setAttribute("position", new THREE.BufferAttribute(new Float32Array([...b[3], ...b[2], ...b[1], ...b[0]]), 3));
  pages.setAttribute("normal", new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  pages.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(8), 2));
  pages.setIndex([0, 1, 2, 0, 2, 3]);
  add(pages, M.book, 0, 0, 0);
  const w0 = onY(WIDE, WIDE.book[0], DESK.h); // (its thickness: a cover and block under the pages)
  const w2 = onY(WIDE, WIDE.book[2], DESK.h);
  box(Math.abs(w2[0] - w0[0]) - 0.02, 0.02, Math.abs(w2[2] - w0[2]) - 0.02, (w0[0] + w2[0]) / 2, DESK.h, (w0[2] + w2[2]) / 2, M.paper);
  const at = (key) => onY(WIDE, SEEN[key], DESK.h);
  const mug = at("mug");
  tube(0.042, 0.034, 0.1, mug[0], DESK.h, mug[2], M.tin);
  const cup = at("cup");
  tube(0.042, 0.038, 0.1, cup[0], DESK.h, cup[2], M.clay);
  for (const [dx, dzz, lean] of [[-0.012, 0.0, 0.12], [0.012, 0.008, -0.1], [0.0, -0.012, 0.03]]) {
    const pen = tube(0.005, 0.005, 0.17, cup[0] + dx, DESK.h + 0.02, cup[2] + dzz, M.pencil, group, 6);
    pen.rotation.z = lean;
  }
  const er = at("eraser");
  box(0.05, 0.016, 0.024, er[0], DESK.h, er[2], M.paper).rotation.y = 0.5;
  const pl = at("papersL");
  box(0.21, 0.012, 0.28, Math.max(pl[0], DESK.l + 0.14), DESK.h, pl[2], M.paper).rotation.y = 0.18;
  const pr = at("papersR");
  box(0.2, 0.01, 0.13, pr[0] + 0.03, DESK.h, pr[2] + 0.06, M.paper).rotation.y = -0.12;
  const pc = at("pencil");
  const pencil = add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.17, 6), M.pencil, pc[0] - 0.02, DESK.h + 0.005, pc[2]);
  pencil.rotation.set(Math.PI / 2, 0, 0.5);
  // the lamp: a weighted base, a jointed arm, a shade tipped toward the page, its bulb lit
  tube(0.075, 0.085, 0.028, lampAt[0], DESK.h, lampAt[2], M.brass, group, 24);
  // (two arm pieces from the base to an elbow out to the right, and from the elbow to the shade)
  const strut = (a, b_) => {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b_);
    const m = add(new THREE.CylinderGeometry(0.009, 0.009, va.distanceTo(vb), 8), M.brass, (a[0] + b_[0]) / 2, (a[1] + b_[1]) / 2, (a[2] + b_[2]) / 2);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.sub(va).normalize());
  };
  const elbow = [lampAt[0] + 0.09, (DESK.h + lampHead.y) / 2 + 0.02, lampAt[2]];
  strut([lampAt[0], DESK.h + 0.02, lampAt[2]], elbow);
  strut(elbow, [lampHead.x + 0.05, lampHead.y + 0.03, lampHead.z]);
  add(new THREE.SphereGeometry(0.018, 10, 8), M.brass, elbow[0], elbow[1], elbow[2]);
  const shade = add(new THREE.CylinderGeometry(0.035, 0.115, 0.13, 24, 1, true), material(null, [0.42, 0.39, 0.21], { side: THREE.DoubleSide }), lampHead.x, lampHead.y, lampHead.z);
  shade.rotation.set(0.15, 0, 0.42);
  add(new THREE.SphereGeometry(0.034, 14, 10), M.bulb, lampHead.x - 0.012, lampHead.y - 0.03, lampHead.z + 0.01);

  // ── on the wall: a shelf of books left of the window, a cloth on its hook to the right ──
  const sh = onWall(WIDE, SEEN.shelf);
  const shelfY = sh[1];
  box(0.62, 0.028, 0.2, sh[0], shelfY, WALL + 0.1, M.dark);
  box(0.03, 0.14, 0.16, sh[0] - 0.22, shelfY - 0.14, WALL + 0.08, M.dark);
  box(0.03, 0.14, 0.16, sh[0] + 0.22, shelfY - 0.14, WALL + 0.08, M.dark);
  let bx = sh[0] - 0.28;
  for (let i = 0; i < 9; i++) {
    const w = 0.036 + (i % 3) * 0.011;
    const hgt = 0.2 + ((i * 7) % 5) * 0.014;
    box(w, hgt, 0.15, bx + w / 2, shelfY + 0.028, WALL + 0.095, M.spines[i % M.spines.length]).rotation.z = i === 8 ? 0.16 : 0;
    bx += w + 0.004;
  }
  const tw = onWall(WIDE, SEEN.towel);
  box(0.22, 0.03, 0.03, tw[0], tw[1] + 0.12, WALL + 0.015, M.dark);
  box(0.16, 0.46, 0.022, tw[0], tw[1] - 0.36, WALL + 0.03, M.cloth);

  // ── the camera's way in: through the doorway, across the room, down into F ──
  let lastCrop = null;
  function keysFor() {
    const crop = end?.() ?? { left: 0, top: 0, width: F.W, height: F.H };
    lastCrop = crop;
    const f = fwdOf(F);
    return [
      // from the top of the steps, the desk and its lamp seen through the open door
      { p: 0.875, pos: [0, sill + 1.5, 4.7], target: [0, sill + 0.95, 0], tan: tanHalf(27) },
      // in the room, past the chair's side of the desk
      { p: 0.935, pos: [0.02, sill + 1.55, 2.5], target: [0, sill + 0.78, -0.1], tan: tanHalf(27) },
      // F: the part of the notebook painting Chapter 02's own camera shows on arrival
      { p: 1, pos: [F.pos[0], F.pos[1] + sill, F.pos[2]], target: [F.pos[0] + f.x * 4, F.pos[1] + sill + f.y * 4, F.pos[2] + f.z * 4],
        th: crop.height / 2 / F.f, cx: (crop.left + crop.width / 2 - F.W / 2) / F.f, cy: -(crop.top + crop.height / 2 - F.H / 2) / F.f, rest: true },
    ];
  }

  return {
    group,
    keys: keysFor(),
    keysFor,
    /** Where F's painting lies on the last frame, in screen uv (y up): [x0, y0, x1, y1]. */
    plateRect: () => (lastCrop ? [-lastCrop.left / lastCrop.width, 1 - (F.H - lastCrop.top) / lastCrop.height, (F.W - lastCrop.left) / lastCrop.width, 1 + lastCrop.top / lastCrop.height] : [0, 0, 1, 1]),
    /** 0 → 1 as the painting is laid over the room (the lens settling into F). */
    settle: (P) => smooth(clamp((P - SETTLE[0]) / (SETTLE[1] - SETTLE[0]))),
    /** 0 outside, 1 once the lens is through the door. */
    inside: (P) => smooth(clamp((P - 0.89) / 0.035)),
    update(P, seconds) {
      common.uMix.value = smooth(clamp((P - SETTLE[0]) / (SETTLE[1] - SETTLE[0])));
      common.uTime.value = seconds;
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of made) m.dispose();
      common.tF.value.dispose();
      common.tWin.value.dispose();
    },
  };
}
