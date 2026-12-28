// The notebook's curved pages and turning leaf (pure geometry), and the page typesetter.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { PAGE_W, PAGE_H, BOOKS, SPREADS, leftPage, rightPage, frameAt, rowQuad, leafMesh, leafProfile, leafTip, leafFaces, pagesOf, turnsFor, LEAF_STRIPS, TURN_MS, REWIND_MS } from "../../src/motion/notebook.js";
import { layoutPage, layoutControl } from "../../src/lib/notebookLayout.js";
import { notebook, person, socials } from "../../src/content.js";
import { layoutBlocks } from "../../src/lib/pageLayout.js";

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ""} ${a} ≉ ${b} (±${eps})`);

describe("pages follow the painted paper", () => {
  test("corners sit on the measured page corners, just inside the painted edge", () => {
    const tl = leftPage(0, 0);
    near(tl[0], 486, 1);
    near(tl[1], 526 + 4, 3);
    const spineTop = leftPage(PAGE_W, 0);
    near(spineTop[0], 839, 1);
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
      near(r[0], l[0], 0.01, `one spine at y=${y}`);
      near(l[1], r[1], 6, "same height at the spine");
    }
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

describe("six pages, three spreads, two leaves", () => {
  test("a spread shows two consecutive pages; a leaf carries the two between", () => {
    assert.equal(SPREADS, 3);
    assert.deepEqual([0, 1, 2].map(pagesOf), [[0, 1], [2, 3], [4, 5]]);
    assert.deepEqual(leafFaces(0), { left: 0, right: 3, front: 1, back: 2 });
    assert.deepEqual(leafFaces(1), { left: 2, right: 5, front: 3, back: 4 });
  });
  test("next, previous and rewind: no turn off either end, rewind goes leaf by leaf", () => {
    assert.deepEqual(turnsFor(0, "prev"), []);
    assert.deepEqual(turnsFor(2, "next"), []);
    assert.deepEqual(turnsFor(0, "rewind"), []);
    assert.deepEqual(turnsFor(0, "next"), [{ from: 0, to: 1, low: 0, reverse: false, ms: TURN_MS }]);
    assert.deepEqual(turnsFor(2, "prev"), [{ from: 2, to: 1, low: 1, reverse: true, ms: TURN_MS }]);
    const back = turnsFor(2, "rewind");
    assert.deepEqual(back.map((t) => [t.from, t.to, t.low, t.reverse]), [[2, 1, 1, true], [1, 0, 0, true]]);
    assert.equal(back.reduce((n, t) => n + t.ms, 0), 2 * REWIND_MS);
    assert.equal(TURN_MS, 680);
    assert.equal(REWIND_MS, 350);
  });
  test("the content is six pages; only the last carries links, and they are the real ones", () => {
    assert.deepEqual(notebook.map((p) => p.title), ["Who am I?", "My education", "What am I building?", "How I learn", "What's next?", "Talk to me"]);
    assert.ok(notebook.slice(0, 5).every((p) => !p.links));
    assert.deepEqual(notebook[5].links.map((l) => l.href), [`mailto:${person.email}`, ...socials.map((s) => s.href)]);
    assert.deepEqual(notebook[5].links.map((l) => l.label), ["Email me", "GitHub", "LinkedIn", "LeetCode", "HackerRank"]);
  });
});

describe("the turning leaf", () => {
  for (const [name, book] of Object.entries(BOOKS)) {
    const { pw, ph } = book;
    test(`${name}: it is the whole right-hand page at p=0 and the whole left-hand page at p=1`, () => {
      for (const s of leafMesh(0, book))
        for (const y of [0, ph / 2, ph])
          for (const u of [0, 1]) {
            const d = s.d0 + (s.d1 - s.d0) * u;
            const [x, yy] = s.at(u, y);
            const e = book.right(d * pw, y);
            near(x, e[0], 0.01);
            near(yy, e[1], 0.01);
            assert.equal(s.back, false);
          }
      for (const s of leafMesh(1, book))
        for (const y of [0, ph / 2, ph])
          for (const u of [0, 1]) {
            const d = s.d0 + (s.d1 - s.d0) * u;
            const [x, yy] = s.at(u, y);
            const e = book.left((1 - d) * pw, y);
            near(x, e[0], 0.01);
            near(yy, e[1], 0.01);
            assert.equal(s.back, true, "landed, it shows its back");
          }
    });
    test(`${name}: every strip is there and the leaf never leaves the spine`, () => {
      for (let i = 0; i <= 100; i++) {
        const m = leafMesh(i / 100, book);
        assert.equal(m.length, LEAF_STRIPS);
        const root = m.find((s) => s.d0 === 0);
        for (const y of [0, ph / 2, ph]) {
          const a = root.at(0, y);
          const b = book.right(0, y);
          near(Math.hypot(a[0] - b[0], a[1] - b[1]), 0, 1e-6, "hinged on the spine");
        }
        // the strips join edge to edge: no part of the page is missing or detached
        const byD = [...m].sort((s, r) => s.d0 - r.d0);
        for (let j = 1; j < byD.length; j++) {
          near(byD[j].d0, byD[j - 1].d1, 1e-12);
          const a = byD[j].at(0, ph / 2);
          const b = byD[j - 1].at(1, ph / 2);
          near(Math.hypot(a[0] - b[0], a[1] - b[1]), 0, 1e-6, "strips join");
        }
        for (const s of m) for (const u of [0, 1]) for (const y of [0, ph]) assert.ok(s.at(u, y).every(Number.isFinite));
      }
    });
    test(`${name}: the free edge goes right to left, over the top, and is edge-on in the middle`, () => {
      const tip = (p) => leafMesh(p, book).find((s) => s.d1 === 1).at(1, ph / 2);
      const spine = book.right(0, ph / 2);
      // (while it is low it is also nearer the viewer than the page, which shows as a few pixels
      // outward just after it lifts and just before it lands)
      let prev = tip(0.1)[0];
      assert.ok(prev < tip(0)[0] + 14 && tip(0.9)[0] > tip(1)[0] - 14);
      for (let i = 6; i <= 45; i++) {
        const [x] = tip(i / 50);
        assert.ok(x <= prev + 1e-6, `once lifted, the edge only ever travels leftward (p=${i / 50})`);
        prev = x;
      }
      assert.ok(tip(0)[0] > spine[0] + 300 && tip(1)[0] < spine[0] - 300, "it crosses the whole book");
      assert.ok(tip(0.5)[1] < tip(0)[1] - 150, "mid-turn the edge is high above the page");
      assert.ok(Math.abs(tip(0.5)[0] - spine[0]) < 200, "and standing over the binding, curled toward where it is going");
      // inside the painting box the canvas covers
      const { box } = book;
      for (let i = 0; i <= 50; i++)
        for (const s of leafMesh(i / 50, book))
          for (const u of [0, 1])
            for (const y of [0, ph]) {
              const [x, yy] = s.at(u, y);
              assert.ok(x >= box.x && x <= box.x + box.w && yy >= box.y && yy <= box.y + box.h, `${name} p=${i / 50}: (${x.toFixed(0)}, ${yy.toFixed(0)}) outside the leaf's canvas`);
            }
    });
  }
  test("the paper bends with its free edge leading, and lies flat at both ends", () => {
    const mid = leafProfile(0.5);
    assert.ok(mid.at(-1).a > mid[1].a + 0.4);
    for (const p of [0, 1]) {
      const prof = leafProfile(p);
      near(prof.at(-1).a - prof[0].a, 0, 1e-9, "flat");
      near(prof.at(-1).z, 0, 1e-9);
    }
    assert.deepEqual([leafTip(0).c, leafTip(1).c].map((c) => +c.toFixed(6)), [1, -1]);
    assert.ok(leafTip(0.5).z > 0.8);
  });
});

