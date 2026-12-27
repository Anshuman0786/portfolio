import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { GAMES } from "../../src/arcade/games/index.js";
import { mulberry32 } from "../../src/arcade/rng.js";
import snake, { N, STEP } from "../../src/arcade/games/snake.js";
import twin, * as TS from "../../src/arcade/games/twin-signal.js";
import reel, * as RB from "../../src/arcade/games/reel-breaker.js";
import gp, * as GP from "../../src/arcade/games/retro-grand-prix.js";

const DT = 1 / 60;
const KEYS = ["up", "down", "left", "right", "fire"];
const input = (held = [], pressed = [], pointer = { active: false, x: 0, y: 0 }) => ({
  held: new Set(held),
  pressed: new Set(pressed),
  pointer,
});
const NONE = input();

// Canvas stand-in: any method is a no-op, any property can be set and read back.
function fakeCtx() {
  const store = {};
  const calls = { fillRect: 0 };
  return new Proxy(store, {
    get(t, k) {
      if (k === "__calls") return calls;
      if (k in t) return t[k];
      if (k === "measureText") return () => ({ width: 0 });
      return (...args) => {
        if (k === "fillRect") {
          calls.fillRect++;
          for (const a of args) assert.ok(Number.isFinite(a), `fillRect got ${a}`);
        }
      };
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  });
}

function randomInput(r) {
  const held = KEYS.filter(() => r() < 0.3);
  const pressed = KEYS.filter(() => r() < 0.05);
  const active = r() < 0.2;
  return input(held, pressed, { active, x: r() * 480, y: r() * 360 });
}

// Recursively assert every number in state is finite.
function assertFinite(v, path = "state") {
  if (typeof v === "number") assert.ok(Number.isFinite(v), `${path} = ${v}`);
  else if (Array.isArray(v)) v.forEach((x, i) => assertFinite(x, `${path}[${i}]`));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) assertFinite(x, `${path}.${k}`);
}

const BOUNDS = {
  snake: (s) => assert.ok(s.body.length <= N * N && s.queue.length <= 2),
  "twin-signal": (s) => {
    assert.ok(s.py >= 0 && s.py <= twin.H - TS.PAD_H);
    assert.ok(Math.hypot(s.ball.vx, s.ball.vy) <= TS.BALL_MAX + 1e-6);
  },
  "reel-breaker": (s) => assert.ok(s.capsules.length <= 96 && s.px >= 0 && s.px <= reel.W - RB.PAD_W),
  "retro-grand-prix": (s) => {
    assert.equal(s.rivals.length, GP.RIVALS);
    assert.ok(s.x >= GP.CAR_W / 2 && s.x <= gp.W - GP.CAR_W / 2);
    assert.ok(s.speed >= 0 && s.speed <= GP.TOP_SPEED + 1e-9);
    assert.ok(s.damage >= 0 && s.damage <= GP.MAX_DAMAGE);
    for (const r of s.rivals) assert.ok(r.x >= GP.CAR_W / 2 && r.x <= gp.W - GP.CAR_W / 2 && r.speed >= 0 && r.speed < GP.TOP_SPEED);
  },
};

