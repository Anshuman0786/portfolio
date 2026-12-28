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
    assert.ok(s.rivals.length === 0 || s.rivals.length === GP.RIVALS);
    assert.ok(Math.abs(s.x) <= GP.X_MAX);
    assert.ok(s.speed >= 0 && s.speed <= GP.TOP_SPEED * 1.03 + 1e-9);
    assert.ok(s.damage >= 0 && s.damage <= GP.MAX_DAMAGE);
    assert.ok(s.gear >= 1 && s.gear <= GP.GEARS && s.rpm >= 0 && s.rpm <= 1);
    assert.ok(s.lapTimes.length <= GP.LAPS && s.events.length <= 16);
    for (const r of s.rivals) assert.ok(Math.abs(r.x) <= GP.LANE_MAX && r.speed >= 0 && r.speed < GP.TOP_SPEED);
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
        for (const f of ["create", "update", "render", "status", "score", "label", "drain"]) assert.equal(typeof g[f], "function");
        const s = g.create(7);
        assert.deepEqual(s.events, []);
        assert.deepEqual(g.drain(s), []);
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

// --- Semantic events (all games) -----------------------------------------
describe("semantic events", () => {
  const types = (g, s) => g.drain(s).map((e) => e.type);

  test("drain returns pending events once and empties the queue", () => {
    const s = snake.create(1);
    tickSnake(s, input([], ["up"]));
    assert.deepEqual(types(snake, s), ["snake.turn"]);
    assert.deepEqual(snake.drain(s), []);
    assert.deepEqual(s.events, []);
  });

  test("an undrained queue is clamped to 16 for every game", () => {
    for (const g of GAMES) {
      const r = mulberry32(8);
      let s = g.create(8);
      for (let i = 0; i < 6000; i++) {
        g.update(s, DT, randomInput(r));
        assert.ok(s.events.length <= 16, g.id);
        for (const e of s.events) assert.match(e.type, /^(snake|signal|breaker|race)\.[a-z]+$/);
        if (g.status(s) !== "playing") s = g.create(i);
      }
    }
  });

  test("snake: a turn, food, and the hit that ends the game each fire once", () => {
    const s = snake.create(1);
    tickSnake(s); // straight on: nothing to say
    assert.deepEqual(types(snake, s), []);
    tickSnake(s, input([], ["left"])); // a reverse is not an accepted turn
    assert.deepEqual(types(snake, s), []);
    s.food = { x: s.body[0].x, y: s.body[0].y - 1 };
    tickSnake(s, input([], ["up"]));
    assert.deepEqual(types(snake, s), ["snake.turn", "snake.food"]);
    s.food = { x: 0, y: 0 };
    while (s.status === "playing") tickSnake(s);
    assert.deepEqual(types(snake, s), ["snake.hit", "snake.over"]);
    tickSnake(s);
    assert.deepEqual(types(snake, s), []);
  });

  test("twin signal: paddle, wall, point and miss", () => {
    const s = twin.create(1);
    liveBall(s, TS.PLAYER_X + TS.PAD_W + 2, s.py + 20, -300, 0);
    twin.update(s, DT, NONE);
    const hit = twin.drain(s);
    assert.deepEqual(hit.map((e) => e.type), ["signal.paddle"]);
    assert.ok(hit[0].strength > 0 && hit[0].strength <= 1);
    twin.update(s, DT, NONE); // moving away: no repeat
    assert.deepEqual(types(twin, s), []);

    liveBall(s, 240, 2, 100, -300);
    twin.update(s, DT, NONE);
    assert.deepEqual(types(twin, s), ["signal.wall"]);
    twin.update(s, DT, NONE);
    assert.deepEqual(types(twin, s), []);

    liveBall(s, twin.W - 2, 10, 400, 0);
    s.cy = 200;
    twin.update(s, DT, NONE);
    assert.deepEqual(types(twin, s), ["signal.point"]);
    liveBall(s, -TS.BALL + 2, 300, -400, 0);
    s.py = 0;
    twin.update(s, DT, NONE);
    assert.deepEqual(types(twin, s), ["signal.miss"]);
  });

  test("reel breaker: serve, paddle, brick, bonus, finish and loss", () => {
    const capsule = (x, y, hits) => ({ x, y, w: 32, h: 14, hits, max: hits });
    const fly = (s, x, y, vx, vy) => {
      s.ball = { x, y, vx, vy, speed: Math.hypot(vx, vy), stuck: false };
    };
    const s = reel.create(1);
    reel.update(s, DT, input([], ["fire"]));
    assert.deepEqual(types(reel, s), ["breaker.serve"]);

    s.capsules = [capsule(200, 100, 2), capsule(20, 40, 1)];
    fly(s, 212, 120, 0, -300);
    for (let i = 0; i < 4; i++) reel.update(s, DT, NONE);
    assert.deepEqual(types(reel, s), ["breaker.brick"]); // dented, not broken
    fly(s, 212, 120, 0, -300);
    for (let i = 0; i < 4; i++) reel.update(s, DT, NONE);
    assert.deepEqual(types(reel, s), ["breaker.bonus"]); // the two-hit capsule breaks

    s.capsules = [capsule(200, 100, 1)];
    fly(s, 212, 120, 0, -300);
    for (let i = 0; i < 4; i++) reel.update(s, DT, NONE);
    assert.deepEqual(types(reel, s), ["breaker.brick", "breaker.finish"]);
    assert.equal(s.level, 1);

    fly(s, s.px + 20, RB.PAD_Y - RB.BALL - 2, 0, 300);
    reel.update(s, DT, NONE);
    assert.deepEqual(types(reel, s), ["breaker.paddle"]);
    reel.update(s, DT, NONE);
    assert.deepEqual(types(reel, s), []);

    fly(s, 10, reel.H - 2, 0, 300);
    s.px = 300;
    reel.update(s, DT, NONE);
    assert.deepEqual(types(reel, s), ["breaker.loss"]);
  });

  test("input metadata: only Snake is swipe-steered; pad labels name non-arrow controls", () => {
    assert.deepEqual(GAMES.filter((g) => g.swipe === true).map((g) => g.id), ["snake"]);
    assert.deepEqual(gp.padLabels, { up: "Gas", down: "Brake" });
    assert.deepEqual(reel.padLabels, { fire: "Serve" });
    for (const g of GAMES) for (const k of Object.keys(g.padLabels ?? {})) assert.ok(g.touch.includes(k));
    assert.deepEqual(gp.touch, ["left", "right", "down", "up"]);
  });
});

