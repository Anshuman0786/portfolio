// The journey's camera (src/world3d/path.js) and what the exporter wrote (public/media/3d):
// pure numbers, no browser.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { stations, frameAt, gateAngle, groundAt, heroGone, BEATS, SWING_MAX } from "../../src/world3d/path.js";
import { JOURNEY, DOOR_MOVES, INDOORS, HANDOFF } from "../../src/world3d/state.js";

const meta = JSON.parse(fs.readFileSync("public/media/3d/scatter.json", "utf8"));
const sill = meta.sill;
// stand-ins for the study's stations (world3d/study.js needs three.js; its shape is all that matters here)
const study = [
  { p: 0.875, pos: [0, sill + 1.35, 5.25], target: [0, sill + 0.8, 1.25], th: 0.31, cy: -0.147 },
  { p: 0.94, pos: [0.04, sill + 1.48, 3.5], target: [0.1, sill + 0.9, 0.4], th: 0.34 },
  { p: 1, pos: [0.09, sill + 1.53, 1.92], target: [0.09, sill, -1.8], th: 0.5, cx: 0, cy: -0.05, rest: true },
];

describe("the exported world", () => {
  test("the deployed 3D files are small, and the Blender scene is not among them", () => {
    const size = (f) => fs.statSync(`public/media/3d/${f}`).size;
    const surfaces = ["sandstone", "terrain", "sand", "planks", "metal", "boulder"];
    const maps = (res) => surfaces.flatMap((s) => [`tex/${s}_d_${res}.webp`, `tex/${s}_n_${res}.webp`]);
    const sum = (list) => list.reduce((n, f) => n + size(f), 0);
    const desktop = sum(["observatory.glb", "scatter.json", "study-room.webp", "tex/sky.webp", "tex/foliage.webp", ...maps("2k")]);
    const phone = sum(["observatory-lite.glb", "scatter.json", "study-room.webp", "tex/sky.webp", "tex/foliage_1k.webp", ...maps("1k")]);
    assert.ok(desktop < 10 * 1024 * 1024, `desktop 3D download is ${desktop} bytes`);
    assert.ok(phone < desktop * 0.45, `the phone's download (${phone} bytes) is under half the desktop's`);
    assert.ok(size("observatory-lite.glb") < size("observatory.glb") * 0.7, "the phone's copy is lighter");
    console.log(`    desktop 3D assets ${(desktop / 1048576).toFixed(2)} MB, phone ${(phone / 1048576).toFixed(2)} MB`);
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
    assert.deepEqual(walk("public").filter((f) => /\.(blend\d*|py|exr|jpg|gltf|bin)$/.test(f) && f.includes("/3d/")), []);
    assert.deepEqual(walk("public").filter((f) => /\.(blend\d*|py)$/.test(f)), []);
  });
  test("cameras, hinge and lantern are in glTF axes: Y up, the door facing +Z", () => {
    assert.ok(meta.cameras.CAM_02_Approach.pos[2] > 10, "the approach camera stands south of the door, at +Z");
    assert.ok(Math.abs(meta.cameras.CAM_02_Approach.pos[1] - (meta.plateau + 1.4)) < 0.01);
    assert.ok(meta.hinge[0] < 0 && Math.abs(meta.hinge[1] - sill) < 1e-6, "the hinge is on the door's left jamb, at the sill");
    assert.ok(meta.lantern[1] > sill + 2);
  });
  test("every scattered thing stands on the ground the grid describes", () => {
    // (the grid is 2.5 m: on a steep slope a tuft can be most of a metre off it, never more)
    const off = [];
    for (const [name, { at }] of Object.entries(meta.scatter)) {
      if (!name.includes("Grass")) continue;
      for (const a of at) {
        const d = a[1] - groundAt(meta.ground, a[0], a[2]);
        assert.ok(Math.abs(d) < 1, `${name} at ${a.slice(0, 3)}`);
        off.push(d);
      }
    }
    off.sort((a, b) => a - b);
    assert.ok(Math.abs(off[off.length >> 1]) < 0.1, "the grid and the scene agree on where the ground is");
    const n = off.length;
    assert.ok(n > 500);
  });
});

