// Opt-in audio (Web Audio). Nothing is fetched or created until the visitor asks for sound with a
// click or key press; if the browser refuses, the film carries on silently.
//
// Assets (public/the-unfinished/audio):
//   film-leader.mp3   3.3 s countdown: three "tik-tok" cues, first transient at 0.287 / 1.253 /
//                     2.238 s (decoded, −40 dB threshold). Their spacing (0.966 s, 0.985 s) drifts up
//                     to 47 ms from the visual seconds, so each cue is sliced and placed on its beat.
//   unfinished-score.mp3  32.8 s score; fades in from silence, tail is not faded
// Every SFX is a pitched slice of the leader's real click: no synthesized or third-party sounds.
// Where nothing fits (pencil, eraser, rumble) the engine stays silent on purpose.
//
// Graph: sources → [music: loop → lowpass → ambience → duck] / [sfx] → master (volume) → limiter.
import { createStore, storage, KEYS } from "../lib/store.js";
import { createArcadeAudio } from "./arcadeAudio.js";

const BASE = "/the-unfinished/audio";
const SRC = { leader: `${BASE}/film-leader.mp3`, score: `${BASE}/unfinished-score.mp3` };

const CLICKS = [0.287, 1.253, 2.238]; // first transient of each cue in film-leader.mp3
const BEATS = [0.3, 1.3, 2.3]; // where FilmLeader's digits turn (seconds from the countdown start)
const GATE = 3.3; // gate frame: a low clack, then the story
// window around each transient: covers the soft lead-in (≥ 0.08 s before) and the tail (≤ 0.19 s after)
const SLICE = [-0.1, 0.2];

const MUSIC_GAIN = 0.2; // brief: 0.15–0.25
const SFX_GAIN = 0.35; // brief: 0.25–0.4
const DUCK = 10 ** (-6 / 20); // −6 dB under important clicks (brief: 4–8 dB)
const MAX_SFX = 3;
const XFADE = 3; // equal-power loop crossfade, seconds
const SCENE_FADE = 1.2; // chapter ambience ramps (brief: 0.8–1.6 s)

// The same score, heard from each room: open air outdoors, muffled indoors.
const SCENES = {
  wanderer: { lp: 18000, gain: 1 },
  origins: { lp: 2400, gain: 0.8 }, // through rain on glass
  workshop: { lp: 5200, gain: 0.72 },
  archives: { lp: 1700, gain: 0.7 }, // down in the stacks
  evolution: { lp: 9000, gain: 0.85 },
  cinema: { lp: 3200, gain: 0.85 }, // through the projection booth wall
  epilogue: { lp: 18000, gain: 1 },
};

const SFX = {
  click: { rate: 1.6, gain: 0.5 },
  key: { rate: 2.4, gain: 0.3, jitter: 0.12 },
  page: { rate: 0.7, gain: 0.35 },
  drawer: { rate: 0.55, gain: 0.6 },
  power: { rate: 0.8, gain: 0.6 },
  reel: { rate: 1.25, gain: 0.45, repeat: 3, gap: 0.07 },
  blip: { rate: 3, gain: 0.25 },
  thud: { rate: 0.4, gain: 0.7 },
};

const isBrowser = typeof window !== "undefined";
const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));
const savedVolume = () => {
  const v = Number(storage.get(KEYS.volume));
  return Number.isFinite(v) && storage.get(KEYS.volume) !== null ? clamp01(v) : 0.8;
};

export const audioStore = createStore({ on: false, volume: 0.8, blocked: false });

let ctx = null;
let nodes = null;
let buffers = {}; // name → Promise<AudioBuffer|null>
let clicks = null; // AudioBuffer slices
let scene = "wanderer";
let leader = { sources: [], musicAt: 0 };
let music = { sources: [], timer: 0, playing: false, startAt: Infinity };
let activeSfx = 0;
let volumeLoaded = false;

function loadVolume() {
  if (volumeLoaded || !isBrowser) return;
  volumeLoaded = true;
  audioStore.set((s) => ({ ...s, volume: savedVolume() }));
}