// --- Retro Grand Prix ---------------------------------------------------
describe("retro grand prix", () => {
  const IDS = GP.CIRCUITS.map((c) => c.id);
  const count = (events, type) => events.filter((e) => e.type === type).length;
  // Straight to the first frame of the race on a circuit (lights done, queue drained).
  const started = (seed = 1, options = {}) => {
    const s = gp.create(seed, { circuit: "dustline", ...options });
    while (s.phase === "grid") gp.update(s, DT, NONE);
    gp.drain(s);
    return s;
  };
  // Send the whole field up the road so the player has the circuit alone.
  const alone = (s) => {
    for (const r of s.rivals) r.dist += 500000;
    return s;
  };
  // Park one rival at a gap/offset from the player, holding a line at a fixed speed.
  const park = (s, i, gap, x, speed) => Object.assign(s.rivals[i], { dist: s.dist + gap, x, lane: x, speed, pace: speed / GP.TOP_SPEED, skill: 5, react: 0 });
  // Put the player somewhere on the lap at a speed.
  const at = (s, dist, speed = 0, x = 0) => Object.assign(s, { dist, speed, x, steer: 0 });
  const overlap = (a, b) => Math.abs(a.dist - b.dist) < GP.CAR_L && Math.abs(a.x - b.x) < GP.CAR_W;

  // A tidy driver: brake for corners in good time, take the freest lane, never cut across a car
  // alongside, never run into the car ahead. k is how hard the corners are pushed.
  function driver(s, k = 1.03) {
    const T = GP.track(s.circuit);
    const held = [];
    const want = GP.targetSpeed(T, s.dist, 380, k);
    let slow = s.speed > want + 6;
    let best = 0;
    let cost = Infinity;
    for (const lane of [-44, -22, 0, 22, 44]) {
      let c = Math.abs(lane - s.x) * 0.2 + Math.abs(lane) * 0.1;
      for (const r of s.rivals) {
        const gap = r.dist - s.dist;
        if (gap > -40 && gap < 170 && Math.abs(r.x - lane) < 24) c += 300 - gap;
      }
      if (c < cost) (cost = c), (best = lane);
    }
    const dir = best > s.x + 3 ? 1 : best < s.x - 3 ? -1 : 0;
    const boxed = s.rivals.some((r) => Math.abs(r.dist - s.dist) < 44 && (r.x - s.x) * dir > 0 && Math.abs(r.x - s.x) < 30);
    if (dir && !boxed) held.push(dir > 0 ? "right" : "left");
    for (const r of s.rivals) {
      const gap = r.dist - s.dist;
      if (gap > 0 && gap < 60 && Math.abs(r.x - s.x) < 18 && s.speed > r.speed) slow = true;
    }
    if (slow) held.push("down");
    else if (s.speed < want) held.push("up");
    return input(held);
  }
  // Run a whole race; returns the state and every event emitted, in order.
  function drive(s, pilot = driver, each = () => {}) {
    const events = [];
    for (let i = 0; i < 60 * 400 && gp.status(s) === "playing"; i++) {
      gp.update(s, DT, pilot(s));
      events.push(...gp.drain(s));
      each(s);
    }
    return events;
  }

  test("ships three original circuits whose laps close and loop", () => {
    assert.deepEqual(IDS, ["dustline", "raincross", "signal-ridge"]);
    assert.deepEqual(GP.CIRCUITS.map((c) => c.name), ["Dustline", "Raincross", "Signal Ridge"]);
    for (const c of GP.CIRCUITS) {
      const T = GP.track(c.id);
      assert.equal(c.length, c.segments.reduce((n, g) => n + g.length, 0));
      const turn = c.segments.reduce((n, g) => n + g.curve * g.length, 0);
      assert.ok(Math.abs(turn - 2 * Math.PI) < 1e-9, `${c.id} turns ${turn}`);
      for (const g of c.segments) assert.ok(g.length > 0 && g.grip > 0 && g.grip <= 1 && Number.isFinite(g.curve));
      for (let d = -200; d < c.length; d += 37) {
        assert.equal(GP.curveAt(T, d), GP.curveAt(T, d + c.length));
        assert.equal(GP.gripAt(T, d), GP.gripAt(T, d + 2 * c.length));
      }
      // Curvature is eased: no step bigger than a fraction of the tightest corner.
      let jump = 0;
      let peak = 0;
      for (let d = 0; d < c.length; d += 4) {
        jump = Math.max(jump, Math.abs(GP.curveAt(T, d + 4) - GP.curveAt(T, d)));
        peak = Math.max(peak, Math.abs(GP.curveAt(T, d)));
      }
      assert.ok(jump < peak / 8, `${c.id} curvature jumps`);
      assert.ok(T.corners.length >= 3);
    }
    // Distinct characters: Raincross is the slippery one, Signal Ridge has the long straight.
    assert.ok(Math.max(...GP.CIRCUITS[1].segments.map((g) => g.grip)) < 0.9);
    assert.ok(Math.max(...GP.CIRCUITS[2].segments.map((g) => (g.curve ? 0 : g.length))) >= 2000);
  });

  test("opens on the circuit menu: left/right pick, down switches mode, up or fire starts", () => {
    const s = gp.create(1);
    assert.equal(s.phase, "select");
    assert.equal(s.circuit, "dustline");
    assert.equal(s.mode, "race");
    assert.equal(gp.status(s), "playing");
    gp.update(s, DT, input([], ["right"]));
    assert.equal(s.circuit, "raincross");
    gp.update(s, DT, input(["right"])); // held is not a new press
    assert.equal(s.circuit, "raincross");
    gp.update(s, DT, input([], ["left"]));
    gp.update(s, DT, input([], ["left"]));
    assert.equal(s.circuit, "signal-ridge"); // wraps
    gp.update(s, DT, input([], ["down"]));
    assert.equal(s.mode, "trial");
    gp.update(s, DT, input([], ["down"]));
    assert.equal(s.mode, "race");
    assert.equal(s.phase, "select");
    assert.match(gp.label(s), /Signal Ridge, 3 of 3.*Mode: race.*Up starts/);
    gp.update(s, DT, input([], ["up"]));
    assert.equal(s.phase, "grid");
    assert.equal(s.rivals.length, GP.RIVALS);
    const f = gp.create(1);
    gp.update(f, DT, input([], ["fire"]));
    assert.equal(f.phase, "grid");
  });

  test("the menu takes taps: left third, right third, middle to start, once per press", () => {
    const tap = (x, y = 150) => input([], [], { active: true, x, y });
    const s = gp.create(1);
    gp.update(s, DT, tap(40));
    assert.equal(s.circuit, "signal-ridge");
    gp.update(s, DT, tap(40)); // still down: not another tap
    assert.equal(s.circuit, "signal-ridge");
    gp.update(s, DT, NONE);
    gp.update(s, DT, tap(440));
    gp.update(s, DT, NONE);
    gp.update(s, DT, tap(440));
    assert.equal(s.circuit, "raincross");
    gp.update(s, DT, NONE);
    gp.update(s, DT, tap(240, 270)); // the mode row
    assert.equal(s.mode, "trial");
    assert.equal(s.phase, "select");
    gp.update(s, DT, NONE);
    gp.update(s, DT, tap(240));
    assert.equal(s.phase, "grid");
    assert.equal(s.rivals.length, 0);
  });

  test("create options: circuit goes straight to the grid, select keeps the menu, junk is ignored", () => {
    for (const id of IDS) {
      const s = gp.create(3, { circuit: id });
      assert.equal(s.phase, "grid");
      assert.equal(s.circuit, id);
      assert.equal(s.mode, "race");
      assert.equal(s.assist, false);
    }
    const m = gp.create(3, { circuit: "raincross", mode: "trial", select: true, assist: true });
    assert.deepEqual([m.phase, m.circuit, m.mode, m.assist], ["select", "raincross", "trial", true]);
    for (const junk of [null, 5, "x", { circuit: "nowhere", mode: "sprint" }, { circuit: 7 }]) {
      const s = gp.create(3, junk);
      assert.deepEqual([s.phase, s.circuit, s.mode], ["select", "dustline", "race"]);
    }
  });

  test("grid: seven rivals in a stagger ahead of the player, all behind the line, none touching", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = gp.create(seed, { circuit: IDS[seed % 3] });
      assert.equal(s.rivals.length, GP.RIVALS);
      assert.equal(s.pos, GP.RIVALS + 1);
      const cars = [s, ...s.rivals];
      for (const r of s.rivals) {
        assert.ok(r.dist < 0 && r.dist > s.dist);
        assert.ok(Math.abs(r.x) <= GP.LANE_MAX);
        assert.ok(r.pace > 0.85 && r.pace < 1);
      }
      for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) assert.ok(!overlap(cars[i], cars[j]));
      // Quicker cars start further up the grid.
      assert.ok(s.rivals[0].pace > s.rivals[GP.RIVALS - 1].pace);
    }
  });

  test("countdown: three lights then go, exactly once each, and nobody moves early", () => {
    const s = gp.create(4, { circuit: "dustline" });
    const before = JSON.stringify([s.dist, s.rivals.map((r) => r.dist)]);
    const events = [];
    let steps = 0;
    while (s.phase === "grid" && steps++ < 600) {
      gp.update(s, DT, input(["up", "left"]));
      events.push(...gp.drain(s).map((e) => e.type));
      if (s.phase === "grid") assert.equal(JSON.stringify([s.dist, s.rivals.map((r) => r.dist)]), before);
      assert.equal(gp.status(s), "playing");
    }
    assert.deepEqual(events, ["race.light", "race.light", "race.light", "race.go"]);
    assert.equal(s.phase, "race");
    assert.ok(Math.abs(steps * DT - 4 * GP.LIGHT_GAP) < 0.05);
    assert.equal(s.time, 0);
    // The lights also arrive one at a time under a coarse dt.
    const c = gp.create(4, { circuit: "dustline" });
    const coarse = [];
    while (c.phase === "grid") (gp.update(c, 1, NONE), coarse.push(...gp.drain(c).map((e) => e.type)));
    assert.deepEqual(coarse, ["race.light", "race.light", "race.light", "race.go"]);
  });

  test("throttle is manual: no gas, no go; full gas approaches but never passes top speed", () => {
    const s = alone(started());
    for (let i = 0; i < 120; i++) gp.update(s, DT, NONE);
    assert.equal(s.speed, 0);
    let prev = 0;
    for (let i = 0; i < 60 * 6; i++) {
      gp.update(at(s, 300, s.speed), DT, input(["up"])); // held on the opening straight
      assert.ok(s.speed >= prev && s.speed <= GP.TOP_SPEED);
      prev = s.speed;
    }
    assert.ok(s.speed > GP.TOP_SPEED * 0.93, `only reached ${s.speed}`);
  });

  test("the brake is much stronger than lifting off", () => {
    const lose = (held) => {
      const s = at(alone(started()), 200, 300);
      for (let i = 0; i < 20; i++) gp.update(s, DT, input(held));
      return 300 - s.speed;
    };
    const coast = lose([]);
    const brake = lose(["down"]);
    assert.ok(coast > 0);
    assert.ok(brake > coast * 6, `brake ${brake} vs coast ${coast}`);
    const s = at(alone(started()), 200, 300);
    for (let i = 0; i < 120; i++) gp.update(s, DT, input(["down", "up"])); // brake wins over gas
    assert.equal(s.speed, 0);
  });

  test("steering has inertia and less authority at speed", () => {
    const moved = (speed, steps) => {
      const s = at(alone(started()), 300, speed); // the opening straight
      for (let i = 0; i < steps; i++) gp.update(s, DT, input(["right", "up"]));
      return s.x;
    };
    const first = moved(200, 1);
    assert.ok(first > 0);
    assert.ok(moved(200, 12) - moved(200, 11) > first * 3); // the wheel takes a moment to wind on
    assert.ok(moved(320, 30) < moved(150, 30) * 0.9);
    // A parked car does not slide sideways.
    const parked = at(alone(started()), 300, 0);
    for (let i = 0; i < 30; i++) gp.update(parked, DT, input(["right"]));
    assert.equal(parked.x, 0);
  });

  test("a held pointer steers towards the finger and brings automatic throttle", () => {
    const s = alone(started());
    for (let i = 0; i < 90; i++) gp.update(s, DT, input([], [], { active: true, x: 240 + 40, y: 100 }));
    assert.ok(s.speed > 80);
    assert.ok(Math.abs(s.x - 40) < 6, `x ${s.x}`);
    for (let i = 0; i < 90; i++) gp.update(s, DT, input([], [], { active: true, x: 240 - 30, y: 100 }));
    assert.ok(Math.abs(s.x + 30) < 6, `x ${s.x}`);
  });

  test("corners push the car outwards with curvature and the square of speed", () => {
    const T = GP.track("dustline");
    const c = T.corners[0];
    const drift = (speed) => {
      const s = at(alone(started()), c.apex, speed);
      gp.update(s, DT, NONE);
      return s.x;
    };
    assert.ok(GP.curveAt(T, c.apex) * c.dir > 0);
    assert.ok(drift(150) * c.dir < 0); // slides to the outside
    const ratio = drift(300) / drift(150);
    assert.ok(ratio > 3.5 && ratio < 4.5, `ratio ${ratio}`);
    // On the straight there is nothing to fight.
    const s = at(alone(started()), 300, 300);
    gp.update(s, DT, NONE);
    assert.equal(s.x, 0);
  });

  test("gears climb with speed and drop under braking, one shift event each", () => {
    const s = alone(started());
    const ups = [];
    let last = s.gear;
    assert.equal(s.gear, 1);
    for (let i = 0; i < 60 * 7; i++) {
      gp.update(at(s, 300, s.speed), DT, input(["up"])); // held on the opening straight
      assert.ok(s.gear >= last && s.gear - last <= 1);
      assert.ok(s.rpm >= 0 && s.rpm <= 1);
      if (s.gear !== last) (ups.push(s.gear), (last = s.gear));
    }
    assert.deepEqual(ups, [2, 3, 4, 5, 6]);
    assert.equal(count(gp.drain(s), "race.shift"), 5);
    const downs = [];
    for (let i = 0; i < 60 * 2; i++) {
      gp.update(s, DT, input(["down"]));
      assert.ok(s.gear <= last && last - s.gear <= 1);
      if (s.gear !== last) (downs.push(s.gear), (last = s.gear));
    }
    assert.deepEqual(downs, [5, 4, 3, 2, 1]);
    assert.equal(count(gp.drain(s), "race.shift"), 5);
  });

  test("gear hysteresis: hovering on a shift point does not flap", () => {
    const s = at(alone(started()), 300, 0);
    const edge = GP.SHIFT_UP[2] * GP.TOP_SPEED;
    s.gear = 3;
    let changes = 0;
    let last = s.gear;
    for (let i = 0; i < 600; i++) {
      // Feather around the 3->4 shift point: +-3% of top speed, inside the hysteresis band.
      s.speed = edge + (i % 20 < 10 ? 1 : -1) * 0.03 * GP.TOP_SPEED;
      s.dist = 300;
      gp.update(s, DT, input(i % 20 < 10 ? ["up"] : []));
      if (s.gear !== last) (changes++, (last = s.gear));
    }
    assert.equal(changes, 1); // up once, then it holds fourth
    assert.equal(s.gear, 4);
    assert.ok(GP.SHIFT_HYST > 0.03);
    // RPM rises within a gear and falls back on the upshift.
    const r = alone(started());
    let prev = 0;
    let drops = 0;
    for (let i = 0; i < 60 * 7; i++) {
      gp.update(at(r, 300, r.speed), DT, input(["up"]));
      if (r.rpm < prev - 0.15) drops++;
      prev = r.rpm;
    }
    assert.equal(drops, 5);
  });

  test("off the road: little grip, capped speed, rate-limited gravel events, no damage", () => {
    const s = at(alone(started()), 300, 300, GP.ROAD_HALF + 20);
    assert.ok(GP.offRoad(s));
    const events = [];
    for (let i = 0; i < 120; i++) {
      gp.update(s, DT, input(["up"]));
      events.push(...gp.drain(s));
      s.x = GP.ROAD_HALF + 20;
    }
    assert.ok(s.speed <= GP.OFF_MAX + 1e-9, `still doing ${s.speed}`);
    assert.ok(s.grip < 0.6);
    const gravel = count(events, "race.gravel");
    assert.ok(gravel >= 6 && gravel <= Math.ceil(2 / GP.GRAVEL_CD) + 1, `${gravel} gravel events in 2s`);
    assert.equal(count(events, "race.skid"), 0);
    assert.equal(s.damage, 0);
    // Back on the tarmac the car picks up again and the rumble stops.
    s.x = 0;
    for (let i = 0; i < 120; i++) gp.update(s, DT, input(["up"]));
    assert.ok(s.speed > GP.OFF_MAX + 40);
    assert.equal(count(gp.drain(s), "race.gravel"), 0);
    // The barrier holds the car without hurting it.
    for (let i = 0; i < 240; i++) gp.update(s, DT, input(["up", "right"]));
    assert.ok(s.x <= GP.X_MAX);
    assert.equal(s.damage, 0);
    assert.equal(gp.status(s), "playing");
  });

  test("overcooking a corner scrubs the tyres: skid events, rate-limited", () => {
    const T = GP.track("signal-ridge");
    const hairpin = T.corners.find((c) => c.level === 3);
    assert.ok(hairpin);
    const s = at(alone(started(1, { circuit: "signal-ridge" })), hairpin.apex - 60, 300);
    const events = [];
    for (let i = 0; i < 30; i++) {
      gp.update(s, DT, input(["up", hairpin.dir > 0 ? "right" : "left"]));
      events.push(...gp.drain(s));
    }
    const skids = events.filter((e) => e.type === "race.skid");
    assert.ok(skids.length >= 1 && skids.length <= Math.ceil(0.5 / GP.SKID_CD) + 1, `${skids.length} skids`);
    for (const e of skids) assert.ok(e.strength > 0.5 && e.strength <= 1);
    assert.ok(s.slip > 0.5);
    assert.ok(s.x * hairpin.dir < 0); // and it ran wide
  });

  test("running into a car costs one damage per touch, speed, and a shove", () => {
    const s = at(alone(started()), 300, 260, 0);
    park(s, 0, GP.HIT_L + 6, 4, 120);
    const events = [];
    let frames = 0;
    let after = null;
    for (let i = 0; i < 40; i++) {
      gp.update(s, DT, input(["up"]));
      events.push(...gp.drain(s));
      if (s.invuln > 0) frames++;
      if (s.invuln > 0 && after === null) after = s.speed;
    }
    assert.equal(s.damage, 1);
    assert.equal(count(events, "race.hit"), 1);
    assert.ok(frames > 20); // many frames in contact or grace, still one hit
    assert.ok(after < 260 * 0.8 && after > 100, `kept ${after}`); // a real cost, but recoverable
    assert.ok(s.x < -4); // shoved away from the car it hit
    assert.equal(gp.status(s), "playing");
    assert.match(gp.label(s), /Damage 1 of 3\./);
  });

  test("a new touch after the grace period counts again; the third retires the car", () => {
    const s = at(alone(started()), 300, 0, 0);
    const events = [];
    for (let hit = 1; hit <= 3; hit++) {
      s.invuln = 0;
      at(s, 300, 260, 0);
      park(s, 0, GP.HIT_L + 4, 0, 100);
      for (let i = 0; i < 12 && gp.status(s) === "playing"; i++) (gp.update(s, DT, input(["up"])), events.push(...gp.drain(s)));
      assert.equal(s.damage, hit);
      if (hit < 3) {
        // Still inside the grace period: touching again is free.
        at(s, 300, 260, 0);
        park(s, 0, 10, 0, 100);
        for (let i = 0; i < 10; i++) (gp.update(s, DT, NONE), events.push(...gp.drain(s)));
        assert.equal(s.damage, hit);
        assert.ok(s.invuln > 0 && s.invuln <= GP.INVULN);
      }
    }
    assert.equal(count(events, "race.hit"), 3);
    assert.equal(gp.status(s), "lost");
    assert.equal(s.phase, "finished");
    assert.equal(gp.records(s), null);
    assert.equal(gp.engine(s), null);
    assert.match(gp.label(s), /^Retired on lap 1 in position \d\. Damage 3 of 3\. Score \d+\.$/);
    const frozen = JSON.stringify(s);
    gp.update(s, DT, input(["up"]));
    assert.equal(JSON.stringify(s), frozen);
  });

  test("rubbing wheels at matched speed is a shove, not damage", () => {
    const s = at(alone(started()), 300, 200, 0);
    park(s, 0, 4, GP.HIT_W - 2, 200);
    const events = [];
    for (let i = 0; i < 20; i++) (gp.update(s, DT, input(["up"])), events.push(...gp.drain(s)));
    assert.equal(s.damage, 0);
    assert.equal(count(events, "race.hit"), 1);
    assert.ok(events.find((e) => e.type === "race.hit").strength < 0.5);
    assert.ok(s.x < 0);
  });

  test("a tow behind another car gives a small edge, not a rocket", () => {
    const run = (towed) => {
      const s = at(alone(started()), 300, 250, 0);
      if (towed) park(s, 0, 100, 0, 320);
      for (let i = 0; i < 30; i++) gp.update(s, DT, input(["up"]));
      return s;
    };
    const free = run(false);
    const tow = run(true);
    assert.equal(free.draft, false);
    assert.equal(tow.draft, true);
    assert.ok(tow.speed > free.speed && tow.speed < free.speed * 1.03);
  });

  for (const id of IDS) {
    test(`${id}: a tidy driver finishes three laps and wins or makes the podium`, () => {
      let wins = 0;
      for (let seed = 1; seed <= 4; seed++) {
        const s = gp.create(seed, { circuit: id });
        const events = drive(s);
        assert.equal(gp.status(s), "won", `seed ${seed}: ${gp.label(s)}`);
        assert.equal(s.phase, "finished");
        assert.ok(s.pos <= 3, `seed ${seed} finished P${s.pos}`);
        if (s.pos === 1) wins++;
        // Lap events: one per real crossing, the last one is the finish.
        assert.equal(count(events, "race.lap"), 2);
        assert.equal(count(events, "race.finish"), 1);
        assert.equal(events[events.length - 1].type, "race.finish");
        assert.equal(count(events, "race.light"), 3);
        assert.equal(count(events, "race.go"), 1);
        assert.equal(s.lapTimes.length, 3);
        assert.equal(s.lap, 3);
        for (const t of s.lapTimes) assert.ok(t > 20 && t < 60, `lap ${t}`);
        assert.equal(s.bestLap, Math.min(...s.lapTimes));
        assert.ok(Math.abs(s.lapTimes.reduce((a, b) => a + b, 0) - s.time) < 1e-6);
        assert.ok(s.time > 80 && s.time < 150, `race took ${s.time}`);
        assert.ok(s.tyre >= GP.TYRE_MIN && s.tyre < 1);
        assert.deepEqual(gp.records(s), { circuit: id, mode: "race", bestLap: s.bestLap, total: s.time });
        assert.match(gp.label(s), /^Chequered flag at [A-Za-z ]+\. Finished \d of 8\. Best lap \d:\d\d\.\d\d\. Total \d:\d\d\.\d\d\. Score \d+\.$/);
      }
      assert.ok(wins >= 1, `no win in four races at ${id}`);
    });
  }

  test("a careful driver still makes the top half; a parked car is last and scores nothing", () => {
    for (const id of IDS) {
      const s = gp.create(2, { circuit: id });
      drive(s, (st) => driver(st, 0.92));
      assert.equal(gp.status(s), "won");
      assert.ok(s.pos <= 5, `${id}: P${s.pos}`);
    }
    const idle = gp.create(2, { circuit: "dustline" });
    for (let i = 0; i < 60 * 30; i++) gp.update(idle, DT, NONE);
    assert.equal(idle.pos, 8);
    assert.equal(idle.score, 0);
    assert.equal(gp.status(idle), "playing");
  });

  test("lap crossings: one event, one lap time and one bonus each, never from the grid", () => {
    const L = GP.CIRCUITS[0].length;
    const s = alone(started());
    assert.ok(s.dist < 0);
    for (let i = 0; i < 200; i++) gp.update(s, DT, input(["up"])); // crosses the line to start lap 1
    assert.ok(s.dist > 0);
    assert.equal(s.lap, 1);
    assert.equal(count(gp.drain(s), "race.lap"), 0);
    assert.equal(s.score, 0);
    const cross = () => {
      const events = [];
      at(s, s.lapsDone * L + L - 30, 200);
      for (let i = 0; i < 60; i++) (gp.update(s, DT, input(["up"])), events.push(...gp.drain(s)));
      return events;
    };
    const first = cross();
    assert.equal(count(first, "race.lap"), 1);
    assert.equal(s.lap, 2);
    assert.equal(s.lapTimes.length, 1);
    assert.equal(s.lastLap, s.lapTimes[0]);
    assert.equal(s.score, GP.LAP_POINTS);
    assert.ok(s.lapTime < 1.1); // the lap clock restarted at the line
    for (let i = 0; i < 120; i++) gp.update(s, DT, NONE); // sitting just past the line is not another lap
    assert.equal(count(gp.drain(s), "race.lap"), 0);
    assert.equal(count(cross(), "race.lap"), 1);
    assert.equal(s.lap, 3);
    const last = cross();
    assert.equal(count(last, "race.lap"), 0);
    assert.equal(count(last, "race.finish"), 1);
    assert.equal(gp.status(s), "won");
    assert.equal(s.lapTimes.length, 3);
  });

  test("position is ranked by lap plus progress; a pass pays once", () => {
    const s = at(alone(started()), 300, 0);
    assert.equal(s.pos, 8);
    for (let i = 0; i < 3; i++) s.rivals[i].dist = s.dist - 200 - i * 60; // three cars now behind
    for (const r of s.rivals.slice(0, 3)) Object.assign(r, { speed: 0, pace: 0.01 });
    gp.update(s, DT, NONE);
    assert.equal(s.pos, 5);
    assert.equal(s.score, 3 * GP.PASS_POINTS);
    assert.equal(GP.place(s), 5);
    // A whole lap ahead outranks any position on the road.
    s.rivals[0].dist = s.dist + GP.CIRCUITS[0].length - 50;
    gp.update(s, DT, NONE);
    assert.equal(s.pos, 6);
    assert.equal(s.score, 3 * GP.PASS_POINTS); // losing a place keeps the points
    s.rivals[0].dist = s.dist - 300;
    gp.update(s, DT, NONE);
    assert.equal(s.pos, 5);
    assert.equal(s.score, 3 * GP.PASS_POINTS); // and retaking it does not pay twice
    assert.match(gp.label(s), /^Position 5 of 8\. Lap 1 of 3\. Gear \d\. Damage 0 of 3\. Score 150\.$/);
  });

  test("rivals: no overlaps, never off the road, never teleporting, for whole races", () => {
    for (const [id, pilot] of [["dustline", driver], ["raincross", () => NONE], ["signal-ridge", driver]]) {
      const s = gp.create(5, { circuit: id });
      let prev = s.rivals.map((r) => ({ dist: r.dist, x: r.x }));
      let steps = 0;
      const check = (st) => {
        steps++;
        st.rivals.forEach((r, i) => {
          const dd = r.dist - prev[i].dist;
          assert.ok(dd >= 0 && dd <= GP.TOP_SPEED * DT + 1e-9, `${id} rival ${i} jumped ${dd}`);
          assert.ok(Math.abs(r.x - prev[i].x) <= GP.RIVAL_LAT * DT + 1e-9, `${id} rival ${i} side-stepped`);
          assert.ok(Math.abs(r.x) <= GP.LANE_MAX + 1e-9, `${id} rival ${i} left the road at ${r.x}`);
          assert.ok(r.speed >= 0 && r.speed < GP.TOP_SPEED);
          for (let j = i + 1; j < st.rivals.length; j++) assert.ok(!overlap(r, st.rivals[j]), `${id} rivals ${i} and ${j} overlap at step ${steps}`);
          prev[i] = { dist: r.dist, x: r.x };
        });
      };
      if (pilot === driver) drive(s, pilot, check);
      else for (let i = 0; i < 60 * 130; i++) (gp.update(s, DT, NONE), check(s));
      assert.ok(steps > 60 * 90);
    }
  });

  test("rivals slow for corners, and go round a car stopped on the road", () => {
    const T = GP.track("signal-ridge");
    const hairpin = T.corners.find((c) => c.level === 3);
    const s = gp.create(6, { circuit: "signal-ridge" });
    let straight = 0;
    let corner = Infinity;
    for (let i = 0; i < 60 * 40; i++) {
      gp.update(s, DT, NONE);
      const r = s.rivals[0];
      if (r.dist > 1500 && r.dist < 2200) straight = Math.max(straight, r.speed);
      if (Math.abs(r.dist - hairpin.apex) < 60) corner = Math.min(corner, r.speed);
    }
    assert.ok(straight > 290, `straight ${straight}`);
    assert.ok(corner < 190, `hairpin ${corner}`);

    const p = gp.create(2, { circuit: "dustline" });
    while (p.phase === "grid") gp.update(p, DT, NONE);
    for (let i = 0; i < 120; i++) gp.update(p, DT, NONE);
    at(p, 600, 0, 0); // dropped in the middle of the road ahead of the field
    assert.equal(GP.place(p), 1);
    for (let i = 0; i < 60 * 20; i++) {
      gp.update(p, DT, NONE);
      for (const r of p.rivals) assert.ok(!overlap(r, p));
    }
    assert.equal(p.pos, 8);
    assert.equal(p.damage, 0);
    assert.equal(count(gp.drain(p), "race.hit"), 0);
  });

  test("assist: a lap, and the race, with steering only", () => {
    const steerOnly = (s) => input(s.x > 4 ? ["left"] : s.x < -4 ? ["right"] : []);
    for (const id of IDS) {
      const s = alone(gp.create(4, { circuit: id, assist: true }));
      assert.equal(s.assist, true);
      let off = 0;
      const events = drive(s, steerOnly, (st) => (off += GP.offRoad(st) ? 1 : 0));
      assert.equal(gp.status(s), "won", id);
      assert.equal(s.lapTimes.length, 3);
      assert.equal(count(events, "race.lap"), 2);
      assert.equal(off, 0, `${id}: ${off} frames off the road`);
      assert.equal(s.damage, 0);
    }
    // Without assist the same inputs go nowhere.
    const m = alone(started(4));
    for (let i = 0; i < 300; i++) gp.update(m, DT, steerOnly(m));
    assert.equal(m.speed, 0);
    // Assist still obeys the brake.
    const b = alone(started(4, { assist: true }));
    for (let i = 0; i < 300; i++) gp.update(b, DT, input(["down"]));
    assert.equal(b.speed, 0);
  });

  test("time trial: no rivals, three timed laps, its own records", () => {
    const s = gp.create(3, { circuit: "signal-ridge", mode: "trial" });
    assert.equal(s.rivals.length, 0);
    assert.equal(s.pos, 1);
    const events = drive(s);
    assert.equal(gp.status(s), "won");
    assert.equal(s.rivals.length, 0);
    assert.equal(count(events, "race.lap"), 2);
    assert.equal(count(events, "race.finish"), 1);
    assert.equal(count(events, "race.hit"), 0);
    assert.equal(s.lapTimes.length, 3);
    assert.deepEqual(gp.records(s), { circuit: "signal-ridge", mode: "trial", bestLap: s.bestLap, total: s.time });
    assert.match(gp.label(s), /^Time trial complete at Signal Ridge\. Best lap \d:\d\d\.\d\d\. Total \d:\d\d\.\d\d\. Score \d+\.$/);
    const mid = started(3, { mode: "trial" });
    assert.match(gp.label(mid), /^Position 1 of 1\. Lap 1 of 3\. Gear 1\. Damage 0 of 3\. Score 0\.$/);
  });

  test("the flag pays place, clean-car and time bonuses on top of laps and passes", () => {
    const L = GP.CIRCUITS[0].length;
    const s = at(alone(started()), 3 * L - 20, 250);
    for (const r of s.rivals.slice(0, 4)) r.dist = 100; // four cars beaten
    s.lapsDone = 2;
    s.damage = 1;
    s.time = 100;
    s.best = 4;
    for (let i = 0; i < 30 && gp.status(s) === "playing"; i++) gp.update(s, DT, input(["up"]));
    assert.equal(gp.status(s), "won");
    assert.equal(s.pos, 4);
    const par = GP.CIRCUITS[0].par;
    const expected = GP.LAP_POINTS + GP.PLACE_POINTS * 4 + GP.CLEAN_POINTS * 2 + Math.round((par - s.time) * 10);
    assert.equal(s.score, expected);
    assert.equal(gp.score(s), expected);
    // A slow finish earns no negative time bonus.
    const t = at(alone(started()), 3 * L - 20, 250);
    t.lapsDone = 2;
    t.time = 999;
    for (let i = 0; i < 30 && gp.status(t) === "playing"; i++) gp.update(t, DT, input(["up"]));
    assert.equal(t.score, GP.LAP_POINTS + GP.CLEAN_POINTS * 3);
  });

  test("score is a non-negative integer that never decreases", () => {
    const r = mulberry32(17);
    let s = gp.create(17);
    let last = 0;
    for (let i = 0; i < 12000; i++) {
      gp.update(s, DT, i % 3 ? driver(s) : randomInput(r));
      assert.ok(Number.isInteger(s.score) && s.score >= last);
      last = s.score;
      if (gp.status(s) !== "playing") (s = gp.create(i)), (last = 0);
    }
  });

  test("state survives a JSON round trip mid-race and carries on identically", () => {
    for (const id of IDS) {
      const a = gp.create(9, { circuit: id });
      for (let i = 0; i < 900; i++) gp.update(a, DT, driver(a));
      assert.equal(a.phase, "race");
      const b = JSON.parse(JSON.stringify(a));
      assert.deepEqual(b, a);
      for (let i = 0; i < 900; i++) {
        gp.update(a, DT, driver(a));
        gp.update(b, DT, driver(b));
      }
      assert.equal(JSON.stringify(b), JSON.stringify(a));
      assertFinite(a);
    }
    const menu = gp.create(9);
    assert.deepEqual(JSON.parse(JSON.stringify(menu)), menu);
  });

  test("identical traces for a fixed seed; different seeds give different fields", () => {
    const run = (seed) => {
      const s = gp.create(seed, { circuit: "raincross" });
      const trace = [];
      for (let i = 0; i < 1500; i++) {
        gp.update(s, DT, driver(s));
        if (i % 50 === 0) trace.push(JSON.stringify(s));
      }
      return trace;
    };
    assert.deepEqual(run(21), run(21));
    assert.notDeepEqual(run(21), run(22));
  });

  test("tolerates missing input and odd dt", () => {
    const s = gp.create(1);
    assert.doesNotThrow(() => {
      gp.update(s, DT);
      gp.update(s, DT, {});
      gp.update(s, DT, { held: new Set(["up"]), pressed: new Set(["up"]) });
      gp.update(s, NaN, { pointer: { active: true, x: NaN, y: 3 } });
      for (const dt of [0, -1, Infinity, 1e9, 0.5]) gp.update(s, dt, { held: new Set(["up", "left"]) });
    });
    assertFinite(s);
    assert.equal(s.phase, "grid");
  });

  test("engine() feeds the sound layer only while the car is live", () => {
    const s = gp.create(1);
    assert.equal(gp.engine(s), null); // menu
    gp.update(s, DT, input([], ["up"]));
    for (let i = 0; i < 20; i++) gp.update(s, DT, input(["up"]));
    const rev = gp.engine(s); // revving on the grid
    assert.ok(rev && rev.throttle > 0.9 && rev.rpm > 0.5 && rev.slip === 0);
    const idle = gp.engine(gp.create(1, { circuit: "dustline" }));
    assert.ok(idle.rpm === 0 && idle.throttle === 0);
    drive(s, driver, (st) => {
      const e = gp.engine(st);
      if (gp.status(st) !== "playing") return assert.equal(e, null);
      assert.deepEqual(Object.keys(e), ["rpm", "throttle", "slip"]);
      for (const v of Object.values(e)) assert.ok(v >= 0 && v <= 1);
    });
    assert.equal(gp.records(gp.create(1)), null);
    assert.equal(gp.records(started()), null);
  });

  test("labels: a clear sentence for the menu, the grid and the race", () => {
    const s = gp.create(1);
    assert.match(gp.label(s), /^Choose a circuit: Dustline, 1 of 3\. .*Mode: race\. Left or Right changes circuit, Down changes mode, Up starts\.$/);
    gp.update(s, DT, input([], ["up"]));
    assert.equal(gp.label(s), "On the grid at Dustline, position 8 of 8. Lights 0 of 3.");
    while (s.phase === "grid") gp.update(s, DT, NONE);
    assert.equal(gp.label(s), "Position 8 of 8. Lap 1 of 3. Gear 1. Damage 0 of 3. Score 0.");
    // The race label only moves with position, lap, gear, damage or score.
    let last = gp.label(s);
    let key = "";
    for (let i = 0; i < 3000 && gp.status(s) === "playing"; i++) {
      gp.update(s, DT, driver(s));
      const k = [s.pos, s.lap, s.gear, s.damage, s.score, s.status].join();
      const l = gp.label(s);
      if (k === key) assert.equal(l, last);
      key = k;
      last = l;
    }
  });

  test("render draws the menu, grid, race and both results panels", () => {
    const frames = [];
    const menu = gp.create(1);
    frames.push(menu, gp.create(1, { circuit: "raincross", mode: "trial", select: true }));
    for (const id of IDS) {
      const s = gp.create(3, { circuit: id });
      frames.push(JSON.parse(JSON.stringify(s)));
      for (let i = 0; i < 100; i++) gp.update(s, DT, NONE);
      frames.push(JSON.parse(JSON.stringify(s))); // lights on
      for (let i = 0; i < 4000 && gp.status(s) === "playing"; i++) {
        gp.update(s, DT, driver(s));
        if (i % 131 === 0) frames.push(JSON.parse(JSON.stringify(s)));
      }
    }
    const won = gp.create(3, { circuit: "dustline", mode: "trial" });
    drive(won);
    const lost = started();
    Object.assign(lost, { status: "lost", phase: "finished", damage: 3 });
    const early = gp.create(2);
    early.status = "lost"; // a host forcing the end from the menu must still draw
    frames.push(won, lost, early);
    assert.ok(frames.length > 60);
    for (const s of frames) {
      const ctx = fakeCtx();
      assert.doesNotThrow(() => gp.render(ctx, s), `${s.phase}/${s.status}`);
      assert.ok(ctx.__calls.fillRect > 20);
      const again = JSON.stringify(s);
      gp.render(fakeCtx(), s);
      assert.equal(JSON.stringify(s), again); // render never touches the state
    }
  });
});
