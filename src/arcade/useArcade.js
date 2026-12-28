import { useCallback, useEffect, useRef, useState } from "react";
import { GAMES } from "./games/index.js";
import { readBest, commitBest, clearBest, commitLap, readLap, lapText } from "./best.js";
import { createHolds, swipeDir, toLogical } from "./pointer.js";
import { addLoop } from "../motion/frame.js";
import { createStore } from "../lib/store.js";
import { arcadeAudio, duckForGame, sfx } from "../audio/audioEngine.js";

// One game controller for every arcade host: the workshop CRT and the booth cabinet in the wide
// film, and the Pocket Cut's CRT. The hosts are skins (where the canvas sits, which buttons are
// drawn); everything that makes a game run is here, once:
//   · the loop: the page's single animation frame, fixed 1/60 s simulation steps with an
//     accumulator (≤ 5 catch-up steps), registered only while a game is actually running
//   · input: keyboard, hold-able buttons with per-finger ownership, drag and flick on the glass
//   · sound: the engine's semantic events are drained once per step and handed to the arcade
//     effects; the race's engine note follows its rpm; the score steps back while a game runs.
//     All of it only if the visitor has turned sound on, and none of it survives a pause, an
//     exit, a hidden tab or another host taking over
//   · scores: best score per game and best lap per circuit, in this browser only
// Nothing resumes by itself: a game left by Back, Escape, power-off, blur or a hidden tab is paused.
const STEP = 1 / 60;
const LABEL_MS = 400; // the status line follows the game a few times a second, not every frame
const ENGINE_MS = 50; // the engine note is retuned at 20 Hz
const KEYS = { arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right", enter: "fire" };

export const arcadeStore = createStore({ running: null }); // which host has a game running
const sessions = new Map(); // gameId → paused state, shared by the film's two hosts for this visit
export const hasSession = (id) => sessions.has(id);
let liveLoops = 0;
/** How many game loops exist right now (never more than one). */
export const arcadeLoops = () => liveLoops;
const bestOf = () => Object.fromEntries(GAMES.map((g) => [g.id, readBest(g.id)]));

/**
 * hostId        unique per host ("crt", "cabinet", "pocket")
 * canvas        ref to the <canvas> the game is drawn on (the host renders it while a game is open)
 * keepSessions  leaving a running game keeps it paused for later (film) instead of ending it (phone)
 * options       (game) → options passed to game.create, e.g. { assist } for the racer
 */
export function useArcade({ hostId, canvas, keepSessions = false, options }) {
  const [gameId, setGameId] = useState(null);
  const [status, setStatus] = useState("menu"); // menu | ready | playing | paused | won | lost
  const [label, setLabel] = useState("");
  const [note, setNote] = useState(""); // an extra line when a run ends (a new best lap)
  const [best, setBest] = useState(() => Object.fromEntries(GAMES.map((g) => [g.id, 0])));
  const game = GAMES.find((g) => g.id === gameId) ?? null;
  const gameRef = useRef(null);
  gameRef.current = game;
  const state = useRef(null);
  const statusRef = useRef(status);
  statusRef.current = status;
  const stopLoop = useRef(null);
  const input = useRef(null);
  if (!input.current) {
    const held = new Set();
    const pressed = new Set();
    input.current = { held, pressed, pointer: { active: false, x: 0, y: 0 }, holds: createHolds(held, pressed), drag: null, swipe: null };
  }
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => setBest(bestOf()), []);

  const clearInput = useCallback(() => {
    const i = input.current;
    i.holds.clear();
    i.pointer.active = false;
    i.drag = null;
    i.swipe = null;
  }, []);

  const halt = useCallback(() => {
    if (stopLoop.current) {
      stopLoop.current();
      stopLoop.current = null;
      liveLoops--;
      arcadeAudio()?.stopEngine();
      duckForGame(false);
    }
    clearInput();
  }, [clearInput]);

  const saveBest = useCallback(() => {
    const g = gameRef.current;
    const s = state.current;
    if (!g || !s) return;
    const b = commitBest(g.id, g.score(s));
    setBest((prev) => (prev[g.id] === b ? prev : { ...prev, [g.id]: b }));
    // a finished race also keeps its best lap, per circuit
    const r = g.records?.(s);
    if (r?.bestLap > 0) {
      const lap = commitLap(g.id, r.circuit, r.bestLap);
      setNote(lap.isNew ? `New best lap: ${lapText(lap.best)}.` : lap.best ? `Best lap here: ${lapText(lap.best)}.` : "");
    }
  }, []);

  // canvas backing store follows the size the picture is actually drawn at (letterboxed), DPR ≤ 2
  const fit = useCallback(() => {
    const c = canvas.current;
    const g = gameRef.current;
    if (!c || !g) return null;
    const r = c.getBoundingClientRect();
    const shown = Math.min(r.width, (r.height * g.W) / g.H);
    const w = Math.max(g.W, Math.round(shown * Math.min(devicePixelRatio || 1, 2)));
    const h = Math.round((w * g.H) / g.W);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(w / g.W, 0, 0, h / g.H, 0, 0);
    ctx.imageSmoothingEnabled = false;
    return ctx;
  }, [canvas]);

  const draw = useCallback(
    (prompt = "PRESS START") => {
      const g = gameRef.current;
      const ctx = fit();
      if (!ctx || !g) return;
      if (state.current) return g.render(ctx, state.current);
      // attract frame: the game's own opening layout (fixed seed), dimmed, waiting for Start
      g.render(ctx, g.create(7));
      ctx.save();
      ctx.fillStyle = "rgba(10, 12, 8, 0.66)";
      ctx.fillRect(0, 0, g.W, g.H);
      ctx.fillStyle = "#f0d29e";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = '500 30px "IBM Plex Mono", monospace';
      ctx.fillText(g.title.toUpperCase(), g.W / 2, g.H / 2 - 20);
      ctx.font = '400 18px "IBM Plex Mono", monospace';
      ctx.fillText(prompt, g.W / 2, g.H / 2 + 20);
      ctx.restore();
    },
    [fit],
  );

  const run = useCallback(() => {
    const g = gameRef.current;
    if (!g || !state.current) return;
    halt(); // also clears inputs: nothing held before a pause carries into the resume
    const ctx = fit();
    if (!ctx) return;
    arcadeStore.set({ running: hostId });
    let acc = 0; // a fresh accumulator: time spent paused is never simulated
    let sinceLabel = 0;
    let sinceEngine = ENGINE_MS;
    let shown = g.label(state.current);
    setLabel(shown);
    setNote("");
    liveLoops++;
    duckForGame(true);
    stopLoop.current = addLoop((_, dt) => {
      const s = state.current;
      const i = input.current;
      const audio = arcadeAudio();
      acc = Math.min(acc + dt, STEP * 5);
      while (acc >= STEP) {
        acc -= STEP;
        g.update(s, STEP, i);
        i.pressed.clear();
        // what happened in that step, once: the engine only says so, the sound is made here
        const events = g.drain?.(s);
        if (events?.length) audio?.play(events);
      }
      g.render(ctx, s);
      const st = g.status(s);
      sinceEngine += dt * 1000;
      if (g.engine && sinceEngine >= ENGINE_MS) {
        sinceEngine = 0;
        const e = st === "playing" ? g.engine(s) : null;
        if (audio) e ? audio.updateEngine(e) : audio.stopEngine();
      }
      sinceLabel += dt * 1000;
      if (sinceLabel >= LABEL_MS || st !== "playing") {
        sinceLabel = 0;
        const l = g.label(s);
        if (l !== shown) setLabel((shown = l));
      }
      if (st !== "playing") {
        halt();
        saveBest();
        sessions.delete(g.id);
        setStatus(st);
      }
    });
    setStatus("playing");
  }, [fit, halt, hostId, saveBest]);

  const start = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    saveBest(); // a restart keeps the score the last run reached
    state.current = g.create((Math.random() * 2 ** 31) | 0, optionsRef.current?.(g));
    sessions.delete(g.id);
    run();
  }, [run, saveBest]);

  const pause = useCallback(() => {
    if (statusRef.current !== "playing") return;
    halt();
    setStatus("paused");
    const g = gameRef.current;
    if (g && keepSessions) sessions.set(g.id, state.current);
  }, [halt, keepSessions]);

  const resume = useCallback(() => {
    if (statusRef.current === "paused") run();
  }, [run]);

  const toggle = useCallback(() => {
    const st = statusRef.current;
    if (st === "playing") pause();
    else if (st === "paused") resume();
    else start();
  }, [pause, resume, start]);

  const open = useCallback(
    (g) => {
      halt();
      const saved = keepSessions ? sessions.get(g.id) : null;
      state.current = saved ?? null;
      setGameId(g.id);
      setStatus(saved ? "paused" : "ready");
      setLabel(saved ? g.label(saved) : "");
      setNote("");
      sfx("click");
    },
    [halt, keepSessions],
  );

  const leave = useCallback(() => {
    pause(); // film: the run waits, paused, for the next visit to this game
    saveBest();
    halt();
    if (!keepSessions) state.current = null;
    setGameId(null);
    setStatus("menu");
  }, [halt, keepSessions, pause, saveBest]);

  const resetBest = useCallback(() => {
    for (const g of GAMES) clearBest(g.id);
    setBest(bestOf());
  }, []);

  // nothing runs unseen or unattended: a hidden tab, a blurred window, a page being put away or
  // another host starting a game pauses this one; unmounting stops everything
  useEffect(() => {
    const onHide = () => document.hidden && pause();
    const onBlur = () => {
      clearInput();
      pause();
    };
    document.addEventListener("visibilitychange", onHide);
    addEventListener("blur", onBlur);
    addEventListener("pagehide", onBlur);
    const off = arcadeStore.subscribe(() => arcadeStore.get().running !== hostId && pause());
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      removeEventListener("blur", onBlur);
      removeEventListener("pagehide", onBlur);
      off();
    };
  }, [pause, clearInput, hostId]);
  useEffect(
    () => () => {
      // leaving the page or the host: keep what the run reached, stop the loop and the sound
      const g = gameRef.current;
      if (g && state.current) commitBest(g.id, g.score(state.current));
      if (stopLoop.current) {
        stopLoop.current();
        stopLoop.current = null;
        liveLoops--;
        arcadeAudio()?.stopEngine();
        duckForGame(false);
      }
    },
    [],
  );

  // ── keyboard (the host calls these from the element that has the focus) ──
  /** Game keys. Returns true if the key was the game's. */
  const keyDown = (e) => {
    const g = gameRef.current;
    if (!g) return false;
    const k = e.key.toLowerCase();
    if ((k === "enter" || k === " ") && e.target.closest?.("button, a, input, textarea")) return false; // that control's own activation
    const st = statusRef.current;
    if (k === "p" || (k === " " && !g.touch.includes("fire"))) {
      e.preventDefault();
      if (!e.repeat) toggle();
      return true;
    }
    if (st === "ready" && (k === "enter" || k === " ")) {
      e.preventDefault();
      start();
      return true;
    }
    const name = k === " " ? "fire" : KEYS[k];
    if (!name || st !== "playing") return false;
    e.preventDefault();
    if (!e.repeat) input.current.holds.press(name, `key:${k}`);
    return true;
  };
  const keyUp = (e) => {
    const k = e.key.toLowerCase();
    const name = k === " " ? "fire" : KEYS[k];
    if (name) input.current.holds.release(name, `key:${k}`);
  };

  // ── pointer on the glass: drag to steer, flicks for a game that asks for them ──
  const onCanvasPointer = (e) => {
    const g = gameRef.current;
    const i = input.current;
    if (!g) return;
    if (e.type === "pointerdown") {
      if (statusRef.current === "ready") return start();
      if (statusRef.current !== "playing" || i.drag !== null) return;
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* a synthetic or already-released pointer: steering still works without capture */
      }
      i.drag = e.pointerId;
      if (g.swipe && e.pointerType !== "mouse") i.swipe = { x: e.clientX, y: e.clientY };
      else Object.assign(i.pointer, toLogical(e.currentTarget.getBoundingClientRect(), g.W, g.H, e.clientX, e.clientY), { active: true });
      return;
    }
    if (e.pointerId !== i.drag) return;
    if (e.type === "pointermove") {
      if (i.swipe) {
        const dir = swipeDir(e.clientX - i.swipe.x, e.clientY - i.swipe.y);
        if (dir) {
          i.pressed.add(dir);
          i.swipe = { x: e.clientX, y: e.clientY };
        }
      } else if (i.pointer.active) Object.assign(i.pointer, toLogical(e.currentTarget.getBoundingClientRect(), g.W, g.H, e.clientX, e.clientY));
      return;
    }
    // pointerup, pointercancel, lostpointercapture
    i.drag = null;
    i.swipe = null;
    i.pointer.active = false;
  };
  const canvasPointer = {
    onPointerDown: onCanvasPointer,
    onPointerMove: onCanvasPointer,
    onPointerUp: onCanvasPointer,
    onPointerCancel: onCanvasPointer,
    onLostPointerCapture: onCanvasPointer,
    onContextMenu: (e) => e.preventDefault(),
  };

  // ── a hold-able button: every finger and key owns its own press ──
  const hold = (name) => ({
    onPointerDown: (e) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* see above */
      }
      if (statusRef.current === "ready") start();
      if (statusRef.current === "paused") return;
      input.current.holds.press(name, e.pointerId);
    },
    onPointerUp: (e) => input.current.holds.release(name, e.pointerId),
    onPointerCancel: (e) => input.current.holds.release(name, e.pointerId),
    onLostPointerCapture: (e) => input.current.holds.release(name, e.pointerId),
    onKeyDown: (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      if (e.repeat) return;
      if (statusRef.current === "ready") start();
      input.current.holds.press(name, "key:button");
    },
    onKeyUp: (e) => (e.key === "Enter" || e.key === " ") && input.current.holds.release(name, "key:button"),
    onBlur: () => input.current.holds.release(name, "key:button"),
    onContextMenu: (e) => e.preventDefault(),
  });

  /** Read-only snapshot for automated tests. */
  const probe = () => ({
    game: gameRef.current?.id ?? null,
    status: statusRef.current,
    loops: liveLoops,
    score: gameRef.current && state.current ? gameRef.current.score(state.current) : null,
    held: [...input.current.held].sort(),
    pointer: { ...input.current.pointer },
    state: state.current ? JSON.parse(JSON.stringify(state.current)) : null,
  });

  return { games: GAMES, game, gameId, status, statusRef, label, note, best, state, input, open, start, pause, resume, toggle, leave, resetBest, fit, draw, keyDown, keyUp, canvasPointer, hold, probe, lapBest: (circuit) => (game ? readLap(game.id, circuit) : 0) };
}

/** What a control is called on a button: the engine's own label, or the arrow. */
export const PAD = { up: "▲", down: "▼", left: "◀", right: "▶", fire: "●" };
export const padGlyph = (game, name) => game.padLabels?.[name] ?? PAD[name];
export const padName = (game, name) => game.padLabels?.[name] ?? { up: "Up", down: "Down", left: "Left", right: "Right", fire: "Fire" }[name];
