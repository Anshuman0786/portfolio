import { rand, clamp, clampDt, pointerOk, seedOf } from "../rng.js";
import { PALETTE as P, FONT_SMALL, clear, scanlines, text, glyph } from "../palette.js";
import { emit, drain } from "../events.js";

// Retro Grand Prix: an original top-down open-wheel racer. Three invented circuits, a grid of
// eight, three laps. The track is a closed centre-line of segments (length, signed curvature,
// grip); cars live in track space as (dist along the lap, lateral offset from the centre-line)
// and the road is drawn from the curvature sampled around the player.
const W = 480;
const H = 360;
export const TOP = 24; // HUD band
export const ZY = 1.4; // track px per screen px along the road (a longer view ahead)
export const PLAYER_Y = 288; // screen y of the player's centre
export const LAPS = 3;
export const RIVALS = 7;
export const ROAD_HALF = 60; // half the tarmac width
export const KERB = 6;
export const GRAVEL = 40; // verge width, then the barrier
export const X_MAX = ROAD_HALF + KERB + GRAVEL - 7; // the barrier, for the car's centre
export const CAR_W = 14;
export const CAR_L = 34; // in track px (the sprite is 24 screen px long)
export const HIT_W = 12; // contact box, a touch smaller than the sprite
export const HIT_L = 30;
export const TOP_SPEED = 330;
export const ACCEL = 135;
export const DRAG = 40; // engine braking when coasting
export const BRAKE = 430;
export const OFF_MAX = 120; // top speed on the gravel
export const OFF_DRAG = 360;
export const OFF_GRIP = 0.55;
export const STEER = 190; // lateral px/s at full lock
export const STEER_RATE = 7; // how fast the wheel reaches full lock (1/s)
export const DRIFT = 0.5; // centrifugal slide per unit of curvature * speed^2
export const SAFE = 200; // curvature * speed^2 a tidy car carries through a corner
export const GEARS = 6;
export const SHIFT_UP = [0.17, 0.33, 0.49, 0.65, 0.81]; // fraction of top speed
export const SHIFT_HYST = 0.06;
export const SHIFT_CD = 0.16;
export const MAX_DAMAGE = 3;
export const INVULN = 1.5;
export const BUMP_KEEP = 0.6; // fraction of speed kept after contact
export const RUB_SPEED = 30; // closing speed below which contact is only a rub
export const RUB_KEEP = 0.93;
export const RUB_CD = 0.45;
export const SKID_CD = 0.3;
export const GRAVEL_CD = 0.25;
export const LIGHT_GAP = 0.7; // seconds between countdown lights; go one gap after the third
export const GRID_GAP = 44;
export const GRID_LANE = 22;
export const LANE_MAX = ROAD_HALF - CAR_W / 2 - 4; // rivals stay this close to the centre-line
export const RIVAL_LAT = 45; // rival lateral speed
export const RIVAL_ACCEL = 125;
export const RIVAL_BRAKE = 300;
export const TYRE_MIN = 0.86;
export const ASSIST_PACE = 0.95; // throttle assist corners a little under the tidy pace
export const PASS_POINTS = 50; // each new best position
export const LAP_POINTS = 100;
export const PLACE_POINTS = 100; // per car beaten at the flag
export const CLEAN_POINTS = 50; // per damage pip left at the flag
const STEP_D = 4; // track sampling resolution
const VERGE = "#1a1e15";
const SAND = "#2b2a1c";
const SAND_2 = "#322f1f";
const WET = "#161b17";
const TYRE = "#4f4c3c";

// --- circuits -----------------------------------------------------------
// [length px, turn in degrees (+ = right), grip]. Turns sum to 360 so each lap closes, and
// every lap ends on a straight so the grid forms up in a line behind the start.
const DEFS = [
  {
    id: "dustline",
    name: "Dustline",
    blurb: "Fast sweepers, full grip.",
    par: 125,
    segs: [
      [700, 0], [700, 60], [600, 0], [520, 75], [420, -40], [700, 0], [620, 100], [800, 0], [460, -50],
      [560, 90], [500, 0], [420, -55], [380, 0], [520, 70], [600, 0], [600, 85], [400, -35], [460, 60], [400, 0],
    ],
  },
  {
    id: "raincross",
    name: "Raincross",
    blurb: "Tight and technical. Low grip.",
    par: 135,
    segs: [
      [240, 0, 0.82], [300, 90, 0.8], [280, 0, 0.82], [220, -60, 0.8], [220, 60, 0.8], [340, 0, 0.82],
      [380, 120, 0.74], [400, 0, 0.82], [300, -90, 0.8], [240, 0, 0.82], [280, 90, 0.8], [340, 0, 0.82],
      [400, 110, 0.74], [200, -45, 0.8], [460, 0, 0.82], [300, -80, 0.8], [260, 0, 0.82], [320, 95, 0.8],
      [300, 0, 0.82], [260, -70, 0.8], [280, 0, 0.82], [340, 140, 0.74], [400, 0, 0.82],
    ],
  },
  {
    id: "signal-ridge",
    name: "Signal Ridge",
    blurb: "One long straight, one hairpin.",
    par: 120,
    segs: [
      [2000, 0], [440, 180, 0.95], [1000, 0], [400, -60], [480, 90], [700, 0], [520, 100],
      [600, 0], [300, -30], [460, 80], [500, 0], [360, -70], [300, 0], [420, 70], [400, 0],
    ],
  },
];