function graph() {
  const master = ctx.createGain();
  master.gain.value = 0;
  const limiter = ctx.createDynamicsCompressor(); // caps stacked peaks
  limiter.threshold.value = -10;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.2;
  master.connect(limiter).connect(ctx.destination);

  const musicBus = ctx.createGain();
  musicBus.gain.value = MUSIC_GAIN;
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.Q.value = 0.5;
  lowpass.frequency.value = SCENES[scene].lp;
  const ambience = ctx.createGain();
  ambience.gain.value = SCENES[scene].gain;
  const duck = ctx.createGain();
  const gameDuck = ctx.createGain(); // the score steps back while a game is being played
  musicBus.connect(lowpass).connect(ambience).connect(duck).connect(gameDuck).connect(master);

  const sfxBus = ctx.createGain();
  sfxBus.gain.value = SFX_GAIN;
  sfxBus.connect(master);
  // arcade effects are short and quiet by design: their own trim, then the shared SFX bus
  const arcadeBus = ctx.createGain();
  arcadeBus.gain.value = 1.8;
  arcadeBus.connect(sfxBus);
  return { master, musicBus, lowpass, ambience, duck, gameDuck, sfxBus, arcadeBus };
}

function load(name) {
  if (!buffers[name]) {
    buffers[name] = fetch(SRC[name])
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => ctx.decodeAudioData(b))
      .catch(() => null); // missing or undecodable: stay silent
  }
  return buffers[name];
}

function sliceClicks(buf) {
  const sr = buf.sampleRate;
  const edge = Math.round(0.004 * sr);
  return CLICKS.map((onset) => {
    const from = Math.max(0, Math.round((onset + SLICE[0]) * sr));
    const to = Math.min(buf.length, Math.round((onset + SLICE[1]) * sr));
    const out = ctx.createBuffer(buf.numberOfChannels, to - from, sr);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const src = buf.getChannelData(c).subarray(from, to);
      const dst = out.getChannelData(c);
      dst.set(src);
      for (let i = 0; i < edge; i++) {
        dst[i] *= i / edge;
        dst[dst.length - 1 - i] *= i / edge;
      }
    }
    return out;
  });
}

async function clickSlices() {
  if (clicks) return clicks;
  const buf = await load("leader");
  if (buf && !clicks) clicks = sliceClicks(buf);
  return clicks;
}

/** performance.now() timestamp → AudioContext time, compensating output latency. */
function ctxTimeFor(perfMs) {
  const latency = ctx.outputLatency || ctx.baseLatency || 0;
  return ctx.currentTime + (perfMs - performance.now()) / 1000 - latency;
}

function play(buffer, { at = ctx.currentTime, rate = 1, gain = 1, bus = nodes.sfxBus } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(bus);
  src.start(Math.max(ctx.currentTime, at));
  return src;
}

// ── music loop ────────────────────────────────────────────────────────────────────────────
const curve = (fadeIn) => {
  const n = 64;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = fadeIn ? Math.sin(((i / (n - 1)) * Math.PI) / 2) : Math.cos(((i / (n - 1)) * Math.PI) / 2);
  return c;
};

function scheduleLoop(buf, at, first) {
  if (!music.playing) return;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  src.connect(g).connect(nodes.musicBus);
  const fadeIn = first ? 1.6 : XFADE;
  if (first) music.startAt = at;
  g.gain.setValueAtTime(0, at);
  g.gain.setValueCurveAtTime(curve(true), at, fadeIn);
  const outAt = at + buf.duration - XFADE;
  g.gain.setValueCurveAtTime(curve(false), outAt, XFADE);
  src.start(at);
  src.stop(at + buf.duration + 0.05);
  music.sources = [...music.sources.filter((s) => s.end > ctx.currentTime), { src, end: at + buf.duration }];
  // queue the next pass a second before its crossfade begins
  const wait = Math.max(0, (outAt - ctx.currentTime - 1) * 1000);
  music.timer = setTimeout(() => scheduleLoop(buf, outAt, false), wait);
}

