import { rand, clamp, clampDt, pointerOk, seedOf } from "../rng.js";
import { PALETTE as P, clear, scanlines, text, glyph } from "../palette.js";

// A top-down three-lap sprint: start last of eight, pick a side, pass cleanly, see the flag.
const W = 480;
const H = 360;
export const TOP = 24; // HUD band
export const LAP = 5800; // lap length in track pixels (about 22s flat out)
export const LAPS = 3;
export const RIVALS = 7;
export const ROAD_HALF = 64; // half the tarmac width
export const KERB = 6;
export const CAR_W = 14;
export const CAR_L = 24;
export const HIT_W = 12; // contact box, a touch smaller than the sprite
export const HIT_L = 22;
export const PLAYER_Y = H - 64; // screen y of the player's centre
export const TOP_SPEED = 260;
export const OFF_MAX = 90; // top speed on the verge
export const BRAKE_MIN = 60; // braking never stops the car, so a race always ends
export const ACCEL = 140;
export const BRAKE = 320;
export const OFF_DRAG = 420;
export const STEER = 210;
export const MAX_DAMAGE = 3;
export const INVULN = 1.5;
export const BUMP_KEEP = 0.35; // fraction of speed kept after contact
export const GRID_GAP = 36;
export const GRID_LANE = 22;
export const LANE_MAX = ROAD_HALF - CAR_W / 2 - 4; // rivals stay this close to the centre-line
export const PASS_POINTS = 50; // each new best position
export const LAP_POINTS = 100;
export const PLACE_POINTS = 100; // per position gained, held at the flag
export const CLEAN_POINTS = 50; // per damage pip left at the flag
export const PAR_TIME = 90; // seconds; each tenth under par is a point
const RIVAL_LAT = 40; // rival lateral speed
const VERGE = "#1a1e15";
const TYRE = "#4f4c3c";

// 7x12 open-wheeler: w = wings, o = tyres, # = body, c = cockpit.
const CAR = [
  ".wwwww.",
  "...#...",
  "oo.#.oo",
  "oo###oo",
  "..###..",
  "..#c#..",
  ".#####.",
  ".#####.",
  "oo###oo",
  "oo###oo",
  "...#...",
  "wwwwwww",
];
const layer = (ch) => CAR.map((row) => [...row].map((c) => (c === ch ? "#" : ".")).join(""));
const BODY = layer("#");
const WINGS = layer("w");
const TYRES = layer("o");
const LIVERY = [
  [P.amber, P.sand],
  [P.rust, P.ivory],
  [P.olive, P.sand],
  [P.sand, P.rust],
  [P.amber, P.rust],
  [P.olive, P.ivory],
  [P.rust, P.amber],
];

// Centre-line x at distance d. Whole numbers of waves per lap, so every lap is the same circuit.
export function centre(d) {
  const t = (d / LAP) * Math.PI * 2;
  return W / 2 + 80 * Math.sin(2 * t + Math.PI / 2) + 34 * Math.sin(5 * t - Math.PI / 2) + 16 * Math.sin(8 * t + Math.PI / 2);
}

export const place = (s) => 1 + s.rivals.reduce((n, r) => n + (r.dist > s.dist ? 1 : 0), 0);
export const offRoad = (s) => Math.abs(s.x - centre(s.dist)) > ROAD_HALF;

function moveRival(s, r, dt, cars) {
  // Never drive into the back of a car: match the pace of whatever is just ahead in our line.
  let target = r.pace;
  let want = r.lane + r.amp * Math.sin(r.phase + s.time * r.freq);
  for (const c of cars) {
    if (c === r) continue;
    const gap = c.dist - r.dist;
    const dx = Math.abs(c.x - r.x);
    if (gap <= 0 || gap >= 110 || dx >= CAR_W + 10) continue;
    if (gap < CAR_L + 14) target = Math.min(target, c.speed);
    if (gap < CAR_L + 4) (target = Math.min(target, c.speed * 0.8)), (r.speed = Math.min(r.speed, target));
    // Pull out to the side with room.
    const co = c.x - centre(c.dist);
    let side = r.off >= co ? 1 : -1;
    if (Math.abs(co + side * (CAR_W + 12)) > LANE_MAX) side = -side;
    want = co + side * (CAR_W + 12);
  }
  r.speed = r.speed < target ? Math.min(target, r.speed + ACCEL * dt) : Math.max(target, r.speed - BRAKE * dt);
  r.dist += r.speed * dt;

  let step = clamp(clamp(want, -LANE_MAX, LANE_MAX) - r.off, -RIVAL_LAT * dt, RIVAL_LAT * dt);
  const nx = centre(r.dist) + r.off + step;
  for (const c of cars) {
    if (c === r || Math.abs(c.dist - r.dist) >= CAR_L + 6) continue;
    // Do not turn in on a car alongside.
    if (Math.abs(c.x - nx) < CAR_W + 10 && Math.abs(c.x - nx) < Math.abs(c.x - (nx - step))) step = 0;
  }
  r.off += step;
  r.x = clamp(centre(r.dist) + r.off, CAR_W / 2, W - CAR_W / 2);
}

