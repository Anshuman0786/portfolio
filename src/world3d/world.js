// The real-time world of Chapter 01 and the way into Chapter 02: the Blender scene exported as
// one GLB (public/media/3d/observatory.glb, see 3d/observatory/scripts/export_web.py), drawn with
// the shaders in materials.js and filmed by the camera of path.js.
//
// This module is loaded on demand (it carries three.js): nothing here is in the first download.
// A frame is drawn from P alone (the journey's progress, 0…1) plus a clock for wind, clouds and
// the lantern, so stopping anywhere leaves a living, valid picture, and scrolling back replays
// the same frames in reverse.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { makeMaterials, makeSky, makePost, makeFxaa, makeDust, sharedUniforms } from "./materials.js";
import { stations, frameAt, gateAngle, groundAt, BEATS, clamp } from "./path.js";
import { buildStudy } from "./study.js";

import { media } from "../lib/media.js";

/**
 * Asset tiers: which files are fetched. `lite` is the phone's: a lighter GLB (coarser ground,
 * only the far boulder meshes) and 1K textures.
 */
export const TIERS = {
  full: { file: "observatory", res: "2k" },
  lite: { file: "observatory-lite", res: "1k" },
};

/**
 * Graphics quality: what is drawn with those files. It can change while the world is running.
 *   dpr       most device pixels per CSS pixel
 *   msaa      multisampling of the scene (geometry edges, and smooth foliage edges)
 *   ssao      contact shade in creases and where things meet the ground
 *   shadow    shadow map size
 *   density   share of the plants and far rocks that are drawn
 *   ss        supersampling on a 1× screen; aniso: texture filtering at grazing angles; dust: motes
 * Every level has the ink and the final anti-aliasing pass: without them it is not the picture.
 */
export const QUALITY = {
  low: { dpr: 1, ss: 1, msaa: 0, ssao: false, shadow: 1024, density: 0.5, aniso: 4, dust: 0.3, floor: 0.6 },
  medium: { dpr: 1.25, ss: 1, msaa: 4, ssao: false, shadow: 2048, density: 0.8, aniso: 8, dust: 0.6, floor: 0.7 },
  // (ss: on a screen of one device pixel per CSS pixel, High draws a quarter more pixels each
  // way and scales down: finer ink and steadier texture detail than the native grid can hold)
  high: { dpr: 1.5, ss: 1.25, msaa: 4, ssao: true, shadow: 4096, density: 1, aniso: 16, dust: 1, floor: 0.8 },
};
const ORDER = ["low", "medium", "high"];

// plain float geometry in world space: the GLB is quantised (integer positions under a scaled
// node), which is right for the download and awkward for hinges, instancing and wind
function baked(mesh) {
  mesh.updateWorldMatrix(true, false);
  const g = mesh.geometry;
  const out = new THREE.BufferGeometry();
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  for (const name of ["position", "normal", "color"]) {
    const a = g.attributes[name];
    if (!a) continue;
    const arr = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i);
      if (name === "position") v.applyMatrix4(mesh.matrixWorld);
      else if (name === "normal") v.applyMatrix3(nm).normalize();
      arr[i * 3] = v.x;
      arr[i * 3 + 1] = v.y;
      arr[i * 3 + 2] = v.z;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  }
  if (g.attributes.uv) {
    const a = g.attributes.uv;
    const arr = new Float32Array(a.count * 2);
    for (let i = 0; i < a.count; i++) {
      arr[i * 2] = a.getX(i);
      arr[i * 2 + 1] = a.getY(i);
    }
    out.setAttribute("uv", new THREE.BufferAttribute(arr, 2));
  }
  out.setIndex(g.index);
  for (const gr of g.groups) out.addGroup(gr.start, gr.count, gr.materialIndex);
  return out;
}