describe("all games", () => {
  for (const g of GAMES) {
    describe(g.id, () => {
      test("contract shape", () => {
        assert.match(g.id, /^[a-z]+(-[a-z]+)*$/);
        assert.equal(typeof g.title, "string");
        assert.ok(g.blurb.length > 0 && g.blurb.length <= 60);
        assert.equal(typeof g.help, "string");
        assert.ok(Array.isArray(g.touch) && g.touch.length > 0);
        for (const t of g.touch) assert.ok(KEYS.includes(t));
        assert.equal(g.W, 480);
        assert.equal(g.H, 360);
        for (const f of ["create", "update", "render", "status", "score", "label"]) assert.equal(typeof g[f], "function");
        const s = g.create(7);
        assert.equal(g.status(s), "playing");
        assert.equal(g.score(s), 0);
        assert.equal(typeof g.label(s), "string");
        assert.doesNotThrow(() => JSON.stringify(s));
      });

      test("deterministic for the same seed and inputs", () => {
        const run = (seed) => {
          const r = mulberry32(99);
          const s = g.create(seed);
          const trace = [];
          for (let i = 0; i < 300; i++) {
            g.update(s, DT, randomInput(r));
            trace.push(JSON.stringify(s));
          }
          return trace;
        };
        assert.deepEqual(run(5), run(5));
      });

      test("render clears the frame and does not throw", () => {
        const s = g.create(3);
        const r = mulberry32(1);
        for (let i = 0; i < 120; i++) g.update(s, DT, randomInput(r));
        const ctx = fakeCtx();
        g.render(ctx, s);
        assert.ok(ctx.__calls.fillRect > 0);
        s.status = "lost";
        assert.doesNotThrow(() => g.render(fakeCtx(), s));
      });

      test("extreme dt and pointer keep state finite", () => {
        const s = g.create(11);
        const wild = [1, 1e9, -5, NaN, Infinity, 0];
        for (let i = 0; i < 200; i++) {
          const ptr = { active: true, x: i % 2 ? 1e12 : -1e12, y: i % 3 ? NaN : 1e12 };
          g.update(s, wild[i % wild.length], input(["fire", "up", "left"], ["fire", "right"], ptr));
          assertFinite(s);
        }
      });

      test("does not mutate input", () => {
        const s = g.create(2);
        const inp = input(["left", "fire"], ["up", "fire"], { active: true, x: 10, y: 10 });
        g.update(s, DT, inp);
        assert.deepEqual([...inp.held], ["left", "fire"]);
        assert.deepEqual([...inp.pressed], ["up", "fire"]);
        assert.deepEqual(inp.pointer, { active: true, x: 10, y: 10 });
      });

      test("entity counts bounded over 10,000 random updates", () => {
        const r = mulberry32(42);
        let s = g.create(42);
        for (let i = 0; i < 10000; i++) {
          g.update(s, DT, randomInput(r));
          BOUNDS[g.id](s);
          if (g.status(s) !== "playing") s = g.create(i);
        }
        assertFinite(s);
      });
    });
  }
});

// --- Snake ---------------------------------------------------------------
// Force exactly one tick (update clamps dt, so prime the accumulator instead).
const tickSnake = (s, inp = NONE) => {
  s.acc = STEP;
  snake.update(s, 0, inp);
};

describe("snake", () => {
  test("food never spawns on the body", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const r = mulberry32(seed * 13);
      let s = snake.create(seed);
      for (let i = 0; i < 2000; i++) {
        snake.update(s, 0.05, randomInput(r));
        if (s.food) assert.ok(!s.body.some((p) => p.x === s.food.x && p.y === s.food.y));
        if (s.status !== "playing") s = snake.create(seed + i);
      }
    }
  });

  test("180-degree turn is ignored", () => {
    const s = snake.create(1);
    tickSnake(s, input([], ["left"]));
    assert.equal(s.dir, "right");
    assert.equal(s.status, "playing");
    assert.deepEqual(s.body[0], { x: 9, y: 9 });
  });

  test("queued turns validate against the previous queued turn", () => {
    const s = snake.create(1);
    snake.update(s, 0, input([], ["up"]));
    snake.update(s, 0, input([], ["down"])); // reverse of queued "up": rejected
    snake.update(s, 0, input([], ["left"]));
    snake.update(s, 0, input([], ["down"])); // queue full
    assert.deepEqual(s.queue, ["up", "left"]);
  });

  test("ticks on its own accumulator regardless of dt", () => {
    const s = snake.create(1);
    for (let i = 0; i < 7; i++) snake.update(s, DT, NONE); // 0.117s < STEP
    assert.deepEqual(s.body[0], { x: 8, y: 9 });
    snake.update(s, DT, NONE);
    assert.deepEqual(s.body[0], { x: 9, y: 9 });
  });

  test("wall collision loses", () => {
    const s = snake.create(1);
    s.food = { x: 0, y: 0 };
    for (let i = 0; i < 20 && s.status === "playing"; i++) tickSnake(s);
    assert.equal(s.status, "lost");
    assert.equal(s.body[0].x, N - 1);
  });

  test("self collision loses", () => {
    const s = snake.create(1);
    s.body = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 4, y: 6 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 7 }];
    s.dir = "right";
    s.food = { x: 0, y: 0 };
    tickSnake(s, input([], ["down"])); // into (5,6), which is not the tail
    assert.equal(s.status, "lost");
  });

  test("moving into the vacating tail cell is allowed", () => {
    const s = snake.create(1);
    s.body = [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 4, y: 6 }, { x: 4, y: 5 }];
    s.dir = "up";
    s.food = { x: 0, y: 0 };
    tickSnake(s, input([], ["left"]));
    assert.equal(s.status, "playing");
    assert.deepEqual(s.body[0], { x: 4, y: 5 });
  });

  test("filling the board wins", () => {
    const path = [];
    for (let y = 0; y < N; y++) for (let i = 0; i < N; i++) path.push({ x: y % 2 ? N - 1 - i : i, y });
    const s = snake.create(1);
    s.body = path.slice(0, -1).reverse(); // head = second-to-last cell
    s.food = path[path.length - 1];
    s.dir = "left"; // last row runs right-to-left
    s.score = 100;
    tickSnake(s);
    assert.equal(s.status, "won");
    assert.equal(s.score, 101);
    assert.equal(s.food, null);
    assert.match(snake.label(s), /filled/);
  });
});

