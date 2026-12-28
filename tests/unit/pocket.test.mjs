// Pocket Cut: pure helpers (pointer geometry, holds, best scores), shell query wiring, content.
import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { toLogical, swipeDir, createHolds } from "../../src/arcade/pointer.js";
import { bestKey, readBest, commitBest, clearBest } from "../../src/arcade/best.js";
import { POCKET_QUERY } from "../../src/lib/shell.js";
import { GAMES } from "../../src/arcade/games/index.js";
import { film, pocket, projects, milestones, interests, talk, journal } from "../../src/content.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

describe("canvas pointer mapping (object-fit: contain)", () => {
  const W = 480;
  const H = 360;
  test("an exact 4:3 box maps corner to corner", () => {
    const r = { left: 10, top: 20, width: 240, height: 180 };
    assert.deepEqual(toLogical(r, W, H, 10, 20), { x: 0, y: 0 });
    assert.deepEqual(toLogical(r, W, H, 250, 200), { x: W, y: H });
    assert.deepEqual(toLogical(r, W, H, 130, 110), { x: W / 2, y: H / 2 });
  });
  test("a wide box is letterboxed left and right: the bars are taken off", () => {
    const r = { left: 0, top: 0, width: 400, height: 180 }; // picture is 240 wide, 80px bars
    const centre = toLogical(r, W, H, 200, 90);
    near(centre.x, 240);
    near(centre.y, 180);
    near(toLogical(r, W, H, 80, 0).x, 0); // left edge of the picture
    near(toLogical(r, W, H, 320, 180).x, W); // right edge of the picture
    assert.ok(toLogical(r, W, H, 40, 90).x < 0); // on the bar: outside the field
  });
  test("a tall box is letterboxed top and bottom", () => {
    const r = { left: 5, top: 5, width: 240, height: 300 }; // picture is 180 tall, 60px bars
    near(toLogical(r, W, H, 5, 65).y, 0);
    near(toLogical(r, W, H, 245, 245).y, H);
    near(toLogical(r, W, H, 125, 155).x, W / 2);
  });
  test("the Pocket Cut's glass (≈ 351×266 on a 390px phone) is within a hair of 4:3", () => {
    const r = { left: 19.5, top: 87, width: 351.7, height: 265.7 };
    const p = toLogical(r, W, H, 19.5 + 351.7 / 2, 87 + 265.7 / 2);
    near(p.x, 240, 1e-6);
    near(p.y, 180, 1e-6);
  });
  test("a box with no size yields the centre, never NaN", () => {
    const p = toLogical({ left: 0, top: 0, width: 0, height: 0 }, W, H, 5, 5);
    assert.deepEqual(p, { x: 240, y: 180 });
  });
});

describe("flicks", () => {
  test("short moves are ignored; the dominant axis wins", () => {
    assert.equal(swipeDir(5, 9), null);
    assert.equal(swipeDir(40, 10), "right");
    assert.equal(swipeDir(-40, 10), "left");
    assert.equal(swipeDir(8, -30), "up");
    assert.equal(swipeDir(8, 30), "down");
  });
});

describe("holds: every finger and key owns its own press", () => {
  let held, pressed, holds;
  beforeEach(() => {
    held = new Set();
    pressed = new Set();
    holds = createHolds(held, pressed);
  });
  test("press sets held and one pressed edge; release clears held", () => {
    holds.press("left", 1);
    assert.deepEqual([...held], ["left"]);
    assert.deepEqual([...pressed], ["left"]);
    pressed.clear();
    holds.press("left", 1); // the same pointer again is not a new press
    assert.equal(pressed.size, 0);
    holds.release("left", 1);
    assert.equal(held.size, 0);
  });
  test("two owners on one control: it stays held until both let go", () => {
    holds.press("down", 1);
    holds.press("down", 2);
    holds.release("down", 1);
    assert.ok(held.has("down"));
    holds.release("down", 2);
    assert.ok(!held.has("down"));
  });
  test("steering and braking coexist; releasing one keeps the other", () => {
    holds.press("left", 1);
    holds.press("down", 2);
    assert.deepEqual([...held].sort(), ["down", "left"]);
    holds.release("left", 1);
    assert.deepEqual([...held], ["down"]);
  });
  test("releasing an owner that never pressed is a no-op", () => {
    holds.press("left", 1);
    holds.release("left", 9);
    holds.release("right", 1);
    assert.ok(held.has("left"));
  });
  test("releaseOwner drops one finger everywhere; clear drops everything", () => {
    holds.press("left", 1);
    holds.press("fire", 1);
    holds.press("fire", 2);
    holds.releaseOwner(1);
    assert.deepEqual([...held], ["fire"]);
    holds.clear();
    assert.equal(held.size + pressed.size, 0);
    holds.press("fire", 2); // usable again after a clear
    assert.ok(held.has("fire"));
  });
});

