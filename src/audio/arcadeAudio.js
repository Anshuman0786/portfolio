// Original procedural arcade sound effects. Uses the existing opt-in AudioContext only: this
// module never creates a context, never imports a game engine, and never throws. A host drains
// an engine's semantic events and calls cue(type, strength); the race feeds updateEngine().
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Number(v) || 0));

export const MAX_VOICES = 7;

// All gain values are pre existing sfxBus/master.
export const CUES = {
  "snake.turn": { f0: 410, f1: 350, d: 0.045, g: 0.055, cut: 1200 },
  "snake.food": { f0: 500, f1: 940, d: 0.1, g: 0.13 },
  "snake.hit": { wave: "noise", d: 0.17, g: 0.17, cut: 320 },
  "snake.over": { f0: 250, f1: 70, d: 0.22, g: 0.11 },
  "signal.paddle": { wave: "square", f0: 620, f1: 410, d: 0.055, g: 0.06, cut: 1700 },
  "signal.wall": { f0: 350, f1: 310, d: 0.04, g: 0.045 },
  "signal.point": { f0: 460, f1: 760, d: 0.14, g: 0.12 },
  "signal.miss": { f0: 170, f1: 90, d: 0.14, g: 0.1 },
  "breaker.serve": { wave: "square", f0: 340, f1: 590, d: 0.065, g: 0.07 },
  "breaker.paddle": { f0: 210, f1: 340, d: 0.07, g: 0.1 },
  "breaker.brick": { wave: "noise", d: 0.065, g: 0.13, cut: 2200 },
  "breaker.bonus": { f0: 600, f1: 1100, d: 0.12, g: 0.1 },
  "breaker.finish": { f0: 330, f1: 880, d: 0.22, g: 0.13 },
  "breaker.loss": { f0: 185, f1: 95, d: 0.16, g: 0.11 },
  "race.light": { wave: "square", f0: 370, f1: 370, d: 0.1, g: 0.07 },
  "race.go": { wave: "square", f0: 730, f1: 730, d: 0.16, g: 0.1 },
  "race.shift": { wave: "noise", d: 0.055, g: 0.08, cut: 950 },
  "race.skid": { wave: "noise", d: 0.17, g: 0.055, cut: 2600 },
  "race.gravel": { wave: "noise", d: 0.13, g: 0.055, cut: 320 },
  "race.hit": { wave: "noise", d: 0.21, g: 0.16, cut: 550 },
  "race.lap": { f0: 500, f1: 880, d: 0.13, g: 0.1 },
  "race.finish": { f0: 330, f1: 650, d: 0.25, g: 0.13 },
};

// Minimum seconds between two plays of the same cue.
const GAP = { "snake.turn": 0.1, "race.skid": 0.2, "race.gravel": 0.2, "signal.wall": 0.08, "breaker.brick": 0.05 };
export const cueGap = (name) => GAP[name] ?? 0.065;

