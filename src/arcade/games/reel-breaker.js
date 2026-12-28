import { rand, clamp, clampDt, pointerOk, seedOf } from "../rng.js";
import { PALETTE as P, clear, scanlines, text } from "../palette.js";
import { emit, drain } from "../events.js";

// Break formations of film-reel capsules. '1' = one hit, '2' = two hits (sprocketed).
const W = 480;
const H = 360;
export const TOP = 28; // HUD band; the field's ceiling
export const PAD_W = 64;
export const PAD_H = 8;
export const PAD_Y = H - 28;
export const PAD_SPEED = 380;
export const BALL = 8;
export const SPEED_MAX = 430;
export const MIN_AXIS = 0.25; // |vx| and |vy| each >= 25% of speed
export const LIVES = 3;
const AUTO_SERVE = 1.2;
const COLS = 12;
const CW = 36; // cell
const CH = 18;
const GRID_X = (W - COLS * CW) / 2;
const GRID_Y = 52;
const SUBSTEP = 3;

export const FORMATIONS = [
  // a reel: hub and spokes
  ["....1111....", "..11222211..", ".1122..2211.", ".12..11..21.", ".12..11..21.", ".1122..2211.", "..11222211..", "....1111...."],
  // a film strip band with perforations
  ["222222222222", "1.1.1.1.1.1.", "111111111111", "1.11.11.11.1", "111111111111", ".1.1.1.1.1.1", "222222222222"],
  // a projector beam: lamp on the left, light widening to the right
  ["2.........11", "22.....11111", "2211111111..", "2211111111..", "22.....11111", "2.........11"],
];

function loadLevel(s) {
  s.capsules = [];
  FORMATIONS[s.level].forEach((row, r) =>
    [...row].forEach((ch, c) => {
      if (ch === "1" || ch === "2")
        s.capsules.push({ x: GRID_X + c * CW + 2, y: GRID_Y + r * CH + 2, w: CW - 4, h: CH - 4, hits: +ch, max: +ch });
    }),
  );
}

function reserve(s) {
  s.ball = { x: s.px + PAD_W / 2 - BALL / 2, y: PAD_Y - BALL, vx: 0, vy: 0, speed: 230 + 25 * s.level, stuck: true };
  s.serveT = 0;
}

// Renormalise to the ball's speed with both axes at least MIN_AXIS of it.
export function enforceAngle(b) {
  const sp = b.speed;
  let ax = Math.abs(b.vx);
  let ay = Math.abs(b.vy);
  const len = Math.hypot(ax, ay) || 1;
  ax /= len;
  ay /= len;
  if (ax < MIN_AXIS) (ax = MIN_AXIS), (ay = Math.sqrt(1 - ax * ax));
  else if (ay < MIN_AXIS) (ay = MIN_AXIS), (ax = Math.sqrt(1 - ay * ay));
  b.vx = (b.vx < 0 ? -1 : 1) * ax * sp;
  b.vy = (b.vy < 0 ? -1 : 1) * ay * sp;
}

function launch(s) {
  const b = s.ball;
  const a = (rand(s) * 2 - 1) * (Math.PI / 6);
  b.stuck = false;
  emit(s, "breaker.serve");
  b.vx = Math.sin(a) * b.speed;
  b.vy = -Math.cos(a) * b.speed;
  enforceAngle(b);
}

function hitCapsule(s) {
  const b = s.ball;
  // Among overlapped capsules, resolve only the one with the shallowest penetration.
  let best = null;
  for (const c of s.capsules) {
    const ox = Math.min(b.x + BALL - c.x, c.x + c.w - b.x);
    const oy = Math.min(b.y + BALL - c.y, c.y + c.h - b.y);
    if (ox <= 0 || oy <= 0) continue;
    const pen = Math.min(ox, oy);
    if (!best || pen < best.pen) best = { c, ox, oy, pen };
  }
  if (!best) return false;
  const { c, ox, oy } = best;
  const cx = c.x + c.w / 2 - (b.x + BALL / 2);
  const cy = c.y + c.h / 2 - (b.y + BALL / 2);
  if (ox < oy) {
    b.x += cx > 0 ? -ox : ox;
    b.vx = cx > 0 ? -Math.abs(b.vx) : Math.abs(b.vx);
  } else {
    b.y += cy > 0 ? -oy : oy;
    b.vy = cy > 0 ? -Math.abs(b.vy) : Math.abs(b.vy);
  }
  c.hits -= 1;
  s.score += 10;
  if (c.hits <= 0) {
    s.score += 20 * c.max;
    s.capsules.splice(s.capsules.indexOf(c), 1);
    // Breaking a sprocketed (two-hit) capsule pays double: that is the game's bonus cue.
    emit(s, c.max >= 2 ? "breaker.bonus" : "breaker.brick");
  } else emit(s, "breaker.brick", 0.6);
  b.speed = Math.min(SPEED_MAX, b.speed + 3);
  enforceAngle(b);
  return true;
}

