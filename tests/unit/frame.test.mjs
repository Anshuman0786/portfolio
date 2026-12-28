// The shared frame scheduler: isolation of failing callbacks, no double scheduling, visibility.
import { test, describe, before, beforeEach } from "node:test";
import assert from "node:assert/strict";

let frame;
let queue = [];
let rafId = 0;
let hidden = false;
const docListeners = {};
const winListeners = {};
const events = [];
const errors = [];
const step = (now) => {
  const jobs = queue;
  queue = [];
  for (const [, fn] of jobs) fn(now);
};

before(async () => {
  globalThis.document = {
    get hidden() {
      return hidden;
    },
    addEventListener: (t, fn) => (docListeners[t] = fn),
  };
  globalThis.window = {
    addEventListener: (t, fn) => (winListeners[t] = fn),
    dispatchEvent: (e) => events.push(e),
  };
  globalThis.CustomEvent = class {
    constructor(type, init) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
  globalThis.requestAnimationFrame = (fn) => (queue.push([++rafId, fn]), rafId);
  globalThis.cancelAnimationFrame = (id) => (queue = queue.filter(([i]) => i !== id));
  console.error = (...a) => errors.push(a);
  frame = await import("../../src/motion/frame.js");
});

beforeEach(() => {
  hidden = false;
  step(0); // drain anything left over
  events.length = 0;
  errors.length = 0;
});

describe("frame scheduler", () => {
  test("a once-job runs once, however often it is requested; dt is capped at 50ms", () => {
    let n = 0;
    let seen = null;
    const job = (now, dt) => (n++, (seen = dt));
    frame.requestFrame(job);
    frame.requestFrame(job);
    assert.equal(queue.length, 1, "one animation frame, not two");
    step(1000);
    assert.equal(n, 1);
    assert.ok(seen > 0 && seen <= 0.05);
    assert.equal(queue.length, 0, "nothing left scheduled when idle");
  });

  test("a throwing once-job does not stop the jobs after it, nor the next frame", () => {
    const ran = [];
    frame.requestFrame(function bad() {
      ran.push("bad");
      throw new Error("boom");
    });
    frame.requestFrame(() => ran.push("good"));
    step(16);
    assert.deepEqual(ran, ["bad", "good"]);
    assert.equal(errors.length, 1, "reported once");
    assert.equal(events[0].type, "unfinished:frame-error");
    assert.equal(events[0].detail.kind, "once");
    assert.equal(events[0].detail.callback, "bad");
    frame.requestFrame(() => ran.push("later"));
    step(32);
    assert.deepEqual(ran, ["bad", "good", "later"]);
  });

  test("a job that queues another job and then throws: the queued job still runs next frame", () => {
    const ran = [];
    frame.requestFrame(() => {
      frame.requestFrame(() => ran.push("queued"));
      throw new Error("after queueing");
    });
    step(16);
    assert.equal(queue.length, 1, "the next frame was scheduled despite the throw");
    step(32);
    assert.deepEqual(ran, ["queued"]);
  });

  test("a throwing loop is removed and reported once; other loops keep running every frame", () => {
    let good = 0;
    let bad = 0;
    frame.addLoop(() => {
      bad++;
      throw new Error("decorative effect failed");
    });
    const stop = frame.addLoop(() => good++);
    step(16);
    step(32);
    step(48);
    assert.equal(bad, 1);
    assert.equal(good, 3);
    assert.equal(errors.length, 1);
    assert.equal(frame.frameStats().loops, 1);
    stop();
    step(64);
    assert.equal(frame.frameStats().loops, 0);
    assert.equal(queue.length, 0, "no recurring frame once nothing needs one");
  });

  test("a loop that unregisters and re-registers during its own frame is not revisited (no endless frame)", () => {
    let calls = 0;
    let stop;
    const loop = () => {
      calls++;
      stop();
      stop = frame.addLoop(loop);
    };
    stop = frame.addLoop(loop);
    step(16);
    assert.equal(calls, 1);
    step(32);
    assert.equal(calls, 2);
    stop();
    step(48);
  });

  test("never two animation frames at once, whatever is requested from inside a tick", () => {
    const stop = frame.addLoop(() => {
      frame.requestFrame(() => {});
      frame.requestFrame(() => {});
    });
    step(16);
    assert.equal(queue.length, 1);
    step(32);
    assert.equal(queue.length, 1);
    stop();
    step(48);
    step(64);
    assert.equal(queue.length, 0);
  });

  test("a cancelled job does not run, even when it was already picked up for this frame", () => {
    const ran = [];
    let cancel;
    frame.requestFrame(() => cancel());
    cancel = frame.requestFrame(() => ran.push("cancelled job ran"));
    step(16);
    assert.deepEqual(ran, []);
    const c2 = frame.requestFrame(() => ran.push("x"));
    c2();
    step(32);
    assert.deepEqual(ran, []);
  });

  test("hidden tab: nothing runs or is scheduled; on return the clock restarts (no time-away dt)", () => {
    const dts = [];
    const stop = frame.addLoop((now, dt) => dts.push(dt));
    step(1000);
    hidden = true;
    docListeners.visibilitychange();
    assert.equal(queue.length, 0, "the pending frame was cancelled");
    frame.requestFrame(() => dts.push("ran while hidden"));
    assert.equal(queue.length, 0);
    hidden = false;
    docListeners.visibilitychange();
    assert.equal(queue.length, 1);
    step(61000); // a minute later
    assert.ok(!dts.includes("ran while hidden") || dts.at(-1) !== "ran while hidden");
    const numeric = dts.filter((d) => typeof d === "number");
    assert.ok(numeric.at(-1) <= 1 / 60 + 1e-9, `first frame back uses a fresh clock, got ${numeric.at(-1)}`);
    stop();
    step(61016);
  });

  test("pageshow (back/forward cache) wakes pending work", () => {
    let n = 0;
    hidden = true;
    frame.requestFrame(() => n++);
    assert.equal(queue.length, 0);
    hidden = false;
    winListeners.pageshow();
    step(16);
    assert.equal(n, 1);
  });

  test("a failing error listener cannot break the scheduler", () => {
    const original = window.dispatchEvent;
    window.dispatchEvent = () => {
      throw new Error("listener blew up");
    };
    let after = 0;
    frame.requestFrame(() => {
      throw new Error("job");
    });
    frame.requestFrame(() => after++);
    step(16);
    window.dispatchEvent = original;
    assert.equal(after, 1);
  });
});

describe("hash decoding", () => {
  test("invalid escapes are 'no target', never an exception", async () => {
    const { hashId } = await import("../../src/lib/hash.js");
    assert.equal(hashId("#archives"), "archives");
    assert.equal(hashId("/x#file-preza"), "file-preza");
    assert.equal(hashId("#caf%C3%A9"), "café");
    assert.equal(hashId("#%E0%A4%A"), "");
    assert.equal(hashId("#%"), "");
    assert.equal(hashId(""), "");
    assert.equal(hashId(null), "");
    assert.equal(hashId("no-hash"), "");
  });
});
