// The notebook's curved pages and turning leaf (pure geometry), and the page typesetter.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { PAGE_W, PAGE_H, leftPage, rightPage, frameAt, rowQuad, leafMesh, leafProfile, leafShadow, LEAF_STRIPS, SPINE } from "../../src/motion/notebook.js";
import { layoutBlocks } from "../../src/lib/pageLayout.js";

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ""} ${a} ≉ ${b} (±${eps})`);

describe("pages follow the painted paper", () => {
  test("corners sit on the measured page corners, just inside the painted edge", () => {
    const tl = leftPage(0, 0);
    near(tl[0], 486, 1);
    near(tl[1], 526 + 4, 3);
    const spineTop = leftPage(PAGE_W, 0);
    near(spineTop[0], 836, 1);
    assert.ok(spineTop[1] > leftPage(PAGE_W * 0.6, 0)[1] + 20, "the top edge sinks into the gutter at the spine");
    const bl = leftPage(0, PAGE_H);
    near(bl[0], 378, 1);
    near(bl[1], 787 - 4, 2);
    const tr = rightPage(PAGE_W, 0);
    near(tr[0], 1200, 1);
    const br = rightPage(PAGE_W, PAGE_H);
    near(br[0], 1310, 1);
  });
  test("the top edge is an arc, not a straight line: the middle of the page is higher than both ends", () => {
    const y = (u) => leftPage(PAGE_W * u, 0)[1];
    assert.ok(y(0.65) < y(0) - 12);
    assert.ok(y(0.65) < y(1) - 20);
    const yr = (u) => rightPage(PAGE_W * u, 0)[1];
    assert.ok(yr(0.3) < yr(0) - 20, "right page rises out of the gutter");
    assert.ok(yr(0.3) < yr(1) - 8);
  });
  test("the two pages meet at the spine and never overlap", () => {
    for (const y of [0, 100, 200, 300]) {
      const l = leftPage(PAGE_W, y);
      const r = rightPage(0, y);
      assert.ok(r[0] > l[0], `gap at y=${y}`);
      assert.ok(r[0] - l[0] < 12);
      near(l[1], r[1], 6, "same height at the spine");
    }
    assert.ok(SPINE.top[0] > leftPage(PAGE_W, 0)[0] && SPINE.top[0] < rightPage(0, 0)[0]);
  });
  test("rows are spaced for perspective: wider and further apart toward the near edge", () => {
    const w = (y) => leftPage(PAGE_W, y)[0] - leftPage(0, y)[0];
    assert.ok(w(PAGE_H) > w(0) * 1.25);
    const gapFar = leftPage(200, 30)[1] - leftPage(200, 0)[1];
    const gapNear = leftPage(200, PAGE_H)[1] - leftPage(200, PAGE_H - 30)[1];
    assert.ok(gapNear > gapFar * 1.3);
  });
  test("the surface is smooth and monotonic (no folds): x grows across, y grows down", () => {
    for (const S of [leftPage, rightPage])
      for (let y = 0; y <= PAGE_H; y += 30)
        for (let x = 10; x <= PAGE_W; x += 10) {
          assert.ok(S(x, y)[0] > S(x - 10, y)[0]);
          if (y) assert.ok(S(x, y)[1] > S(x, y - 30)[1]);
        }
  });
  test("a word's frame is a near-unit, slightly sloped box; lines slope down into the gutter", () => {
    const mid = frameAt(leftPage, 150, 100);
    near(Math.hypot(mid[0], mid[1]), 0.95, 0.25, "x scale");
    assert.ok(Math.abs(mid[1]) < 0.12, "gentle slope mid-page");
    const gutter = frameAt(leftPage, 385, 100);
    assert.ok(gutter[1] > 0.25, `the line turns down at the spine (slope ${gutter[1]})`);
    const q = rowQuad(rightPage, 40, 20, 300, 30);
    assert.equal(q.length, 4);
    assert.ok(q[1][0] > q[0][0] && q[2][1] > q[1][1]);
  });
});

describe("the turning leaf", () => {
  test("at p=0 the leaf is exactly the resting page", () => {
    for (const s of leafMesh(0)) {
      const expect = [leftPage(s.x1, 0), leftPage(s.x0, 0), leftPage(s.x0, PAGE_H), leftPage(s.x1, PAGE_H)];
      s.quad.forEach((pt, i) => {
        near(pt[0], expect[i][0], 0.01);
        near(pt[1], expect[i][1], 0.01);
      });
      near(s.a, 0, 1e-9);
    }
    assert.equal(leafShadow(0).strength, 0);
  });
  test("it covers the whole page width in strips, hinged on the spine at every moment", () => {
    for (const p of [0, 0.2, 0.5, 0.8, 1]) {
      const m = leafMesh(p);
      assert.equal(m.length, LEAF_STRIPS);
      near(m[0].x1, PAGE_W, 1e-9);
      near(m.at(-1).x0, 0, 1e-9);
      const hinge = leftPage(PAGE_W, 0);
      near(m[0].quad[0][0], hinge[0], 0.01, "hinge x");
      near(m[0].quad[0][1], hinge[1], 0.01, "hinge y");
      for (let i = 1; i < m.length; i++) {
        near(m[i].quad[0][0], m[i - 1].quad[1][0], 1e-6, "strips join");
        near(m[i].quad[0][1], m[i - 1].quad[1][1], 1e-6, "strips join");
      }
    }
  });
  test("the free edge rises, leads the bend, and the leaf ends standing against the spine", () => {
    const tipX = (p) => leafMesh(p).at(-1).quad[1][0];
    const tipY = (p) => leafMesh(p).at(-1).quad[1][1];
    assert.ok(tipY(0.5) < tipY(0) - 120, "mid-turn the edge is well above the page");
    for (let p = 0.4; p <= 1; p += 0.1) assert.ok(tipX(p) > tipX(p - 0.1) - 1e-6, "once lifted, the edge only travels toward the spine");
    assert.ok(tipY(1) > tipY(0.8) + 100, "edge-on at the spine, the leaf slides down into the binding");
    const prof = leafProfile(0.5);
    assert.ok(prof.at(-1).a > prof[1].a + 0.4, "curled: the outer part is lifted more than the part at the spine");
    const end = leafMesh(1);
    const width = Math.abs(end.at(-1).quad[1][0] - end[0].quad[0][0]);
    assert.ok(width < 45, `edge-on at the spine (still ${width.toFixed(1)}px wide)`);
  });
  test("it never crosses onto the right-hand page", () => {
    for (let p = 0; p <= 1.0001; p += 0.05)
      for (const s of leafMesh(p)) for (const [x, y] of s.quad) assert.ok(x <= rightPage(0, 0)[0] + 30 * 0 + 12 || y < rightPage(0, 0)[1] - 0, `p=${p.toFixed(2)} x=${x.toFixed(1)}`);
    // strictly: no point right of the spine line by more than the paper's own thickness
    for (let p = 0; p <= 1.0001; p += 0.05) for (const s of leafMesh(p)) for (const [x] of s.quad) assert.ok(x < 852, `p=${p.toFixed(2)} x=${x.toFixed(1)}`);
  });
  test("the shadow grows with the lift and is gone when the leaf is gone", () => {
    assert.ok(leafShadow(0.4).strength > 0.3);
    assert.ok(leafShadow(1).strength <= 0.05);
  });
});

describe("page typesetting", () => {
  const measure = (t, font) => t.length * (parseFloat(font.match(/(\d+)px/)[1]) * 0.5);
  const blocks = [
    { kind: "h", text: "How I learn", weight: 500, family: "Display", size: 26, lead: 30, gap: 8 },
    { kind: "p", text: "Since then I have been going deeper into the full stack with real time apps", weight: 400, family: "Body", size: 15, lead: 22, gap: 6 },
  ];
  test("wraps to the column, keeps word order, one line box per line", () => {
    const { words, height } = layoutBlocks(blocks, { x: 20, y: 10, width: 200, measure });
    assert.deepEqual(words.filter((w) => w.kind === "h").map((w) => w.text), ["How", "I", "learn"]);
    assert.equal(words.filter((w) => w.kind === "p").map((w) => w.text).join(" "), blocks[1].text);
    for (const w of words) assert.ok(w.x >= 20 && w.x + w.w <= 220 + 1e-9, `${w.text} overflows`);
    const body = words.filter((w) => w.kind === "p");
    assert.equal(body[0].y, 10 + 30 + 8);
    const lines = new Set(body.map((w) => w.y));
    assert.ok(lines.size >= 3);
    assert.equal(height, 30 + 8 + lines.size * 22 + 6);
  });
  test("a word longer than the column still gets its own line instead of looping", () => {
    const { words } = layoutBlocks([{ kind: "p", text: "a supercalifragilisticexpialidocious b", weight: 400, family: "Body", size: 15, lead: 20 }], { width: 60, measure });
    assert.deepEqual(words.map((w) => w.y), [0, 20, 40]);
  });
});

describe("the archive door (04 → 05)", async () => {
  const { DOOR, DOOR_OPEN, doorAngle, doorGap, doorOpening, doorArchY } = await import("../../src/motion/transitions.js");
  test("closed before and after its part of the seam; opens monotonically to about 82°", () => {
    assert.equal(doorAngle(0), 0);
    assert.equal(doorAngle(DOOR_OPEN[0]), 0);
    let prev = 0;
    for (let q = DOOR_OPEN[0]; q <= DOOR_OPEN[1] + 1e-9; q += 0.01) {
      const a = doorAngle(q);
      assert.ok(a >= prev - 1e-12);
      prev = a;
    }
    near((doorAngle(DOOR_OPEN[1]) * 180) / Math.PI, 82, 0.01);
    near((doorAngle(1) * 180) / Math.PI, 82, 0.01, "stays open while the camera walks through");
  });
  test("the gap between the leaves starts at nothing at the seam and never exceeds the opening", () => {
    const [a0, a1] = doorGap(0);
    near(a0, DOOR.seam, 1e-9);
    near(a1, DOOR.seam, 1e-9);
    assert.equal(doorOpening(0), null);
    for (let deg = 5; deg <= 82; deg += 7) {
      const [x0, x1] = doorGap((deg * Math.PI) / 180);
      assert.ok(x0 > DOOR.left && x1 < DOOR.right && x1 > x0);
      near((x0 + x1) / 2, DOOR.seam, 1e-9, "symmetrical about the seam");
    }
  });
  test("the room beyond is cut exactly to the arch: every point is under the arch and above the floor", () => {
    const pts = doorOpening((70 * Math.PI) / 180);
    assert.ok(pts.length >= 12);
    for (const [x, y] of pts) {
      assert.ok(x >= DOOR.left && x <= DOOR.right);
      assert.ok(y >= doorArchY(x) - 1e-9 && y <= DOOR.floor + 1e-9);
    }
    near(doorArchY(DOOR.seam), DOOR.top, 1e-9);
    near(doorArchY(DOOR.left), DOOR.spring, 1e-9);
  });
});
