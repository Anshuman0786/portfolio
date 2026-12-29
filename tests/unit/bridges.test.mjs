// The bridge shots' camera maths (src/motion/bridges.js), shared by both cuts, and the Pocket
// Cut's six ways in built on it (src/components/pocket/pocketBridges.js).
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PLATES, cameraFor, coverPose, heldTo, swallows, splitHalf, doorGap, doorOpening, doorSwing, dolly, pinPose, toStage, DOOR, DOOR_PATH, DOOR_INNER, DOOR_LEAVES, SCREEN } from "../../src/motion/bridges.js";
import { BRIDGES, playBridge } from "../../src/components/pocket/pocketBridges.js";
import { media, RESUME } from "../../src/lib/media.js";
import { site } from "../../src/content.js";

const STAGES = [[320, 513], [360, 745], [390, 789], [412, 860], [768, 969], [844, 335], [1366, 768], [1920, 1080], [2560, 1080]];
const covers = (p, W, H, vw, vh) => p.tx <= 1e-4 && p.ty <= 1e-4 && p.tx + p.s * W >= vw - 1e-4 && p.ty + p.s * H >= vh - 1e-4;

describe("the four bridge shots, as the motion reference plays them", () => {
  test("each plate's file is in public/media/transitions at its stated size", () => {
    for (const p of Object.values(PLATES)) assert.ok(fs.existsSync(`public${media.transition(p.file)}`), p.file);
    assert.deepEqual(Object.keys(PLATES), ["desk", "arch", "door", "screen"]);
  });
  test("every pose covers the stage (no edge of a painting is ever shown), at every size and step", () => {
    let n = 0;
    for (const [vw, vh] of STAGES)
      for (const id of ["desk", "arch", "door", "screen"])
        for (let i = 0; i <= 100; i++) {
          const p = cameraFor(id, i / 100, vw, vh);
          assert.ok(Number.isFinite(p.s) && p.s > 0);
          assert.ok(covers(p, PLATES[id].W, PLATES[id].H, vw, vh), `${id} ${vw}×${vh} at ${i}`);
          assert.deepEqual(p, cameraFor(id, i / 100, vw, vh)); // a pure function: backwards is the same frames
          n++;
        }
    assert.equal(n, STAGES.length * 4 * 101);
  });
  test("the reference's own numbers: the desk is travelled, the arch is pushed to 1.85×", () => {
    const wide = [cameraFor("desk", 0, 1366, 768), cameraFor("desk", 1, 1366, 768)];
    assert.ok(wide[1].tx < wide[0].tx - 600, "the camera moves right along the desk");
    assert.equal(wide[0].s, wide[1].s);
    const a0 = cameraFor("arch", 0, 1366, 768);
    const a1 = cameraFor("arch", 1, 1366, 768);
    assert.ok(Math.abs(a1.s / a0.s - 1.85) < 1e-9);
    // the far door ends in the middle of the frame
    const [x, y] = toStage(a1, 883, 512);
    assert.ok(Math.abs(x - 683) < 1 && Math.abs(y - 384) < 1);
  });
  test("door and screen: by the end the opening has swallowed the whole stage", () => {
    for (const [vw, vh] of STAGES)
      for (const [id, rect] of [["door", DOOR_INNER], ["screen", SCREEN]]) {
        assert.equal(swallows(cameraFor(id, 1, vw, vh), rect, vw, vh), true, `${id} ${vw}×${vh}`);
        assert.equal(swallows(cameraFor(id, 0, vw, vh), rect, vw, vh), false);
      }
  });
});