function moveBall(s, dt) {
  const b = s.ball;
  const steps = Math.max(1, Math.ceil((b.speed * dt) / SUBSTEP));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    b.x += b.vx * h;
    b.y += b.vy * h;
    if (b.x < 0) (b.x = 0), (b.vx = Math.abs(b.vx));
    if (b.x + BALL > W) (b.x = W - BALL), (b.vx = -Math.abs(b.vx));
    if (b.y < TOP) (b.y = TOP), (b.vy = Math.abs(b.vy));
    if (b.vy > 0 && b.y + BALL >= PAD_Y && b.y + BALL <= PAD_Y + PAD_H + 6 && b.x + BALL > s.px && b.x < s.px + PAD_W) {
      const off = clamp((b.x + BALL / 2 - (s.px + PAD_W / 2)) / (PAD_W / 2), -1, 1);
      const a = off * (Math.PI / 3);
      b.y = PAD_Y - BALL;
      b.vx = Math.sin(a) * b.speed;
      b.vy = -Math.cos(a) * b.speed;
      enforceAngle(b);
      emit(s, "breaker.paddle");
    }
    if (hitCapsule(s) && !s.capsules.length) {
      emit(s, "breaker.finish");
      s.level += 1;
      if (s.level >= FORMATIONS.length) (s.level = FORMATIONS.length - 1), (s.status = "won");
      else loadLevel(s), reserve(s);
      return;
    }
    if (b.y > H) {
      s.lives -= 1;
      emit(s, "breaker.loss");
      if (s.lives <= 0) (s.lives = 0), (s.status = "lost");
      reserve(s);
      return;
    }
  }
}

export default {
  id: "reel-breaker",
  title: "Reel Breaker",
  blurb: "Knock loose three formations of film-reel capsules.",
  help: "Left/Right or A/D to move, Space or Fire to serve, or drag.",
  touch: ["left", "right", "fire"],
  padLabels: { fire: "Serve" },
  W,
  H,

  create(seed = 1) {
    const s = { rng: seedOf(seed), px: W / 2 - PAD_W / 2, level: 0, lives: LIVES, score: 0, capsules: [], ball: null, serveT: 0, events: [], status: "playing" };
    loadLevel(s);
    reserve(s);
    return s;
  },

  update(s, dt, input) {
    if (s.status !== "playing") return;
    dt = clampDt(dt);
    const held = input?.held ?? new Set();
    const max = PAD_SPEED * dt;
    const dir = (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
    if (dir) s.px += dir * max;
    else if (pointerOk(input?.pointer)) s.px += clamp(input.pointer.x - PAD_W / 2 - s.px, -max, max);
    s.px = clamp(s.px, 0, W - PAD_W);
    const b = s.ball;
    if (b.stuck) {
      b.x = s.px + PAD_W / 2 - BALL / 2;
      b.y = PAD_Y - BALL;
      s.serveT += dt;
      if (input?.pressed?.has("fire") || held.has("fire") || s.serveT >= AUTO_SERVE) launch(s);
      return;
    }
    moveBall(s, dt);
  },

  render(ctx, s) {
    clear(ctx, W, H);
    ctx.fillStyle = P.dim;
    ctx.fillRect(0, TOP - 2, W, 2);
    text(ctx, `SCORE ${s.score}`, 12, 6, P.phosphor);
    text(ctx, `REEL ${s.level + 1}/${FORMATIONS.length}`, W / 2, 6, P.sand, "center");
    for (let i = 0; i < LIVES; i++) {
      ctx.fillStyle = i < s.lives ? P.amber : P.dim;
      ctx.fillRect(W - 20 - i * 16, 10, 10, 10);
    }
    for (const c of s.capsules) {
      const r = c.h / 2;
      ctx.fillStyle = c.hits >= 2 ? P.ivory : c.max >= 2 ? P.sand : P.olive;
      ctx.beginPath();
      ctx.arc(c.x + r, c.y + r, r, Math.PI / 2, (Math.PI * 3) / 2);
      ctx.arc(c.x + c.w - r, c.y + r, r, -Math.PI / 2, Math.PI / 2);
      ctx.closePath();
      ctx.fill();
      if (c.max >= 2) {
        ctx.fillStyle = P.bg; // sprocket holes
        for (let x = c.x + 7; x < c.x + c.w - 6; x += 6) {
          ctx.fillRect(x, c.y + 2, 3, 2);
          ctx.fillRect(x, c.y + c.h - 4, 3, 2);
        }
      }
    }
    ctx.fillStyle = P.ivory;
    ctx.fillRect(s.px, PAD_Y, PAD_W, PAD_H);
    ctx.fillStyle = P.rust;
    ctx.fillRect(s.px + PAD_W / 2 - 6, PAD_Y + 2, 12, PAD_H - 4);
    const b = s.ball;
    ctx.fillStyle = P.phosphor;
    ctx.beginPath();
    ctx.arc(b.x + BALL / 2, b.y + BALL / 2, BALL / 2, 0, Math.PI * 2);
    ctx.fill();
    if (s.status !== "playing") {
      ctx.fillStyle = "rgba(17,20,14,0.7)";
      ctx.fillRect(0, H / 2 - 22, W, 44);
      text(ctx, s.status === "won" ? "THAT'S A WRAP" : "OUT OF FILM", W / 2, H / 2 - 9, s.status === "won" ? P.phosphor : P.rust, "center");
    }
    scanlines(ctx, W, H);
  },

  drain,
  status: (s) => s.status,
  score: (s) => s.score,
  label(s) {
    const base = `Score ${s.score}. Lives ${s.lives}. Reel ${s.level + 1} of ${FORMATIONS.length}.`;
    if (s.status === "won") return `All reels cleared. ${base}`;
    if (s.status === "lost") return `Game over. ${base}`;
    return base;
  },
};
