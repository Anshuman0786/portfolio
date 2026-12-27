import { useCallback, useEffect, useRef, useState } from "react";
import { GAMES } from "../../arcade/games/index.js";
import { addLoop } from "../../motion/frame.js";
import { motionStore } from "../../motion/preferences.js";
import { createStore, storage } from "../../lib/store.js";
import { sfx } from "../../audio/audioEngine.js";

// One game host for the whole film (V2 §6). It renders inside whatever glass hosts it: the
// workshop CRT or the booth's arcade cabinet. Only one host may run a game at a time.
//
// Loop: one shared requestAnimationFrame (motion/frame), fixed 1/60 s simulation steps with an
// accumulator (≤ 5 catch-up steps), rendering only while a game is open. Keyboard input is read
// only while the screen has focus; arrows/space call preventDefault only there.
// Re-entry: leaving a game (Back, Escape, closing the computer, a hidden tab, a chapter jump)
// pauses it; it stays paused for this visit and the selector offers Resume. Nothing resumes by itself.
const STEP = 1 / 60;
const KEY = {
  arrowup: "up",
  w: "up",
  arrowdown: "down",
  s: "down",
  arrowleft: "left",
  a: "left",
  arrowright: "right",
  d: "right",
  " ": "fire",
  enter: "fire",
};
export const arcadeStore = createStore({ running: null });
const bestKey = (id) => `unfinished.arcade.v1.${id}`;
const readBest = (id) => {
  const n = Number(storage.get(bestKey(id), "0"));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const sessions = new Map(); // gameId -> paused state, shared by both hosts for this visit

export default function ArcadeScreen({ hostId, active = true, onBack, backLabel = "Back" }) {
  const canvas = useRef(null);
  const screen = useRef(null);
  const stopLoop = useRef(null);
  const state = useRef(null);
  const input = useRef({ held: new Set(), pressed: new Set(), pointer: { active: false, x: 0, y: 0 } });
  const [gameId, setGameId] = useState(null);
  const lastGame = useRef(null);
  const swipe = useRef(null);
  // the menu takes focus when it appears (the button that opened it may have unmounted, and a
  // focus lost to <body> would let Escape leave the whole object instead of one level)
  useEffect(() => {
    if (gameId || !active) return;
    const root = screen.current;
    if (!root || (root.contains(document.activeElement) && document.activeElement !== root)) return;
    const pick = root.querySelector(`.arcade-pick[data-game="${lastGame.current}"]`) || root.querySelector(".arcade-pick");
    pick?.focus({ preventScroll: true });
  }, [gameId, active]);
  const [status, setStatus] = useState("menu"); // menu | ready | playing | paused | won | lost
  const [label, setLabel] = useState("");
  const [best, setBest] = useState(() => Object.fromEntries(GAMES.map((g) => [g.id, 0])));
  const [, force] = useState(0);
  const game = GAMES.find((g) => g.id === gameId) ?? null;
  const statusRef = useRef(status);
  statusRef.current = status;

  useEffect(() => setBest(Object.fromEntries(GAMES.map((g) => [g.id, readBest(g.id)]))), []);

  // canvas backing store follows its on-screen size (the camera magnifies the glass), DPR ≤ 2
  const fit = useCallback(() => {
    const c = canvas.current;
    if (!c || !game) return;
    const r = c.getBoundingClientRect();
    const d = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(game.W, Math.round(r.width * d));
    const h = Math.round((w * game.H) / game.W);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const ctx = c.getContext("2d");
    ctx.setTransform(w / game.W, 0, 0, h / game.H, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }, [game]);

  const draw = useCallback(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !game) return;
    if (state.current) return game.render(ctx, state.current);
    // attract frame: the game's own opening layout (fixed seed), dimmed, waiting for Start
    game.render(ctx, game.create(7));
    ctx.save();
    ctx.fillStyle = "rgba(10, 12, 8, 0.62)";
    ctx.fillRect(0, 0, game.W, game.H);
    ctx.fillStyle = "#f0d29e";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '500 26px "IBM Plex Mono", monospace';
    ctx.fillText(game.title.toUpperCase(), game.W / 2, game.H / 2 - 18);
    ctx.font = '400 14px "IBM Plex Mono", monospace';
    ctx.fillText("PRESS START", game.W / 2, game.H / 2 + 16);
    ctx.restore();
  }, [game]);

  const halt = useCallback(() => {
    stopLoop.current?.();
    stopLoop.current = null;
    input.current.held.clear();
    input.current.pressed.clear();
    input.current.pointer.active = false;
  }, []);

  const pause = useCallback(() => {
    if (statusRef.current !== "playing") return;
    halt();
    setStatus("paused");
    if (game) sessions.set(game.id, state.current);
  }, [halt, game]);

  const commitBest = useCallback(
    (g, s) => {
      const sc = g.score(s);
      if (sc > readBest(g.id)) {
        storage.set(bestKey(g.id), String(sc));
        setBest((b) => ({ ...b, [g.id]: sc }));
      }
    },
    [setBest],
  );

  const run = useCallback(() => {
    if (!game || !state.current) return;
    halt();
    arcadeStore.set({ running: hostId });
    let acc = 0;
    let lastLabel = game.label(state.current);
    setLabel(lastLabel);
    stopLoop.current = addLoop((_, dt) => {
      const s = state.current;
      acc = Math.min(acc + dt, STEP * 5);
      while (acc >= STEP) {
        acc -= STEP;
        game.update(s, STEP, input.current);
        input.current.pressed.clear();
      }
      game.render(canvas.current.getContext("2d"), s);
      const l = game.label(s);
      if (l !== lastLabel) {
        lastLabel = l;
        setLabel(l);
      }
      const st = game.status(s);
      if (st !== "playing") {
        halt();
        commitBest(game, s);
        sessions.delete(game.id);
        sfx(st === "won" ? "blip" : "thud");
        setStatus(st);
      }
    });
    setStatus("playing");
    screen.current?.focus({ preventScroll: true });
  }, [game, halt, hostId, commitBest]);

  const start = () => {
    if (!game) return;
    state.current = game.create((Math.random() * 2 ** 31) | 0);
    sessions.delete(game.id);
    fit();
    run();
  };

  const open = (g) => {
    halt();
    setGameId(g.id);
    const saved = sessions.get(g.id);
    state.current = saved ?? null;
    setStatus(saved ? "paused" : "ready");
    setLabel(saved ? g.label(saved) : "");
    sfx("click");
    // the picked button unmounts: keep the keyboard on the game screen
    requestAnimationFrame(() => screen.current?.focus({ preventScroll: true }));
  };

  const toMenu = () => {
    pause();
    halt();
    lastGame.current = gameId;
    setGameId(null);
    setStatus("menu");
  };

  // draw the idle/paused frame once the canvas exists
  useEffect(() => {
    if (!game) return;
    fit();
    draw();
    const ro = new ResizeObserver(() => {
      fit();
      draw();
    });
    if (canvas.current) ro.observe(canvas.current);
    return () => ro.disconnect();
  }, [game, fit, draw]);

  // pause when the host loses focus, the tab hides, the window blurs, motion mode changes, or
  // another host starts a game. Stop everything on unmount.
  useEffect(() => {
    if (!active) pause();
  }, [active, pause]);
  useEffect(() => {
    const onHide = () => document.hidden && pause();
    const onBlur = () => {
      input.current.held.clear();
      pause();
    };
    document.addEventListener("visibilitychange", onHide);
    addEventListener("blur", onBlur);
    const u1 = motionStore.subscribe(pause);
    const u2 = arcadeStore.subscribe(() => arcadeStore.get().running !== hostId && pause());
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      removeEventListener("blur", onBlur);
      u1();
      u2();
      pause();
      halt();
    };
  }, [pause, halt, hostId]);
  // after a resize the canvas needs its frame back
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      fit();
      draw();
    });
    return () => cancelAnimationFrame(id);
  });

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      if (game) {
        e.preventDefault();
        e.stopPropagation();
        toMenu();
      }
      return;
    }
    if (!game) return;
    if (e.target.closest("button, a, input, textarea") && e.target !== screen.current) return;
    const k = e.key.toLowerCase();
    if (k === "p" || (k === " " && !game.touch.includes("fire"))) {
      e.preventDefault();
      if (status === "playing") pause();
      else if (status === "paused") run();
      return;
    }
    const name = KEY[k];
    if (!name) return;
    if (status === "ready" && name === "fire") {
      e.preventDefault();
      return start();
    }
    if (status !== "playing") return;
    e.preventDefault();
    if (!input.current.held.has(name)) input.current.pressed.add(name);
    input.current.held.add(name);
  };
  const onKeyUp = (e) => {
    const name = KEY[e.key.toLowerCase()];
    if (name) input.current.held.delete(name);
  };

  // pointer drag in logical coordinates (the glass is axis-aligned, so the bounding box is exact)
  const toLogical = (e) => {
    const r = canvas.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * game.W, y: ((e.clientY - r.top) / r.height) * game.H };
  };
  const onPointer = (e) => {
    if (!game || status !== "playing") return;
    if (e.type === "pointerdown") canvas.current.setPointerCapture(e.pointerId);
    const p = input.current.pointer;
    // four-way games (Snake) are steered by flicking on the glass: each flick is one turn
    if (e.pointerType !== "mouse" && game.touch.length === 4) {
      if (e.type === "pointerdown") swipe.current = { x: e.clientX, y: e.clientY };
      else if (e.type === "pointermove" && swipe.current) {
        const dx = e.clientX - swipe.current.x;
        const dy = e.clientY - swipe.current.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) > 22) {
          input.current.pressed.add(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
          swipe.current = { x: e.clientX, y: e.clientY };
        }
      } else swipe.current = null;
      return;
    }
    if (e.type === "pointerup" || e.type === "pointercancel") {
      p.active = false;
      return;
    }
    if (e.type === "pointermove" && !p.active) return;
    Object.assign(p, toLogical(e), { active: true });
  };
  const hold = (name) => ({
    onPointerDown: (e) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      if (status === "ready" && name === "fire") return start();
      input.current.pressed.add(name);
      input.current.held.add(name);
    },
    onPointerUp: () => input.current.held.delete(name),
    onPointerCancel: () => input.current.held.delete(name),
    onLostPointerCapture: () => input.current.held.delete(name),
  });

  const resetBest = () => {
    for (const g of GAMES) storage.remove(bestKey(g.id));
    setBest(Object.fromEntries(GAMES.map((g) => [g.id, 0])));
    force((n) => n + 1);
  };

  const message = game
    ? {
        ready: `${game.title}. Press Start (or Enter), then: ${game.help}`,
        playing: `Playing. ${label}`,
        paused: `Paused. ${label} Press Resume or P.`,
        won: `${label} You won. Restart, or go back to the games.`,
        lost: `${label} Game over. Restart, or go back to the games.`,
      }[status]
    : "";

  return (
    <div
      ref={screen}
      className={`arcade${game ? " is-game" : ""}`}
      tabIndex={-1}
      data-keys
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      aria-label={game ? `${game.title}, arcade game` : "Arcade: choose a game"}
      role="group"
    >
      {!game ? (
        <div className="arcade-menu">
          <p className="arcade-head">
            <span>Arcade</span>
            <span className="meta">4 games</span>
          </p>
          <ul className="arcade-list">
            {GAMES.map((g) => (
              <li key={g.id}>
                <button type="button" className="arcade-pick" data-game={g.id} onClick={() => open(g)}>
                  <span className="arcade-title">
                    {g.title}
                    {sessions.has(g.id) && <span className="arcade-resume"> · paused</span>}
                  </span>
                  <span className="arcade-blurb">{g.blurb}</span>
                  <span className="arcade-best">Best {best[g.id] ?? 0}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="arcade-row">
            {onBack && (
              <button type="button" className="crt-btn" onClick={onBack}>
                {backLabel}
              </button>
            )}
            <button type="button" className="crt-btn crt-quiet" onClick={resetBest} disabled={!Object.values(best).some(Boolean)}>
              Reset best scores
            </button>
          </div>
        </div>
      ) : (
        <div className="arcade-game">
          <div className="arcade-bar">
            <span className="arcade-name">{game.title}</span>
            <span className="meta">Best {best[game.id] ?? 0}</span>
          </div>
          <canvas
            ref={canvas}
            className="arcade-canvas"
            width={game.W}
            height={game.H}
            aria-label={`${game.title} playfield. ${game.help}`}
            onPointerDown={onPointer}
            onPointerMove={onPointer}
            onPointerUp={onPointer}
            onPointerCancel={onPointer}
          />
          <p className="arcade-status" role="status">
            {message}
          </p>
          <div className="arcade-row">
            {status === "ready" && (
              <button type="button" className="crt-btn crt-solid" onClick={start}>
                Start
              </button>
            )}
            {(status === "playing" || status === "paused") && (
              <button type="button" className="crt-btn" onClick={() => (status === "playing" ? pause() : run())}>
                {status === "playing" ? "Pause" : "Resume"}
              </button>
            )}
            {status !== "ready" && (
              <button type="button" className="crt-btn" onClick={start}>
                Restart
              </button>
            )}
            <button type="button" className="crt-btn" onClick={toMenu}>
              Back to arcade
            </button>
          </div>
          <div className={`arcade-pad pad-${game.touch.join("-")}`} role="group" aria-label="Touch controls">
            {game.touch.map((name) => (
              <button key={name} type="button" className={`pad pad-${name}`} aria-label={name === "fire" ? "Fire" : `Hold ${name}`} {...hold(name)}>
                {{ up: "▲", down: "▼", left: "◀", right: "▶", fire: "●" }[name]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