// --- Twin Signal --------------------------------------------------------
function liveBall(s, x, y, vx, vy) {
  s.serveT = 0;
  s.ball = { x, y, vx, vy, speed: Math.hypot(vx, vy) };
}

describe("twin signal", () => {
  test("ball never tunnels through the player paddle at max speed", () => {
    for (let x0 = 40; x0 < 80; x0 += 1.7) {
      const s = twin.create(1);
      s.py = 150;
      liveBall(s, x0, 170, -TS.BALL_MAX, 0);
      for (let i = 0; i < 4; i++) twin.update(s, 0.05, NONE);
      assert.equal(s.cpu, 0, `tunnelled from x0=${x0}`);
      assert.ok(s.ball.vx > 0);
      assert.ok(s.ball.x >= TS.PLAYER_X + TS.PAD_W - 1e-9);
    }
  });

  test("ball never tunnels through the CPU paddle", () => {
    const s = twin.create(1);
    s.cy = 150;
    s.react = 10;
    s.aimErr = 0;
    liveBall(s, 400, 170, TS.BALL_MAX, 0);
    for (let i = 0; i < 4; i++) twin.update(s, 0.05, NONE);
    assert.equal(s.player, 0);
    assert.ok(s.ball.vx < 0);
  });

  test("hits speed the ball up to a cap and the angle depends on offset", () => {
    const s = twin.create(1);
    s.py = 150;
    liveBall(s, 50, 150 - 6, -TS.BALL_MAX, 0); // top edge of paddle
    twin.update(s, 0.05, NONE);
    assert.ok(Math.hypot(s.ball.vx, s.ball.vy) <= TS.BALL_MAX + 1e-6);
    assert.ok(s.ball.vy < 0, "top-edge hit sends the ball upward");
  });

  test("scoring increments and serve alternates", () => {
    const s = twin.create(1);
    assert.equal(s.serveDir, 1);
    liveBall(s, -20, 100, -200, 0);
    s.py = 300;
    twin.update(s, DT, NONE);
    assert.equal(s.cpu, 1);
    assert.equal(s.serveDir, -1);
    assert.ok(s.serveT > 0 && s.ball.vx === 0);
    for (let i = 0; i < 60; i++) twin.update(s, DT, NONE);
    assert.ok(s.ball.vx < 0, "serves toward the player after the flip");
    liveBall(s, twin.W + 5, 100, 200, 0);
    twin.update(s, DT, NONE);
    assert.equal(s.player, 1);
    assert.equal(s.serveDir, 1);
    assert.equal(twin.label(s), "You 1, CPU 1.");
  });

  test("serve angle is bounded", () => {
    for (let seed = 1; seed < 50; seed++) {
      const s = twin.create(seed);
      for (let i = 0; i < 60; i++) twin.update(s, DT, NONE);
      assert.ok(Math.abs(s.ball.vy) <= Math.abs(s.ball.vx) * Math.tan(Math.PI / 6) + 1e-6);
    }
  });

  test("first to five: win and loss", () => {
    const a = twin.create(1);
    a.player = 4;
    liveBall(a, twin.W + 5, 100, 200, 0);
    twin.update(a, DT, NONE);
    assert.equal(twin.status(a), "won");
    const b = twin.create(1);
    b.cpu = 4;
    b.py = 300;
    liveBall(b, -20, 100, -200, 0);
    twin.update(b, DT, NONE);
    assert.equal(twin.status(b), "lost");
  });

  test("player paddle speed is bounded for keys and pointer", () => {
    const s = twin.create(1);
    let y = s.py;
    twin.update(s, 0.05, input(["down"]));
    assert.ok(Math.abs(s.py - y) <= TS.PLAYER_SPEED * 0.05 + 1e-9);
    y = s.py;
    twin.update(s, 0.05, input([], [], { active: true, x: 0, y: -1000 }));
    assert.ok(Math.abs(s.py - y) <= TS.PLAYER_SPEED * 0.05 + 1e-9);
    twin.update(s, 5, input(["up"])); // dt clamped
    assert.ok(Math.abs(s.py - y) <= 2 * TS.PLAYER_SPEED * 0.05 + 1e-9);
  });

  test("CPU is beatable: it loses points over a long idle-player match", () => {
    const s = twin.create(3);
    // Player tracks the ball perfectly-ish via pointer.
    for (let i = 0; i < 60 * 240 && s.status === "playing"; i++)
      twin.update(s, DT, input([], [], { active: true, x: 0, y: s.ball.y + 4 }));
    assert.ok(s.player > 0, "player should be able to score");
  });
});