function build(def) {
  const segments = def.segs.map(([length, turn, grip = 1]) => ({ length, curve: ((turn * Math.PI) / 180) / length, grip }));
  const length = segments.reduce((n, g) => n + g.length, 0);
  const n = Math.round(length / STEP_D);
  const raw = new Float32Array(n);
  const grip = new Float32Array(n);
  let i = 0;
  let end = 0;
  for (const g of segments) {
    end += g.length;
    for (; i < n && (i + 0.5) * STEP_D < end; i++) (raw[i] = g.curve), (grip[i] = g.grip);
  }
  // Ease curvature in and out of each corner (a circular box filter keeps the lap's total turn).
  const R = 12;
  const curv = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    let sum = 0;
    for (let j = -R; j <= R; j++) sum += raw[(k + j + n) % n];
    curv[k] = sum / (2 * R + 1);
  }
  // The pace a tidy car can carry at each point.
  const vsafe = new Float32Array(n);
  for (let k = 0; k < n; k++) vsafe[k] = Math.min(TOP_SPEED * 1.2, Math.sqrt((SAFE * grip[k]) / Math.max(1e-6, Math.abs(curv[k]))));
  // Corners that need the brakes: entry distance, direction, severity 1..3.
  const corners = [];
  const slow = (k) => vsafe[(k + n) % n] < TOP_SPEED * 0.86;
  for (let k = 0; k < n; k++) {
    if (!slow(k) || slow(k - 1)) continue;
    let v = Infinity;
    let j = k;
    for (; slow(j) && j < k + n; j++) v = Math.min(v, vsafe[j % n]);
    corners.push({ at: k * STEP_D, apex: (((k + j) >> 1) % n) * STEP_D, dir: curv[((k + j) >> 1) % n] < 0 ? -1 : 1, level: v < 175 ? 3 : v < 235 ? 2 : 1 });
  }
  // Plan view for the mini-map: integrate the heading, spread the closure error, fit to 0..1.
  const pts = new Float32Array(n * 2);
  let th = 0;
  let x = 0;
  let y = 0;
  for (let k = 0; k < n; k++) {
    pts[k * 2] = x;
    pts[k * 2 + 1] = y;
    th += curv[k] * STEP_D;
    x += Math.sin(th) * STEP_D;
    y -= Math.cos(th) * STEP_D;
  }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let k = 0; k < n; k++) {
    const px = (pts[k * 2] -= (x * k) / n);
    const py = (pts[k * 2 + 1] -= (y * k) / n);
    x0 = Math.min(x0, px), (x1 = Math.max(x1, px)), (y0 = Math.min(y0, py)), (y1 = Math.max(y1, py));
  }
  const span = Math.max(x1 - x0, y1 - y0) || 1;
  for (let k = 0; k < n; k++) {
    pts[k * 2] = (pts[k * 2] - (x0 + x1) / 2) / span + 0.5;
    pts[k * 2 + 1] = (pts[k * 2 + 1] - (y0 + y1) / 2) / span + 0.5;
  }
  return { id: def.id, name: def.name, blurb: def.blurb, par: def.par, segments, length: n * STEP_D, n, curv, grip, vsafe, corners, map: pts };
}

const BUILT = DEFS.map(build);
// Public circuit list: plain data (id, name, blurb, lap length, par time, centre-line segments).
export const CIRCUITS = BUILT.map(({ id, name, blurb, length, par, segments }) => ({ id, name, blurb, length, par, segments }));
export const track = (id) => BUILT.find((t) => t.id === id) ?? BUILT[0];
const sampleAt = (T, d) => Math.floor((((d % T.length) + T.length) % T.length) / STEP_D) % T.n;
export const curveAt = (T, d) => T.curv[sampleAt(T, d)];
export const gripAt = (T, d) => T.grip[sampleAt(T, d)];

// The speed to be doing now so that braking at `brake` px/s^2 makes every corner in the next
// 240px at `k` times its tidy pace. Used by the rivals, the throttle assist and the tests.
export function targetSpeed(T, d, brake = RIVAL_BRAKE, k = 1) {
  let v = Infinity;
  for (let a = 0; a <= 240; a += 16) {
    const vc = T.vsafe[sampleAt(T, d + a)] * k;
    v = Math.min(v, Math.sqrt(vc * vc + 2 * brake * a));
  }
  return v;
}

