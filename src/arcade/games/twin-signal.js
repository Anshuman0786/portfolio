import { rand, clamp, clampDt, pointerOk, seedOf } from "../rng.js";
import { PALETTE as P, clear, scanlines, text } from "../palette.js";
import { emit, drain } from "../events.js";

// Two relay towers bounce a signal pulse. Player left, CPU right, first to 5.
const W = 480;
const H = 360;
export const PAD_W = 8;
export const PAD_H = 56;
export const PLAYER_X = 24;
export const CPU_X = W - 24 - PAD_W;
export const BALL = 8;
export const PLAYER_SPEED = 300;
export const CPU_SPEED = 215;
export const BALL_START = 260;
export const BALL_MAX = 560;
export const WIN = 5;
const CPU_DELAY = 0.16;
const SERVE_DELAY = 0.8;
const MAX_BOUNCE = (55 * Math.PI) / 180;
const SUBSTEP = 4; // px per collision sub-step; paddle + ball are 16px deep, so no tunnelling

function serve(s) {
  s.ball = { x: W / 2 - BALL / 2, y: H / 2 - BALL / 2, vx: 0, vy: 0, speed: BALL_START };
  s.serveT = SERVE_DELAY;
}

function launch(s) {
  const a = (rand(s) * 2 - 1) * (Math.PI / 6); // within +-30 degrees
  s.ball.vx = s.serveDir * BALL_START * Math.cos(a);
  s.ball.vy = BALL_START * Math.sin(a);
}

function bounce(s, padY, dir) {
  const b = s.ball;
  const off = clamp((b.y + BALL / 2 - (padY + PAD_H / 2)) / (PAD_H / 2 + BALL / 2), -1, 1);
  b.speed = Math.min(BALL_MAX, b.speed * 1.06);
  b.vx = dir * b.speed * Math.cos(off * MAX_BOUNCE);
  b.vy = b.speed * Math.sin(off * MAX_BOUNCE);
}

const overlapsY = (b, padY) => b.y + BALL > padY && b.y < padY + PAD_H;

function point(s, who) {
  s[who] += 1;
  emit(s, who === "player" ? "signal.point" : "signal.miss");
  if (s.player >= WIN) s.status = "won";
  else if (s.cpu >= WIN) s.status = "lost";
  s.serveDir = -s.serveDir;
  serve(s);
}

function moveBall(s, dt) {
  const b = s.ball;
  const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / SUBSTEP));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    b.x += b.vx * h;
    b.y += b.vy * h;
    if (b.y < 0) (b.y = 0), (b.vy = Math.abs(b.vy)), emit(s, "signal.wall");
    if (b.y + BALL > H) (b.y = H - BALL), (b.vy = -Math.abs(b.vy)), emit(s, "signal.wall");
    if (b.vx < 0 && b.x < PLAYER_X + PAD_W && b.x + BALL > PLAYER_X && overlapsY(b, s.py)) {
      b.x = PLAYER_X + PAD_W;
      bounce(s, s.py, 1);
      emit(s, "signal.paddle", b.speed / BALL_MAX);
      s.hits += 1;
      s.aimErr = (rand(s) * 2 - 1) * 20;
    } else if (b.vx > 0 && b.x + BALL > CPU_X && b.x < CPU_X + PAD_W && overlapsY(b, s.cy)) {
      b.x = CPU_X - BALL;
      bounce(s, s.cy, -1);
      emit(s, "signal.paddle", b.speed / BALL_MAX);
      s.hits += 1;
    }
    if (b.x + BALL < 0) return point(s, "cpu");
    if (b.x > W) return point(s, "player");
  }
}

const towardY = (y, target, max) => y + clamp(target - y, -max, max);