function drawCar(ctx, x, y, body, wings, tyres) {
  const px = Math.round(x - CAR_W / 2);
  const py = Math.round(y - CAR_L / 2);
  glyph(ctx, TYRES, px, py, 2, tyres);
  glyph(ctx, BODY, px, py, 2, body);
  glyph(ctx, WINGS, px, py, 2, wings);
}

const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;

export default {
  id: "retro-grand-prix",
  title: "Retro Grand Prix",
  blurb: "Start last of eight. Three laps to reach the front.",
  help: "Left/Right or A/D to steer, Down or S to brake, or drag. Throttle is automatic.",
  touch: ["left", "down", "right"],
  W,
  H,

  create(seed = 1) {
    const s = {
      rng: seedOf(seed),
      x: centre(0) - GRID_LANE,
      dist: 0,
      speed: 0,
      time: 0,
      lap: 1,
      pos: RIVALS + 1,
      best: RIVALS + 1,
      damage: 0,
      invuln: 0,
      score: 0,
      rivals: [],
      status: "playing",
    };
    // Staggered two-by-two grid ahead of the player; quicker cars start further up.
    for (let i = 0; i < RIVALS; i++) {
      const dist = GRID_GAP * (i + 1);
      const off = i % 2 ? -GRID_LANE : GRID_LANE;
      s.rivals.push({
        dist,
        speed: 0,
        pace: TOP_SPEED * (0.85 + 0.0175 * i + rand(s) * 0.008),
        lane: [-34, 0, 34][Math.floor(rand(s) * 3)] + (rand(s) * 2 - 1) * 6,
        amp: 5 + rand(s) * 8,
        freq: 0.4 + rand(s) * 0.5,
        phase: rand(s) * Math.PI * 2,
        off,
        x: centre(dist) + off,
        tint: i,
      });
    }
    return s;
  },

  update(s, dt, input) {
    if (s.status !== "playing") return;
    dt = clampDt(dt);
    s.time += dt;
    s.invuln = Math.max(0, s.invuln - dt);
    const held = input?.held ?? new Set();

    // Steering: keys first, otherwise chase the pointer. Slower cars turn less.
    const max = STEER * (0.45 + 0.55 * (s.speed / TOP_SPEED)) * dt;
    const dir = (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
    if (dir) s.x += dir * max;
    else if (pointerOk(input?.pointer)) s.x += clamp(input.pointer.x - s.x, -max, max);
    s.x = clamp(s.x, CAR_W / 2, W - CAR_W / 2);

    // Automatic throttle; the verge drags the car down hard.
    const limit = offRoad(s) ? OFF_MAX : TOP_SPEED;
    if (held.has("down") && s.speed > BRAKE_MIN) s.speed = Math.max(BRAKE_MIN, s.speed - BRAKE * dt);
    else if (s.speed < (held.has("down") ? BRAKE_MIN : limit)) s.speed = Math.min(limit, s.speed + ACCEL * dt);
    if (s.speed > limit) s.speed = Math.max(limit, s.speed - OFF_DRAG * dt);
    const before = s.dist;
    s.dist += s.speed * dt;

    const cars = [s, ...s.rivals];
    for (const r of s.rivals) moveRival(s, r, dt, cars);

    // Contact: one bump per touch, then a short grace period.
    if (s.invuln <= 0 && s.rivals.some((r) => Math.abs(r.dist - s.dist) < HIT_L && Math.abs(r.x - s.x) < HIT_W)) {
      s.damage += 1;
      s.invuln = INVULN;
      s.speed *= BUMP_KEEP;
      if (s.damage >= MAX_DAMAGE) {
        s.damage = MAX_DAMAGE;
        s.pos = place(s);
        s.status = "lost";
        return;
      }
    }

    s.pos = place(s);
    if (s.pos < s.best) (s.score += PASS_POINTS * (s.best - s.pos)), (s.best = s.pos);
    const done = Math.min(LAPS, Math.floor(s.dist / LAP));
    s.score += LAP_POINTS * Math.max(0, done - Math.min(LAPS, Math.floor(before / LAP)));
    s.lap = Math.min(LAPS, done + 1);
    if (done >= LAPS) {
      s.score += PLACE_POINTS * (RIVALS + 1 - s.pos) + CLEAN_POINTS * (MAX_DAMAGE - s.damage);
      s.score += Math.max(0, Math.round((PAR_TIME - s.time) * 10));
      s.status = "won";
    }
  },

  render(ctx, s) {
    clear(ctx, W, H);
    ctx.fillStyle = VERGE;
    ctx.fillRect(0, TOP, W, H - TOP);
    const base = Math.floor(s.dist);
    for (let y = TOP; y < H; y += 2) {
      const d = base + PLAYER_Y - y;
      const c = Math.round(centre(d));
      const tuft = Math.abs((d >> 1) * 7919) % 211; // sparse scrub on the verge, fixed to the ground
      if (tuft < 12) {
        const tx = Math.abs(tuft * 197 + (d >> 1) * 31) % W;
        if (Math.abs(tx - c) > ROAD_HALF + KERB + 4) (ctx.fillStyle = P.dim), ctx.fillRect(tx, y, 3, 2);
      }
      ctx.fillStyle = Math.floor(d / 12) & 1 ? P.rust : P.ivory;
      ctx.fillRect(c - ROAD_HALF - KERB, y, KERB, 2);
      ctx.fillRect(c + ROAD_HALF, y, KERB, 2);
      ctx.fillStyle = P.bg;
      ctx.fillRect(c - ROAD_HALF, y, ROAD_HALF * 2, 2);
      const m = ((d % LAP) + LAP) % LAP;
      if (m < 8) {
        // chequered start/finish line
        ctx.fillStyle = P.ivory;
        for (let k = m < 4 ? 0 : 1; k < 16; k += 2) ctx.fillRect(c - ROAD_HALF + k * 8, y, 8, 2);
      } else if (Math.floor(d / 18) & 1) {
        ctx.fillStyle = "rgba(190,161,123,0.45)";
        ctx.fillRect(c - 1, y, 2, 2);
      }
    }
    for (const r of s.rivals) {
      const y = PLAYER_Y - (r.dist - s.dist);
      if (y < TOP - CAR_L || y > H + CAR_L) continue;
      const [body, wings] = LIVERY[r.tint % LIVERY.length];
      drawCar(ctx, r.x, y, body, wings, TYRE);
    }
    // Player (blinks while recovering from a bump)
    if (!(s.invuln > 0 && Math.floor(s.invuln * 10) % 2)) drawCar(ctx, s.x, PLAYER_Y, P.ivory, P.phosphor, P.sand);

    ctx.fillStyle = P.bg;
    ctx.fillRect(0, 0, W, TOP);
    ctx.fillStyle = P.dim;
    ctx.fillRect(0, TOP - 2, W, 1);
    text(ctx, `P${s.pos}`, 12, 4, P.phosphor);
    text(ctx, `LAP ${s.lap}/${LAPS}`, 48, 4, P.sand);
    text(ctx, clock(s.time), 196, 4, P.ivory, "center");
    text(ctx, `SCORE ${s.score}`, 318, 4, P.phosphor, "center");
    for (let i = 0; i < MAX_DAMAGE; i++) {
      ctx.fillStyle = i < MAX_DAMAGE - s.damage ? P.amber : P.dim;
      ctx.fillRect(W - 20 - i * 16, 8, 10, 10);
    }
    if (s.status !== "playing") {
      ctx.fillStyle = "rgba(17,20,14,0.7)";
      ctx.fillRect(0, H / 2 - 22, W, 44);
      const won = s.status === "won";
      text(ctx, won ? `CHEQUERED FLAG  P${s.pos}` : "RETIRED", W / 2, H / 2 - 9, won ? P.phosphor : P.rust, "center");
    }
    scanlines(ctx, W, H);
  },

  status: (s) => s.status,
  score: (s) => s.score,
  label(s) {
    const of = RIVALS + 1;
    if (s.status === "won") return `Chequered flag. Finished ${s.pos} of ${of}. Score ${s.score}.`;
    if (s.status === "lost") return `Retired on lap ${s.lap} in position ${s.pos}. Score ${s.score}.`;
    return `Position ${s.pos} of ${of}. Lap ${s.lap} of ${LAPS}. Damage ${s.damage} of ${MAX_DAMAGE}. Score ${s.score}.`;
  },
};
