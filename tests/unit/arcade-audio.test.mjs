import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createArcadeAudio, CUES, MAX_VOICES, cueGap } from "../../src/audio/arcadeAudio.js";
import { GAMES } from "../../src/arcade/games/index.js";
import { mulberry32 } from "../../src/arcade/rng.js";

// A counting stand-in for the Web Audio graph. Time only moves when the test says so, and a
// source "ends" (firing onended) once the clock passes its stop time.
function fakeAudio({ state = "running" } = {}) {
  const made = { oscillator: 0, bufferSource: 0, gain: 0, filter: 0, buffer: 0 };
  const sources = [];
  const param = (value = 0) => ({
    value,
    calls: [],
    setValueAtTime(v, t) { this.calls.push(["set", v, t]); this.value = v; },
    exponentialRampToValueAtTime(v, t) { this.calls.push(["exp", v, t]); },
    setTargetAtTime(v, t, c) { this.calls.push(["target", v, t, c]); this.target = v; },
    cancelScheduledValues(t) { this.calls.push(["cancel", t]); },
  });
  const node = (extra) => ({ connected: 0, connect(to) { this.connected++; return to; }, disconnect() { this.connected = 0; this.gone = true; }, ...extra });
  const source = (kind) => {
    const n = node({ kind, frequency: param(440), started: false, stopAt: Infinity, onended: null, start() { this.started = true; }, stop(t = ctx.currentTime) { this.stopAt = Math.min(this.stopAt, t); } });
    sources.push(n);
    return n;
  };
  const ctx = {
    state,
    currentTime: 0,
    sampleRate: 8000,
    createOscillator() { made.oscillator++; return source("osc"); },
    createBufferSource() { made.bufferSource++; return source("noise"); },
    createGain() { made.gain++; return node({ gain: param(1) }); },
    createBiquadFilter() { made.filter++; return node({ frequency: param(350), Q: param(1) }); },
    createBuffer(ch, len) { made.buffer++; const data = new Float32Array(len); return { getChannelData: () => data }; },
  };
  const bus = node({});
  // Advance the clock, ending any source whose stop time has passed.
  const tick = (dt) => {
    ctx.currentTime += dt;
    for (const n of sources) if (n.started && !n.ended && ctx.currentTime >= n.stopAt) (n.ended = true), n.onended?.();
  };
  const total = () => made.oscillator + made.bufferSource + made.gain + made.filter;
  const live = () => sources.filter((n) => n.started && !n.ended);
  return { ctx, bus, made, sources, tick, total, live };
}

