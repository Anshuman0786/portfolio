import { rand, clamp, clampDt, pointerOk, seedOf } from "../rng.js";
import { PALETTE as P, clear, scanlines, text, glyph } from "../palette.js";

// A desert relay dish tunes out descending static with upward pulses.
const W = 480;
const H = 360;
export const TOP = 24;
export const GROUND = H - 14;
export const RELAY_W = 28;
export const RELAY_H = 12;
export const RELAY_Y = GROUND - RELAY_H;
export const RELAY_SPEED = 230;
export const COOLDOWN = 0.3;
export const MAX_PULSES = 3;
export const MAX_SHAPES = 24;
export const MAX_SPARKS = 4;
export const SIZE = 16; // static shape box
export const LIVES = 3;
export const FINAL_WAVE = 8;
const PULSE_W = 3;
const PULSE_H = 8;
const PULSE_SPEED = 360;
const SPARK_SPEED = 140;
const INVULN = 1;
const CHUNK_W = 6;
const CHUNK_H = 5;
const SHIELD_Y = H - 80;
const DUNE = ["..####..", ".######.", "########"];
const SPAWN_GAP = 34; // min centre distance between a new shape and any live one
const SAFE_DIST = 120; // min distance from the relay for a spawn

const GLYPHS = {
  diamond: ["...##...", "..#..#..", ".#....#.", "#......#", "#......#", ".#....#.", "..#..#..", "...##..."],
  ring: ["..####..", ".#....#.", "#..##..#", "#.#..#.#", "#.#..#.#", "#..##..#", ".#....#.", "..####.."],
  zig: ["##....##", ".##..##.", "..####..", "...##...", "##....##", ".##..##.", "..####..", "...##..."],
};
const KINDS = Object.keys(GLYPHS);

const waveCount = (w) => Math.min(6 + 2 * w, MAX_SHAPES);
const waveSpeed = (w) => Math.min(22 + 5 * w, 70);
const waveInterval = (w) => Math.max(0.3, 1.1 - 0.1 * w);
const hit = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

function startWave(s, w) {
  s.wave = w;
  s.spawnLeft = waveCount(w);
  s.spawnT = 1.2; // short breather before the first shape
}

function trySpawn(s) {
  if (s.shapes.length >= MAX_SHAPES) return false;
  for (let k = 0; k < 8; k++) {
    const bx = 20 + rand(s) * (W - 40 - SIZE);
    const y = TOP - SIZE / 2;
    const clear = s.shapes.every((o) => Math.hypot(o.x - bx, o.y - y) >= SPAWN_GAP);
    const safe = Math.hypot(bx - s.x, y - RELAY_Y) >= SAFE_DIST;
    if (clear && safe) {
      s.shapes.push({ x: bx, bx, y, kind: KINDS[Math.floor(rand(s) * KINDS.length)], phase: rand(s) * Math.PI * 2 });
      return true;
    }
  }
  return false; // retry next frame
}

// Remove shield chunks overlapping a box; returns true if any were hit.
function erode(s, x, y, w, h, limit = Infinity) {
  let n = 0;
  for (const sh of s.shields)
    sh.chunks.forEach((on, i) => {
      if (!on || n >= limit) return;
      const cx = sh.x + (i % 8) * CHUNK_W;
      const cy = SHIELD_Y + Math.floor(i / 8) * CHUNK_H;
      if (hit(x, y, w, h, cx, cy, CHUNK_W, CHUNK_H)) (sh.chunks[i] = 0), n++;
    });
  return n > 0;
}

function loseLife(s) {
  if (s.invuln > 0) return;
  s.lives -= 1;
  s.invuln = INVULN;
  if (s.lives <= 0) (s.lives = 0), (s.status = "lost");
}

