import { useCallback, useEffect, useRef, useState } from "react";
import { addLoop } from "../../motion/frame.js";
import { sfx } from "../../audio/audioEngine.js";

// A tiny original Snake for the booth's arcade cabinet. Paused until Start; arrow keys / WASD
// only act while the board has focus; on-screen buttons for touch. Score stays in memory.
const N = 18;
const CELL = 20;
const SIZE = N * CELL;
const STEP = 0.14; // seconds per move
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEYMAP = { arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right" };

export default function SnakeGame({ open, onClose, repo }) {
  const dialog = useRef(null);
  const board = useRef(null);
  const game = useRef(null);
  const stopLoop = useRef(null);
  const [status, setStatus] = useState("ready"); // ready | playing | paused | over | won
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);

  const draw = useCallback(() => {
    const c = board.current?.getContext("2d");
    const g = game.current;
    if (!c) return;
    c.fillStyle = "#11160f";
    c.fillRect(0, 0, SIZE, SIZE);
    c.strokeStyle = "rgba(157, 181, 138, 0.07)";
    c.lineWidth = 1;
    c.beginPath();
    for (let i = 1; i < N; i++) {
      c.moveTo(i * CELL + 0.5, 0);
      c.lineTo(i * CELL + 0.5, SIZE);
      c.moveTo(0, i * CELL + 0.5);
      c.lineTo(SIZE, i * CELL + 0.5);
    }
    c.stroke();
    if (!g) return;
    if (g.food) {
      c.fillStyle = "#c78e48";
      c.beginPath();
      c.arc(g.food.x * CELL + CELL / 2, g.food.y * CELL + CELL / 2, CELL / 2 - 4, 0, Math.PI * 2);
      c.fill();
    }
    g.body.forEach((p, i) => {
      c.fillStyle = i === 0 ? "#e8ddc5" : "#9db58a";
      c.fillRect(p.x * CELL + 2, p.y * CELL + 2, CELL - 4, CELL - 4);
    });
  }, []);

  const placeFood = (g) => {
    const free = [];
    for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) if (!g.body.some((p) => p.x === x && p.y === y)) free.push({ x, y });
    g.food = free.length ? free[Math.floor(Math.random() * free.length)] : null;
  };

  const halt = useCallback(() => {
    stopLoop.current?.();
    stopLoop.current = null;
  }, []);

  const step = useCallback(() => {
    const g = game.current;
    g.dir = g.next;
    const head = { x: g.body[0].x + g.dir[0], y: g.body[0].y + g.dir[1] };
    const eats = g.food && head.x === g.food.x && head.y === g.food.y;
    const hitsSelf = g.body.slice(0, eats ? g.body.length : -1).some((p) => p.x === head.x && p.y === head.y);
    if (head.x < 0 || head.y < 0 || head.x >= N || head.y >= N || hitsSelf) {
      halt();
      setStatus("over");
      sfx("thud");
      return;
    }
    g.body.unshift(head);
    if (eats) {
      g.score += 1;
      setScore(g.score);
      setBest((b) => Math.max(b, g.score));
      sfx("blip");
      placeFood(g);
      if (!g.food) {
        halt();
        setStatus("won");
      }
    } else g.body.pop();
    draw();
  }, [draw, halt]);

  const run = useCallback(() => {
    halt();
    let acc = 0;
    stopLoop.current = addLoop((_, dt) => {
      acc += dt;
      while (acc >= STEP && stopLoop.current) {
        acc -= STEP;
        step();
      }
    });
    setStatus("playing");
    board.current?.focus({ preventScroll: true });
  }, [halt, step]);

  const start = () => {
    const g = { body: [{ x: 8, y: 9 }, { x: 7, y: 9 }, { x: 6, y: 9 }], dir: DIRS.right, next: DIRS.right, score: 0, food: null };
    placeFood(g);
    game.current = g;
    setScore(0);
    draw();
    run();
  };

  const pause = () => {
    if (status === "playing") {
      halt();
      setStatus("paused");
    } else if (status === "paused") run();
  };

  const turn = (name) => {
    const g = game.current;
    const v = DIRS[name];
    if (!g || !v || status !== "playing") return;
    if (v[0] === -g.dir[0] && v[1] === -g.dir[1]) return;
    g.next = v;
  };

  // open / close the cabinet
  useEffect(() => {
    const d = dialog.current;
    if (open && !d.open) {
      d.showModal();
      draw();
    }
    if (!open && d.open) d.close();
  }, [open, draw]);

  // pause when the tab is hidden; stop on unmount
  useEffect(() => {
    const onHide = () => {
      if (document.hidden && stopLoop.current) {
        halt();
        setStatus("paused");
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      halt();
    };
  }, [halt]);

  const message = {
    ready: "Paused. Press Start, then steer with the arrow keys or WASD while the board is focused.",
    playing: `Playing. Score ${score}.`,
    paused: `Paused. Score ${score}.`,
    over: `Game over. Score ${score}. Press Start to play again.`,
    won: `You filled the board. Score ${score}.`,
  }[status];

  return (
    <dialog
      ref={dialog}
      className="arcade-dialog"
      aria-labelledby="arcade-title"
      onClose={() => {
        halt();
        if (status === "playing") setStatus("paused");
        onClose();
      }}
    >
      <div className="cabinet">
        <header className="cabinet-head">
          <h2 id="arcade-title">Snake</h2>
          <p className="meta">
            Score {score} · Best {best}
          </p>
        </header>
        <p className="cabinet-status" role="status">
          {message}
        </p>
        <div className="cabinet-screen" data-keys>
          <canvas
            ref={board}
            width={SIZE}
            height={SIZE}
            tabIndex={0}
            aria-label="Snake board. While playing, use arrow keys or W A S D to steer."
            onKeyDown={(e) => {
              const name = KEYMAP[e.key.toLowerCase()];
              if (name && status === "playing") {
                e.preventDefault();
                turn(name);
              } else if (e.key === " " && (status === "playing" || status === "paused")) {
                e.preventDefault();
                pause();
              }
            }}
          />
        </div>
        <div className="cabinet-controls">
          <button type="button" className="btn btn-solid" onClick={start}>
            {status === "ready" ? "Start" : "Restart"}
          </button>
          <button type="button" className="btn" onClick={pause} disabled={status !== "playing" && status !== "paused"}>
            {status === "paused" ? "Resume" : "Pause"}
          </button>
          <form method="dialog">
            <button type="submit" className="btn">
              Close
            </button>
          </form>
        </div>
        <div className="dpad" role="group" aria-label="Direction buttons">
          <button type="button" className="tool dp-up" onClick={() => turn("up")} aria-label="Up">↑</button>
          <button type="button" className="tool dp-left" onClick={() => turn("left")} aria-label="Left">←</button>
          <button type="button" className="tool dp-down" onClick={() => turn("down")} aria-label="Down">↓</button>
          <button type="button" className="tool dp-right" onClick={() => turn("right")} aria-label="Right">→</button>
        </div>
        {repo && (
          <p className="cabinet-foot">
            The full version is C++ and raylib:{" "}
            <a href={repo} target="_blank" rel="noopener noreferrer">
              Snake-Game on GitHub<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        )}
      </div>
    </dialog>
  );
}