export function createArcadeAudio(ctx, bus, enabled) {
  const voices = new Set();
  const last = new Map();
  let noise = null;
  let engine = null;

  const allowed = () => {
    try {
      return typeof enabled === "function" ? !!enabled() : enabled !== false;
    } catch {
      return false;
    }
  };
  const canPlay = () => !!ctx && !!bus && ctx.state === "running" && allowed();
  const now = () => (ctx && Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0);
  const cut = (...nodes) => {
    for (const n of nodes)
      try {
        n.disconnect();
      } catch {}
  };
  const release = (v) => {
    if (voices.delete(v)) cut(v.n, v.filter, v.amp);
  };
  // A context that was suspended or closed mid-note never fires onended: drop stale voices so
  // they cannot eat the budget for ever.
  const prune = (t) => {
    for (const v of [...voices]) if (t > v.end + 0.25) release(v);
  };

  function noiseBuffer() {
    if (noise) return noise;
    noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.4), ctx.sampleRate);
    const a = noise.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    return noise;
  }

  function shot({ wave = "triangle", f0 = 440, f1 = f0, d = 0.1, g = 0.13, cut: cutoff = 1400 }) {
    const at = now();
    prune(at);
    if (voices.size >= MAX_VOICES) return false;
    const n = wave === "noise" ? ctx.createBufferSource() : ctx.createOscillator();
    const amp = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const v = { n, amp, filter, end: at + d + 0.02 };
    voices.add(v);
    try {
      filter.type = "lowpass";
      filter.frequency.value = cutoff;
      if (wave === "noise") n.buffer = noiseBuffer();
      else {
        n.type = wave;
        n.frequency.setValueAtTime(Math.max(20, f0), at);
        n.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + d);
      }
      amp.gain.setValueAtTime(0.0001, at);
      amp.gain.exponentialRampToValueAtTime(g, at + 0.006);
      amp.gain.exponentialRampToValueAtTime(0.0001, at + d);
      n.connect(filter);
      filter.connect(amp);
      amp.connect(bus);
      n.onended = () => release(v);
      n.start(at);
      n.stop(v.end);
      return true;
    } catch {
      release(v);
      return false;
    }
  }

  const heard = {}; // how many times each cue has actually sounded (diagnostics and tests)

  // Play one semantic event. Unknown names, a muted or missing context, a full voice budget and
  // repeats inside the cue's rate limit are all silently ignored. Returns true if it sounded.
  function cue(name, strength = 1) {
    try {
      const c = CUES[name];
      if (!c || !canPlay()) return false;
      const t = now();
      if (t - (last.get(name) ?? -Infinity) < cueGap(name)) return false;
      const s = strength === undefined || strength === null ? 1 : clamp(strength, 0.15, 1);
      if (!shot({ ...c, g: Math.max(0.0002, c.g * s) })) return false;
      last.set(name, t);
      heard[name] = (heard[name] ?? 0) + 1;
      return true;
    } catch {
      return false;
    }
  }

  // Convenience for hosts: play everything an engine's drain(state) returned.
  function play(events) {
    if (!Array.isArray(events)) return;
    for (const e of events) if (e) cue(e.type, e.strength);
  }

  function stopEngine() {
    if (!engine) return;
    const e = engine;
    engine = null;
    try {
      const t = now();
      e.amp.gain.cancelScheduledValues(t);
      e.amp.gain.setTargetAtTime(0.0001, t, 0.025);
      // Release the graph once both oscillators have ended.
      let remain = e.osc.length;
      for (const n of e.osc) {
        n.onended = () => {
          cut(n);
          if (--remain === 0) cut(e.filter, e.amp);
        };
        try {
          n.stop(t + 0.13);
        } catch {
          cut(n);
        }
      }
    } catch {
      cut(...e.osc, e.filter, e.amp);
    }
  }

  // Continuous engine note: one voice per session, created on first use and reused.
  // rpm, throttle and slip are 0..1 from the race model; call at about 20 Hz or every step.
  function updateEngine({ rpm = 0, throttle = 0, slip = 0 } = {}) {
    try {
      if (!canPlay()) return stopEngine();
      const t = now();
      if (!engine) {
        const amp = ctx.createGain();
        amp.gain.value = 0.0001;
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.Q.value = 0.6;
        filter.connect(amp);
        amp.connect(bus);
        const osc = ["sawtooth", "triangle"].map((wave) => {
          const n = ctx.createOscillator();
          n.type = wave;
          n.frequency.value = 45;
          n.connect(filter);
          n.start();
          return n;
        });
        engine = { amp, filter, osc };
      }
      const r = clamp(rpm);
      const th = clamp(throttle);
      const s = clamp(slip);
      const f = 36 + 94 * r;
      engine.osc[0].frequency.setTargetAtTime(f, t, 0.035);
      engine.osc[1].frequency.setTargetAtTime(f * 2.03, t, 0.035);
      engine.filter.frequency.setTargetAtTime(240 + 1100 * r + 150 * s, t, 0.06);
      engine.amp.gain.setTargetAtTime(0.012 + 0.032 * th + 0.01 * r, t, 0.05);
    } catch {
      stopEngine();
    }
  }

  // Silence everything now: call on pause, exit, mute, blur, hidden tab and host change.
  function stopAll() {
    stopEngine();
    const t = now();
    for (const v of [...voices]) {
      try {
        v.amp.gain.cancelScheduledValues(t);
        v.amp.gain.setTargetAtTime(0.0001, t, 0.015);
        v.n.stop(t + 0.06);
        v.end = Math.min(v.end, t + 0.06);
      } catch {
        release(v);
      }
    }
    last.clear();
  }

  return { cue, play, updateEngine, stopEngine, stopAll, voiceCount: () => voices.size, engineOn: () => !!engine, played: () => ({ ...heard }) };
}