describe("best scores: one set of keys for every arcade host", () => {
  beforeEach(() => {
    const data = new Map();
    globalThis.localStorage = {
      getItem: (k) => (data.has(k) ? data.get(k) : null),
      setItem: (k, v) => data.set(k, String(v)),
      removeItem: (k) => data.delete(k),
    };
  });
  test("keys are the production keys the wide film already uses", () => {
    assert.equal(bestKey("snake"), "unfinished.arcade.v1.snake");
    for (const g of GAMES) assert.match(bestKey(g.id), /^unfinished\.arcade\.v1\.[a-z-]+$/);
  });
  test("only a higher score is stored", () => {
    assert.equal(readBest("snake"), 0);
    assert.equal(commitBest("snake", 4), 4);
    assert.equal(commitBest("snake", 2), 4);
    assert.equal(readBest("snake"), 4);
    assert.equal(commitBest("snake", 9), 9);
    clearBest("snake");
    assert.equal(readBest("snake"), 0);
  });
  test("corrupt, negative and non-finite values read as 0 and are never written", () => {
    localStorage.setItem(bestKey("snake"), "abc");
    assert.equal(readBest("snake"), 0);
    localStorage.setItem(bestKey("snake"), "-5");
    assert.equal(readBest("snake"), 0);
    assert.equal(commitBest("snake", NaN), 0);
    assert.equal(commitBest("snake", Infinity), 0);
  });
  test("storage that throws (private mode) never breaks a game", () => {
    globalThis.localStorage = {
      getItem() {
        throw new Error("denied");
      },
      setItem() {
        throw new Error("denied");
      },
      removeItem() {
        throw new Error("denied");
      },
    };
    assert.equal(readBest("snake"), 0);
    assert.doesNotThrow(() => commitBest("snake", 3));
    assert.doesNotThrow(() => clearBest("snake"));
  });
});

describe("which cut: the same rule before first paint and at runtime", () => {
  const html = fs.readFileSync(new URL("../../index.html", import.meta.url), "utf8");
  test("index.html's boot script and hero preload use POCKET_QUERY verbatim", () => {
    assert.ok(html.includes(`matchMedia("${POCKET_QUERY}")`), "boot script query differs from src/lib/shell.js");
    assert.ok(html.includes(`media="${POCKET_QUERY}"`), "pocket hero preload media differs from src/lib/shell.js");
  });
  test("the choice never looks at the motion preference", () => {
    assert.ok(!/reduced-motion/.test(POCKET_QUERY));
  });
  test("the wide film's preloads use the exact complement of the pocket query", () => {
    const wide = "(min-width: 1025px), (min-width: 768px) and (orientation: landscape) and (min-height: 501px)";
    assert.equal(html.split(`media="${wide}"`).length - 1, 2);
    // brute-force check that the two queries partition every viewport
    const pocketRule = (w, h) => w <= 767 || (w <= 1024 && h >= w) || (w <= 1024 && h <= 500 && w > h);
    const wideRule = (w, h) => w >= 1025 || (w >= 768 && w > h && h >= 501);
    for (let w = 300; w <= 1300; w += 7) for (let h = 300; h <= 1400; h += 11) assert.notEqual(pocketRule(w, h), wideRule(w, h), `${w}×${h}`);
  });
  test("the brief's test sizes land on the intended cut", () => {
    const pocketRule = (w, h) => w <= 767 || (w <= 1024 && h >= w) || (w <= 1024 && h <= 500 && w > h);
    for (const [w, h] of [[320, 568], [360, 800], [390, 844], [412, 915], [430, 932], [768, 1024], [844, 390]]) assert.ok(pocketRule(w, h), `${w}×${h}`);
    for (const [w, h] of [[1024, 768], [1366, 768], [1920, 1080], [1280, 480]]) assert.ok(!pocketRule(w, h), `${w}×${h}`);
  });
});

describe("content the Pocket Cut reads", () => {
  test("seven chapters with the shared anchors", () => {
    assert.deepEqual(
      film.chapters.map((c) => c.id),
      ["wanderer", "origins", "workshop", "archives", "evolution", "cinema", "epilogue"],
    );
  });
  test("every painted chapter has a tagline; facts stay in the shared data", () => {
    for (const id of ["origins", "workshop", "archives", "evolution", "cinema"]) assert.ok(pocket.taglines[id]?.length > 5, id);
    assert.equal(projects.length, 9);
    assert.equal(milestones.length, 6);
    assert.equal(interests.length, 4);
    assert.equal(talk.topics.length, 6);
    assert.equal(journal.length, 3);
    assert.match(pocket.talkNote, /not a live chat/);
    assert.match(pocket.talkNote, /not an AI/);
  });
  test("the four engines expose what the phone controls need", () => {
    assert.deepEqual(
      GAMES.map((g) => g.title),
      ["Snake", "Twin Signal", "Reel Breaker", "Retro Grand Prix"],
    );
    for (const g of GAMES) {
      assert.equal(g.W, 480);
      assert.equal(g.H, 360);
      assert.ok(g.touch.length >= 2 && g.touch.every((t) => ["up", "down", "left", "right", "fire"].includes(t)));
    }
  });
});