async function startMusic(at) {
  if (music.playing) return;
  music.playing = true;
  const buf = await load("score");
  if (!buf || !music.playing || !ctx) {
    music.playing = false;
    return;
  }
  scheduleLoop(buf, Math.max(ctx.currentTime + 0.05, at ?? 0), true);
}

function stopMusic(fade = 0.4) {
  music.playing = false;
  music.startAt = Infinity;
  clearTimeout(music.timer);
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const { src } of music.sources) {
    try {
      src.stop(now + fade);
    } catch {
      /* already stopped */
    }
  }
  music.sources = [];
}

function ramp(param, value, seconds, exp = false) {
  const now = ctx.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  if (exp) param.exponentialRampToValueAtTime(Math.max(0.0001, value), now + seconds);
  else param.linearRampToValueAtTime(value, now + seconds);
}

// ── public API ────────────────────────────────────────────────────────────────────────────

/** Call from a click/keypress. Resolves quickly; assets load in the background.
 *  `music: false` when the leader will start the score itself after the countdown. */
export async function enableSound({ music: withMusic = true } = {}) {
  if (!isBrowser) return false;
  loadVolume();
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) {
    audioStore.set((s) => ({ ...s, on: false, blocked: true }));
    return false;
  }
  try {
    if (!ctx) {
      ctx = new AC({ latencyHint: "interactive" });
      nodes = graph();
    }
    // resume() can stay pending forever when the browser blocks audio: don't wait on it
    await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 400))]);
  } catch {
    /* fall through to the state check */
  }
  if (!ctx || ctx.state !== "running") {
    audioStore.set((s) => ({ ...s, on: false, blocked: true }));
    return false;
  }
  audioStore.set((s) => ({ ...s, on: true, blocked: false }));
  ramp(nodes.master.gain, audioStore.get().volume, 0.3);
  clickSlices();
  // music waits for the leader to finish if one is running
  if (withMusic && performance.now() >= leader.musicAt) startMusic();
  return true;
}

export function disableSound() {
  if (audioStore.get().on) audioStore.set((s) => ({ ...s, on: false }));
  if (!ctx) return;
  arcade?.stopAll();
  stopLeader();
  stopMusic(0.3);
  ramp(nodes.master.gain, 0, 0.25);
  setTimeout(() => {
    if (!audioStore.get().on && ctx?.state === "running") ctx.suspend();
  }, 320);
}

export function toggleSound() {
  return audioStore.get().on ? disableSound() : enableSound();
}

export function setVolume(v) {
  loadVolume();
  const volume = clamp01(v);
  storage.set(KEYS.volume, String(volume));
  audioStore.set((s) => ({ ...s, volume }));
  if (ctx && audioStore.get().on) ramp(nodes.master.gain, volume, 0.08);
}

/** Schedule the leader's clicks on FilmLeader's beats. `t0` = performance.now() at countdown start. */
export async function playLeader(t0 = performance.now()) {
  leader.musicAt = t0 + GATE * 1000 + 200;
  if (!ctx || !audioStore.get().on) return;
  stopMusic(0.4); // a replayed intro shouldn't run under the score
  const slices = await clickSlices();
  if (!slices || !audioStore.get().on || leader.musicAt === 0) return;
  const now = ctx.currentTime;
  const cues = [
    // slices start SLICE[0] before their transient, so start them that much before the beat
    ...BEATS.map((b, i) => ({ at: ctxTimeFor(t0 + (b + SLICE[0]) * 1000), buf: slices[i], rate: 1, gain: 0.9 })),
    // the gate's low clack: at 0.45× speed the lead-in stretches to 0.1/0.45 s before the transient
    { at: ctxTimeFor(t0 + (GATE + SLICE[0] / 0.45) * 1000), buf: slices[2], rate: 0.45, gain: 1 },
  ];
  for (const c of cues) {
    if (c.at < now - 0.03) continue; // already passed while loading: skip rather than play late
    leader.sources.push({ src: play(c.buf, { at: c.at, rate: c.rate, gain: c.gain }), at: c.at });
  }
  startMusic(ctxTimeFor(leader.musicAt));
}

