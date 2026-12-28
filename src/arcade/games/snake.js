import { rand, clampDt, pointerOk, seedOf } from "../rng.js";
import { PALETTE as P, clear, scanlines, text } from "../palette.js";
import { emit, drain } from "../events.js";

// Port of the booth's original Snake: 18x18 grid, fixed tick independent of frame dt.
export const N = 18;
export const CELL = 20;
export const BOARD_X = 60; // 360x360 board centred in the 480x360 canvas
export const STEP = 0.13;
const W = 480;
const H = 360;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPP = { up: "down", down: "up", left: "right", right: "left" };
const ORDER = ["up", "down", "left", "right"];

function placeFood(s) {
  const taken = new Set(s.body.map((p) => p.y * N + p.x));
  const free = [];
  for (let i = 0; i < N * N; i++) if (!taken.has(i)) free.push(i);
  if (!free.length) return null;
  const i = free[Math.floor(rand(s) * free.length)];
  return { x: i % N, y: Math.floor(i / N) };
}

// Queue a turn, validated against the last queued direction (no 180s, no repeats, max 2).
function queueTurn(s, d) {
  const last = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
  if (s.queue.length >= 2 || d === last || d === OPP[last]) return;
  s.queue.push(d);
}

function tick(s) {
  if (s.queue.length) {
    s.dir = s.queue.shift();
    emit(s, "snake.turn");
  }
  const [dx, dy] = DIRS[s.dir];
  const head = { x: s.body[0].x + dx, y: s.body[0].y + dy };
  const eats = !!s.food && head.x === s.food.x && head.y === s.food.y;
  // The tail cell is vacated this tick unless we grow.
  const solid = eats ? s.body : s.body.slice(0, -1);
  if (head.x < 0 || head.y < 0 || head.x >= N || head.y >= N || solid.some((p) => p.x === head.x && p.y === head.y)) {
    s.status = "lost";
    emit(s, "snake.hit");
    emit(s, "snake.over");
    return;
  }
  s.body.unshift(head);
  if (eats) {
    s.score += 1;
    emit(s, "snake.food");
    s.food = placeFood(s);
    if (!s.food) s.status = "won";
  } else s.body.pop();
}

export default {
  id: "snake",
  title: "Snake",
  blurb: "Steer the line, eat the amber tokens, don't bite back.",
  help: "Arrow keys or WASD to steer. Space pauses.",
  touch: ["up", "left", "down", "right"],
  swipe: true, // flick steering on the playfield
  W,
  H,

  create(seed = 1) {
    const s = {
      rng: seedOf(seed),
      body: [{ x: 8, y: 9 }, { x: 7, y: 9 }, { x: 6, y: 9 }],
      dir: "right",
      queue: [],
      food: null,
      score: 0,
      acc: 0,
      events: [],
      status: "playing",
    };
    s.food = placeFood(s);
    return s;
  },

  update(s, dt, input) {
    if (s.status !== "playing") return;
    const held = input?.held ?? new Set();
    const pressed = input?.pressed ?? new Set();
    let pressedAny = false;
    for (const d of pressed) if (DIRS[d]) (queueTurn(s, d), (pressedAny = true));
    if (!pressedAny && !s.queue.length) {
      const h = ORDER.find((d) => held.has(d));
      if (h) queueTurn(s, h);
      else if (pointerOk(input?.pointer)) {
        // Steer toward the pointer, relative to the head's centre.
        const hx = BOARD_X + s.body[0].x * CELL + CELL / 2;
        const hy = s.body[0].y * CELL + CELL / 2;
        const ddx = input.pointer.x - hx;
        const ddy = input.pointer.y - hy;
        if (Math.max(Math.abs(ddx), Math.abs(ddy)) > CELL) {
          const want = Math.abs(ddx) > Math.abs(ddy) ? (ddx > 0 ? "right" : "left") : ddy > 0 ? "down" : "up";
          // If the dominant axis would reverse, try the other axis instead.
          const alt = Math.abs(ddx) > Math.abs(ddy) ? (ddy > 0 ? "down" : "up") : ddx > 0 ? "right" : "left";
          queueTurn(s, want === OPP[s.dir] ? alt : want);
        }
      }
    }
    s.acc += clampDt(dt);
    while (s.acc >= STEP && s.status === "playing") {
      s.acc -= STEP;
      tick(s);
    }
    if (s.status !== "playing") s.acc = 0;
  },

  render(ctx, s) {
    clear(ctx, W, H);
    // Board grid
    ctx.fillStyle = P.grid;
    for (let i = 1; i < N; i++) {
      ctx.fillRect(BOARD_X + i * CELL, 0, 1, H);
      ctx.fillRect(BOARD_X, i * CELL, N * CELL, 1);
    }
    ctx.fillStyle = P.dim;
    ctx.fillRect(BOARD_X - 2, 0, 2, H);
    ctx.fillRect(BOARD_X + N * CELL, 0, 2, H);
    if (s.food) {
      ctx.fillStyle = P.amber;
      ctx.beginPath();
      ctx.arc(BOARD_X + s.food.x * CELL + CELL / 2, s.food.y * CELL + CELL / 2, CELL / 2 - 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = s.body.length - 1; i >= 0; i--) {
      const p = s.body[i];
      ctx.fillStyle = i === 0 ? P.ivory : P.olive;
      ctx.fillRect(BOARD_X + p.x * CELL + 2, p.y * CELL + 2, CELL - 4, CELL - 4);
    }
    // Side panels
    text(ctx, "SCORE", 30, 16, P.sand, "center");
    text(ctx, String(s.score), 30, 38, P.phosphor, "center");
    text(ctx, "LEN", 450, 16, P.sand, "center");
    text(ctx, String(s.body.length), 450, 38, P.phosphor, "center");
    if (s.status !== "playing") {
      ctx.fillStyle = "rgba(17,20,14,0.7)";
      ctx.fillRect(BOARD_X, H / 2 - 22, N * CELL, 44);
      text(ctx, s.status === "won" ? "BOARD FILLED" : "SIGNAL LOST", W / 2, H / 2 - 9, s.status === "won" ? P.phosphor : P.rust, "center");
    }
    scanlines(ctx, W, H);
  },

  drain,
  status: (s) => s.status,
  score: (s) => s.score,
  label(s) {
    if (s.status === "won") return `Board filled. Score ${s.score}.`;
    if (s.status === "lost") return `Game over. Score ${s.score}.`;
    return `Score ${s.score}.`;
  },
};
