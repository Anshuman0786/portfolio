// Pocket Cut camera geometry: the four walk-through transitions, as pure numbers.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { PORTALS, SHOTS, portalAt, portalBox, coverShot, closeShot, holeOf, clipOf, smooth } from "../../src/components/pocket/geometry.js";

const steps = Array.from({ length: 401 }, (_, i) => i / 400);

describe("ways in through an opening", () => {
  test("there is one for each of: the doorway, the far door, the photograph, the screen", () => {
    assert.deepEqual(Object.keys(PORTALS), ["origins", "evolution", "cinema", "epilogue"]);
    assert.deepEqual(Object.values(PORTALS).map((P) => P.art.name), ["observatory-door", "archives", "evolution", "cinema"]);
  });

  for (const [id, P] of Object.entries(PORTALS)) {
    describe(id, () => {
      test("the scene being left covers the frame at every step: no edge of its painting ever shows", () => {
        for (const p of steps) {
          const [l, t, r, b] = portalBox(P, p);
          assert.ok(l <= 1e-6 && t <= 1e-6 && r >= 100 - 1e-6 && b >= 100 - 1e-6, `${id} at ${p}: ${[l, t, r, b].map((v) => v.toFixed(2))}`);
        }
      });
      test("it starts as the old scene untouched and the camera only ever moves forward", () => {
        assert.deepEqual(portalAt(P, 0), { z: 1, u: 0, d: Math.min(1, 1 / P.fit) });
        let last = portalAt(P, 0);
        for (const p of steps.slice(1)) {
          const now = portalAt(P, p);
          assert.ok(now.z > last.z && now.u >= last.u && now.d >= last.d, `${id} at ${p}`);
          last = now;
        }
      });
      test("by the end the new picture is exactly its own frame, and the opening has swallowed it", () => {
        const end = portalAt(P, 1);
        assert.equal(end.d, 1);
        assert.equal(end.u, 1);
        assert.ok(P.settle <= P.end && P.fit <= P.end, "the picture and the opening both arrive before the move ends");
        // the frame's corners, seen from the opening's centre at the final scale, lie inside it
        const sx = (P.zoom * 100 * P.end) / P.art.W;
        const sy = sx / P.ratio;
        const xs = P.hole.map((h) => h[0]);
        const ys = P.hole.map((h) => h[1]);
        for (const [px, py] of [[0, 0], [100, 0], [100, 100], [0, 100]]) {
          const x = P.cx + (px - P.focus[0]) / sx;
          const y = P.cy + (py - P.focus[1]) / sy;
          assert.ok(x > Math.min(...xs) && x < Math.max(...xs) && y > Math.min(...ys) && y < Math.max(...ys), `${id}: corner ${px},${py}`);
        }
      });
      test("the picture held in the opening always covers the opening", () => {
        // its scale against the opening's, in frame widths: never smaller in either direction
        for (const p of steps) {
          const { z, d } = portalAt(P, p);
          if (d === 1) break;
          const w = (P.box[2] / P.art.W) * P.zoom * z;
          const h = (P.box[3] / P.art.W) * P.zoom * z;
          assert.ok(d >= w - 1e-9 && d * P.ratio >= h - 1e-9, `${id} at ${p}`);
        }
      });
      test("progress outside 0…1 is held at the ends", () => {
        assert.deepEqual(portalAt(P, -3), portalAt(P, 0));
        assert.deepEqual(portalAt(P, 7), portalAt(P, 1));
      });
    });
  }
});

describe("placing things on a painting", () => {
  test("an establishing shot crops its painting to the frame and never leaves a gap", () => {
    for (const [id, s] of Object.entries(SHOTS)) {
      const box = coverShot(s).whole;
      const top = parseFloat(box.top);
      const height = parseFloat(box.height);
      assert.equal(parseFloat(box.left), 0, id);
      assert.equal(parseFloat(box.width), 100, id);
      assert.ok(top <= 1e-9 && top + height >= 100 - 1e-9, `${id}: ${top} + ${height}`);
    }
  });
  test("a close shot puts its art point where it was asked to", () => {
    const shot = closeShot({ W: 1000, H: 2000, zoom: 2, cx: 250, cy: 500, fx: 30, fy: 40, ratio: 1.25 });
    assert.deepEqual(shot.at(250, 500, 100, 100), { left: "30%", top: "40%", width: "20%", height: "16%" });
  });
  test("an opening is cut out of its painting as one even-odd polygon", () => {
    const art = { W: 100, H: 200 };
    assert.equal(clipOf([[50, 100]], art), "50.00% 50.00%");
    assert.match(holeOf([[10, 20], [90, 20], [90, 180]], art), /^polygon\(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 10\.00% 10\.00%, 90\.00% 10\.00%, 90\.00% 90\.00%, 10\.00% 10\.00%\)$/);
  });
  test("the easing used for a way in starts and ends at rest", () => {
    assert.equal(smooth(0), 0);
    assert.equal(smooth(1), 1);
    assert.equal(smooth(0.5), 0.5);
  });
});