export default {
  id: "night-patrol",
  title: "Night Patrol",
  blurb: "Tune out the static drifting over the dunes.",
  help: "Left/Right or A/D to move, Space or Fire to pulse, or drag.",
  touch: ["left", "right", "fire"],
  W,
  H,

  create(seed = 1) {
    const s = {
      rng: seedOf(seed),
      x: W / 2 - RELAY_W / 2,
      lives: LIVES,
      score: 0,
      wave: 1,
      spawnLeft: 0,
      spawnT: 0,
      cooldown: 0,
      invuln: 0,
      t: 0,
      pulses: [],
      shapes: [],
      sparks: [],
      shields: [1, 2, 3].map((k) => ({
        x: Math.round((W * k) / 4 - (8 * CHUNK_W) / 2),
        chunks: DUNE.join("").split("").map((c) => (c === "#" ? 1 : 0)),
      })),
      status: "playing",
    };
    startWave(s, 1);
    return s;
  },

  update(s, dt, input) {
    if (s.status !== "playing") return;
    dt = clampDt(dt);
    s.t += dt;
    s.invuln = Math.max(0, s.invuln - dt);
    s.cooldown = Math.max(0, s.cooldown - dt);
    const held = input?.held ?? new Set();
    const max = RELAY_SPEED * dt;
    const dir = (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
    if (dir) s.x += dir * max;
    else if (pointerOk(input?.pointer)) s.x += clamp(input.pointer.x - RELAY_W / 2 - s.x, -max, max);
    s.x = clamp(s.x, 0, W - RELAY_W);

    if ((held.has("fire") || input?.pressed?.has("fire")) && s.cooldown <= 0 && s.pulses.length < MAX_PULSES) {
      s.pulses.push({ x: s.x + RELAY_W / 2 - PULSE_W / 2, y: RELAY_Y - PULSE_H });
      s.cooldown = COOLDOWN;
    }

    if (s.spawnLeft > 0) {
      s.spawnT -= dt;
      if (s.spawnT <= 0 && trySpawn(s)) (s.spawnLeft -= 1), (s.spawnT = waveInterval(s.wave));
    }

    for (const p of s.pulses) p.y -= PULSE_SPEED * dt;
    const vy = waveSpeed(s.wave);
    for (const o of s.shapes) {
      o.y += vy * dt;
      o.x = clamp(o.bx + Math.sin(o.phase + s.t * 1.3) * 14, 0, W - SIZE);
    }
    for (const k of s.sparks) k.y += SPARK_SPEED * dt;

    // A few shapes drop sparks, bounded.
    if (s.shapes.length && s.sparks.length < MAX_SPARKS && rand(s) < dt * (0.2 + 0.05 * s.wave)) {
      const o = s.shapes[Math.floor(rand(s) * s.shapes.length)];
      s.sparks.push({ x: o.x + SIZE / 2 - 1, y: o.y + SIZE });
    }

    // Pulses vs static
    s.pulses = s.pulses.filter((p) => {
      if (p.y + PULSE_H < TOP) return false;
      const i = s.shapes.findIndex((o) => hit(p.x, p.y, PULSE_W, PULSE_H, o.x, o.y, SIZE, SIZE));
      if (i < 0) return true;
      s.shapes.splice(i, 1);
      s.score += 10;
      return false;
    });
    // Static vs shields / relay / ground
    s.shapes = s.shapes.filter((o) => {
      if (erode(s, o.x, o.y, SIZE, SIZE)) return false;
      if (o.y + SIZE >= GROUND || hit(o.x, o.y, SIZE, SIZE, s.x, RELAY_Y, RELAY_W, RELAY_H)) {
        loseLife(s);
        return false;
      }
      return true;
    });
    s.sparks = s.sparks.filter((k) => {
      if (k.y > GROUND) return false;
      if (erode(s, k.x, k.y, 2, 6, 1)) return false;
      if (hit(k.x, k.y, 2, 6, s.x, RELAY_Y, RELAY_W, RELAY_H)) return loseLife(s), false;
      return true;
    });

    if (s.status === "playing" && s.spawnLeft === 0 && s.shapes.length === 0) {
      s.score += 50 * s.wave;
      if (s.wave >= FINAL_WAVE) s.status = "won";
      else startWave(s, s.wave + 1);
    }
  },

  render(ctx, s) {
    clear(ctx, W, H);
    // Faint fixed stars and the dune floor
    ctx.fillStyle = "rgba(190,161,123,0.35)";
    for (let i = 0; i < 24; i++) ctx.fillRect((i * 97 + 31) % W, TOP + ((i * 53) % 150), 1, 1);
    ctx.fillStyle = P.dim;
    ctx.fillRect(0, GROUND, W, H - GROUND);
    for (const sh of s.shields)
      sh.chunks.forEach((on, i) => {
        if (!on) return;
        ctx.fillStyle = Math.floor(i / 8) === 0 ? P.sand : P.amber;
        ctx.fillRect(sh.x + (i % 8) * CHUNK_W, SHIELD_Y + Math.floor(i / 8) * CHUNK_H, CHUNK_W, CHUNK_H);
      });
    for (const o of s.shapes) glyph(ctx, GLYPHS[o.kind], o.x, o.y, 2, o.kind === "ring" ? P.phosphor : P.ivory);
    ctx.fillStyle = P.rust;
    for (const k of s.sparks) ctx.fillRect(k.x, k.y, 2, 6);
    ctx.fillStyle = P.phosphor;
    for (const p of s.pulses) ctx.fillRect(p.x, p.y, PULSE_W, PULSE_H);
    // Relay dish (blinks while recovering)
    if (!(s.invuln > 0 && Math.floor(s.invuln * 10) % 2)) {
      ctx.fillStyle = P.ivory;
      ctx.fillRect(s.x, RELAY_Y + 6, RELAY_W, RELAY_H - 6);
      ctx.fillRect(s.x + 4, RELAY_Y + 2, RELAY_W - 8, 4);
      ctx.fillRect(s.x + RELAY_W / 2 - 1, RELAY_Y - 4, 2, 6);
      ctx.fillStyle = P.rust;
      ctx.fillRect(s.x + RELAY_W / 2 - 2, RELAY_Y - 6, 4, 3);
    }
    ctx.fillStyle = P.bg;
    ctx.fillRect(0, 0, W, TOP);
    ctx.fillStyle = P.dim;
    ctx.fillRect(0, TOP - 2, W, 1);
    text(ctx, `SCORE ${s.score}`, 12, 4, P.phosphor);
    text(ctx, `WAVE ${s.wave}`, W / 2, 4, P.sand, "center");
    for (let i = 0; i < LIVES; i++) {
      ctx.fillStyle = i < s.lives ? P.amber : P.dim;
      ctx.fillRect(W - 20 - i * 16, 8, 10, 10);
    }
    if (s.status !== "playing") {
      ctx.fillStyle = "rgba(17,20,14,0.7)";
      ctx.fillRect(0, H / 2 - 22, W, 44);
      text(ctx, s.status === "won" ? "ALL CLEAR" : "RELAY DOWN", W / 2, H / 2 - 9, s.status === "won" ? P.phosphor : P.rust, "center");
    }
    scanlines(ctx, W, H);
  },

  status: (s) => s.status,
  score: (s) => s.score,
  label(s) {
    const base = `Score ${s.score}. Lives ${s.lives}. Wave ${s.wave}.`;
    if (s.status === "won") return `All waves cleared. ${base}`;
    if (s.status === "lost") return `Relay down. ${base}`;
    return base;
  },
};