describe("the journey's camera", () => {
  const keys = stations(meta, study);
  test("stations are in order and the beats the page uses agree with them", () => {
    for (let i = 1; i < keys.length; i++) assert.ok(keys[i].p > keys[i - 1].p, `station ${i}`);
    assert.equal(BEATS.journey, JOURNEY);
    assert.ok(Math.abs(BEATS.open[0] - DOOR_MOVES) < 0.01);
    assert.ok(INDOORS > BEATS.open[1] && INDOORS < 0.94);
    assert.ok(HANDOFF > 0.95 && HANDOFF < 1);
  });
  test("it is a function of progress alone: the same frame forwards, backwards and after a pause", () => {
    for (const P of [0, 0.13, 0.3, 0.5, 0.655, 0.775, 0.83, 0.9, 0.97, 1]) assert.deepEqual(frameAt(keys, P, 16 / 9), frameAt(keys, P, 16 / 9));
    assert.deepEqual(frameAt(keys, -1, 1.6), frameAt(keys, 0, 1.6));
    assert.deepEqual(frameAt(keys, 2, 1.6), frameAt(keys, 1, 1.6));
  });
  test("it moves continuously: no jump between neighbouring frames anywhere on the way", () => {
    let prev = frameAt(keys, 0, 16 / 9);
    for (let i = 1; i <= 4000; i++) {
      const f = frameAt(keys, i / 4000, 16 / 9);
      const d = Math.hypot(f.pos[0] - prev.pos[0], f.pos[1] - prev.pos[1], f.pos[2] - prev.pos[2]);
      assert.ok(d < 0.4, `a step of ${d.toFixed(2)} m at P=${(i / 4000).toFixed(4)}`);
      assert.ok(Math.abs(f.th - prev.th) < 0.01, `the lens jumps at P=${(i / 4000).toFixed(4)}`);
      prev = f;
    }
  });
  test("outdoors the lens stays above the ground, and it only goes through the door once the leaf is clear", () => {
    for (let i = 0; i <= 1000; i++) {
      const P = i / 1000;
      const f = frameAt(keys, P, 16 / 9);
      if (f.pos[2] > 7.2) assert.ok(f.pos[1] >= groundAt(meta.ground, f.pos[0], f.pos[2]) + 1.2, `under the ground at P=${P}`);
      // the door plane is z = 3.45; by then the leaf has swung past 90°
      if (f.pos[2] < 3.6) assert.ok(gateAngle(P) > Math.PI / 2, `through a shut door at P=${P}`);
    }
  });
  test("it comes to rest before the door, and the establishing shot is nearly still", () => {
    const a = frameAt(keys, BEATS.rest - 0.002, 16 / 9);
    const b = frameAt(keys, BEATS.rest + 0.002, 16 / 9);
    assert.ok(Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]) < 0.02);
    const s = frameAt(keys, 0, 16 / 9);
    const e = frameAt(keys, JOURNEY, 16 / 9);
    assert.ok(Math.hypot(s.pos[0] - e.pos[0], s.pos[1] - e.pos[1], s.pos[2] - e.pos[2]) < 4);
  });
  test("the gate is shut until its beat, swings one way only, and is open before the lens arrives", () => {
    assert.equal(gateAngle(0), 0);
    assert.equal(gateAngle(BEATS.open[0]), 0);
    assert.equal(gateAngle(BEATS.open[1]), SWING_MAX);
    assert.equal(gateAngle(1), SWING_MAX);
    for (let i = 1; i <= 200; i++) assert.ok(gateAngle(i / 200) >= gateAngle((i - 1) / 200));
  });
  test("the hero's words are untouched until the journey begins", () => {
    assert.equal(heroGone(0), 0);
    assert.equal(heroGone(JOURNEY), 0);
    assert.equal(heroGone(JOURNEY + 0.05), 1);
  });
  test("an upright frame opens the lens rather than cropping the wide one", () => {
    const wide = frameAt(keys, 0.655, 16 / 9);
    const tall = frameAt(stations(meta, study, true), 0.655, 9 / 19.5);
    assert.ok(tall.th > wide.th * 1.5);
  });
});
