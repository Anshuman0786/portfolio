// 01 → 02: the journey from the desert to the notebook (src/motion/gate.js), for both cuts.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { gateFrame, CUTS, PLATE, GATE_FILES, APERTURE, LEAF, CLEAR, SWING_MAX, leafStrips } from "../../src/motion/gate.js";
import { coverPose, toStage } from "../../src/motion/bridges.js";
import { gateAt, bookRest, bookFocus, fromRest } from "../../src/components/pocket/pocketBridges.js";
import { camera } from "../../src/motion/camera.js";
import { media } from "../../src/lib/media.js";

const WIDE = [[1366, 768], [1920, 1080], [1440, 900], [2560, 1080], [768, 1024]];
const PHONE = [[360, 744], [390, 788], [430, 876], [320, 512]];
const covers = (p, W, H, vw, vh) => p.tx <= 1e-4 && p.ty <= 1e-4 && p.tx + p.s * W >= vw - 1e-4 && p.ty + p.s * H >= vh - 1e-4;
const asPose = (c) => ({ s: c.k, tx: c.tx, ty: c.ty });
// the wide film's two ends, as motion/transitions.js gives them
const wide = (vw, vh) => ({
  hero: { W: 1672, H: 941, dome: [1347, 437], ratio: 4.15, maxZoom: 4.6, start: asPose(camera(1672, 941, vw, vh, { x: 1120, y: 470, zoom: 1.14 })) },
  desk: { W: 1672, H: 941, book: [843, 660, 1048], cut: asPose(camera(1672, 941, vw, vh, { x: 836, y: 470, zoom: 1 })), end: asPose(camera(1672, 941, vw, vh, { x: 836, y: 520, zoom: 1.04 })) },
});
const sizeOf = { hero: (c) => c.hero, approach: () => PLATE, gate: () => PLATE, room: () => PLATE, desk: (c) => c.desk };

describe("the three paintings", () => {
  test("are in public/media/transitions", () => {
    for (const f of Object.values(GATE_FILES)) assert.ok(fs.existsSync(`public${media.transition(f)}`), f);
  });
  test("the opening is the leaf's outline: straight sides, a round head, inside the painting", () => {
    assert.deepEqual(APERTURE[0], [LEAF.left, LEAF.bottom]);
    assert.deepEqual(APERTURE.at(-1), [LEAF.right, LEAF.bottom]);
    assert.equal(Math.min(...APERTURE.map((p) => p[1])), LEAF.top);
    for (const [x, y] of APERTURE) assert.ok(x >= LEAF.left && x <= LEAF.right && y >= LEAF.top && y <= LEAF.bottom);
    assert.ok(CLEAR.left > LEAF.left && CLEAR.right < LEAF.right && CLEAR.top > LEAF.spring && CLEAR.bottom < LEAF.bottom);
  });
});