export default {
  id: "twin-signal",
  title: "Twin Signal",
  blurb: "Two relay towers trade a pulse. First to five.",
  help: "Up/Down or W/S to move your tower, or drag. Space pauses.",
  touch: ["up", "down"],
  W,
  H,

  create(seed = 1) {
    const s = {
      rng: seedOf(seed),
      py: H / 2 - PAD_H / 2,
      cy: H / 2 - PAD_H / 2,
      player: 0,
      cpu: 0,
      serveDir: 1,
      serveT: 0,
      ball: null,
      hits: 0,
      react: 0,
      aimErr: 0,
      events: [],
      status: "playing",
    };
    serve(s);
    return s;
  },

  update(s, dt, input) {
    if (s.status !== "playing") return;
    dt = clampDt(dt);
    const held = input?.held ?? new Set();
    const maxP = PLAYER_SPEED * dt;
    const dir = (held.has("down") ? 1 : 0) - (held.has("up") ? 1 : 0);
    if (dir) s.py += dir * maxP;
    else if (pointerOk(input?.pointer)) s.py = towardY(s.py, input.pointer.y - PAD_H / 2, maxP);
    s.py = clamp(s.py, 0, H - PAD_H);

    // CPU: tracks only an incoming ball, after a reaction delay, with a seeded aim error.
    const b = s.ball;
    let target = H / 2 - PAD_H / 2;
    if (b.vx > 0) {
      s.react += dt;
      target = s.react >= CPU_DELAY ? b.y + BALL / 2 - PAD_H / 2 + s.aimErr : s.cy;
    } else s.react = 0;
    s.cy = clamp(towardY(s.cy, target, (b.vx > 0 ? CPU_SPEED : CPU_SPEED * 0.4) * dt), 0, H - PAD_H);

    if (s.serveT > 0) {
      s.serveT -= dt;
      if (s.serveT <= 0) (s.serveT = 0), launch(s);
      return;
    }
    moveBall(s, dt);
  },

  render(ctx, s) {
    clear(ctx, W, H);
    ctx.fillStyle = P.dim;
    for (let y = 4; y < H; y += 18) ctx.fillRect(W / 2 - 1, y, 2, 10);
    text(ctx, String(s.player), W / 2 - 40, 14, P.phosphor, "right");
    text(ctx, String(s.cpu), W / 2 + 40, 14, P.phosphor, "left");
    text(ctx, "YOU", 40, 14, P.sand);
    text(ctx, "CPU", W - 40, 14, P.sand, "right");
    // Towers: ivory bars with a small rust beacon.
    for (const [x, y] of [[PLAYER_X, s.py], [CPU_X, s.cy]]) {
      ctx.fillStyle = P.ivory;
      ctx.fillRect(x, y, PAD_W, PAD_H);
      ctx.fillStyle = P.rust;
      ctx.fillRect(x + 2, y + PAD_H / 2 - 2, PAD_W - 4, 4);
    }
    const b = s.ball;
    if (s.serveT > 0) ctx.globalAlpha = 0.4 + 0.6 * ((Math.floor(s.serveT * 8) % 2) ? 1 : 0);
    ctx.fillStyle = "rgba(231,181,106,0.25)";
    ctx.fillRect(b.x - 3, b.y - 3, BALL + 6, BALL + 6);
    ctx.fillStyle = P.amber;
    ctx.fillRect(b.x, b.y, BALL, BALL);
    ctx.globalAlpha = 1;
    if (s.status !== "playing") {
      ctx.fillStyle = "rgba(17,20,14,0.7)";
      ctx.fillRect(0, H / 2 - 22, W, 44);
      text(ctx, s.status === "won" ? "SIGNAL HELD" : "SIGNAL LOST", W / 2, H / 2 - 9, s.status === "won" ? P.phosphor : P.rust, "center");
    }
    scanlines(ctx, W, H);
  },

  drain,
  status: (s) => s.status,
  score: (s) => s.player,
  label(s) {
    const tally = `You ${s.player}, CPU ${s.cpu}.`;
    if (s.status === "won") return `You win. ${tally}`;
    if (s.status === "lost") return `CPU wins. ${tally}`;
    return tally;
  },
};
