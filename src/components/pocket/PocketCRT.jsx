import { useCallback, useEffect, useRef, useState } from "react";
import { useArcade, arcadeLoops, padGlyph, padName } from "../../arcade/useArcade.js";
import { isReduced } from "../../motion/preferences.js";
import { sfx } from "../../audio/audioEngine.js";
import { about, person, projects, site } from "../../content.js";
import { COMMANDS } from "../interaction/Terminal.jsx";
import { PocketArt, PocketLink, Fx } from "./PocketArt.jsx";
import { useBack } from "../../lib/back.js";
import { jumpToChapter } from "./usePocketScroll.js";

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
// Before it is switched on, the machine is approached: as the stage rises up the screen the same
// wrapper eases a little closer to the monitor (its `scale` and `translate`, set from the scroll
// in pocket.css; `transform` stays the idle/powered pose above). Powered, that approach is zero,
// so the glass is exactly where the programs expect it.
//
// Programs. The same four as the wide film's machine: Terminal, Arcade, Case Files and Read Me.
// Games run on the shared controller (arcade/useArcade.js): the same four engines, sounds and
// scores as the film; this file is only the phone's skin (the glass and the bench controls). The
// loop exists only while a game is actually running: paused, finished, in a menu, powered off,
// scrolled away or in a hidden tab, there is no loop at all.
const CAMERA_MS = 680;
// how to play with thumbs (the engines' own help text describes the keyboard)
const TOUCH_HELP = {
  snake: "Swipe on the screen, or use the arrows. An arrow also starts the game.",
  "twin-signal": "Drag on the screen, or hold ▲ ▼.",
  "reel-breaker": "Drag to move the paddle. Serve starts the ball.",
  "retro-grand-prix": "◀ ▶ pick a circuit and steer. Gas starts and accelerates, Brake slows. Auto gas does the throttle for you.",
};
const COMMAND_CHIPS = ["whoami", "skills", "projects", "contact", "github"];
const POST = ["WKS-286 SYSTEM BIOS  v1.02", "Memory test: 640K OK", "Starting WORKSHOP/OS . . ."];
const PROGRAMS = [
  { id: "terminal", label: "Terminal", glyph: ">_" },
  { id: "arcade", label: "Arcade", glyph: "▦" },
  { id: "files", label: "Case Files", glyph: "▤" },
  { id: "readme", label: "Read Me", glyph: "≡" },
];
const fileName = (slug) => slug.replace(/-/g, "_").toUpperCase().slice(0, 12);

let lineId = 0;
const line = (content, kind = "out") => ({ id: ++lineId, kind, content });