/** Skip/Escape: cancel cues that haven't sounded; let one already ringing finish. */
export function stopLeader() {
  const pending = leader.musicAt > performance.now();
  leader.musicAt = 0;
  if (!ctx) return;
  for (const { src, at } of leader.sources) {
    if (at > ctx.currentTime) {
      try {
        src.stop();
      } catch {
        /* not started */
      }
    }
  }
  leader.sources = [];
  if (pending && audioStore.get().on) {
    stopMusic(0);
    startMusic();
  }
}

export function sfx(name) {
  const def = SFX[name];
  if (!def || !ctx || !clicks || !audioStore.get().on || ctx.state !== "running") return;
  if (activeSfx >= MAX_SFX) return;
  const now = ctx.currentTime;
  const repeat = def.repeat || 1;
  for (let i = 0; i < repeat; i++) {
    const rate = def.rate * (1 + (def.jitter ? (Math.random() - 0.5) * def.jitter : 0));
    const src = play(clicks[i % clicks.length], { at: now + i * (def.gap || 0), rate, gain: def.gain });
    activeSfx++;
    src.onended = () => activeSfx--;
  }
  // duck the score under the cue, then let it back up
  const d = nodes.duck.gain;
  d.cancelScheduledValues(now);
  d.setValueAtTime(d.value, now);
  d.linearRampToValueAtTime(DUCK, now + 0.03);
  d.linearRampToValueAtTime(1, now + 0.45);
}

// ── arcade ────────────────────────────────────────────────────────────────────────────────
// Reactive effects for the four games (arcadeAudio.js): procedural, on this same context and
// SFX bus, only once the visitor has turned sound on. Never a second soundtrack or context.
let arcade = null;
/** The arcade effects instance, or null until sound has been enabled. */
export function arcadeAudio() {
  if (!ctx || !nodes) return null;
  if (!arcade) arcade = createArcadeAudio(ctx, nodes.arcadeBus, () => audioStore.get().on && !document.hidden);
  return arcade;
}
/** Lower the score about 5 dB while a game is actually running; restore it when it stops. */
export function duckForGame(on) {
  if (!ctx || !nodes) return;
  ramp(nodes.gameDuck.gain, on ? 10 ** (-5 / 20) : 1, 0.4);
}

/** Chapter ambience: reshape the score for the room the story is in. */
export function setScene(id) {
  if (!SCENES[id] || id === scene) return;
  scene = id;
  if (!ctx) return;
  ramp(nodes.lowpass.frequency, SCENES[id].lp, SCENE_FADE, true);
  ramp(nodes.ambience.gain, SCENES[id].gain, SCENE_FADE);
}

// Background tab: suspend; back: resume only if the visitor still wants sound.
if (isBrowser) {
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) {
      arcade?.stopAll(); // no engine note or effect is left hanging in a background tab
      ctx.suspend();
    } else if (audioStore.get().on) ctx.resume();
  });
  loadVolume();
  // read-only probe for automated tests; nothing here can change state
  if (navigator.webdriver) {
    window.__unfinishedAudio = () => ({
      state: ctx?.state ?? "none",
      on: audioStore.get().on,
      scene,
      music: music.playing && !!ctx && ctx.currentTime >= music.startAt, // audible, not just scheduled
      voices: ctx ? music.sources.filter((s) => s.end > ctx.currentTime).length : 0, // 1, or 2 during the loop crossfade
      arcade: arcade ? { voices: arcade.voiceCount(), engine: arcade.engineOn(), cues: arcade.played?.() ?? null } : null,
      gameDuck: nodes ? Number(nodes.gameDuck.gain.value.toFixed(3)) : null,
      leaderCues: leader.sources.length,
      lowpass: nodes ? Math.round(nodes.lowpass.frequency.value) : null,
      master: nodes ? Number(nodes.master.gain.value.toFixed(3)) : null,
      loaded: Object.keys(buffers),
    });
  }
}