describe("the far door's leaves", () => {
  test("the two halves are the door's own outline cut along the seam", () => {
    assert.ok(DOOR_LEAVES[0].every(([x]) => x <= DOOR.seam) && DOOR_LEAVES[1].every(([x]) => x >= DOOR.seam));
    assert.ok(DOOR_LEAVES[0].length > 4 && DOOR_LEAVES[1].length > 4);
    assert.deepEqual(splitHalf([[0, 0], [10, 0], [10, 10], [0, 10]], 5, true), [[0, 0], [5, 0], [5, 10], [0, 10]]);
  });
  test("shut they meet on the seam; they swing to 89° and stay there", () => {
    assert.equal(doorSwing(0), 0);
    assert.equal(doorSwing(0.22), 0);
    assert.ok(Math.abs(doorSwing(0.6) - 89) < 1e-9);
    assert.ok(Math.abs(doorSwing(1) - 89) < 1e-9);
    let last = 0;
    for (let q = 0.22; q <= 0.6; q += 0.01) {
      assert.ok(doorSwing(q) >= last);
      last = doorSwing(q);
    }
    const [a, b] = doorGap(0);
    assert.ok(Math.abs(a - DOOR.seam) < 1e-9 && Math.abs(b - DOOR.seam) < 1e-9);
    assert.equal(doorOpening(0), null);
  });
  test("the gap between them only widens, stays on their hinges' side, and keeps the arch", () => {
    let width = 0;
    for (let deg = 1; deg <= 89; deg++) {
      const [x0, x1] = doorGap(deg);
      assert.ok(x0 > DOOR.left && x1 < DOOR.right && x1 - x0 > width, `at ${deg}°`);
      width = x1 - x0;
    }
    assert.ok(width > (DOOR.right - DOOR.left) * 0.97, "open, the leaves are edge-on");
    const pts = doorOpening(60);
    const top = Math.min(...pts.map((p) => p[1]));
    assert.ok(Math.abs(top - DOOR.top) < 1, "the opening still reaches the top of the arch");
    assert.ok(pts.every(([x, y]) => y <= DOOR.bottom + 1e-9 && DOOR_PATH.some(([px]) => Math.abs(px - x) < 400)));
  });
});

describe("a picture held behind an opening", () => {
  const box = { left: 400, top: 300, right: 700, bottom: 800 };
  test("it is never larger than life and always covers the part of the opening on stage", () => {
    for (const [vw, vh] of STAGES)
      for (let i = 0; i <= 100; i++) {
        const cam = coverPose(1536, 1024, vw, vh, 550, 550, 1 + i * 0.12);
        const d = heldTo(cam, box, vw, vh);
        assert.ok(d.s <= 1 + 1e-9);
        const l = Math.max(0, cam.s * box.left + cam.tx);
        const t = Math.max(0, cam.s * box.top + cam.ty);
        const r = Math.min(vw, cam.s * box.right + cam.tx);
        const b = Math.min(vh, cam.s * box.bottom + cam.ty);
        if (r <= l || b <= t) continue;
        assert.ok(d.tx <= l + 1e-6 && d.ty <= t + 1e-6 && d.tx + d.s * vw >= r - 1e-6 && d.ty + d.s * vh >= b - 1e-6, `${vw}×${vh} zoom ${i}`);
      }
  });
  test("once the opening has swallowed the stage, the picture is exactly the stage", () => {
    const cam = { s: 10, tx: -5000, ty: -5000 };
    assert.deepEqual(heldTo(cam, box, 390, 789), { s: 1, tx: 0, ty: 0 });
  });
  test("a dolly and a pinned pose are exact at their ends", () => {
    const a = coverPose(1536, 1024, 1366, 768, 700, 560, 1);
    const b = coverPose(1536, 1024, 1366, 768, 883, 512, 1.85);
    assert.deepEqual(dolly(a, b, 0, 1366, 768), a);
    assert.deepEqual(dolly(a, b, 1, 1366, 768), b);
    const p = pinPose(1536, 1024, 390, 789, 882, 548, 200, 400, 2.3);
    assert.ok(covers(p, 1536, 1024, 390, 789));
    const [x, y] = toStage(p, 882, 548);
    assert.ok(Math.abs(x - 200) < 1e-6 && Math.abs(y - 400) < 1e-6);
  });
});

