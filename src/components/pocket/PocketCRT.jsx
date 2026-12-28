import { useCallback, useEffect, useRef, useState } from "react";
import { GAMES } from "../../arcade/games/index.js";
import { readBest, commitBest } from "../../arcade/best.js";
import { createHolds, swipeDir, toLogical } from "../../arcade/pointer.js";
import { addLoop } from "../../motion/frame.js";
import { isReduced } from "../../motion/preferences.js";
import { sfx } from "../../audio/audioEngine.js";
import { person } from "../../content.js";
import { COMMANDS } from "../interaction/Terminal.jsx";
import { PocketArt } from "./PocketArt.jsx";

// The workshop computer on a phone: one painted machine and one live screen. Not a modal, not a
// second page.
//
// Camera. The painting is laid out once, at the size it has when the camera is close (142 % of
// the stage). Idle, one wrapper (.pocket-crt-camera) scales it back so the whole machine shows;
// powered, the same wrapper slides so the glass fills the top of the stage. That wrapper's
// transform is the only thing animated (680 ms), so nothing is re-laid-out per frame, the glass
// and its contents always have their real size, and a tap lands where it looks like it lands.
// A single tap, click or Enter powers the machine on at once; the screen takes input when the
// camera arrives (immediately with reduced motion). The stage keeps its height, so the page
// below never jumps; the controls rise over the lower part of the painting, on the bench.
//
// Games. The same four engines as the wide film (arcade/games), stepped at a fixed 1/60 s from
// the page's single animation loop. The loop is registered only while a game is actually
// running: paused, finished, in a menu, powered off, scrolled away or in a hidden tab, there is
// no loop at all. Best scores use the shared keys (arcade/best.js).
const STEP = 1 / 60;
const CAMERA_MS = 680;
const LABEL_MS = 400; // the status line follows the game a few times a second, not every frame
const KEYS = { arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right" };
const PAD = {
  up: { glyph: "▲", label: "Up" },
  down: { glyph: "▼", label: "Down" },
  left: { glyph: "◀", label: "Left" },
  right: { glyph: "▶", label: "Right" },
  fire: { glyph: "Fire", label: "Fire" },
};
// how to play with thumbs (the engines' own help text describes the keyboard)
const TOUCH_HELP = {
  snake: "Swipe on the screen, or use the arrows. An arrow also starts the game.",
  "twin-signal": "Drag on the screen, or hold ▲ ▼.",
  "reel-breaker": "Drag to move the paddle. Fire serves.",
  "retro-grand-prix": "Drag or hold ◀ ▶ to steer. Hold Brake to slow. Throttle is automatic.",
};
const COMMAND_CHIPS = ["whoami", "skills", "projects", "contact", "github"];
const POST = ["WKS-286 SYSTEM BIOS  v1.02", "Memory test: 640K OK", "Starting WORKSHOP/OS . . ."];

const padLabel = (game, name) => (name === "down" && game.id === "retro-grand-prix" ? { glyph: "Brake", label: "Brake" } : PAD[name]);
const bestOf = () => Object.fromEntries(GAMES.map((g) => [g.id, readBest(g.id)]));
let lineId = 0;
const line = (content, kind = "out") => ({ id: ++lineId, kind, content });
let liveLoops = 0; // for the test probe: never more than one

export default function PocketCRT() {
  const root = useRef(null);
  const glass = useRef(null);
  const canvas = useRef(null);
  const powerBtn = useRef(null);
  const termLog = useRef(null);
  const bootTimer = useRef(0);
  const stopLoop = useRef(null);
  const game = useRef(null); // engine
  const state = useRef(null); // engine state
  const input = useRef(null);
  if (!input.current) {
    const held = new Set();
    const pressed = new Set();
    input.current = { held, pressed, pointer: { active: false, x: 0, y: 0 }, holds: createHolds(held, pressed), drag: null, swipe: null };
  }

  const [power, setPower] = useState("off"); // off | boot | on
  const [view, setView] = useState("home"); // home | terminal | arcade | game
  const [gameId, setGameId] = useState(null);
  const [status, setStatus] = useState("ready"); // ready | playing | paused | won | lost
  const [label, setLabel] = useState("");
  const [announce, setAnnounce] = useState("");
  const [best, setBest] = useState(() => Object.fromEntries(GAMES.map((g) => [g.id, 0])));
  const [lines, setLines] = useState(() => [line("WORKSHOP/OS terminal. Pick a command below.", "sys")]);
  const statusRef = useRef(status);
  statusRef.current = status;
  const viewRef = useRef(view);
  viewRef.current = view;
  const powerRef = useRef(power);
  powerRef.current = power;
  const current = GAMES.find((g) => g.id === gameId) ?? null;
  game.current = current;

  useEffect(() => setBest(bestOf()), []);

  // ── game loop ────────────────────────────────────────────────────────────────────────────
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
    }
    clearInput();
  }, [clearInput]);

  const saveBest = useCallback(() => {
    const g = game.current;
    if (!g || !state.current) return;
    const b = commitBest(g.id, g.score(state.current));
    setBest((prev) => (prev[g.id] === b ? prev : { ...prev, [g.id]: b }));
  }, []);

  // canvas backing store follows the size the picture is actually drawn at (letterboxed), DPR ≤ 2
  const fit = useCallback(() => {
    const c = canvas.current;
    const g = game.current;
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
    ctx.setTransform(w / g.W, 0, 0, h / g.H, 0, 0);
    ctx.imageSmoothingEnabled = false;
    return ctx;
  }, []);

  const draw = useCallback(() => {
    const g = game.current;
    const ctx = fit();
    if (!ctx || !g) return;
    if (state.current) return g.render(ctx, state.current);
    // attract frame: the game's own opening layout (fixed seed), dimmed, waiting for Start
    g.render(ctx, g.create(7));
    ctx.save();
    ctx.fillStyle = "rgba(10, 12, 8, 0.62)";
    ctx.fillRect(0, 0, g.W, g.H);
    ctx.fillStyle = "#f0d29e";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '500 30px "IBM Plex Mono", monospace';
    ctx.fillText(g.title.toUpperCase(), g.W / 2, g.H / 2 - 20);
    ctx.font = '400 18px "IBM Plex Mono", monospace';
    ctx.fillText("TAP TO START", g.W / 2, g.H / 2 + 20);
    ctx.restore();
  }, [fit]);

  const run = useCallback(() => {
    const g = game.current;
    if (!g || !state.current) return;
    halt(); // also clears inputs: nothing held before a pause carries into the resume
    const ctx = fit();
    let acc = 0; // a fresh accumulator: time spent paused is never simulated
    let since = 0;
    let shown = g.label(state.current);
    setLabel(shown);
    liveLoops++;
    stopLoop.current = addLoop((_, dt) => {
      const s = state.current;
      const i = input.current;
      acc = Math.min(acc + dt, STEP * 5);
      while (acc >= STEP) {
        acc -= STEP;
        g.update(s, STEP, i);
        i.pressed.clear();
      }
      g.render(ctx, s);
      const st = g.status(s);
      since += dt * 1000;
      if (since >= LABEL_MS || st !== "playing") {
        since = 0;
        const l = g.label(s);
        if (l !== shown) setLabel((shown = l));
      }
      if (st !== "playing") {
        halt();
        saveBest();
        sfx(st === "won" ? "blip" : "thud");
        setStatus(st);
        setAnnounce(`${g.title}: ${g.label(s)}`);
      }
    });
    setStatus("playing");
  }, [fit, halt, saveBest]);

  const start = useCallback(() => {
    const g = game.current;
    if (!g) return;
    saveBest(); // a restart keeps the score the last run reached
    state.current = g.create((Math.random() * 2 ** 31) | 0);
    run();
    setAnnounce(`${g.title} started.`);
  }, [run, saveBest]);

  const pause = useCallback(() => {
    if (statusRef.current !== "playing") return;
    halt();
    setStatus("paused");
    setAnnounce("Paused.");
  }, [halt]);

  const resume = useCallback(() => {
    if (statusRef.current !== "paused") return;
    run();
    setAnnounce("Resumed.");
  }, [run]);

  const openGame = (g) => {
    sfx("click");
    halt();
    state.current = null;
    setGameId(g.id);
    setStatus("ready");
    setLabel("");
    setAnnounce(`${g.title}. ${TOUCH_HELP[g.id] ?? g.help}`);
    setView("game");
  };

  const leaveGame = useCallback(() => {
    saveBest();
    halt();
    state.current = null;
    setStatus("ready");
    setView("arcade");
  }, [halt, saveBest]);

  // ── power ────────────────────────────────────────────────────────────────────────────────
  const powerOn = () => {
    if (powerRef.current !== "off") return;
    sfx("power");
    const reduced = isReduced();
    setView("home");
    setPower(reduced ? "on" : "boot");
    clearTimeout(bootTimer.current);
    if (!reduced) bootTimer.current = setTimeout(() => setPower((p) => (p === "boot" ? "on" : p)), CAMERA_MS);
    // bring the machine under the header if the open stage would not be fully in view
    requestAnimationFrame(() => {
      const el = root.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const top = document.querySelector(".pocket-top")?.getBoundingClientRect().bottom ?? 56;
      if (r.top >= top && r.bottom <= innerHeight) return;
      window.scrollTo({ top: Math.round(scrollY + r.top - top - 6), behavior: reduced ? "instant" : "smooth" });
    });
  };

  const powerOff = useCallback(() => {
    if (powerRef.current === "off") return;
    sfx("power");
    clearTimeout(bootTimer.current);
    saveBest();
    halt();
    state.current = null;
    setGameId(null);
    setStatus("ready");
    setView("home");
    setPower("off");
    setAnnounce("");
    // the screen control gets the focus back (it is the only thing left on the glass)
    requestAnimationFrame(() => powerBtn.current?.focus({ preventScroll: true }));
  }, [halt, saveBest]);

  // the screen takes the focus when it changes (the control that was tapped has usually gone)
  useEffect(() => {
    if (power !== "on") return;
    const g = glass.current;
    const target = view === "game" ? canvas.current : view === "terminal" ? termLog.current : g?.querySelector("button");
    target?.focus({ preventScroll: true });
  }, [power, view, gameId]);

  // the idle or paused frame: when a game opens, when it stops, and whenever the glass resizes
  useEffect(() => {
    if (view !== "game" || !current) return undefined;
    draw();
    // a running game keeps drawing itself: it only needs its backing store refitted
    const ro = new ResizeObserver(() => (statusRef.current === "playing" ? fit() : draw()));
    if (canvas.current) ro.observe(canvas.current);
    document.fonts?.ready.then(() => statusRef.current === "ready" && viewRef.current === "game" && draw());
    return () => ro.disconnect();
  }, [view, current, draw, status]);

  // nothing runs unseen: a hidden tab, a blurred window or the machine scrolled away pauses it;
  // unmounting (a change of cut, a failed scene) stops everything
  useEffect(() => {
    const onHide = () => document.hidden && pause();
    const onBlur = () => {
      clearInput();
      pause();
    };
    document.addEventListener("visibilitychange", onHide);
    addEventListener("blur", onBlur);
    addEventListener("pagehide", onBlur);
    const io = new IntersectionObserver(([e]) => !e.isIntersecting && pause(), { threshold: 0.05 });
    if (root.current) io.observe(root.current);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      removeEventListener("blur", onBlur);
      removeEventListener("pagehide", onBlur);
      io.disconnect();
    };
  }, [pause, clearInput]);
  useEffect(
    () => () => {
      clearTimeout(bootTimer.current);
      saveBest();
      halt();
    },
    [halt, saveBest],
  );

  // read-only probe for automated tests; nothing here can change state
  useEffect(() => {
    if (!navigator.webdriver) return undefined;
    window.__pocketArcade = () => ({
      power: powerRef.current,
      view: viewRef.current,
      game: game.current?.id ?? null,
      status: statusRef.current,
      loops: liveLoops,
      score: game.current && state.current ? game.current.score(state.current) : null,
      held: [...input.current.held].sort(),
      pointer: { ...input.current.pointer },
      state: state.current ? JSON.parse(JSON.stringify(state.current)) : null,
    });
    return () => delete window.__pocketArcade;
  }, []);

  // ── keyboard: only while the focus is inside the machine ─────────────────────────────────
  const onKeyDown = (e) => {
    if (power === "off") return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (view === "game") leaveGame();
      else if (view !== "home") setView("home");
      else powerOff();
      return;
    }
    if (view !== "game" || !current) return;
    const k = e.key.toLowerCase();
    const onControl = e.target.closest("button");
    if (onControl && (k === "enter" || k === " ")) return; // the button's own activation
    if (k === "p" || (k === " " && !current.touch.includes("fire"))) {
      e.preventDefault();
      if (e.repeat) return;
      if (status === "playing") pause();
      else if (status === "paused") resume();
      else if (status === "ready") start();
      return;
    }
    if (status === "ready" && (k === "enter" || k === " ")) {
      e.preventDefault();
      return start();
    }
    const name = k === " " ? "fire" : KEYS[k];
    if (!name || status !== "playing") return;
    e.preventDefault();
    if (!e.repeat) input.current.holds.press(name, `key:${k}`);
  };
  const onKeyUp = (e) => {
    const k = e.key.toLowerCase();
    const name = k === " " ? "fire" : KEYS[k];
    if (name) input.current.holds.release(name, `key:${k}`);
  };

  // ── pointer on the glass: drag to steer (flicks for the four-way game) ───────────────────
  const onCanvasPointer = (e) => {
    const g = current;
    const i = input.current;
    if (!g) return;
    if (e.type === "pointerdown") {
      if (status === "ready") return start();
      if (status !== "playing" || i.drag !== null) return;
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* a synthetic or already-released pointer: steering still works without capture */
      }
      i.drag = e.pointerId;
      if (g.touch.length === 4 && e.pointerType !== "mouse") i.swipe = { x: e.clientX, y: e.clientY };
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

  // ── the pad: hold to keep steering; every finger and key owns its own press ─────────────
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

  // ── terminal ─────────────────────────────────────────────────────────────────────────────
  const command = (cmd) => {
    sfx("key");
    if (cmd === "clear") return setLines([]);
    const out = COMMANDS[cmd]?.() ?? [];
    setLines((prev) => [...prev, line(`C:\\> ${cmd}`, "cmd"), ...out.map((o) => line(o))].slice(-60));
  };
  useEffect(() => {
    const el = termLog.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, view]);

  const go = (next) => {
    sfx("click");
    setView(next);
  };

  const open = power !== "off";
  const on = power === "on";
  const playing = status === "playing";

  return (
    <div
      ref={root}
      className={`pocket-crt${open ? " is-open" : ""}`}
      data-power={power}
      data-view={on ? view : undefined}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
    >
      <div className="pocket-crt-view">
        <div className="pocket-crt-camera">
          <PocketArt
            name="workshop"
            width={941}
            height={1672}
            alt="An old beige computer with a dark curved screen on a lamp-lit workshop bench, a keyboard and an open sketchbook in front of it"
          />
          <div className="pocket-crt-glass" ref={glass}>
            {power === "off" && (
              <button ref={powerBtn} type="button" className="pocket-crt-power js-only" onClick={powerOn}>
                <span className="pocket-crt-power-icon" aria-hidden="true">
                  ⏻
                </span>
                <span>Power on</span>
              </button>
            )}

            {power === "boot" && (
              <p className="pocket-crt-boot" aria-hidden="true">
                {POST.map((l) => (
                  <span key={l}>{l}</span>
                ))}
                <span className="pocket-caret" />
              </p>
            )}

            {on && view === "home" && (
              <div className="pocket-os">
                <p className="pocket-os-bar">
                  <span>WORKSHOP/OS</span>
                  <span>{person.firstName.toUpperCase()}</span>
                </p>
                <div className="pocket-os-grid" role="group" aria-label="Programs">
                  <button type="button" onClick={() => go("terminal")}>
                    <span className="pocket-os-glyph" aria-hidden="true">
                      &gt;_
                    </span>
                    Terminal
                  </button>
                  <button type="button" onClick={() => go("arcade")}>
                    <span className="pocket-os-glyph" aria-hidden="true">
                      ▦
                    </span>
                    Arcade
                  </button>
                </div>
                <p className="pocket-os-foot">640K OK · 2 programs</p>
              </div>
            )}

            {on && view === "arcade" && (
              <div className="pocket-os">
                <p className="pocket-os-bar">
                  <span>ARCADE</span>
                  <span>{GAMES.length} games</span>
                </p>
                <div className="pocket-os-grid is-games" role="group" aria-label="Games">
                  {GAMES.map((g) => (
                    <button key={g.id} type="button" data-game={g.id} onClick={() => openGame(g)}>
                      {g.title}
                      <small>Best {best[g.id] ?? 0}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {on && view === "terminal" && (
              <div ref={termLog} className="pocket-term" role="log" aria-live="polite" aria-label="Terminal output" tabIndex={0}>
                {lines.map((l) => (
                  <p key={l.id} className={`pocket-tl pocket-tl-${l.kind}`}>
                    {typeof l.content === "string" ? (
                      l.content
                    ) : (
                      <a href={l.content.href} {...(l.content.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                        {l.content.text}
                      </a>
                    )}
                  </p>
                ))}
                <p className="pocket-tl pocket-tl-cmd" aria-hidden="true">
                  C:\&gt; <span className="pocket-caret" />
                </p>
              </div>
            )}

            {on && view === "game" && current && (
              <canvas
                ref={canvas}
                className="pocket-crt-canvas"
                width={current.W}
                height={current.H}
                tabIndex={0}
                role="img"
                aria-label={`${current.title} playfield. ${current.help}`}
                onPointerDown={onCanvasPointer}
                onPointerMove={onCanvasPointer}
                onPointerUp={onCanvasPointer}
                onPointerCancel={onCanvasPointer}
                onLostPointerCapture={onCanvasPointer}
                onContextMenu={(e) => e.preventDefault()}
              />
            )}
          </div>
        </div>
      </div>

      <div className="pocket-crt-spacer" aria-hidden="true" />

      {/* the controls sit on the bench under the monitor; the rest of the painting shows below them */}
      {open && (
        <div className="pocket-crt-under">
        <div className="pocket-crt-deck" role="group" aria-label="Computer controls">
          {on && view === "game" && current && (
            <>
              <p className="pocket-deck-status">
                <span className="pocket-deck-label">
                  {status === "ready" ? current.blurb : status === "paused" ? `Paused. ${label}` : label}
                </span>
                <span className="pocket-deck-best">Best {best[current.id] ?? 0}</span>
              </p>
              <div className={`pocket-pad pocket-pad-${current.touch.length}`} role="group" aria-label="Game controls">
                {current.touch.map((name) => {
                  const p = padLabel(current, name);
                  return (
                    <button key={name} type="button" className="pocket-pad-btn" data-control={name} aria-label={`Hold: ${p.label}`} {...hold(name)}>
                      {p.glyph}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {on && view === "terminal" && (
            <div className="pocket-deck-row is-chips" role="group" aria-label="Commands">
              {COMMAND_CHIPS.map((c) => (
                <button key={c} type="button" onClick={() => command(c)}>
                  {c}
                </button>
              ))}
              <button type="button" onClick={() => command("clear")}>
                clear
              </button>
            </div>
          )}

          <div className="pocket-deck-row">
            {on && view === "game" && current && (
              <>
                {/* one button for the whole life of a game (Start → Pause ⇄ Resume → Restart), so
                    the keyboard focus that pressed it is never left on a control that vanished */}
                <button type="button" className="is-primary" onClick={playing ? pause : status === "paused" ? resume : start}>
                  {status === "ready" ? "Start" : playing ? "Pause" : status === "paused" ? "Resume" : "Restart"}
                </button>
                {(playing || status === "paused") && (
                  <button type="button" onClick={start}>
                    Restart
                  </button>
                )}
                <button type="button" onClick={leaveGame}>
                  Games
                </button>
              </>
            )}
            {on && (view === "terminal" || view === "arcade") && (
              <button type="button" onClick={() => go("home")}>
                Home
              </button>
            )}
            <button type="button" className="pocket-deck-off" onClick={powerOff}>
              Power off
            </button>
          </div>

          {on && view === "game" && current && <p className="pocket-deck-help">{TOUCH_HELP[current.id] ?? current.help}</p>}
          {on && view === "home" && <p className="pocket-deck-help">Terminal answers a few plain commands. Arcade holds four small original games.</p>}
          {on && view === "arcade" && <p className="pocket-deck-help">Pick a game on the screen. Best scores stay in this browser.</p>}
          {on && view === "terminal" && <p className="pocket-deck-help">Tap a command. The answers come from this site's own data.</p>}
          <p className="sr-only" role="status">
            {announce}
          </p>
        </div>
        </div>
      )}
    </div>
  );
}