export const field = (s) => s.rivals.length + 1;
export const place = (s) => 1 + s.rivals.reduce((n, r) => n + (r.dist > s.dist ? 1 : 0), 0);
export const offRoad = (s) => Math.abs(s.x) > ROAD_HALF + KERB / 2;
const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`;
const toward = (v, target, max) => v + clamp(target - v, -max, max);

// --- flow ---------------------------------------------------------------
function startGrid(s) {
  s.phase = "grid";
  s.t = 0;
  s.lights = 0;
  s.rivals = [];
  const n = s.mode === "race" ? RIVALS : 0;
  // Staggered two-by-two grid behind the line. Quicker cars start further up; the player is last.
  for (let i = 0; i < n; i++) {
    s.rivals.push({
      dist: -GRID_GAP * (i + 1),
      x: i % 2 ? GRID_LANE : -GRID_LANE,
      speed: 0,
      pace: 0.955 - 0.011 * i + rand(s) * 0.008,
      skill: 0.97 - 0.012 * i + rand(s) * 0.02,
      lane: [-30, 0, 30][Math.floor(rand(s) * 3)] + (rand(s) * 2 - 1) * 6,
      react: 0.05 + rand(s) * 0.25,
      tint: i,
    });
  }
  s.dist = -GRID_GAP * (n + 1);
  s.x = n % 2 ? GRID_LANE : -GRID_LANE;
  s.pos = s.best = n + 1;
}

function select(s, pressed, tap) {
  const turn = (d) => {
    const i = BUILT.findIndex((t) => t.id === s.circuit);
    s.circuit = BUILT[(i + d + BUILT.length) % BUILT.length].id;
    emit(s, "race.shift", 0.6);
  };
  const mode = () => {
    s.mode = s.mode === "race" ? "trial" : "race";
    emit(s, "race.shift", 0.6);
  };
  let go = pressed.has("up") || pressed.has("fire");
  if (pressed.has("left")) turn(-1);
  if (pressed.has("right")) turn(1);
  if (pressed.has("down")) mode();
  if (tap) {
    if (tap.x < W / 3) turn(-1);
    else if (tap.x > (2 * W) / 3) turn(1);
    else if (tap.y >= MODE_Y - 8 && tap.y < MODE_Y + 26) mode();
    else go = true;
  }
  if (go) startGrid(s);
}

function grid(s, dt, held) {
  s.t += dt;
  const lit = Math.min(3, Math.floor(s.t / LIGHT_GAP));
  if (s.lights < lit) (s.lights += 1), emit(s, "race.light");
  s.throttle = toward(s.throttle, s.assist || held.has("up") ? 1 : 0, 6 * dt);
  s.rpm = 0.12 + 0.55 * s.throttle;
  if (s.lights >= 3 && s.t >= 4 * LIGHT_GAP) {
    s.phase = "race";
    s.t = 0;
    emit(s, "race.go");
  }
}

function moveRival(T, r, dt, cars) {
  if (r.react > 0) return void (r.react -= dt);
  const top = TOP_SPEED * r.pace;
  let target = Math.min(top, targetSpeed(T, r.dist, RIVAL_BRAKE, r.skill));
  // Lean towards the inside of the next corner.
  let want = r.lane + clamp(curveAt(T, r.dist + 90) * 500, -1, 1) * 14;
  for (const c of cars) {
    if (c === r) continue;
    const gap = c.dist - r.dist;
    if (gap <= 0 || gap >= 150 || Math.abs(c.x - r.x) >= CAR_W + 10) continue;
    // Never drive into the back of a car: brake to its pace in the room there is, and pull out.
    target = Math.min(target, Math.sqrt(c.speed * c.speed + 2 * RIVAL_BRAKE * Math.max(0, gap - CAR_L - 12)));
    if (gap < CAR_L + 6) (target = Math.min(target, c.speed * 0.8)), (r.speed = Math.min(r.speed, target));
    let side = r.x >= c.x ? 1 : -1;
    if (Math.abs(c.x + side * (CAR_W + 12)) > LANE_MAX) side = -side;
    want = c.x + side * (CAR_W + 12);
  }
  const pull = RIVAL_ACCEL * Math.max(0.06, 1 - (r.speed / top) ** 2);
  r.speed = r.speed < target ? Math.min(target, r.speed + pull * dt) : Math.max(target, r.speed - RIVAL_BRAKE * dt);
  r.dist += r.speed * dt;

  let step = clamp(clamp(want, -LANE_MAX, LANE_MAX) - r.x, -RIVAL_LAT * dt, RIVAL_LAT * dt);
  const nx = r.x + step;
  for (const c of cars) {
    if (c === r || Math.abs(c.dist - r.dist) >= CAR_L + 8) continue;
    // Do not turn in on a car alongside.
    if (Math.abs(c.x - nx) < CAR_W + 10 && Math.abs(c.x - nx) < Math.abs(c.x - r.x)) step = 0;
  }
  r.x = clamp(r.x + step, -LANE_MAX, LANE_MAX);
}

function shiftGears(s, dt) {
  const f = s.speed / TOP_SPEED;
  s.shiftCd = Math.max(0, s.shiftCd - dt);
  if (s.shiftCd <= 0) {
    if (s.gear < GEARS && f > SHIFT_UP[s.gear - 1]) (s.gear += 1), (s.shiftCd = SHIFT_CD), emit(s, "race.shift");
    else if (s.gear > 1 && f < SHIFT_UP[s.gear - 2] - SHIFT_HYST) (s.gear -= 1), (s.shiftCd = SHIFT_CD), emit(s, "race.shift", 0.6);
  }
  const lo = s.gear > 1 ? SHIFT_UP[s.gear - 2] - SHIFT_HYST : 0;
  const hi = s.gear < GEARS ? SHIFT_UP[s.gear - 1] : 1.03;
  s.rpm = clamp(0.22 + (0.78 * (f - lo)) / (hi - lo), 0, 1);
}

function finish(s, status) {
  s.status = status;
  s.phase = "finished";
  s.throttle = 0;
  s.slip = 0;
}

function race(s, dt, held, ptr) {
  const T = track(s.circuit);
  s.time += dt;
  s.lapTime += dt;
  s.t += dt;
  s.invuln = Math.max(0, s.invuln - dt);
  s.skidCd = Math.max(0, s.skidCd - dt);
  s.gravelCd = Math.max(0, s.gravelCd - dt);

  // Inputs. Keys first; a held pointer steers towards the finger and takes over the throttle.
  let dir = (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
  if (!dir && ptr) dir = clamp((ptr.x - W / 2 - s.x) / 20, -1, 1);
  let brake = held.has("down") ? 1 : 0;
  let gas = held.has("up") ? 1 : 0;
  const off = offRoad(s);
  const grip = gripAt(T, s.dist) * s.tyre * (off ? OFF_GRIP : 1);
  s.grip = grip;
  if ((s.assist || ptr) && !brake) {
    // Throttle assist: full gas, lift for corners, and trail the brake if arriving too fast.
    const want = targetSpeed(T, s.dist, BRAKE * 0.6, ASSIST_PACE * Math.sqrt(s.tyre));
    gas = s.speed < want ? 1 : 0;
    if (s.speed > want + 14) brake = 0.6;
  }
  if (brake) gas = 0;
  s.throttle = toward(s.throttle, gas, 6 * dt);

  // Longitudinal: a torque curve that fades to nothing at top speed, strong brakes, light drag.
  s.draft = s.speed > 120 && s.rivals.some((r) => r.dist - s.dist > 24 && r.dist - s.dist < 150 && Math.abs(r.x - s.x) < 18);
  const top = TOP_SPEED * (s.draft ? 1.03 : 1);
  let a = 0;
  if (gas) a = ACCEL * (s.draft ? 1.07 : 1) * Math.max(0, 1 - (s.speed / top) ** 2);
  else a = -DRAG * (0.3 + (0.7 * s.speed) / TOP_SPEED);
  a -= BRAKE * brake * Math.min(1, grip + 0.15);
  s.speed = clamp(s.speed + a * dt, 0, top);
  if (off && s.speed > OFF_MAX) s.speed = Math.max(OFF_MAX, s.speed - OFF_DRAG * dt);

  // Lateral: the wheel has a little inertia and less authority at speed; corners push the car
  // outwards with curvature * speed^2, harder on a slippery surface.
  s.steer = toward(s.steer, dir, STEER_RATE * dt);
  const auth = STEER * (1 - 0.35 * Math.min(1, s.speed / TOP_SPEED)) * Math.sqrt(Math.min(1, grip));
  const slide = (-DRIFT * curveAt(T, s.dist) * s.speed * s.speed) / Math.max(0.3, grip);
  s.kick -= s.kick * Math.min(1, 5 * dt);
  s.x += (s.steer * auth * Math.min(1, s.speed / 70) + slide + s.kick) * dt;
  if (Math.abs(s.x) > X_MAX) {
    // The barrier: no damage, but it scrubs speed.
    s.x = clamp(s.x, -X_MAX, X_MAX);
    s.speed = Math.max(Math.min(s.speed, 50), s.speed - 240 * dt);
  }
  const load = Math.abs(slide) / auth;
  const slip = Math.max(clamp((load - 0.6) / 0.4, 0, 1), brake && s.speed > 140 ? 0.15 + (0.3 * s.speed) / TOP_SPEED : 0, off ? Math.min(0.6, s.speed / OFF_MAX) : 0);
  s.slip = toward(s.slip, slip, 5 * dt);
  s.tyre = Math.max(TYRE_MIN, s.tyre - s.speed * dt * 4e-6 * (1 + 3 * s.slip));
  if (off) {
    if (s.gravelCd <= 0 && s.speed > 20) (s.gravelCd = GRAVEL_CD), emit(s, "race.gravel", 0.4 + (0.6 * s.speed) / TOP_SPEED);
  } else if (s.slip > 0.5 && s.skidCd <= 0 && s.speed > 60) (s.skidCd = SKID_CD), emit(s, "race.skid", s.slip);
  shiftGears(s, dt);
  s.dist += s.speed * dt;

  const cars = [s, ...s.rivals];
  for (const r of s.rivals) moveRival(T, r, dt, cars);

  // Contact: one bump per touch, a shove sideways, then a short grace period. Rubbing wheels at
  // matched speed is only a shove; running into a car costs damage.
  if (s.invuln <= 0) {
    const r = s.rivals.find((c) => Math.abs(c.dist - s.dist) < HIT_L && Math.abs(c.x - s.x) < HIT_W);
    if (r) {
      const closing = r.dist >= s.dist ? s.speed - r.speed : r.speed - s.speed;
      s.kick = (s.x >= r.x ? 1 : -1) * 110;
      if (closing < RUB_SPEED) {
        s.invuln = RUB_CD;
        s.speed *= RUB_KEEP;
        emit(s, "race.hit", 0.3);
      } else {
        s.damage += 1;
        s.invuln = INVULN;
        s.speed *= BUMP_KEEP;
        emit(s, "race.hit", 0.6 + 0.4 * (s.speed / TOP_SPEED));
        if (s.damage >= MAX_DAMAGE) {
          s.damage = MAX_DAMAGE;
          s.pos = place(s);
          return finish(s, "lost");
        }
      }
    }
  }

  s.pos = place(s);
  if (s.pos < s.best) (s.score += PASS_POINTS * (s.best - s.pos)), (s.best = s.pos);
  const done = clamp(Math.floor(s.dist / T.length), 0, LAPS);
  if (done > s.lapsDone) {
    // One lap crossing: the car moves at most a few px per step, so never more than one.
    s.lapsDone += 1;
    s.lapTimes.push(s.lapTime);
    s.lastLap = s.lapTime;
    if (!s.bestLap || s.lapTime < s.bestLap) s.bestLap = s.lapTime;
    s.lapTime = 0;
    s.score += LAP_POINTS;
    if (s.lapsDone >= LAPS) {
      s.score += PLACE_POINTS * (field(s) - s.pos) + CLEAN_POINTS * (MAX_DAMAGE - s.damage);
      s.score += Math.max(0, Math.round((T.par - s.time) * 10));
      emit(s, "race.finish");
      finish(s, "won");
    } else emit(s, "race.lap");
  }
  s.lap = Math.min(LAPS, s.lapsDone + 1);
}

// --- drawing ------------------------------------------------------------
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
const MODE_Y = 262;
const ROW = 2 * ZY; // track px per 2px screen row
const ROWS = (H - TOP) / 2;
const ROW_0 = (PLAYER_Y - TOP) / 2; // the player's row
const SHIFT = new Float32Array(ROWS); // render scratch: road-centre shift per row

function drawCar(ctx, x, y, body, wings, tyres) {
  const px = Math.round(x - 7);
  const py = Math.round(y - 12);
  glyph(ctx, TYRES, px, py, 2, tyres);
  glyph(ctx, BODY, px, py, 2, body);
  glyph(ctx, WINGS, px, py, 2, wings);
}

function drawMap(ctx, T, x, y, size, s) {
  ctx.fillStyle = P.sand;
  for (let k = 0; k < T.n; k += 3) ctx.fillRect(Math.round(x + T.map[k * 2] * size), Math.round(y + T.map[k * 2 + 1] * size), 2, 2);
  ctx.fillStyle = P.ivory; // start/finish
  ctx.fillRect(Math.round(x + T.map[0] * size) - 3, Math.round(y + T.map[1] * size), 8, 2);
  if (!s) return;
  const dot = (d, color, r) => {
    const k = sampleAt(T, d);
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x + T.map[k * 2] * size) - r + 1, Math.round(y + T.map[k * 2 + 1] * size) - r + 1, r * 2, r * 2);
  };
  for (const r of s.rivals) dot(r.dist, P.rust, 1);
  dot(s.dist, P.phosphor, 2);
}

function drawRoad(ctx, s, T) {
  // Integrate curvature away from the player to get the road centre for every row.
  SHIFT[ROW_0] = 0;
  let h = 0;
  let sh = 0;
  for (let r = ROW_0 - 1; r >= 0; r--) {
    h = clamp(h + curveAt(T, s.dist + (ROW_0 - r) * ROW) * ROW, -1.2, 1.2);
    sh += h * ROW;
    SHIFT[r] = sh;
  }
  h = 0;
  sh = 0;
  for (let r = ROW_0 + 1; r < ROWS; r++) {
    h -= curveAt(T, s.dist + (ROW_0 - r) * ROW) * ROW;
    sh -= h * ROW;
    SHIFT[r] = sh;
  }
  ctx.fillStyle = VERGE;
  ctx.fillRect(0, TOP, W, H - TOP);
  const edge = ROAD_HALF + KERB + GRAVEL;
  for (let r = 0; r < ROWS; r++) {
    const y = TOP + r * 2;
    const d = s.dist + (ROW_0 - r) * ROW;
    const k = sampleAt(T, d);
    const c = Math.round(W / 2 + SHIFT[r]);
    const cell = Math.floor(d / 4);
    // Scrub on the far verge, fixed to the ground.
    const tuft = Math.abs(cell * 7919) % 211;
    if (tuft < 14) {
      const tx = Math.abs(tuft * 197 + cell * 31) % W;
      if (Math.abs(tx - c) > edge + 4) (ctx.fillStyle = P.dim), ctx.fillRect(tx, y, 3, 2);
    }
    ctx.fillStyle = Math.abs(cell * 2654435761) % 5 < 2 ? SAND_2 : SAND; // gravel trap
    ctx.fillRect(c - edge, y, edge * 2, 2);
    ctx.fillStyle = Math.floor(d / 10) & 1 ? P.dim : TYRE; // tyre wall
    ctx.fillRect(c - edge - 3, y, 3, 2);
    ctx.fillRect(c + edge, y, 3, 2);
    // Painted kerbs through the corners, a plain edge line on the straights.
    if (Math.abs(T.curv[k]) > 0.0009) ctx.fillStyle = Math.floor(d / 14) & 1 ? P.rust : P.ivory;
    else ctx.fillStyle = P.dim;
    ctx.fillRect(c - ROAD_HALF - KERB, y, KERB, 2);
    ctx.fillRect(c + ROAD_HALF, y, KERB, 2);
    ctx.fillStyle = T.grip[k] < 0.78 ? WET : P.bg;
    ctx.fillRect(c - ROAD_HALF, y, ROAD_HALF * 2, 2);
    const m = ((d % T.length) + T.length) % T.length;
    if (m < 12) {
      // chequered start/finish line
      ctx.fillStyle = P.ivory;
      for (let q = m < 6 ? 0 : 1; q < 15; q += 2) ctx.fillRect(c - ROAD_HALF + q * 8, y, 8, 2);
    } else if (Math.floor(d / 24) & 1) {
      ctx.fillStyle = "rgba(190,161,123,0.45)";
      ctx.fillRect(c - 1, y, 2, 2);
    } else if (T.grip[k] < 0.78 && Math.abs(cell * 97) % 7 === 0) {
      ctx.fillStyle = "rgba(157,181,138,0.25)"; // standing water
      ctx.fillRect(c - ROAD_HALF + (Math.abs(cell * 53) % (ROAD_HALF * 2 - 10)), y, 8, 2);
    }
  }
}

// Screen position for something `rel` track px ahead of the player, or null if out of view.
function rowOf(rel) {
  const r = Math.round(ROW_0 - rel / ROW);
  return r >= 0 && r < ROWS ? r : null;
}
const ahead = (T, from, to) => ((((to - from) % T.length) + T.length + T.length / 2) % T.length) - T.length / 2;

function drawSigns(ctx, s, T) {
  for (const c of T.corners) {
    // Braking boards 150/100/50 before the corner, on the outside.
    for (let n = 1; n <= 3; n++) {
      const r = rowOf(ahead(T, s.dist, c.at - 50 * n));
      if (r === null) continue;
      const x = Math.round(W / 2 + SHIFT[r] - c.dir * (ROAD_HALF + KERB + 16)) - 8;
      const y = TOP + r * 2 - 6;
      ctx.fillStyle = P.ivory;
      ctx.fillRect(x, y, 16, 10);
      ctx.fillStyle = P.rust;
      for (let q = 0; q < n; q++) ctx.fillRect(x + 2 + q * 5, y + 2, 3, 6);
    }
    // Chevron boards round the outside of the apex.
    for (let n = -1; n <= 1; n++) {
      const r = rowOf(ahead(T, s.dist, c.apex + n * 60));
      if (r === null) continue;
      const x = Math.round(W / 2 + SHIFT[r] - c.dir * (ROAD_HALF + KERB + 26)) - 9;
      const y = TOP + r * 2 - 5;
      ctx.fillStyle = P.amber;
      ctx.fillRect(x, y, 18, 9);
      ctx.fillStyle = P.bg;
      for (let q = 0; q < 3; q++) ctx.fillRect(x + 2 + q * 6 + (c.dir > 0 ? 2 : 0), y + 2, 2, 5);
    }
  }
  // Distance posts down both sides every 300px.
  for (let q = Math.ceil((s.dist - 80) / 300); q * 300 < s.dist + 380; q++) {
    const r = rowOf(q * 300 - s.dist);
    if (r === null) continue;
    ctx.fillStyle = P.olive;
    for (const side of [-1, 1]) ctx.fillRect(Math.round(W / 2 + SHIFT[r] + side * (ROAD_HALF + KERB + GRAVEL - 6)) - 1, TOP + r * 2 - 6, 3, 8);
  }
}

function bar(ctx, x, y, w, frac, color) {
  ctx.fillStyle = P.dim;
  ctx.fillRect(x, y, w, 5);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.round(w * clamp(frac, 0, 1)), 5);
}

function drawHud(ctx, s, T) {
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, W, TOP);
  ctx.fillStyle = P.dim;
  ctx.fillRect(0, TOP - 2, W, 1);
  text(ctx, `P${s.pos}/${field(s)}`, 8, 4, P.phosphor);
  text(ctx, `LAP ${s.lap}/${LAPS}`, 62, 4, P.sand);
  text(ctx, clock(s.lapTime), 148, 4, P.ivory);
  text(ctx, s.lastLap ? `LAST ${clock(s.lastLap)}` : "LAST -:--.--", 232, 7, P.sand, "left", FONT_SMALL);
  text(ctx, "DMG", 352, 7, P.sand, "left", FONT_SMALL);
  for (let i = 0; i < MAX_DAMAGE; i++) {
    ctx.fillStyle = i < s.damage ? P.rust : P.dim;
    ctx.fillRect(382 + i * 12, 9, 9, 8);
  }
  if (s.draft) text(ctx, "TOW", W - 8, 7, P.olive, "right", FONT_SMALL);

  // Pace note: the next braking corner, before it scrolls into view.
  let note = null;
  for (const c of T.corners) {
    const gap = ahead(T, s.dist, c.at);
    if (gap > -40 && gap < 620 && (!note || gap < note.gap)) note = { gap, c };
  }
  if (note && s.phase === "race") {
    const mark = (note.c.dir < 0 ? "<" : ">").repeat(note.c.level);
    text(ctx, mark, W / 2, TOP + 6, note.c.level > 1 ? P.rust : P.amber, "center");
  }

  // Dash: speed, gear, revs, grip.
  ctx.fillStyle = "rgba(17,20,14,0.82)";
  ctx.fillRect(6, H - 66, 100, 60);
  text(ctx, String(Math.round(s.speed)).padStart(3, " "), 12, H - 62, P.ivory);
  text(ctx, "KM/H", 46, H - 59, P.sand, "left", FONT_SMALL);
  text(ctx, `G${s.gear}`, 100, H - 62, P.phosphor, "right");
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i / 12 < s.rpm ? (i >= 10 ? P.rust : P.amber) : P.dim;
    ctx.fillRect(12 + i * 7, H - 40, 5, 8);
  }
  text(ctx, "GRIP", 12, H - 26, P.sand, "left", FONT_SMALL);
  bar(ctx, 46, H - 22, 54, s.grip, s.grip < 0.6 ? P.rust : P.olive);

  // Mini-map.
  ctx.fillStyle = "rgba(17,20,14,0.82)";
  ctx.fillRect(W - 86, H - 86, 80, 80);
  drawMap(ctx, T, W - 80, H - 80, 66, s);
}

function drawSelect(ctx, s, T) {
  const i = BUILT.indexOf(T);
  text(ctx, "RETRO GRAND PRIX", W / 2, 14, P.phosphor, "center");
  text(ctx, "SELECT CIRCUIT", W / 2, 38, P.sand, "center", FONT_SMALL);
  ctx.fillStyle = P.dim;
  ctx.fillRect(150, 60, 180, 2);
  ctx.fillRect(150, 196, 180, 2);
  drawMap(ctx, T, W / 2 - 60, 68, 120, null);
  text(ctx, "<", 110, 118, P.amber, "center");
  text(ctx, ">", W - 110, 118, P.amber, "center");
  text(ctx, T.name.toUpperCase(), W / 2, 206, P.ivory, "center");
  text(ctx, `${i + 1}/${BUILT.length}  ${T.blurb}  ${(T.length / 1000).toFixed(1)} KM`, W / 2, 230, P.sand, "center", FONT_SMALL);
  const race = s.mode === "race";
  ctx.fillStyle = P.dim;
  ctx.fillRect(race ? 122 : 246, MODE_Y - 4, race ? 112 : 112, 24);
  text(ctx, "RACE 3 LAPS", 178, MODE_Y, race ? P.phosphor : P.sand, "center", FONT_SMALL);
  text(ctx, "TIME TRIAL", 302, MODE_Y, race ? P.sand : P.phosphor, "center", FONT_SMALL);
  text(ctx, "LEFT/RIGHT CIRCUIT   BRAKE MODE   GAS START", W / 2, 304, P.olive, "center", FONT_SMALL);
  text(ctx, "OR TAP: SIDES CHANGE CIRCUIT, MIDDLE STARTS", W / 2, 324, P.sand, "center", FONT_SMALL);
}

function drawResults(ctx, s, T) {
  ctx.fillStyle = "rgba(17,20,14,0.88)";
  ctx.fillRect(96, 44, 288, 272);
  ctx.fillStyle = P.dim;
  ctx.fillRect(96, 44, 288, 2);
  ctx.fillRect(96, 314, 288, 2);
  const won = s.status === "won";
  const title = !won ? "RETIRED" : s.mode === "trial" ? "TRIAL COMPLETE" : "CHEQUERED FLAG";
  text(ctx, title, W / 2, 54, won ? P.phosphor : P.rust, "center");
  text(ctx, `${T.name.toUpperCase()}  P${s.pos} OF ${field(s)}`, W / 2, 80, P.ivory, "center");
  let y = 112;
  for (let i = 0; i < LAPS; i++) {
    const t = s.lapTimes[i];
    const best = t && t === s.bestLap;
    text(ctx, `LAP ${i + 1}`, 150, y, P.sand);
    text(ctx, t ? clock(t) : "-:--.--", 330, y, best ? P.phosphor : P.ivory, "right");
    y += 22;
  }
  ctx.fillStyle = P.dim;
  ctx.fillRect(150, y + 2, 180, 1);
  y += 10;
  text(ctx, "BEST", 150, y, P.sand);
  text(ctx, s.bestLap ? clock(s.bestLap) : "-:--.--", 330, y, P.phosphor, "right");
  text(ctx, "TOTAL", 150, y + 22, P.sand);
  text(ctx, clock(s.time), 330, y + 22, P.ivory, "right");
  text(ctx, "DAMAGE", 150, y + 44, P.sand);
  text(ctx, `${s.damage}/${MAX_DAMAGE}`, 330, y + 44, s.damage ? P.rust : P.ivory, "right");
  text(ctx, `SCORE ${s.score}`, W / 2, y + 74, P.phosphor, "center");
}

export default {
  id: "retro-grand-prix",
  title: "Retro Grand Prix",
  blurb: "Three circuits. Start last of eight. Three laps.",
  help: "Up or W is throttle, Down or S brakes, Left/Right or A/D steer, or drag to steer with automatic throttle. On the menu: Left/Right picks a circuit, Down switches race or time trial, Up starts.",
  touch: ["left", "right", "down", "up"],
  padLabels: { up: "Gas", down: "Brake" },
  W,
  H,

  // options: { circuit: id from CIRCUITS, mode: "race" | "trial", assist: boolean, select: boolean }.
  // With no circuit the game opens on its circuit menu; with one it goes straight to the grid
  // (unless select is true, which opens the menu with that circuit highlighted).
  create(seed = 1, options) {
    const o = options && typeof options === "object" ? options : {};
    const known = BUILT.some((t) => t.id === o.circuit);
    const s = {
      rng: seedOf(seed),
      events: [],
      phase: "select",
      circuit: known ? o.circuit : BUILT[0].id,
      mode: o.mode === "trial" ? "trial" : "race",
      assist: !!o.assist,
      t: 0, // phase clock
      lights: 0,
      ptr: false,
      x: 0, // lateral offset from the centre-line, px (+ right)
      dist: 0, // distance from the start line (negative on the grid)
      speed: 0,
      steer: 0,
      kick: 0,
      throttle: 0,
      gear: 1,
      rpm: 0,
      shiftCd: 0,
      slip: 0,
      skidCd: 0,
      gravelCd: 0,
      grip: 1,
      tyre: 1,
      draft: false,
      time: 0,
      lapTime: 0,
      lastLap: 0,
      bestLap: 0, // 0 = no lap set yet
      lapTimes: [],
      lapsDone: 0,
      lap: 1,
      pos: 1,
      best: 1,
      damage: 0,
      invuln: 0,
      score: 0,
      rivals: [],
      status: "playing",
    };
    s.pos = s.best = s.mode === "race" ? RIVALS + 1 : 1;
    if (known && o.select !== true) startGrid(s);
    return s;
  },

  update(s, dt, input) {
    if (s.status !== "playing") return;
    dt = clampDt(dt);
    const held = input?.held ?? new Set();
    const pressed = input?.pressed ?? new Set();
    const ptr = pointerOk(input?.pointer) ? input.pointer : null;
    const tap = ptr && !s.ptr ? ptr : null; // the frame a finger lands
    s.ptr = !!ptr;
    if (s.phase === "select") select(s, pressed, tap);
    else if (s.phase === "grid") grid(s, dt, held);
    else race(s, dt, held, ptr);
  },

  render(ctx, s) {
    clear(ctx, W, H);
    const T = track(s.circuit);
    if (s.phase === "select" && s.status === "playing") {
      drawSelect(ctx, s, T);
      return scanlines(ctx, W, H);
    }
    drawRoad(ctx, s, T);
    drawSigns(ctx, s, T);
    for (const r of s.rivals) {
      const row = rowOf(r.dist - s.dist);
      if (row === null) continue;
      const [body, wings] = LIVERY[r.tint % LIVERY.length];
      drawCar(ctx, W / 2 + SHIFT[row] + r.x, TOP + row * 2, body, wings, TYRE);
    }
    // Player (blinks while recovering from a bump)
    if (!(s.invuln > 0 && Math.floor(s.invuln * 10) % 2)) drawCar(ctx, W / 2 + s.x, PLAYER_Y, P.ivory, P.phosphor, P.sand);
    drawHud(ctx, s, T);
    if (s.status !== "playing") drawResults(ctx, s, T);
    else if (s.phase === "grid" || s.t < 0.9) {
      // Start lights: three reds, then all out and GO.
      const go = s.phase === "race";
      ctx.fillStyle = "rgba(17,20,14,0.85)";
      ctx.fillRect(W / 2 - 52, 60, 104, 36);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = go ? P.olive : i < s.lights ? P.rust : P.dim;
        ctx.fillRect(W / 2 - 40 + i * 30, 68, 20, 20);
      }
      if (go) text(ctx, "GO", W / 2, 104, P.phosphor, "center");
      else text(ctx, s.mode === "trial" ? "TIME TRIAL" : `${T.name.toUpperCase()}  ${LAPS} LAPS`, W / 2, 104, P.sand, "center", FONT_SMALL);
    }
    scanlines(ctx, W, H);
  },

  drain,
  status: (s) => s.status,
  score: (s) => s.score,

  // Engine-note inputs for the host's sound layer (all 0..1), or null when the engine is off.
  engine(s) {
    if (s.status !== "playing" || s.phase === "select") return null;
    return { rpm: clamp(s.rpm, 0, 1), throttle: clamp(s.throttle, 0, 1), slip: clamp(s.slip, 0, 1) };
  },

  // What to store once a run is finished cleanly: times are in seconds.
  records(s) {
    if (s.status !== "won") return null;
    return { circuit: s.circuit, mode: s.mode, bestLap: s.bestLap, total: s.time };
  },

  label(s) {
    const T = track(s.circuit);
    const of = field(s);
    if (s.status === "won") {
      const head = s.mode === "trial" ? `Time trial complete at ${T.name}.` : `Chequered flag at ${T.name}. Finished ${s.pos} of ${of}.`;
      return `${head} Best lap ${clock(s.bestLap)}. Total ${clock(s.time)}. Score ${s.score}.`;
    }
    if (s.status === "lost") return `Retired on lap ${s.lap} in position ${s.pos}. Damage ${s.damage} of ${MAX_DAMAGE}. Score ${s.score}.`;
    if (s.phase === "select") {
      const i = BUILT.indexOf(T) + 1;
      return `Choose a circuit: ${T.name}, ${i} of ${BUILT.length}. ${T.blurb} Mode: ${s.mode === "trial" ? "time trial" : "race"}. Left or Right changes circuit, Down changes mode, Up starts.`;
    }
    if (s.phase === "grid") return `On the grid at ${T.name}, position ${s.pos} of ${of}. Lights ${s.lights} of 3.`;
    return `Position ${s.pos} of ${of}. Lap ${s.lap} of ${LAPS}. Gear ${s.gear}. Damage ${s.damage} of ${MAX_DAMAGE}. Score ${s.score}.`;
  },
};