const POSED = Object.fromEntries(Object.entries(BRIDGES).filter(([, B]) => B.kind !== "gate"));
describe("the Pocket Cut's six ways in", () => {
  test("one for each join, each from a painting that exists", () => {
    assert.deepEqual(Object.keys(BRIDGES), ["origins", "archives", "evolution", "cinema", "epilogue", "desk"]);
    // (01 → 02 is a journey over several paintings, drawn on a canvas: tests/unit/gate.test.mjs)
    assert.equal(BRIDGES.origins.kind, "gate");
    for (const [id, B] of Object.entries(POSED)) assert.ok(fs.existsSync(`public${B.plate.src}`), `${id}: ${B.plate.src}`);
    assert.deepEqual(Object.values(POSED).map((B) => B.plate.src.split("/").pop()), ["03-archive-threshold.webp", "04-archive-doors.webp", "evolution.webp", "06-cinema-screen.webp", "02-shared-desk.webp"]);
  });
  for (const [id, B] of Object.entries(POSED)) {
    test(`${id}: covers the stage at every step, starts on the old scene, ends on the new chapter alone`, () => {
      for (const [vw, vh] of STAGES.slice(0, 6)) {
        const first = playBridge(B, 0, vw, vh);
        assert.equal(first.passed, false);
        assert.equal(first.opacity, 1);
        assert.equal(first.swing, 0);
        let lastScale = 0;
        for (let i = 0; i <= 200; i++) {
          const f = playBridge(B, i / 200, vw, vh);
          assert.ok(covers(f.plate, B.plate.W, B.plate.H, vw, vh), `${id} ${vw}×${vh} at ${i / 200}`);
          if (f.dest) {
            assert.ok(f.dest.s <= 1 + 1e-9 && f.dest.s >= lastScale - 1e-9, "the new picture only ever grows, never past life size");
            lastScale = f.dest.s;
          }
        }
        const end = playBridge(B, 1, vw, vh);
        if (B.kind === "along") {
          assert.equal(end.passed, false); // the desk is its own stage: its last frame is the keyboard
          continue;
        }
        assert.equal(end.passed, true, `${id} ${vw}×${vh}`);
        assert.equal(end.dest, null); // the chapter's picture is at rest: exactly its own frame
        // just before the end it was already (almost) exactly the stage: no jump on arrival
        const near = playBridge(B, B.pace ? 0.76 : 0.975, vw, vh);
        if (near.dest) assert.ok(near.dest.s > 0.985 && Math.abs(near.dest.tx) < vw * 0.02 && Math.abs(near.dest.ty) < vh * 0.02, `${id} ${vw}×${vh}: ${JSON.stringify(near.dest)}`);
      }
    });
  }
  test("the door's leaves swing through 89° and are fully open before the camera is through", () => {
    const B = BRIDGES.evolution;
    const open = [...Array(201)].map((_, i) => playBridge(B, i / 200, 390, 789));
    assert.equal(open[0].swing, 0);
    assert.ok(Math.abs(Math.max(...open.map((f) => f.swing)) - 89) < 1e-9);
    const firstOpen = open.findIndex((f) => f.swing > 88.9);
    const through = open.findIndex((f) => f.passed);
    assert.ok(firstOpen > 0 && through > firstOpen);
  });
});

describe("media paths", () => {
  test("every folder of public/media is addressed through lib/media.js, and the files are there", () => {
    const files = [
      ...["wanderer", "origins", "workshop", "archives", "cinema", "epilogue"].flatMap((n) => [media.desktop(n), media.desktop(n, true)]),
      ...["wanderer", "origins", "workshop", "archives", "evolution", "cinema", "epilogue"].map((n) => media.mobile(n)),
      ...["wanderer-figure.webp", "wanderer-figure-480.webp", "wanderer-scarf-wind.gif", "anshuman-portrait.webp"].map((f) => media.character(f)),
      media.project("preza-storefront"),
      media.audio("film-leader"),
      media.audio("score"),
      ...["observatory.glb", "observatory-lite.glb", "scatter.json", "study-room.webp", "tex/sky.webp", "tex/foliage.webp", "tex/foliage_1k.webp"].map((f) => media.world3d(f)),
      ...["sandstone", "terrain", "sand", "planks", "metal", "boulder"].flatMap((s) => ["d_2k", "n_2k", "d_1k", "n_1k"].map((m) => media.world3d(`tex/${s}_${m}.webp`))),
      RESUME,
    ];
    for (const f of files) assert.ok(fs.existsSync(`public${f}`), f);
    assert.equal(site.resume, RESUME);
  });
  test("nothing in the source or the page spells an old path", () => {
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
    for (const f of [...walk("src"), "index.html", "vercel.json", "netlify.toml"]) {
      const text = fs.readFileSync(f, "utf8");
      assert.ok(!/the-unfinished\/(art|pocket|audio|evidence|bridges)/.test(text), f);
    }
    // index.html's three preloads are real files
    for (const [, href] of fs.readFileSync("index.html", "utf8").matchAll(/rel="preload" as="image" href="([^"]+)"/g)) assert.ok(fs.existsSync(`public${href}`), href);
    // the résumé's old address still resolves on both hosts
    assert.match(fs.readFileSync("vercel.json", "utf8"), /"source": "\/Anshuman-Nigam-Resume\.pdf", "destination": "\/media\/documents\/anshuman-nigam-resume\.pdf"/);
    assert.match(fs.readFileSync("netlify.toml", "utf8"), /from = "\/Anshuman-Nigam-Resume\.pdf"/);
  });
});