// --- Reel Breaker -------------------------------------------------------
describe("reel breaker", () => {
  const capsule = (x, y, hits) => ({ x, y, w: 32, h: 14, hits, max: hits });
  const fly = (s, x, y, vx, vy) => {
    s.ball = { x, y, vx, vy, speed: Math.hypot(vx, vy), stuck: false };
  };

  test("paddle stays in bounds", () => {
    const s = reel.create(1);
    for (let i = 0; i < 300; i++) reel.update(s, DT, input(["left"]));
    assert.equal(s.px, 0);
    for (let i = 0; i < 300; i++) reel.update(s, DT, input(["right"]));
    assert.equal(s.px, reel.W - RB.PAD_W);
    reel.update(s, DT, input([], [], { active: true, x: -1e9, y: 0 }));
    assert.ok(s.px >= 0 && s.px <= reel.W - RB.PAD_W);
  });

  test("ball waits on the paddle, then serves on fire or after 1.2s", () => {
    const s = reel.create(1);
    reel.update(s, DT, NONE);
    assert.ok(s.ball.stuck);
    reel.update(s, DT, input([], ["fire"]));
    assert.ok(!s.ball.stuck && s.ball.vy < 0);
    const t = reel.create(1);
    for (let i = 0; i < 80; i++) reel.update(t, DT, NONE);
    assert.ok(!t.ball.stuck);
  });

  test("capsule hit reflects once and decrements hits", () => {
    const s = reel.create(1);
    s.capsules = [capsule(200, 100, 2), capsule(300, 40, 1)];
    fly(s, 212, 130, 80, -300);
    for (let i = 0; i < 8; i++) reel.update(s, DT, NONE);
    assert.equal(s.capsules[0].hits, 1);
    assert.ok(s.ball.vy > 0, "reflected downward");
    assert.equal(s.score, 10);
    // Keep flying: no second hit on the same contact.
    for (let i = 0; i < 10; i++) reel.update(s, DT, NONE);
    assert.equal(s.capsules[0].hits, 1);
  });

  test("touching two capsules resolves only one", () => {
    const s = reel.create(1);
    s.capsules = [capsule(200, 100, 2), capsule(236, 100, 2)];
    fly(s, 230, 130, 0.25 * 300, -Math.sqrt(1 - 0.0625) * 300); // aimed at the seam
    for (let i = 0; i < 10; i++) reel.update(s, DT, NONE);
    const total = s.capsules.reduce((n, c) => n + (c.max - c.hits), 0);
    assert.equal(total, 1);
  });

  test("losing the ball costs a life; lost at zero", () => {
    const s = reel.create(1);
    fly(s, 10, reel.H - 2, 0, 300);
    s.px = 300;
    reel.update(s, DT, NONE);
    assert.equal(s.lives, 2);
    assert.ok(s.ball.stuck);
    s.lives = 1;
    fly(s, 10, reel.H - 2, 0, 300);
    s.px = 300;
    reel.update(s, DT, NONE);
    assert.equal(s.lives, 0);
    assert.equal(reel.status(s), "lost");
  });

  test("clearing a formation advances; clearing the third wins", () => {
    const s = reel.create(1);
    s.capsules = [capsule(200, 100, 1)];
    fly(s, 212, 120, 80, -300);
    for (let i = 0; i < 10; i++) reel.update(s, DT, NONE);
    assert.equal(s.level, 1);
    assert.ok(s.capsules.length > 0 && s.ball.stuck);
    s.level = 2;
    s.capsules = [capsule(200, 100, 1)];
    fly(s, 212, 120, 80, -300);
    for (let i = 0; i < 10; i++) reel.update(s, DT, NONE);
    assert.equal(reel.status(s), "won");
  });

  test("minimum angle enforced on reflections", () => {
    const s = reel.create(1);
    s.capsules = [capsule(400, 300, 1)];
    fly(s, 100, 80, 0.0001, -300); // nearly vertical, heading for the ceiling
    for (let i = 0; i < 30; i++) reel.update(s, DT, NONE);
    const sp = Math.hypot(s.ball.vx, s.ball.vy);
    // Ceiling reflection doesn't renormalise, so drive into the paddle too.
    fly(s, s.px + RB.PAD_W / 2 - 4, RB.PAD_Y - 12, 0, 300);
    reel.update(s, DT, NONE);
    const v = s.ball;
    const speed = Math.hypot(v.vx, v.vy);
    assert.ok(Math.abs(v.vx) >= RB.MIN_AXIS * speed - 1e-9);
    assert.ok(Math.abs(v.vy) >= RB.MIN_AXIS * speed - 1e-9);
    assert.ok(sp > 0);
    const b = { vx: 300, vy: 0.001, speed: 300 };
    RB.enforceAngle(b);
    assert.ok(Math.abs(b.vy) >= 0.25 * 300 - 1e-9);
    assert.ok(Math.abs(Math.hypot(b.vx, b.vy) - 300) < 1e-6);
  });
});