export default function PocketCRT() {
  const root = useRef(null);
  const glass = useRef(null);
  const canvas = useRef(null);
  const powerBtn = useRef(null);
  const termLog = useRef(null);
  const bootTimer = useRef(0);
  const settleTimer = useRef(0);

  const [power, setPower] = useState("off"); // off | boot | on
  const [view, setView] = useState("home"); // home | terminal | arcade | game | files | readme
  const [file, setFile] = useState(0);
  const [assist, setAssist] = useState(true); // the racer's automatic throttle (kind to thumbs)
  const [announce, setAnnounce] = useState("");
  const [lines, setLines] = useState(() => [line("WORKSHOP/OS terminal. Pick a command below.", "sys")]);
  const assistRef = useRef(assist);
  assistRef.current = assist;
  const a = useArcade({ hostId: "pocket", canvas, options: (g) => (g.id === "retro-grand-prix" ? { assist: assistRef.current } : undefined) });
  const { game: current, status, label } = a;
  const viewRef = useRef(view);
  viewRef.current = view;
  const powerRef = useRef(power);
  powerRef.current = power;

  // spoken once per event (started, paused, finished), never per frame
  useEffect(() => {
    if (!current) return;
    if (status === "playing") setAnnounce(`${current.title} started.`);
    else if (status === "paused") setAnnounce("Paused.");
    else if (status === "won" || status === "lost") setAnnounce(`${current.title}: ${label} ${a.note}`.trim());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const openGame = (g) => {
    a.open(g);
    setAnnounce(`${g.title}. ${TOUCH_HELP[g.id] ?? g.help}`);
    setView("game");
  };
  const leaveGame = useCallback(() => {
    a.leave();
    setView("arcade");
  }, [a.leave]);
  // the racer's throttle assist can be switched while driving
  const toggleAssist = () => {
    const next = !assist;
    setAssist(next);
    if (a.state.current && "assist" in a.state.current) a.state.current.assist = next;
  };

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
    a.leave();
    setView("home");
    setPower("off");
    // the camera pulls back the way it came, then follows the scroll again
    const el = root.current;
    if (el) {
      el.dataset.settling = "";
      clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(() => delete el.dataset.settling, CAMERA_MS + 60);
    }
    setAnnounce("");
    // the screen control gets the focus back (it is the only thing left on the glass)
    requestAnimationFrame(() => powerBtn.current?.focus({ preventScroll: true }));
  }, [a.leave]);

  // another chapter can send the visitor here to play (the projection room's arcade link): the
  // machine powers on at the arcade, comes into view, and offers the way back
  const [back, setBack] = useState(null); // { from, label }
  useEffect(() => {
    const onArcade = (e) => {
      setBack(e.detail ?? null);
      clearTimeout(bootTimer.current);
      setPower("on");
      setView("arcade");
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const el = root.current;
          if (!el) return;
          const top = document.querySelector(".pocket-top")?.getBoundingClientRect().bottom ?? 56;
          window.scrollTo({ top: Math.round(scrollY + el.getBoundingClientRect().top - top - 6), behavior: "instant" });
        }),
      );
    };
    addEventListener("pocket:arcade", onArcade);
    return () => removeEventListener("pocket:arcade", onArcade);
  }, []);

  // The header's Back goes one level at a time: game → arcade → the machine's desktop → the
  // room; and once the machine is off, back to the chapter that sent the visitor here.
  useBack("Power off", powerOff, power !== "off");
  useBack("Back to desktop", () => setView("home"), power === "on" && view !== "home" && view !== "game");
  useBack("Back to arcade", leaveGame, power === "on" && view === "game");
  useBack(
    back?.label ?? "",
    () => {
      const from = back.from;
      setBack(null);
      jumpToChapter(from);
    },
    !!back && power === "off",
  );

  // the screen takes the focus when it changes (the control that was tapped has usually gone)
  useEffect(() => {
    if (power !== "on") return;
    const g = glass.current;
    const target = view === "game" ? canvas.current : view === "terminal" ? termLog.current : g?.querySelector("button, [tabindex]");
    target?.focus({ preventScroll: true });
  }, [power, view, a.gameId]);

  // the idle or paused frame: when a game opens, when it stops, and whenever the glass resizes
  useEffect(() => {
    if (view !== "game" || !current) return undefined;
    a.draw("TAP TO START");
    // a running game keeps drawing itself: it only needs its backing store refitted
    const ro = new ResizeObserver(() => (a.statusRef.current === "playing" ? a.fit() : a.draw("TAP TO START")));
    if (canvas.current) ro.observe(canvas.current);
    document.fonts?.ready.then(() => a.statusRef.current === "ready" && viewRef.current === "game" && a.draw("TAP TO START"));
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, current, status]);

  // a machine scrolled out of sight pauses its game (hidden tab and blur are the controller's)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => !e.isIntersecting && a.pause(), { threshold: 0.05 });
    if (root.current) io.observe(root.current);
    return () => io.disconnect();
  }, [a.pause]);
  useEffect(
    () => () => {
      clearTimeout(bootTimer.current);
      clearTimeout(settleTimer.current);
    },
    [],
  );

  // read-only probe for automated tests; nothing here can change state
  const probeRef = useRef(a.probe);
  probeRef.current = a.probe;
  useEffect(() => {
    if (!navigator.webdriver) return undefined;
    window.__pocketArcade = () => ({ power: powerRef.current, view: viewRef.current, ...probeRef.current(), loops: arcadeLoops() });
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
    if (view === "game") a.keyDown(e);
  };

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
  const sel = projects[file] ?? projects[0];

  return (
    <div
      ref={root}
      className={`pocket-crt${open ? " is-open" : ""}`}
      data-pm=""
      data-power={power}
      data-view={on ? view : undefined}
      onKeyDown={onKeyDown}
      onKeyUp={a.keyUp}
    >
      <div className="pocket-crt-view">
        <div className="pocket-crt-camera">
          <PocketArt
            name="workshop"
            width={941}
            height={1672}
            alt="An old beige computer with a dark curved screen on a lamp-lit workshop bench, a keyboard and an open sketchbook in front of it"
          />
          {/* the lamp's light on the bench, dust in it, and the tube's faint glow: decoration only */}
          <span className="pocket-glow pocket-glow-bench" aria-hidden="true" />
          <span className="pocket-crt-glow" aria-hidden="true" />
          <Fx kind="dust" className="pocket-crt-dust" opts={{ n: 26, depth: 3, speed: 5, angle: 70, size: [0.9, 2.6], alpha: 0.5, sway: 12, parallax: 30, rgb: "255,214,150" }} />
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
                <div className="pocket-os-grid is-programs" role="group" aria-label="Programs">
                  {PROGRAMS.map((pr) => (
                    <button key={pr.id} type="button" data-program={pr.id} onClick={() => go(pr.id)}>
                      <span className="pocket-os-glyph" aria-hidden="true">
                        {pr.glyph}
                      </span>
                      {pr.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {on && view === "arcade" && (
              <div className="pocket-os">
                <p className="pocket-os-bar">
                  <span>ARCADE</span>
                  <span>{a.games.length} games</span>
                </p>
                <div className="pocket-os-grid is-games" role="group" aria-label="Games">
                  {a.games.map((g) => (
                    <button key={g.id} type="button" data-game={g.id} onClick={() => openGame(g)}>
                      {g.title}
                      <small>Best {a.best[g.id] ?? 0}</small>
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

            {/* C:\CASEFILES: every real project as a directory entry; the bench shows the chosen one */}
            {on && view === "files" && (
              <div className="pocket-os">
                <p className="pocket-os-bar">
                  <span>C:\CASEFILES</span>
                  <span>{projects.length} files</span>
                </p>
                <ul className="pocket-dir" aria-label="Case files">
                  {projects.map((f, i) => (
                    <li key={f.slug}>
                      <button type="button" aria-pressed={i === file} onClick={() => setFile(i)}>
                        <span>{fileName(f.slug)}</span>
                        <span>{f.featured ? "DOC" : "TXT"}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {on && view === "readme" && (
              <div className="pocket-term pocket-readme" tabIndex={0} role="document" aria-label="README.TXT">
                <p className="pocket-tl pocket-tl-cmd">README.TXT</p>
                <p className="pocket-tl">
                  This machine belongs to {person.name}, {person.role.toLowerCase()}, {person.location}.
                </p>
                <p className="pocket-tl">{about.body[1]}</p>
                <p className="pocket-tl">TERMINAL answers a few plain commands. ARCADE holds four small original games. CASE FILES lists the real projects.</p>
                <p className="pocket-tl">{person.availability}.</p>
                <p className="pocket-tl pocket-tl-sys">-- end of file --</p>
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
                {...a.canvasPointer}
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
                    {status === "ready" ? current.blurb : status === "paused" ? `Paused. ${label}` : `${label} ${a.note}`.trim()}
                  </span>
                  <span className="pocket-deck-best">Best {a.best[current.id] ?? 0}</span>
                </p>
                <div className={`pocket-pad pocket-pad-${current.touch.length}`} role="group" aria-label="Game controls">
                  {current.touch.map((name) => (
                    <button key={name} type="button" className="pocket-pad-btn" data-control={name} aria-label={`Hold: ${padName(current, name)}`} {...a.hold(name)}>
                      {padGlyph(current, name) === "●" ? "Fire" : padGlyph(current, name)}
                    </button>
                  ))}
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

            {on && view === "files" && (
              <div className="pocket-deck-file" aria-live="polite">
                <p className="pocket-deck-file-title">{sel.title}</p>
                <p className="pocket-deck-file-meta">
                  {sel.kind}
                  {sel.status ? ` · ${sel.status}` : ""}
                </p>
                <p>{sel.summary}</p>
                <p className="pocket-deck-file-links">
                  <a href={`#file-${sel.slug}`}>Open in the archives</a>
                  {sel.live && <PocketLink href={sel.live}>Live site</PocketLink>}
                  {sel.github && <PocketLink href={sel.github}>Source</PocketLink>}
                </p>
              </div>
            )}

            {on && view === "readme" && (
              <p className="pocket-deck-file-links">
                <a href={site.resume} download>
                  RESUME.PDF
                </a>
                <a href="#archives">The archives</a>
                <a href="#epilogue">Contact</a>
              </p>
            )}

            <div className="pocket-deck-row">
              {on && view === "game" && current && (
                <>
                  {/* one button for the whole life of a game (Start → Pause ⇄ Resume → Restart), so
                      the keyboard focus that pressed it is never left on a control that vanished */}
                  <button type="button" className="is-primary" onClick={a.toggle}>
                    {status === "ready" ? "Start" : playing ? "Pause" : status === "paused" ? "Resume" : "Restart"}
                  </button>
                  {(playing || status === "paused") && (
                    <button type="button" onClick={a.start}>
                      Restart
                    </button>
                  )}
                  {current.id === "retro-grand-prix" && (
                    <button type="button" aria-pressed={assist} onClick={toggleAssist}>
                      Auto gas
                    </button>
                  )}
                  <button type="button" onClick={leaveGame}>
                    Games
                  </button>
                </>
              )}
              {on && view !== "home" && view !== "game" && (
                <button type="button" onClick={() => go("home")}>
                  Home
                </button>
              )}
              <button type="button" className="pocket-deck-off" onClick={powerOff}>
                Power off
              </button>
            </div>

            {on && view === "game" && current && <p className="pocket-deck-help">{TOUCH_HELP[current.id] ?? current.help}</p>}
            {on && view === "home" && <p className="pocket-deck-help">Four programs, as on the big screen: a terminal, four small original games, the case files and a read-me.</p>}
            {on && view === "arcade" && <p className="pocket-deck-help">Pick a game on the screen. Best scores stay in this browser. Sounds play only if sound is on.</p>}
            {back && (
              <p className="pocket-deck-file-links">
                <a href={`#${back.from}`} onClick={() => setBack(null)}>
                  ← {back.label}
                </a>
              </p>
            )}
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