describe("the pages as written", () => {
  // a stand-in for the handwriting's widths (a canvas measures the real face in the browser)
  const measure = (t, font) => t.length * parseFloat(font.match(/([\d.]+)px/)[1]) * 0.4;
  for (const [name, book] of Object.entries(BOOKS)) {
    const linkLead = name === "mobile" ? 44 : undefined;
    test(`${name}: every page's writing fits on its page, inside the margins`, () => {
      notebook.forEach((pg, i) => {
        const L = layoutPage(pg, i, book, measure, { linkLead });
        assert.ok(L.bottom < book.ph - (pg.links ? 20 : 34), `${pg.title}: ends at ${L.bottom} of ${book.ph}`);
        for (const w of [...L.words, ...L.links]) assert.ok(w.x >= 30 && w.x + w.w <= book.pw - 30 + 1e-9, `${pg.title}: "${w.text}"`);
        assert.equal(L.number.text, String(i + 1));
        assert.ok(i % 2 ? L.number.x > book.pw / 2 : L.number.x < book.pw / 2, "page number in the outer corner");
      });
    });
  }
  test("links are one line each; on the phone a line is tall enough for a finger", () => {
    const L = layoutPage(notebook[5], 5, BOOKS.mobile, measure, { linkLead: 44 });
    assert.equal(L.links.length, 5);
    for (let i = 1; i < L.links.length; i++) assert.equal(L.links[i].y - L.links[i - 1].y, 44);
    assert.ok(L.links.every((l) => l.h === 44 && l.href));
  });
  test("the two controls are written at the foot, either side of the spine", () => {
    const prev = layoutControl("Previous page", 0, BOOKS.desktop, measure);
    const next = layoutControl("Next page", 1, BOOKS.desktop, measure);
    assert.ok(prev.x + prev.w > PAGE_W - 40 && next.x < 40);
    assert.equal(prev.y, next.y);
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

describe("the archive door on the wide film (04 → 05)", async () => {
  // (the leaves' geometry itself is in tests/unit/bridges.test.mjs: both cuts share it)
  const { DOOR_SWING, doorAngle, TRANSITIONS } = await import("../../src/motion/transitions.js");
  test("shut before its part of the seam; opens monotonically to 89° and stays open", () => {
    assert.equal(doorAngle(0), 0);
    assert.equal(doorAngle(DOOR_SWING[0]), 0);
    let prev = 0;
    for (let q = DOOR_SWING[0]; q <= DOOR_SWING[1] + 1e-9; q += 0.01) {
      const a = doorAngle(q);
      assert.ok(a >= prev - 1e-12);
      prev = a;
    }
    near(doorAngle(DOOR_SWING[1]), 89, 1e-9);
    near(doorAngle(1), 89, 1e-9, "stays open while the camera walks through");
  });
  test("there is a seam out of every chapter but the last", () => {
    assert.deepEqual(Object.keys(TRANSITIONS), ["wanderer", "origins", "workshop", "archives", "evolution", "cinema"]);
  });
});