// --- Retro Grand Prix ---------------------------------------------------
describe("retro grand prix", () => {
  const FAR = 50000;
  // Send the whole field up the road so the player has the circuit alone.
  const alone = (s) => {
    for (const r of s.rivals) r.dist += FAR;
    return s;
  };
  // Park one rival at a gap/offset from the player, holding a straight line at a fixed pace.
  const park = (s, i, gap, off, pace) => {
    const dist = s.dist + gap;
    Object.assign(s.rivals[i], { dist, pace, speed: pace, lane: off, off, amp: 0, x: GP.centre(dist) + off });
  };
  const onRoad = (s, off = 0) => {
    s.x = GP.centre(s.dist) + off;
    return s;
  };
  const follow = (s, off = 0, held = []) => input(held, [], { active: true, x: GP.centre(s.dist + 12) + off, y: 0 });
  const overlap = (a, b, w, l) => Math.abs(a.dist - b.dist) < l && Math.abs(a.x - b.x) < w;

  // A tidy driver: take the freest line across the road and never cut across a car alongside.
  function driver(s) {
    const off = s.x - GP.centre(s.dist);
    const near = s.rivals.filter((r) => r.dist - s.dist > -34 && r.dist - s.dist < 150);
    let best = 0;
    let bestScore = -Infinity;
    for (const o of [-48, -36, -24, -12, 0, 12, 24, 36, 48]) {
      let room = 60;
      for (const r of near) {
        const ro = r.x - GP.centre(r.dist);
        room = Math.min(room, Math.abs(ro - o));
        if (r.dist - s.dist < 34 && (ro - o) * (ro - off) < 0) room = -100;
      }
      const sc = Math.min(room, 34) * 10 - Math.abs(o - off) * 0.5 - Math.abs(o) * 0.1;
      if (sc > bestScore) (bestScore = sc), (best = o);
    }
    const d = GP.centre(s.dist + 30) + best - s.x;
    return input(d > 3 ? ["right"] : d < -3 ? ["left"] : []);
  }

  test("the circuit loops seamlessly and the whole road fits the canvas", () => {
    assert.ok(Math.abs(GP.centre(0) - GP.centre(GP.LAP)) < 1e-9);
    for (let d = 0; d < GP.LAP; d += 137) assert.ok(Math.abs(GP.centre(d) - GP.centre(d + 2 * GP.LAP)) < 1e-6);
    let maxStep = 0;
    for (let d = 0; d <= GP.LAP; d++) {
      const c = GP.centre(d);
      assert.ok(c - GP.ROAD_HALF - GP.KERB >= 0 && c + GP.ROAD_HALF + GP.KERB <= gp.W, `road leaves the canvas at ${d}`);
      maxStep = Math.max(maxStep, Math.abs(GP.centre(d + 1) - c));
    }
    // The player can always out-steer the steepest bend at top speed.
    assert.ok(maxStep * GP.TOP_SPEED < GP.STEER);
    const lapTime = GP.LAP / GP.TOP_SPEED;
    assert.ok(lapTime >= 20 && lapTime <= 25);
  });

  test("grid: seven rivals ahead, on the road, none on top of another car", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = gp.create(seed);
      assert.equal(s.rivals.length, GP.RIVALS);
      assert.equal(s.pos, GP.RIVALS + 1);
      assert.ok(!GP.offRoad(s));
      const cars = [s, ...s.rivals];
      s.rivals.forEach((r, i) => {
        assert.ok(r.dist > s.dist);
        assert.ok(Math.abs(r.off) <= GP.LANE_MAX && Math.abs(r.lane) <= GP.LANE_MAX);
        assert.ok(r.pace < GP.TOP_SPEED && r.pace > GP.TOP_SPEED * 0.8);
        if (i) assert.ok(r.pace > s.rivals[i - 1].pace, "quicker cars start further up");
      });
      for (const a of cars) for (const b of cars) if (a !== b) assert.ok(!overlap(a, b, GP.CAR_W, GP.CAR_L));
    }
    assert.notDeepEqual(gp.create(1).rivals, gp.create(2).rivals);
  });

  test("steering clamps to the canvas for keys and pointer", () => {
    const s = alone(gp.create(1));
    for (let i = 0; i < 600; i++) gp.update(s, DT, input(["left"]));
    assert.equal(s.x, GP.CAR_W / 2);
    for (let i = 0; i < 900; i++) gp.update(s, DT, input(["right"]));
    assert.equal(s.x, gp.W - GP.CAR_W / 2);
    gp.update(s, DT, input([], [], { active: true, x: -1e9, y: 0 }));
    assert.ok(s.x >= GP.CAR_W / 2 && s.x <= gp.W - GP.CAR_W / 2);
    const x = s.x;
    gp.update(s, 0.05, input(["left"]));
    assert.ok(Math.abs(s.x - x) <= GP.STEER * 0.05 + 1e-9);
  });

  test("throttle is automatic and tops out on the road", () => {
    const s = alone(gp.create(1));
    for (let i = 0; i < 240; i++) gp.update(s, DT, follow(s));
    assert.equal(s.speed, GP.TOP_SPEED);
    assert.ok(!GP.offRoad(s));
    assert.ok(s.dist > 0);
  });

  test("the verge slows the car a lot", () => {
    const s = alone(gp.create(1));
    s.speed = GP.TOP_SPEED;
    s.x = GP.CAR_W / 2; // the road never reaches the canvas edge
    assert.ok(GP.offRoad(s));
    gp.update(s, DT, NONE);
    assert.ok(s.speed < GP.TOP_SPEED);
    for (let i = 0; i < 60; i++) gp.update(s, DT, NONE);
    assert.equal(s.speed, GP.OFF_MAX);
    assert.ok(GP.OFF_MAX < GP.TOP_SPEED / 2);
    // Back on the tarmac it picks up again.
    for (let i = 0; i < 240; i++) gp.update(s, DT, follow(s));
    assert.equal(s.speed, GP.TOP_SPEED);
  });

  test("braking slows the car but never stops it", () => {
    const s = onRoad(alone(gp.create(1)));
    s.speed = GP.TOP_SPEED;
    gp.update(s, DT, follow(s, 0, ["down"]));
    assert.ok(s.speed < GP.TOP_SPEED);
    for (let i = 0; i < 120; i++) gp.update(s, DT, follow(s, 0, ["down"]));
    assert.equal(s.speed, GP.BRAKE_MIN);
    const t = alone(gp.create(1));
    for (let i = 0; i < 120; i++) gp.update(t, DT, input(["down"]));
    assert.ok(t.dist > 0 && t.speed <= GP.BRAKE_MIN);
  });

  test("a tidy driver finishes three laps near the front", () => {
    for (const seed of [1, 7, 23, 40]) {
      const s = gp.create(seed);
      let steps = 0;
      for (; steps < 60 * 120 && s.status === "playing"; steps++) gp.update(s, DT, driver(s));
      assert.equal(gp.status(s), "won", `seed ${seed}`);
      assert.ok(s.dist >= GP.LAPS * GP.LAP);
      assert.equal(s.lap, GP.LAPS);
      assert.ok(s.pos <= 3, `seed ${seed} finished P${s.pos}`);
      assert.ok(gp.score(s) > 1000);
      assert.match(gp.label(s), /^Chequered flag\. Finished \d of 8\. Score \d+\.$/);
    }
  });

  test("a passive or reckless driver still reaches the end of the race", () => {
    for (const held of [[], ["down"], ["left"], ["right", "down"], ["up", "fire"]]) {
      const s = gp.create(3);
      let steps = 0;
      for (; steps < 20000 && s.status === "playing"; steps++) gp.update(s, DT, input(held));
      assert.notEqual(gp.status(s), "playing", `held ${held} hung`);
      assert.ok(Number.isInteger(gp.score(s)) && gp.score(s) >= 0);
    }
  });

  test("an idle car scores far less than a clean run", () => {
    const idle = gp.create(7);
    for (let i = 0; i < 20000 && idle.status === "playing"; i++) gp.update(idle, DT, NONE);
    const good = gp.create(7);
    for (let i = 0; i < 20000 && good.status === "playing"; i++) gp.update(good, DT, driver(good));
    assert.ok(gp.score(good) > 2 * gp.score(idle));
  });

  test("overtaking gains a place; being re-passed loses it but keeps the points", () => {
    const s = onRoad(alone(gp.create(1)), -30);
    s.speed = GP.TOP_SPEED;
    park(s, 0, 60, 30, 150);
    assert.equal(GP.place(s), 8);
    for (let i = 0; i < 90; i++) gp.update(s, DT, follow(s, -30));
    assert.equal(s.pos, 7);
    assert.equal(s.best, 7);
    assert.equal(s.damage, 0);
    assert.equal(s.score, GP.PASS_POINTS);
    assert.match(gp.label(s), /^Position 7 of 8\. Lap 1 of 3\./);
    // Crawl, and the rival comes back past on its own side.
    for (let i = 0; i < 400 && s.pos === 7; i++) gp.update(s, DT, follow(s, -30, ["down"]));
    assert.equal(s.pos, 8);
    assert.equal(s.best, 7);
    assert.equal(s.damage, 0);
    assert.equal(s.score, GP.PASS_POINTS);
  });

  test("contact costs speed and one damage per touch", () => {
    const s = onRoad(alone(gp.create(1)));
    s.speed = GP.TOP_SPEED;
    park(s, 0, 30, 0, 100);
    let i = 0;
    for (; i < 30 && s.damage === 0; i++) gp.update(s, DT, follow(s));
    assert.equal(s.damage, 1);
    assert.equal(s.invuln, GP.INVULN);
    assert.ok(s.speed <= GP.TOP_SPEED * GP.BUMP_KEEP + 1e-9);
    assert.equal(gp.status(s), "playing");
    // Still touching on the following frames: no second hit inside the grace period.
    gp.update(s, DT, follow(s));
    assert.ok(overlap(s, s.rivals[0], GP.HIT_W, GP.HIT_L));
    for (let k = 0; k < 60; k++) gp.update(s, DT, follow(s));
    assert.equal(s.damage, 1);
    assert.match(gp.label(s), /Damage 1 of 3/);
  });

  test("a new touch after the grace period counts again; the third retires the car", () => {
    const s = onRoad(alone(gp.create(1)));
    s.score = 250;
    s.damage = 1;
    s.speed = GP.TOP_SPEED;
    park(s, 0, 10, 0, 100);
    gp.update(s, DT, follow(s));
    assert.equal(s.damage, 2);
    s.invuln = 0;
    park(s, 0, 10, 0, 100);
    gp.update(s, DT, follow(s));
    assert.equal(s.damage, 3);
    assert.equal(gp.status(s), "lost");
    assert.equal(gp.score(s), 250, "a retired car keeps its score");
    assert.match(gp.label(s), /^Retired on lap 1 in position 8\. Score 250\.$/);
    const frozen = JSON.stringify(s);
    gp.update(s, DT, input(["left"]));
    assert.equal(JSON.stringify(s), frozen);
  });

  test("rivals coming up behind a slow car go round it instead of ramming it", () => {
    const s = onRoad(gp.create(5));
    for (const r of s.rivals) r.dist -= 420; // whole field behind
    assert.equal(GP.place(s), 1);
    for (let i = 0; i < 60 * 30; i++) gp.update(s, DT, follow(s, 0, ["down"]));
    assert.equal(s.damage, 0);
    assert.ok(s.pos > 1, "at least one rival got by");
  });

  test("rivals never overlap one another during a race", () => {
    for (const seed of [2, 9, 31]) {
      const s = gp.create(seed);
      for (let i = 0; i < 60 * 120 && s.status === "playing"; i++) {
        gp.update(s, DT, i % 400 < 60 ? input(["down"]) : driver(s));
        for (const a of s.rivals) for (const b of s.rivals) if (a !== b) assert.ok(!overlap(a, b, GP.HIT_W, GP.HIT_L));
      }
    }
  });

  test("laps count up, pay a bonus, and the flag pays place, clean and time bonuses", () => {
    const s = onRoad(alone(gp.create(1)));
    s.speed = GP.TOP_SPEED;
    s.dist = GP.LAP - 1;
    onRoad(s);
    gp.update(s, DT, follow(s));
    assert.equal(s.lap, 2);
    assert.equal(s.score, GP.LAP_POINTS);
    assert.equal(gp.status(s), "playing");

    // Last metres of lap three: three cars still ahead, one bump taken, 60s on the clock.
    for (let i = 3; i < GP.RIVALS; i++) s.rivals[i].dist -= 2 * FAR;
    s.best = 5;
    s.damage = 1;
    s.time = 60;
    s.dist = GP.LAPS * GP.LAP - 1;
    onRoad(s);
    gp.update(s, DT, follow(s));
    assert.equal(gp.status(s), "won");
    assert.equal(s.pos, 4);
    const expected =
      GP.LAP_POINTS + // lap 1 above
      GP.PASS_POINTS + // new best position, 5 -> 4
      GP.LAP_POINTS +
      GP.PLACE_POINTS * 4 +
      GP.CLEAN_POINTS * 2 +
      Math.round((GP.PAR_TIME - s.time) * 10);
    assert.equal(gp.score(s), expected);
    assert.equal(gp.label(s), `Chequered flag. Finished 4 of 8. Score ${expected}.`);
    assert.doesNotThrow(() => gp.render(fakeCtx(), s));
  });

  test("a slow finish earns no negative time bonus", () => {
    const s = onRoad(alone(gp.create(1)));
    s.speed = GP.TOP_SPEED;
    s.time = 500;
    s.dist = GP.LAPS * GP.LAP - 1;
    onRoad(s);
    gp.update(s, DT, follow(s));
    assert.equal(gp.status(s), "won");
    assert.equal(gp.score(s), GP.LAP_POINTS + GP.CLEAN_POINTS * GP.MAX_DAMAGE);
  });

  test("score is a non-negative integer that never decreases", () => {
    const r = mulberry32(17);
    let s = gp.create(17);
    let prev = 0;
    for (let i = 0; i < 30000; i++) {
      gp.update(s, DT, i % 3000 < 1500 ? driver(s) : randomInput(r));
      const sc = gp.score(s);
      assert.ok(Number.isInteger(sc) && sc >= prev, `score went ${prev} -> ${sc}`);
      prev = sc;
      if (s.status !== "playing") (s = gp.create(i)), (prev = 0);
    }
  });

  test("no NaN anywhere after 5,000 steps of random input", () => {
    for (const seed of [1, 2, 3]) {
      const r = mulberry32(seed * 7);
      let s = gp.create(seed);
      for (let i = 0; i < 5000; i++) {
        gp.update(s, DT, randomInput(r));
        if (i % 50 === 0) assertFinite(s);
        if (s.status !== "playing") s = gp.create(seed + i);
      }
      assertFinite(s);
    }
  });

  test("tolerates missing input and odd dt", () => {
    const s = gp.create(1);
    const before = JSON.stringify(s);
    gp.update(s, 0, NONE);
    gp.update(s, NaN, undefined);
    gp.update(s, -1, {});
    assert.equal(JSON.stringify(s), before, "zero-length steps change nothing");
    gp.update(s, 1e9, undefined);
    assert.ok(Math.abs(s.time - 0.05) < 1e-12, "dt is clamped");
    gp.update(s, DT, { held: new Set(["left"]) });
    assertFinite(s);
  });

  test("identical traces for a fixed seed", () => {
    const run = () => {
      const r = mulberry32(8);
      const s = gp.create(77);
      const trace = [];
      for (let i = 0; i < 3000; i++) {
        gp.update(s, DT, randomInput(r));
        trace.push(gp.score(s), s.pos, s.damage, s.x);
      }
      return trace;
    };
    assert.deepEqual(run(), run());
  });

  test("label only changes when position, lap, damage, score or status change", () => {
    const s = gp.create(4);
    const key = () => [s.pos, s.lap, s.damage, s.score, s.status].join();
    let label = gp.label(s);
    let k = key();
    let changes = 0;
    for (let i = 0; i < 60 * 120 && s.status === "playing"; i++) {
      gp.update(s, DT, driver(s));
      const l = gp.label(s);
      if (key() === k) assert.equal(l, label);
      else if (l !== label) changes++;
      label = l;
      k = key();
    }
    assert.ok(changes > 0 && changes < 40, `${changes} announcements in a race`);
    // Driving alone mid-lap: nothing to announce for seconds on end.
    const t = alone(gp.create(4));
    const first = gp.label(t);
    for (let i = 0; i < 600; i++) gp.update(t, DT, follow(t));
    assert.equal(gp.label(t), first);
    assert.equal(first, "Position 8 of 8. Lap 1 of 3. Damage 0 of 3. Score 0.");
  });

  test("render draws the attract frame, mid-race frames and both banners", () => {
    const ctx = fakeCtx();
    gp.render(ctx, gp.create(7));
    assert.ok(ctx.__calls.fillRect > 300, "road, kerbs, cars and HUD are drawn");
    const s = gp.create(7);
    for (let i = 0; i < 60 * 30; i++) {
      gp.update(s, DT, driver(s));
      if (i % 97 === 0) assert.doesNotThrow(() => gp.render(fakeCtx(), s));
    }
    s.invuln = 0.75;
    assert.doesNotThrow(() => gp.render(fakeCtx(), s));
    for (const status of ["won", "lost"]) {
      const words = [];
      const c = fakeCtx();
      c.fillText = (str) => words.push(str);
      gp.render(c, { ...s, status });
      assert.ok(words.some((w) => (status === "won" ? /CHEQUERED FLAG/.test(w) : /RETIRED/.test(w))));
    }
  });
});