for (const [cut, sizes, config] of [["wide film", WIDE, wide], ["Pocket Cut", PHONE, null]]) {
  describe(`the journey on the ${cut}`, () => {
    const at = (q, vw, vh) => (config ? gateFrame(q, vw, vh, config(vw, vh)) : gateAt(q, vw, vh));
    const dims = (f, vw, vh) => (config ? sizeOf[f.shot](config(vw, vh)) : f.shot === "hero" ? { W: 992, H: 1586 } : f.shot === "desk" ? { W: 1080, H: 1440 } : PLATE);
    test("five shots in order, cut where the shot list says", () => {
      for (const [vw, vh] of sizes) {
        const shots = [];
        for (let i = 0; i <= 1000; i++) {
          const s = at(i / 1000, vw, vh).shot;
          if (shots.at(-1) !== s) shots.push(s);
        }
        assert.deepEqual(shots, ["hero", "approach", "gate", "room", "desk"]);
        assert.equal(at(CUTS.approach - 1e-9, vw, vh).shot, "hero");
        assert.equal(at(CUTS.approach, vw, vh).shot, "approach");
        assert.equal(at(CUTS.gate, vw, vh).shot, "gate");
        assert.equal(at(CUTS.room, vw, vh).shot, "room");
        assert.equal(at(CUTS.desk, vw, vh).shot, "desk");
      }
    });
    test("no painting ever shows an edge, at every size and step", () => {
      for (const [vw, vh] of sizes)
        for (let i = 0; i <= 500; i++) {
          const f = at(i / 500, vw, vh);
          if (f.shot === "desk" && !config) continue; // the phone's notebook comes to rest narrower than cover, by design
          const { W, H } = dims(f, vw, vh);
          assert.ok(covers(f.pose, W, H, vw, vh), `${f.shot} ${vw}×${vh} at ${i / 500}: ${JSON.stringify(f.pose)}`);
        }
    });
    test("it begins and ends exactly on the two chapters' own cameras, and the same q is the same frame", () => {
      for (const [vw, vh] of sizes) {
        const c = config ? config(vw, vh) : { hero: { start: coverPose(992, 1586, vw, vh, 496, 793, 1) }, desk: { end: bookRest(vw, vh) } };
        assert.deepEqual(at(0, vw, vh).pose, c.hero.start);
        assert.deepEqual(at(1, vw, vh).pose, c.desk.end);
        assert.deepEqual(at(0.37, vw, vh), at(0.37, vw, vh));
      }
    });
    test("the camera only ever goes forward through a shot (its scale never falls), and never jumps", () => {
      for (const [vw, vh] of sizes) {
        let prev = null;
        for (let i = 0; i <= 2000; i++) {
          const f = at(i / 2000, vw, vh);
          if (prev && prev.shot === f.shot) {
            if (f.shot !== "desk") assert.ok(f.pose.s >= prev.pose.s - 1e-9, `${f.shot} ${vw}×${vh} at ${i / 2000}`);
            const step = Math.abs(Math.log(f.pose.s / prev.pose.s));
            assert.ok(step < 0.02, `${f.shot} ${vw}×${vh} at ${i / 2000}: zoom step ${step}`);
          }
          prev = f;
        }
      }
    });
    test("the door: shut and still at the threshold, then open before the camera is through", () => {
      for (const [vw, vh] of sizes) {
        const first = at(CUTS.gate, vw, vh);
        assert.equal(first.swing, 0);
        const a = at(CUTS.gate + 0.02, vw, vh);
        assert.deepEqual(a.pose, first.pose, "the camera waits while the leaf starts to move");
        let swing = 0;
        for (let i = 0; i <= 300; i++) {
          const f = at(CUTS.gate + ((CUTS.room - CUTS.gate) * i) / 300 - 1e-9 * (i === 300), vw, vh);
          assert.ok(f.swing >= swing - 1e-9, "it only opens");
          swing = f.swing;
          // the room is behind the opening: never larger than life, always covering the part of it on stage
          const box = [toStage(f.pose, LEAF.left, LEAF.top), toStage(f.pose, LEAF.right, LEAF.bottom)];
          const l = Math.max(0, box[0][0]);
          const t = Math.max(0, box[0][1]);
          const r = Math.min(vw, box[1][0]);
          const b = Math.min(vh, box[1][1]);
          const rc = coverPose(PLATE.W, PLATE.H, vw, vh, 836, 470, 1);
          assert.ok(f.room.s <= rc.s + 1e-9);
          assert.ok(f.room.tx <= l + 1e-6 && f.room.ty <= t + 1e-6 && f.room.tx + f.room.s * PLATE.W >= r - 1e-6 && f.room.ty + f.room.s * PLATE.H >= b - 1e-6, `${vw}×${vh} step ${i}`);
        }
        assert.ok(Math.abs(swing - SWING_MAX) < 1e-6);
        // at the end the four corners of the stage are inside the clear opening: the stone has
        // left the frame because the camera passed it
        const end = at(CUTS.room - 1e-7, vw, vh);
        const [x0, y0] = toStage(end.pose, CLEAR.left, CLEAR.top);
        const [x1, y1] = toStage(end.pose, CLEAR.right, CLEAR.bottom);
        assert.ok(x0 <= 0 && y0 <= 0 && x1 >= vw && y1 >= vh, `${vw}×${vh}: ${[x0, y0, x1, y1].map((n) => n.toFixed(0))}`);
        // and the room behind it is by then exactly the room shot's first frame
        const next = at(CUTS.room, vw, vh);
        for (const k of ["s", "tx", "ty"]) assert.ok(Math.abs(end.room[k] - next.pose[k]) < 0.05 * (k === "s" ? 0.01 : vw / 100), `${k}: ${end.room[k]} vs ${next.pose[k]}`);
      }
    });
  });
}

describe("the leaf, swung", () => {
  test("its hinge stays put; the free edge comes in and gets smaller", () => {
    const shut = leafStrips(0);
    assert.equal(shut[0].dx, LEAF.left);
    assert.ok(Math.abs(shut.at(-1).dx + shut.at(-1).dw - LEAF.right) < 1e-9);
    assert.ok(shut.every((s) => s.shrink === 1));
    const open = leafStrips(SWING_MAX);
    assert.equal(open[0].dx, LEAF.left);
    assert.ok(open.at(-1).dx + open.at(-1).dw < LEAF.left + 20, "nearly edge-on");
    assert.ok(open.at(-1).shrink < open[0].shrink);
  });
});

describe("the notebook on a phone", () => {
  test("at rest the whole painting's width is on the stage; a close reading puts a page across it", () => {
    for (const [vw, vh] of PHONE) {
      const rest = bookRest(vw, vh);
      assert.equal(rest.tx, 0);
      assert.ok(Math.abs(rest.s * 1080 - vw) < 1e-9);
      for (const page of [1, 2]) {
        const f = bookFocus(page, vw, vh);
        assert.ok(f.s / rest.s > 1.9, "about twice the size");
        assert.ok(f.tx <= 0 && f.tx + f.s * 1080 >= vw - 1e-6, "never past the painting's side");
        const t = fromRest(f, rest);
        // the same point of the painting, through the rest pose and then the transform, is where the focus pose puts it
        const x = t.s * (rest.s * 500 + rest.tx) + t.tx;
        assert.ok(Math.abs(x - (f.s * 500 + f.tx)) < 1e-6);
      }
      // the left page's writing column is on screen when reading the left page, the right when reading the right
      const L = bookFocus(1, vw, vh);
      const R = bookFocus(2, vw, vh);
      assert.ok(L.s * 90 + L.tx >= -4 && L.s * 520 + L.tx <= vw + 4);
      assert.ok(R.s * 560 + R.tx >= -4 && R.s * 1000 + R.tx <= vw + 4);
    }
  });
});