describe("arcade audio", () => {
  test("every event an engine can emit has a cue, and nothing else does", () => {
    const names = new Set();
    for (const g of GAMES) {
      const r = mulberry32(3);
      let s = g.create(3);
      for (let i = 0; i < 20000; i++) {
        const held = ["up", "down", "left", "right", "fire"].filter(() => r() < 0.3);
        g.update(s, 1 / 60, { held: new Set(i % 400 < 200 ? ["up"] : held), pressed: new Set(r() < 0.05 ? ["up"] : []), pointer: { active: false, x: 0, y: 0 } });
        for (const e of g.drain(s)) names.add(e.type);
        if (g.status(s) !== "playing") s = g.create(i);
      }
    }
    for (const n of names) assert.ok(CUES[n], `no cue for ${n}`);
    const expected = [
      "snake.turn", "snake.food", "snake.hit", "snake.over",
      "signal.paddle", "signal.wall", "signal.point", "signal.miss",
      "breaker.serve", "breaker.paddle", "breaker.brick", "breaker.bonus", "breaker.finish", "breaker.loss",
      "race.light", "race.go", "race.shift", "race.skid", "race.gravel", "race.hit", "race.lap", "race.finish",
    ];
    assert.deepEqual(Object.keys(CUES).sort(), [...expected].sort());
    // Each game's cues are distinct from one another: no one generic beep.
    const sig = Object.values(CUES).map((c) => JSON.stringify(c));
    assert.equal(new Set(sig).size, sig.length);
  });

  test("a cue plays one short voice into the bus", () => {
    const a = fakeAudio();
    const sfx = createArcadeAudio(a.ctx, a.bus, () => true);
    assert.equal(sfx.cue("snake.food"), true);
    assert.deepEqual(a.made, { oscillator: 1, bufferSource: 0, gain: 1, filter: 1, buffer: 0 });
    assert.equal(sfx.voiceCount(), 1);
    assert.ok(a.sources[0].started && a.sources[0].stopAt < 0.2);
    a.tick(0.3);
    assert.equal(sfx.voiceCount(), 0);
    assert.ok(a.sources[0].gone); // disconnected when it ended
    assert.equal(sfx.cue("snake.hit"), true); // a noise cue builds the noise buffer once
    a.tick(0.5);
    sfx.cue("race.hit");
    assert.equal(a.made.buffer, 1);
    assert.equal(a.made.bufferSource, 2);
  });

  test("muted, suspended, closed or missing context: no node is created", () => {
    const a = fakeAudio();
    let on = false;
    const sfx = createArcadeAudio(a.ctx, a.bus, () => on);
    for (const name of Object.keys(CUES)) assert.equal(sfx.cue(name), false);
    sfx.updateEngine({ rpm: 0.5, throttle: 1, slip: 0 });
    sfx.play([{ type: "race.go" }, { type: "snake.food", strength: 1 }]);
    assert.equal(a.total(), 0);
    on = true;
    for (const state of ["suspended", "closed", "interrupted"]) {
      a.ctx.state = state;
      assert.equal(sfx.cue("race.go"), false);
      sfx.updateEngine({ rpm: 1 });
    }
    assert.equal(a.total(), 0);
    a.ctx.state = "running";
    assert.equal(sfx.cue("no.such.cue"), false);
    assert.equal(a.total(), 0);

    for (const [ctx, bus, enabled] of [[null, a.bus, () => true], [undefined, undefined, undefined], [a.ctx, null, () => true], [a.ctx, a.bus, () => { throw new Error("store gone"); }]]) {
      const s = createArcadeAudio(ctx, bus, enabled);
      assert.doesNotThrow(() => {
        s.cue("snake.food");
        s.play([{ type: "race.hit", strength: 0.5 }, null]);
        s.updateEngine({ rpm: 1, throttle: 1 });
        s.updateEngine();
        s.stopEngine();
        s.stopAll();
      });
      assert.equal(s.voiceCount(), 0);
      assert.equal(s.engineOn(), false);
    }
    assert.equal(a.total(), 0);
  });

  test("never throws when the context breaks mid-call", () => {
    const a = fakeAudio();
    const sfx = createArcadeAudio(a.ctx, a.bus, () => true);
    a.ctx.createOscillator = () => { throw new Error("InvalidStateError"); };
    assert.doesNotThrow(() => {
      assert.equal(sfx.cue("snake.food"), false);
      sfx.updateEngine({ rpm: 0.4 });
      sfx.stopAll();
    });
    assert.equal(sfx.voiceCount(), 0);
    assert.equal(sfx.engineOn(), false);
  });

  test("voice budget: at most seven one-shots sound at once", () => {
    const a = fakeAudio();
    const sfx = createArcadeAudio(a.ctx, a.bus, () => true);
    const names = Object.keys(CUES);
    let played = 0;
    for (const name of names) if (sfx.cue(name)) played++;
    assert.equal(MAX_VOICES, 7);
    assert.equal(played, MAX_VOICES);
    assert.equal(sfx.voiceCount(), MAX_VOICES);
    assert.equal(a.made.oscillator + a.made.bufferSource, MAX_VOICES);
    assert.equal(a.live().length, MAX_VOICES);
    // Once they have ended the budget is free again.
    a.tick(0.5);
    assert.equal(sfx.voiceCount(), 0);
    assert.equal(sfx.cue(names[names.length - 1]), true);
    // A voice whose onended never arrives (context hiccup) cannot hold a slot for ever.
    const b = fakeAudio();
    const lossy = createArcadeAudio(b.ctx, b.bus, () => true);
    for (const name of names) lossy.cue(name);
    for (const n of b.sources) n.onended = null;
    b.tick(2);
    assert.equal(lossy.cue("snake.food"), true);
    assert.equal(lossy.voiceCount(), 1);
  });

  test("rate limit: the same cue cannot machine-gun, different cues are independent", () => {
    const a = fakeAudio();
    const sfx = createArcadeAudio(a.ctx, a.bus, () => true);
    assert.equal(sfx.cue("race.skid"), true);
    assert.equal(sfx.cue("race.skid"), false);
    assert.equal(sfx.cue("race.gravel"), true); // a different cue is not held back
    a.tick(cueGap("race.skid") - 0.02);
    assert.equal(sfx.cue("race.skid"), false);
    a.tick(0.03);
    assert.equal(sfx.cue("race.skid"), true);
    assert.ok(cueGap("snake.turn") >= 0.1 && cueGap("race.gravel") >= 0.2);
    for (const name of Object.keys(CUES)) assert.ok(cueGap(name) >= 0.04 && cueGap(name) <= 0.2);
    // Sixty frames of the same event make only a handful of voices.
    const b = fakeAudio();
    const burst = createArcadeAudio(b.ctx, b.bus, () => true);
    let n = 0;
    for (let i = 0; i < 60; i++) (burst.cue("breaker.brick") && n++, b.tick(1 / 60));
    assert.ok(n >= 10 && n <= 21, `${n} bricks in a second`);
    // A cue dropped by the voice budget does not start its rate-limit clock.
    const c = fakeAudio();
    const full = createArcadeAudio(c.ctx, c.bus, () => true);
    for (const name of Object.keys(CUES).slice(0, MAX_VOICES)) full.cue(name);
    assert.equal(full.cue("race.finish"), false);
    for (const n2 of c.sources) (n2.ended = true), n2.onended?.();
    assert.equal(full.cue("race.finish"), true);
  });

  test("strength scales the gain within bounds", () => {
    const peak = (strength) => {
      const a = fakeAudio();
      const amps = [];
      const make = a.ctx.createGain.bind(a.ctx);
      a.ctx.createGain = () => { const g = make(); amps.push(g); return g; };
      createArcadeAudio(a.ctx, a.bus, () => true).cue("race.hit", strength);
      return Math.max(...amps[0].gain.calls.filter((c) => c[0] === "exp").map((c) => c[1]));
    };
    assert.equal(peak(1), CUES["race.hit"].g);
    assert.equal(peak(undefined), CUES["race.hit"].g);
    assert.ok(Math.abs(peak(0.5) - CUES["race.hit"].g * 0.5) < 1e-12);
    assert.ok(Math.abs(peak(0) - CUES["race.hit"].g * 0.15) < 1e-12); // never fully silent
    assert.equal(peak(99), CUES["race.hit"].g); // never louder than the cue
    assert.ok(Math.abs(peak(NaN) - CUES["race.hit"].g * 0.15) < 1e-12);
    for (const c of Object.values(CUES)) assert.ok(c.g > 0 && c.g <= 0.2 && c.d <= 0.3);
  });

  test("updateEngine creates exactly one engine voice and reuses it", () => {
    const a = fakeAudio();
    const sfx = createArcadeAudio(a.ctx, a.bus, () => true);
    sfx.updateEngine({ rpm: 0.2, throttle: 0.5, slip: 0 });
    const after = { ...a.made };
    assert.deepEqual(after, { oscillator: 2, bufferSource: 0, gain: 1, filter: 1, buffer: 0 });
    assert.equal(sfx.engineOn(), true);
    assert.equal(sfx.voiceCount(), 0); // the engine is outside the one-shot budget
    for (let i = 0; i < 600; i++) {
      sfx.updateEngine({ rpm: (i % 100) / 100, throttle: i % 2, slip: 0.3 });
      a.tick(1 / 60);
    }
    assert.deepEqual(a.made, after);
    assert.equal(a.live().length, 2);
    // Pitch follows rpm; out-of-range and junk inputs are clamped, never NaN.
    const pitch = () => a.sources[0].frequency.target;
    sfx.updateEngine({ rpm: 0 });
    const low = pitch();
    sfx.updateEngine({ rpm: 1 });
    const high = pitch();
    assert.ok(high > low * 2);
    sfx.updateEngine({ rpm: 50, throttle: -3, slip: NaN });
    assert.equal(pitch(), high);
    sfx.updateEngine({ rpm: "x" });
    assert.equal(pitch(), low);
    assert.deepEqual(a.made, after);
  });

  test("stopEngine and stopAll stop the engine voice; the next update makes a fresh one", () => {
    const a = fakeAudio();
    let on = true;
    const sfx = createArcadeAudio(a.ctx, a.bus, () => on);
    sfx.updateEngine({ rpm: 0.5, throttle: 1 });
    sfx.cue("race.go");
    sfx.cue("race.lap");
    assert.equal(a.live().length, 4);
    sfx.stopAll();
    assert.equal(sfx.engineOn(), false);
    for (const n of a.sources) assert.ok(n.stopAt <= a.ctx.currentTime + 0.14, "everything is scheduled to stop at once");
    a.tick(0.2);
    assert.equal(a.live().length, 0);
    assert.equal(sfx.voiceCount(), 0);
    for (const n of a.sources) assert.ok(n.gone);
    assert.doesNotThrow(() => (sfx.stopAll(), sfx.stopEngine()));
    // stopAll also clears the rate limiter, so a restart is not swallowed.
    assert.equal(sfx.cue("race.go"), true);

    sfx.updateEngine({ rpm: 0.3 });
    assert.equal(a.made.oscillator, 2 + 2 + 1 + 2); // first engine, two cues, one cue, a new engine
    assert.equal(sfx.engineOn(), true);
    // Muting mid-race stops the engine on the next update and does not rebuild it.
    on = false;
    const before = a.total();
    sfx.updateEngine({ rpm: 0.9, throttle: 1 });
    assert.equal(sfx.engineOn(), false);
    sfx.updateEngine({ rpm: 0.9, throttle: 1 });
    assert.equal(a.total(), before);
    a.tick(0.2);
    assert.equal(a.live().length, 0);
    // stopEngine alone leaves one-shots playing.
    on = true;
    sfx.updateEngine({ rpm: 0.3 });
    a.tick(0.1);
    sfx.cue("race.finish");
    sfx.stopEngine();
    assert.equal(sfx.engineOn(), false);
    assert.equal(sfx.voiceCount(), 1);
  });

  test("play() takes an engine's drained events straight through", () => {
    const a = fakeAudio();
    const sfx = createArcadeAudio(a.ctx, a.bus, () => true);
    const snake = GAMES[0];
    const s = snake.create(1);
    s.acc = 1;
    s.food = { x: s.body[0].x + 1, y: s.body[0].y };
    snake.update(s, 0, { held: new Set(), pressed: new Set(), pointer: { active: false, x: 0, y: 0 } });
    sfx.play(snake.drain(s));
    assert.equal(a.made.oscillator, 1);
    sfx.play([]);
    sfx.play(undefined);
    assert.equal(a.made.oscillator, 1);
  });
});
