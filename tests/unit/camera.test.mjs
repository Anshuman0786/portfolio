// Pure camera geometry (THE_UNFINISHED_V2 §3.2). Run: node --test tests/unit/
import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../../src/motion/camera.js";

const W = C.ART_W;
const H = C.ART_H;
const VIEWPORTS = [
  [320, 568], [390, 844], [768, 1024], [1024, 768], [1348, 926], [1440, 900], [1920, 1080], [2560, 1080], [1366, 600],
];
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test("cover camera always fills the viewport, at any target and zoom", () => {
  for (const [vw, vh] of VIEWPORTS) {
    for (const [x, y] of [[0, 0], [W, H], [W / 2, H / 2], [1345, 455], [1500, 540]]) {
      for (const zoom of [0.5, 1, 1.35, 2.5]) {
        const c = C.camera(W, H, vw, vh, { x, y, zoom });
        const tl = C.project(c, 0, 0);
        const br = C.project(c, W, H);
        assert.ok(tl.x <= 1e-6 && tl.y <= 1e-6, "top-left inside");
        assert.ok(br.x >= vw - 1e-6 && br.y >= vh - 1e-6, "bottom-right inside");
        assert.ok(c.k >= C.coverK(W, H, vw, vh) - 1e-9, "never below cover");
      }
    }
  }
});

test("world → screen → world round-trips", () => {
  for (const [vw, vh] of VIEWPORTS) {
    const c = C.camera(W, H, vw, vh, { x: 830, y: 352, zoom: 1.4 });
    for (const [x, y] of [[0, 0], [545, 115], [1117, 555], [W, H]]) {
      const s = C.project(c, x, y);
      const w = C.unproject(c, s.x, s.y);
      near(w.x, x, 1e-9);
      near(w.y, y, 1e-9);
    }
  }
});

test("centred target sits at the viewport centre when not clamped", () => {
  const c = C.camera(W, H, 1348, 926, { x: W / 2, y: H / 2, zoom: 1.2 });
  const s = C.project(c, W / 2, H / 2);
  near(s.x, 674, 1e-9);
  near(s.y, 463, 1e-9);
});

test("mix/dolly endpoints are exact and monotonic in scale", () => {
  const a = C.camera(W, H, 1348, 926, { x: 836, y: 470 });
  const b = C.focusCamera(W, H, 1348, 926, { x: 480, y: 75, width: 700, height: 555 }, { padding: 24, top: 56 });
  assert.deepEqual(C.mixCamera(a, b, 0), a);
  assert.deepEqual(C.mixCamera(a, b, 1), b);
  assert.deepEqual(C.dollyCamera(a, b, 0, 1348, 926), a);
  assert.deepEqual(C.dollyCamera(a, b, 1, 1348, 926), b);
  let last = a.k;
  for (let p = 0.1; p <= 1; p += 0.1) {
    const k = C.dollyCamera(a, b, p, 1348, 926).k;
    assert.ok(k >= last - 1e-9);
    last = k;
  }
});

test("CRT focus at the audited 1348×926 fits the whole bezel below the header and enlarges the glass", () => {
  for (const [vw, vh] of VIEWPORTS.filter(([w, h]) => w > 760 && h > 600)) {
    const bezel = { x: 480, y: 75, width: 700, height: 555 };
    const top = 56;
    const c = C.focusCamera(W, H, vw, vh, bezel, { padding: 24, top, maxZoom: 2.2 });
    const r = C.projectRect(c, bezel);
    if (bezel.width * C.coverK(W, H, vw, vh) > vw) continue; // cover already crops it: portrait uses the flow layout
    assert.ok(r.x >= -1 && r.x + r.width <= vw + 1, `bezel horizontally inside at ${vw}×${vh}`);
    assert.ok(r.y >= top - 1 && r.y + r.height <= vh + 1, `bezel vertically inside at ${vw}×${vh}`);
    // a real push-in wherever cover scale leaves room for one (portrait tablets are already at fit)
    const fitK = Math.min((vw - 48) / bezel.width, (vh - top - 48) / bezel.height);
    if (fitK > C.coverK(W, H, vw, vh) * 1.05) assert.ok(c.k > C.coverK(W, H, vw, vh) * 1.05, "focus is a real push-in");
  }
});

test("near-edge cabinet: a clamped camera may not centre it, but it stays fully on screen", () => {
  const cab = { x: 1380, y: 415, width: 245, height: 231 };
  const c = C.focusCamera(W, H, 1348, 926, cab, { padding: 24, top: 56, maxZoom: 2.2 });
  const r = C.projectRect(c, cab);
  assert.ok(r.x >= 0 && r.x + r.width <= 1348);
  assert.ok(r.y >= 0 && r.y + r.height <= 926);
});

test("shotPose interpolates keyframes and holds the ends", () => {
  const shots = [{ t: 0, x: 0, y: 0, zoom: 1 }, { t: 0.5, x: 100, y: 50, zoom: 1.2 }];
  assert.deepEqual(C.shotPose(shots, -1), shots[0]);
  assert.deepEqual(C.shotPose(shots, 2), shots[1]);
  const mid = C.shotPose(shots, 0.25);
  near(mid.x, 50);
  near(mid.zoom, 1.1);
});

test("homography maps corners exactly and inverts", () => {
  const src = C.rectQuad({ x: 0, y: 0, width: 400, height: 300 });
  const dst = [[470, 520], [820, 525], [845, 806], [375, 780]];
  const h = C.homography(src, dst);
  src.forEach(([x, y], i) => {
    const [u, v] = C.applyH(h, x, y);
    near(u, dst[i][0], 1e-6);
    near(v, dst[i][1], 1e-6);
  });
  const inv = C.invertH(h);
  for (const [x, y] of [[0, 0], [200, 150], [399, 7]]) {
    const [u, v] = C.applyH(h, x, y);
    const [x2, y2] = C.applyH(inv, u, v);
    near(x2, x, 1e-6);
    near(y2, y, 1e-6);
  }
});

test("screen → tilted page local coordinates (journal pointer mapping)", () => {
  const quad = [[839, 535], [1190, 520], [1317, 786], [849, 806]];
  const c = C.camera(W, H, 1348, 926, { x: 845, y: 660, zoom: 1.25 });
  const h = C.homography(C.rectQuad({ x: 0, y: 0, width: 420, height: 320 }), quad);
  for (const [lx, ly] of [[0, 0], [420, 320], [210, 160], [5, 300]]) {
    const [wx, wy] = C.applyH(h, lx, ly);
    const s = C.project(c, wx, wy);
    const [bx, by] = C.screenToQuadLocal(c, quad, 420, 320, s.x, s.y);
    near(bx, lx, 1e-6);
    near(by, ly, 1e-6);
  }
});

test("quadMatrix3d is a valid CSS string with 16 finite numbers", () => {
  const m = C.quadMatrix3d(356, 150, [[1057, 145], [1413, 123], [1415, 283], [1058, 286]]);
  const nums = m.slice(9, -1).split(",").map(Number);
  assert.equal(nums.length, 16);
  assert.ok(nums.every(Number.isFinite));
});
