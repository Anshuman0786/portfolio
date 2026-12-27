import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { GAMES } from "../../src/arcade/games/index.js";
import { mulberry32 } from "../../src/arcade/rng.js";
import snake, { N, STEP } from "../../src/arcade/games/snake.js";
import twin, * as TS from "../../src/arcade/games/twin-signal.js";
import reel, * as RB from "../../src/arcade/games/reel-breaker.js";
import patrol, * as NP from "../../src/arcade/games/night-patrol.js";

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
  "night-patrol": (s) => {
    assert.ok(s.pulses.length <= NP.MAX_PULSES);
    assert.ok(s.shapes.length <= NP.MAX_SHAPES);
    assert.ok(s.sparks.length <= NP.MAX_SPARKS);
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

// --- Night Patrol -------------------------------------------------------
describe("night patrol", () => {
  const quiet = (s) => {
    s.spawnLeft = 99; // keep the wave from ending
    s.spawnT = 1e9;
    s.shapes = [];
  };

  test("fire cooldown limits pulses", () => {
    const s = patrol.create(1);
    quiet(s);
    let fired = 0;
    let prev = 0;
    for (let i = 0; i < 60; i++) {
      patrol.update(s, DT, input(["fire"], ["fire"]));
      if (s.pulses.length > prev) fired++;
      prev = s.pulses.length;
      assert.ok(s.pulses.length <= NP.MAX_PULSES);
    }
    assert.ok(fired <= 4 && fired >= 3, `fired ${fired}`);
  });

  test("a pulse hitting a shape scores", () => {
    const s = patrol.create(1);
    quiet(s);
    const x = s.x + NP.RELAY_W / 2 - NP.SIZE / 2;
    s.shapes = [{ x, bx: x, y: 150, kind: "ring", phase: -s.t * 1.3 }];
    s.shields = [];
    patrol.update(s, DT, input([], ["fire"]));
    for (let i = 0; i < 40; i++) patrol.update(s, DT, NONE);
    assert.equal(s.shapes.length, 0);
    assert.equal(s.score, 10);
  });

  test("static reaching the relay costs a life; lost at zero", () => {
    const s = patrol.create(1);
    quiet(s);
    s.shields = [];
    s.shapes = [{ x: 20, bx: 20, y: NP.GROUND - NP.SIZE - 0.1, kind: "zig", phase: 0 }];
    patrol.update(s, DT, NONE);
    assert.equal(s.lives, 2);
    assert.equal(s.shapes.length, 0);
    s.lives = 1;
    s.invuln = 0;
    s.shapes = [{ x: 20, bx: 20, y: NP.GROUND - NP.SIZE - 0.1, kind: "zig", phase: 0 }];
    patrol.update(s, DT, NONE);
    assert.equal(s.lives, 0);
    assert.equal(patrol.status(s), "lost");
  });

  test("static hitting a shield erodes chunks", () => {
    const s = patrol.create(1);
    quiet(s);
    const sh = s.shields[0];
    const before = sh.chunks.reduce((a, b) => a + b, 0);
    s.shapes = [{ x: sh.x + 16, bx: sh.x + 16, y: patrol.H - 80 - NP.SIZE + 1, kind: "diamond", phase: -s.t * 1.3 }];
    patrol.update(s, DT, NONE);
    assert.ok(sh.chunks.reduce((a, b) => a + b, 0) < before);
    assert.equal(s.lives, 3);
  });

  test("clearing a wave advances with a bonus", () => {
    const s = patrol.create(1);
    s.spawnLeft = 0;
    s.shapes = [];
    patrol.update(s, DT, NONE);
    assert.equal(s.wave, 2);
    assert.equal(s.score, 50);
  });

  test("spawns keep their distance from each other and the relay", () => {
    const s = patrol.create(4);
    for (let i = 0; i < 60 * 30 && s.status === "playing"; i++) {
      const before = s.shapes.length;
      patrol.update(s, DT, NONE);
      if (s.shapes.length > before) {
        const n = s.shapes[s.shapes.length - 1];
        for (const o of s.shapes.slice(0, -1)) assert.ok(Math.hypot(o.x - n.x, o.y - n.y) >= 20);
        assert.ok(Math.hypot(n.x - s.x, n.y - NP.RELAY_Y) >= 120);
      }
    }
  });

  test("identical score traces for a fixed seed", () => {
    const run = () => {
      const r = mulberry32(8);
      const s = patrol.create(77);
      const trace = [];
      for (let i = 0; i < 3000; i++) {
        patrol.update(s, DT, randomInput(r));
        trace.push(patrol.score(s), s.lives);
      }
      return trace;
    };
    const a = run();
    assert.deepEqual(a, run());
  });
});