// three upright cards crossed through one stem, showing one cell of the foliage atlas
// (3 columns × 2 rows); `w`, `h` in metres, the base on the ground
function cards(cell, w, h) {
  const u0 = (cell % 3) / 3;
  const v1 = 1 - Math.floor(cell / 3) / 2;
  const pos = [];
  const uv = [];
  const nrm = [];
  const idx = [];
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3 + 0.3;
    const dx = (Math.cos(a) * w) / 2;
    const dz = (Math.sin(a) * w) / 2;
    const o = pos.length / 3;
    pos.push(-dx, 0, -dz, dx, 0, dz, dx, h, dz, -dx, h, -dz);
    uv.push(u0 + 0.004, v1 - 0.5 + 0.004, u0 + 1 / 3 - 0.004, v1 - 0.5 + 0.004, u0 + 1 / 3 - 0.004, v1 - 0.004, u0 + 0.004, v1 - 0.004);
    nrm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const rand = (i) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Build the world on `canvas`.
 *   tier       "full" | "lite": which files
 *   quality    "low" | "medium" | "high": where to start; it then adapts unless `auto` is false
 *   onQuality  (name) => void, called when the level in use changes
 *   portrait   upright framing (the Pocket Cut)
 *   plate      "desktop" | "mobile": which notebook painting the journey ends on
 *   size       [width, height] of the stage in CSS pixels, for the first frame
 *   onProgress (part, fraction): "geometry" | "textures" | "shaders" | "frame", each 0…1, as
 *              that part of getting ready actually completes (the loading screen's bar)
 *   end        () => { left, top, width, height } in the notebook painting's pixels: the part of
 *              it the next chapter's camera shows on arrival. The journey ends on exactly that.
 * Resolves to { render(P, seconds, dt), resize(w, h), setQuality(name, auto), frame(P), dispose, stats }.
 */
export async function createWorld(canvas, { tier = "full", quality = "high", auto = true, onQuality, onProgress = () => {}, size, portrait = false, end, plate: plateName = "desktop" } = {}) {
  const files = TIERS[tier] ?? TIERS.full;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // colours are authored for the screen; nothing converts them
  renderer.autoClear = true;
  if (!renderer.capabilities.isWebGL2) {
    renderer.dispose();
    throw new Error("WebGL 2 is not available");
  }

  const [gltf, meta] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(media.world3d(`${files.file}.glb`), (e) => onProgress("geometry", Math.min(0.95, e.loaded / (e.total || 3.3e6)))),
    fetch(media.world3d("scatter.json")).then((r) => {
      if (!r.ok) throw new Error(`scatter.json: ${r.status}`);
      return r.json();
    }),
  ]);

  onProgress("geometry", 1);
  // every texture the first frame needs is asked for while the scene is built (below): this
  // counts them in, so nothing is shown with a surface still waiting for its picture
  const manager = new THREE.LoadingManager();
  const texturesIn = new Promise((resolve) => {
    manager.onProgress = (_url, n, total) => onProgress("textures", (n / total) * 0.98);
    manager.onLoad = resolve;
    manager.onError = (url) => console.warn("[unfinished:world3d] a texture did not load:", url);
  });
  const shared = sharedUniforms(meta);
  const mats = makeMaterials(shared, files.res, manager);
  const scene = new THREE.Scene();
  const outside = new THREE.Group(); // everything but the study
  outside.name = "Outside";
  scene.add(outside);
  const disposables = [];
  const keep = (g) => (disposables.push(g), g);
  const matsOf = (mesh) => (Array.isArray(mesh.material) ? mesh.material.map((m) => mats.get(m.name)) : mats.get(mesh.material.name));
  const byName = {};
  gltf.scene.traverse((o) => (byName[o.name.replace(/\.\d+$/, "")] = o));

  // GLTFLoader splits a multi-material mesh into a Group of single-material meshes
  const meshesOf = (o) => {
    const list = [];
    o.traverse((m) => m.isMesh && list.push(m));
    return list;
  };
  const addStatic = (name, parent = outside) => {
    const group = new THREE.Group();
    group.name = name;
    for (const m of meshesOf(byName[name])) group.add(new THREE.Mesh(keep(baked(m)), matsOf(m)));
    parent.add(group);
    return group;
  };

  addStatic("Observatory");
  for (const n of ["Terrain_Near", "Terrain_Far", "Mountain_Ranges"]) addStatic(n);

  // the door leaf hangs on a pivot at its hinge line; only the pivot turns
  const hinge = new THREE.Group();
  hinge.position.set(...meta.hinge);
  outside.add(hinge);
  const leaf = addStatic("Gate_Leaf", hinge);
  leaf.position.set(-meta.hinge[0], -meta.hinge[1], -meta.hinge[2]);

  // ── scattered rocks and plants: one InstancedMesh per source mesh ──
  const study = buildStudy(meta, { end, plate: plateName, manager, tex: mats.raw, res: files.res });
  let keys = stations(meta, study.keys, portrait);
  const trail = Array.from({ length: 120 }, (_, i) => frameAt(keys, (i / 119) * BEATS.rest, 16 / 9).pos);
  const nearTrail = (x, z) => {
    let best = Infinity;
    for (const p of trail) best = Math.min(best, (p[0] - x) ** 2 + (p[2] - z) ** 2);
    return Math.sqrt(best);
  };
  const M = new THREE.Matrix4();
  const P3 = new THREE.Vector3();
  const Q4 = new THREE.Quaternion();
  const S3 = new THREE.Vector3();
  const thinned = []; // instanced meshes whose count follows the quality's density: { im, total }
  const foliage = []; // card meshes: their material depends on multisampling
  let instances = 0;
  let triangles = 0;
  let seed = 0;
  // `thin`: these may be drawn in part at lower quality. Their order is shuffled once, so drawing
  // the first n of them thins the whole field evenly.
  const place = (geo, material, list, thin) => {
    if (!list.length) return null;
    if (thin) list = list.map((a) => [rand(seed++), a]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
    const im = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((a, i) => {
      M.compose(P3.set(a[0], a[1], a[2]), Q4.set(a[3], a[4], a[5], a[6]), S3.set(a[7], a[8], a[9]));
      im.setMatrixAt(i, M);
    });
    im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false;
    outside.add(im);
    if (thin) thinned.push({ im, total: list.length });
    instances += list.length;
    triangles += (geo.index.count / 3) * list.length;
    return im;
  };
  const instanced = (srcName, list, thin = false) => {
    const src = byName[srcName];
    if (!src) return;
    for (const m of meshesOf(src)) place(keep(baked(m)), matsOf(m), list, thin);
  };
  for (const [base, { at }] of Object.entries(meta.scatter)) {
    if (base.includes("Boulder")) {
      // five of the nine kinds are Poly Haven's scanned boulder; the rest keep the scene's own cut
      // blocks, in the same stone. Detail by distance from the camera's path: what it passes
      // close to is the fuller mesh. (The phone's file carries only the far meshes.)
      const src = [0, 2, 3, 5, 7].includes(Number(base.slice(-1))) && byName.SRC_BoulderScan_far ? "SRC_BoulderScan" : base;
      const near = [];
      const far = [];
      const always = [];
      for (const a of at) {
        const d = nearTrail(a[0], a[2]) - Math.max(a[7], a[9]);
        if (d < 22) near.push(a);
        else if (d < 60) always.push(a);
        else far.push(a);
      }
      const hasMid = !!byName[`${src}_mid`];
      if (hasMid) instanced(`${src}_mid`, near);
      instanced(`${src}_far`, hasMid ? always : [...near, ...always]);
      instanced(`${src}_far`, far, true);
    } else if (base.includes("Grass")) {
      // dry grass: Poly Haven's clumps on crossed cards
      const i = Number(base.slice(-1));
      const im = place(keep(cards(i, 0.95 + 0.14 * i, 0.95 + 0.14 * i)), mats.foliage(true), at, true);
      if (im) foliage.push(im);
    } else if (base.endsWith("_Leaves")) {
      // scrub: drawn leaf clumps on cards over the bush's own twigs
      const im = place(keep(cards(4 + (Number(base.slice(-8, -7)) % 2), 1.7, 1.7)), mats.foliage(true), at, false);
      if (im) foliage.push(im);
    } else instanced(base, at, base.includes("Twig") || base.includes("Pebble"));
  }
  // cards are drawn last and leave no depth behind: the ink and the contact shade are made from
  // depth, and a hard line round every blade is exactly the jagged vegetation to avoid. The
  // cards' own textures carry their drawn edge.
  for (const im of foliage) {
    im.renderOrder = 5;
    im.material.depthWrite = false;
  }

  // ── sky ──
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(1, 48, 24)), makeSky(shared, mats.sky()));
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  outside.add(sky);

  // the lantern's halo: a soft additive disc that always faces the lens
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: haloTexture(), color: 0xffb060, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }),
  );
  halo.position.set(...meta.lantern);
  halo.scale.setScalar(1.5);
  halo.renderOrder = 6;
  outside.add(halo);

  // dust motes: one set of points, wrapped round the lens by their shader
  const DUST = 900;
  const dustGeo = keep(new THREE.BufferGeometry());
  {
    const pos = new Float32Array(DUST * 3);
    const sd = new Float32Array(DUST);
    for (let i = 0; i < DUST; i++) {
      pos[i * 3] = rand(i * 3 + 1) * 70;
      pos[i * 3 + 1] = rand(i * 3 + 2) * 26;
      pos[i * 3 + 2] = rand(i * 3 + 3) * 70;
      sd[i] = rand(i + 0.5);
    }
    dustGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    dustGeo.setAttribute("aSeed", new THREE.BufferAttribute(sd, 1));
  }
  const dust = new THREE.Points(dustGeo, makeDust(shared));
  dust.frustumCulled = false;
  dust.renderOrder = 7;
  outside.add(dust);

  scene.add(study.group);

  // ── one static shadow map, from the key light, over the hilltop ──
  let shadowRT = null;
  const shadowCam = new THREE.OrthographicCamera(-46, 46, 46, -46, 1, 400);
  const hill = new THREE.Vector3(0, meta.plateau + 2, 4);
  shadowCam.position.copy(hill).addScaledVector(shared.uKey.value, 200);
  shadowCam.lookAt(hill);
  shadowCam.updateMatrixWorld();
  shadowCam.updateProjectionMatrix();
  const depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  let shadowDirty = true;
  const depthTarget = (old, size) => {
    if (old && old.width === size) return old;
    old?.depthTexture.dispose();
    old?.dispose();
    const t = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType) });
    t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter;
    return t;
  };
  const drawDepth = (rtx, cam, matrix) => {
    const hide = [sky, halo, dust, study.group, ...foliage];
    const was = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    const out = outside.visible;
    outside.visible = true;
    scene.overrideMaterial = depthMat;
    renderer.setRenderTarget(rtx);
    renderer.clear();
    renderer.render(scene, cam);
    scene.overrideMaterial = null;
    outside.visible = out;
    hide.forEach((o, i) => (o.visible = was[i]));
    matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  };
  function drawShadow(size) {
    shadowDirty = false;
    shadowRT = depthTarget(shadowRT, size);
    drawDepth(shadowRT, shadowCam, shared.uShadowM.value);
    shared.uShadow.value = shadowRT.depthTexture;
    shared.uShadowTexel.value = 1 / size;
    shared.uShadowR.value.x = Math.max(2.5, 0.2 / (92 / size));
    near.at = null; // and the one that follows the lens, at its next frame
  }
  // The second shadow map travels with the lens: everything within about 75 m of it (the
  // foreground rocks of the opening, the basin's outcrops on the way) casts a shadow too. The
  // scene is static, so it is redrawn only when the lens has gone 18 m from where it was drawn.
  const near = { rt: null, cam: new THREE.OrthographicCamera(-78, 78, 78, -78, 1, 500), at: null, size: 0 };
  function followShadow(pos, size) {
    if (near.at && near.size === size && Math.hypot(pos[0] - near.at[0], pos[2] - near.at[1]) < 18) return;
    near.rt = depthTarget(near.rt, size);
    near.size = size;
    // snapped to whole texels of ground so its edges do not shimmer between redraws
    const step = 156 / size;
    near.at = [pos[0], pos[2]];
    const c = new THREE.Vector3(Math.round(pos[0] / step) * step, groundY(pos[0], pos[2]), Math.round(pos[2] / step) * step);
    near.cam.position.copy(c).addScaledVector(shared.uKey.value, 220);
    near.cam.lookAt(c);
    near.cam.updateMatrixWorld();
    near.cam.updateProjectionMatrix();
    drawDepth(near.rt, near.cam, shared.uShadowM2.value);
    shared.uShadow2.value = near.rt.depthTexture;
    shared.uShadowTexel2.value = 1 / size;
    shared.uShadowR.value.y = Math.max(2.5, 0.2 / (156 / size));
  }
  const groundY = (x, z) => groundAt(meta.ground, x, z);

  // ── the picture: scene → target (colour + depth, multisampled)
  //                 → plate pass (contact shade, ink, paper) → second target
  //                 → anti-aliasing pass → screen ──
  const camera = new THREE.PerspectiveCamera();
  const NEAR = 0.12;
  const FAR = 12000;
  let rt = null;
  let rt2 = null;
  const post = makePost();
  post.uniforms.uNear.value = NEAR;
  post.uniforms.uFar.value = FAR;
  const fxaa = makeFxaa();
  const quadGeo = keep(new THREE.PlaneGeometry(2, 2));
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const plate = new THREE.Scene();
  plate.add(new THREE.Mesh(quadGeo, post));
  const smooth = new THREE.Scene();
  smooth.add(new THREE.Mesh(quadGeo, fxaa));
  plate.children[0].frustumCulled = smooth.children[0].frustumCulled = false;

  let width = 1;
  let height = 1;
  let level = QUALITY[quality] ? quality : "high";
  let q = QUALITY[level];
  let adaptive = auto;
  let ceiling = level; // adapting never goes above where it was told to start
  let scale = 1; // adaptive: the share of the quality's pixels actually drawn
  let slow = 0;
  let fast = 0;
  let lastDrop = 0;
  let drops = 0;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  function apply() {
    q = QUALITY[level];
    for (const t of thinned) t.im.count = Math.max(1, Math.ceil(t.total * q.density));
    for (const im of foliage) {
      im.material = mats.foliage(q.msaa > 0);
      im.material.depthWrite = false;
    }
    if (!!post.defines.SSAO !== q.ssao) {
      if (q.ssao) post.defines.SSAO = 1;
      else delete post.defines.SSAO;
      post.needsUpdate = true;
    }
    mats.setAnisotropy(Math.min(q.aniso, maxAniso));
    dustGeo.setDrawRange(0, Math.round(DUST * q.dust));
    shadowDirty = true;
    onQuality?.(level);
  }
  function target() {
    const device = window.devicePixelRatio || 1;
    const dpr = Math.min(device, q.dpr) * (device < 1.3 ? q.ss : 1) * scale;
    const w = Math.max(2, Math.round(width * dpr));
    const h = Math.max(2, Math.round(height * dpr));
    if (rt && rt.width === w && rt.height === h && rt.samples === q.msaa) return;
    rt?.depthTexture?.dispose();
    rt?.dispose();
    rt2?.dispose();
    rt = new THREE.WebGLRenderTarget(w, h, { samples: q.msaa, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
    rt2 = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    post.uniforms.tColor.value = rt.texture;
    post.uniforms.tDepth.value = rt.depthTexture;
    post.uniforms.uRes.value.set(w, h);
    post.uniforms.uInkPx.value = Math.max(1, (h / 1080) * 1.45);
    dust.material.uniforms.uPx.value = h;
    fxaa.uniforms.tColor.value = rt2.texture;
    fxaa.uniforms.uRes.value.set(w, h);
  }
  // hold the frame rate: first shed pixels, then a whole level; take them back after a long easy
  // run, but never above the starting level and not again and again
  function adapt(dt, now) {
    if (!(dt > 0 && dt < 250)) return;
    if (dt > 21) (slow++, (fast = 0));
    else if (dt < 14.5) (fast++, (slow = Math.max(0, slow - 1)));
    // The level itself is chosen before the world is first shown (calibrate, below). On the way
    // only the number of pixels moves, a twentieth at a time, which the eye does not catch; a
    // whole level is given up only if that is not nearly enough, for a long stretch.
    if (slow > 30) {
      slow = 0;
      if (scale > q.floor) scale = Math.max(q.floor, scale - 0.05);
      else if (adaptive && level !== "low" && ++drops > 5) {
        level = ORDER[ORDER.indexOf(level) - 1];
        scale = 1;
        lastDrop = now;
        drops = 0;
        apply();
      }
    }
    if (fast > 300) {
      fast = 0;
      drops = 0;
      if (scale < 1) scale = Math.min(1, scale + 0.05);
    }
  }

  const T = new THREE.Vector3();
  function aim(f) {
    camera.position.set(f.pos[0], f.pos[1], f.pos[2]);
    camera.up.set(0, 1, 0);
    camera.lookAt(T.set(f.target[0], f.target[1], f.target[2]));
    camera.updateMatrixWorld();
    const aspect = width / height;
    const hh = f.th * NEAR;
    const hw = hh * aspect;
    const cx = f.cx * NEAR;
    const cy = f.cy * NEAR;
    camera.projectionMatrix.makePerspective(cx - hw, cx + hw, cy + hh, cy - hh, NEAR, FAR);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  let lastP = -1;
  let frames = 0;
  apply();
  // (assigned below; hoisted so the readying steps after it can draw)
  let api = null;
  api = {
    meta,
    stats: {
      instances,
      triangles: Math.round(triangles),
      get scale() { return scale; },
      get frames() { return frames; },
      get quality() { return level; },
      get pixels() { return rt ? [rt.width, rt.height] : [0, 0]; },
      get drawn() { return renderer.info.render.triangles; },
    },
    shared, // (the uniforms every surface shares: read by tests and the tools in 3d/tools)
    textures: () => mats.list(),
    scene,
    frame: (P) => frameAt(keys, P, width / height),
    /** Draw the frame for progress P at clock time `seconds`; `dt` (ms) feeds the adaptive quality. */
    render(P, seconds, dt = 16) {
      if (renderer.getContext().isContextLost()) return false;
      adapt(dt, seconds);
      target();
      if (shadowDirty) drawShadow(q.shadow);
      const f = frameAt(keys, P, width / height);
      if (f.pos[2] > 3.0) followShadow(f.pos, Math.min(q.shadow, 2048));
      aim(f);
      shared.uTime.value = seconds;
      shared.uLens.value = Math.min(1, f.th / 0.34); // 1 through the approach's lens, about a third through the opening's
      const inside = study.inside(P);
      shared.uLanternI.value = 0.75 + 0.5 * clamp((P - 0.6) / 0.15) + 0.08 * Math.sin(seconds * 5.1) * Math.sin(seconds * 1.7);
      halo.material.opacity = (0.2 + 0.04 * Math.sin(seconds * 5.1)) * (1 - inside);
      hinge.rotation.y = gateAngle(P);
      study.update(P, seconds, camera, width / height);
      study.group.visible = P > BEATS.steps;
      // the room is real geometry, drawn and graded like everything outside; only as the lens
      // settles into its last frame, which is Chapter 02's painting, do the ink, the contact
      // shade and the grade stand down, so that frame is the painting and nothing over it
      const settle = study.settle(P);
      post.uniforms.uInk.value = (1 - 0.3 * inside) * (1 - settle);
      post.uniforms.uAO.value = 1 - settle;
      post.uniforms.uGrade.value = (1 - 0.5 * inside) * (1 - settle);
      dust.material.uniforms.uAmount.value = 1 - inside;
      post.uniforms.uProj.value = rt.height / 2 / f.th;
      post.uniforms.uPlate.value.fromArray(study.plateRect());
      post.uniforms.uPlateMix.value = settle ** 3;
      // once the lens is past the door nothing outside can be in the frame
      outside.visible = f.pos[2] > 3.0;
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(rt2);
      renderer.render(plate, ortho);
      renderer.setRenderTarget(null);
      renderer.render(smooth, ortho);
      lastP = P;
      frames++;
      return true;
    },
    resize(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      keys = stations(meta, study.keysFor(width / height), portrait); // the last frame follows the stage's shape
      lastP = -1;
    },
    /**
     * Before the reveal: draw the opening frame for a moment and, if this machine cannot hold it
     * at the starting level, step down until it can. Resolves with the level settled on.
     */
    async calibrate() {
      if (!adaptive) return level;
      for (let round = 0; round < 2; round++) {
        const times = [];
        let last = 0;
        await new Promise((resolve) => {
          const tick = (now) => {
            if (last) times.push(now - last);
            last = now;
            api.render(0, now / 1000, 0);
            if (times.length < 22 && !document.hidden) requestAnimationFrame(tick);
            else resolve();
          };
          requestAnimationFrame(tick);
        });
        times.sort((a, b) => a - b);
        const median = times[times.length >> 1] ?? 16;
        if (median < 21 || level === "low") break;
        level = ORDER[ORDER.indexOf(level) - 1];
        ceiling = level;
        apply();
      }
      slow = fast = 0;
      return level;
    },
    /** Choose a level. `auto` true lets it adapt downward from there (and back up to it). */
    setQuality(name, auto = false) {
      if (!QUALITY[name]) return;
      adaptive = auto;
      ceiling = name;
      drops = 0;
      scale = 1;
      slow = fast = 0;
      if (name !== level) {
        level = name;
        apply();
      }
    },
    get lastP() {
      return lastP;
    },
    dispose() {
      for (const g of disposables) g.dispose();
      mats.dispose();
      study.dispose();
      sky.material.dispose();
      halo.material.map.dispose();
      halo.material.dispose();
      post.dispose();
      fxaa.dispose();
      depthMat.dispose();
      shadowRT?.depthTexture.dispose();
      shadowRT?.dispose();
      near.rt?.depthTexture.dispose();
      near.rt?.dispose();
      dust.material.dispose();
      rt?.depthTexture?.dispose();
      rt?.dispose();
      rt2?.dispose();
      renderer.dispose(); // (the context is left to the browser: the canvas may be given a world again)
    },
  };
  canvas.addEventListener("webglcontextrestored", () => (shadowDirty = true));
  // ── ready to be shown: textures in, every shader compiled, the first frame drawn ──
  if (size) api.resize(size[0], size[1]);
  await Promise.race([texturesIn, new Promise((r) => setTimeout(r, 12000))]);
  onProgress("textures", 1);
  target();
  aim(frameAt(keys, 0, width / height));
  study.group.visible = true; // (so the room's shaders are compiled now, not at the door)
  try {
    await renderer.compileAsync(scene, camera);
  } catch {
    /* an older driver: the first frame below compiles them instead */
  }
  onProgress("shaders", 1);
  api.render(0, 0, 0);
  onProgress("frame", 0.5);
  return api;
}

function haloTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
