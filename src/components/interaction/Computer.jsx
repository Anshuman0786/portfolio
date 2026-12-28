import { useBack } from "../../lib/back.js";
import { useEffect, useRef, useState } from "react";
import { isReduced } from "../../motion/preferences.js";
import { person, about, projects, site } from "../../content.js";
import { sfx } from "../../audio/audioEngine.js";
import Terminal from "./Terminal.jsx";
import ArcadeScreen from "./ArcadeScreen.jsx";

// The workshop computer, rendered inside the painted CRT glass. It behaves like a small machine
// of its era: a power-on self test that counts its memory, then WORKSHOP/OS, an original
// single-tasking desktop in amber phosphor: a menu bar with a clock, program icons, and windows
// with striped title bars and a close box. Programs: Terminal, Arcade (all four games run here),
// Case Files and Read Me. The parent decides when the machine is on (the camera has reached the
// glass); switching off collapses the picture to a line, the way a tube does.
const MEM_K = 640;
const POST = ["WKS-286 SYSTEM BIOS  v1.02", "(c) Workshop Bench Electronics", ""];
const DRIVES = ["Drive A: 1.44M floppy . . . . ready", "Drive C: CASEFILES  . . . . . ready", "", "Starting WORKSHOP/OS . . ."];
const PROGRAMS = [
  { id: "terminal", label: "Terminal", hint: "command line", glyph: "term" },
  { id: "arcade", label: "Arcade", hint: "4 games", glyph: "pad" },
  { id: "files", label: "Case Files", hint: `${projects.length} files`, glyph: "folder" },
  { id: "readme", label: "Read Me", hint: "1 page", glyph: "doc" },
];
const TITLES = { terminal: "TERMINAL", arcade: "ARCADE", files: "C:\\CASEFILES", readme: "README.TXT" };

// 1-bit icons drawn on a 16×16 grid (original pixel art)
const GLYPHS = {
  term: "M1 2h14v12H1z M3 5l3 2.5L3 10 M8 10h4",
  pad: "M2 6h12v6H2z M5 8v2 M4 9h2 M10.5 8.5h1 M12 10h1 M6 6V3h4v3",
  folder: "M1 4h5l1.5 2H15v8H1z M1 7h14",
  doc: "M3 1h7l3 3v11H3z M10 1v3h3 M5 7h6 M5 9.5h6 M5 12h4",
  power: "M8 2v6 M4.6 4.2a5 5 0 1 0 6.8 0",
};
function Glyph({ name }) {
  return (
    <svg className="os-glyph" viewBox="0 0 16 16" width="34" height="34" aria-hidden="true" shapeRendering="crispEdges">
      <path d={GLYPHS[name]} fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="miter" />
    </svg>
  );
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 20_000);
    return () => clearInterval(id);
  }, []);
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return (
    <time className="os-clock" dateTime={`${hh}:${mm}`}>
      {hh}:{mm}
    </time>
  );
}

export default function Computer({ on, onPowerOff, focusKey = 0 }) {
  const [mode, setMode] = useState("off"); // off | boot | desktop | terminal | arcade | files | readme | down
  const [mem, setMem] = useState(0);
  const [lines, setLines] = useState(0);
  const icons = useRef(null);
  const last = useRef("terminal");

  useEffect(() => {
    if (!on) {
      setMode("off");
      return undefined;
    }
    if (isReduced()) {
      setMode("desktop");
      return undefined;
    }
    // power-on self test: the memory count runs up, the drives answer, the system starts (≈ 1.1 s)
    setMode("boot");
    setMem(0);
    setLines(0);
    const timers = [];
    for (let i = 1; i <= 8; i++) timers.push(setTimeout(() => setMem(Math.round((MEM_K * i) / 8)), 60 + i * 55));
    DRIVES.forEach((_, i) => timers.push(setTimeout(() => setLines(i + 1), 560 + i * 120)));
    timers.push(setTimeout(() => setMode((m) => (m === "boot" ? "desktop" : m)), 1100));
    return () => timers.forEach(clearTimeout);
  }, [on, focusKey]);

  // the desktop takes the keyboard when it appears: on the icon of the program just closed
  useEffect(() => {
    if (mode !== "desktop") return;
    const root = icons.current;
    (root?.querySelector(`[data-program="${last.current}"]`) ?? root?.querySelector(".os-icon"))?.focus({ preventScroll: true });
  }, [mode]);

  const open = (id) => {
    sfx("click");
    last.current = id;
    setMode(id);
  };
  const close = () => setMode("desktop");
  useBack("Back to the desktop", close, on && !!TITLES[mode]);
  const shutDown = () => {
    if (isReduced()) return onPowerOff();
    setMode("down");
    setTimeout(onPowerOff, 320);
  };

  // Escape inside a program closes its window first; the room is one more Escape away
  const onKeyDown = (e) => {
    if (e.key === "Escape" && TITLES[mode] && !e.defaultPrevented) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
    // arrow keys walk the icon grid, as they would on the real thing
    if (mode === "desktop" && /^Arrow/.test(e.key) && e.target.classList?.contains("os-icon")) {
      const list = [...icons.current.querySelectorAll(".os-icon")];
      const i = list.indexOf(e.target);
      const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
      e.preventDefault();
      list[(i + step + list.length) % list.length].focus({ preventScroll: true });
    }
  };

  if (mode === "off") return null;
  const program = TITLES[mode] ? mode : null;
  return (
    <div className={`os is-${mode}${program ? " is-program" : ""}`} onKeyDown={onKeyDown}>
      {mode === "boot" && (
        <button type="button" className="os-boot" onClick={() => setMode("desktop")} aria-label="Skip start-up">
          {POST.map((l, i) => (
            <span key={i}>{l || "\u00a0"}</span>
          ))}
          <span>
            Memory test: {String(mem).padStart(3, "0")}K {mem >= MEM_K ? "OK" : ""}
          </span>
          {DRIVES.slice(0, lines).map((l, i) => (
            <span key={`d${i}`}>{l || "\u00a0"}</span>
          ))}
          <span className="caret" aria-hidden="true" />
        </button>
      )}

      {(mode === "desktop" || program) && (
        <>
          <p className="os-bar">
            <span className="os-mark" aria-hidden="true" />
            <span className="os-name">WORKSHOP/OS</span>
            <span className="os-user">{person.firstName.toUpperCase()}</span>
            <span className="os-fill" aria-hidden="true" />
            <Clock />
          </p>

          {mode === "desktop" && (
            <div className="os-desktop">
              <div className="os-icons" role="group" aria-label="Programs" ref={icons}>
                {PROGRAMS.map((p) => (
                  <button key={p.id} type="button" className="os-icon" data-program={p.id} onClick={() => open(p.id)}>
                    <Glyph name={p.glyph} />
                    <span className="os-icon-label">{p.label}</span>
                    <small>{p.hint}</small>
                  </button>
                ))}
              </div>
              <p className="os-foot">
                <span className="os-free">{MEM_K}K OK · 4 programs</span>
                <button type="button" className="crt-btn os-power" onClick={shutDown}>
                  Power off
                </button>
              </p>
            </div>
          )}

          {program && (
            <section className={`os-window os-window-${program}`} aria-label={`${TITLES[program]} window`}>
              <header className="os-title">
                <button type="button" className="os-close" onClick={close} aria-label={`Close ${TITLES[program]}, back to the desktop`}>
                  <span aria-hidden="true" />
                </button>
                <span className="os-title-text">{TITLES[program]}</span>
              </header>
              <div className="os-body">
                {program === "terminal" && <Terminal onExit={close} onArcade={() => open("arcade")} autoFocus />}
                {program === "arcade" && <ArcadeScreen hostId="crt" active={on} onBack={close} backLabel="Desktop" />}
                {program === "files" && <CaseFiles />}
                {program === "readme" && <ReadMe />}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

// C:\CASEFILES: a directory listing of the real projects; each entry opens its file in the archives.
function CaseFiles() {
  const [sel, setSel] = useState(0);
  const first = useRef(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  const p = projects[sel];
  const name = (slug) => slug.replace(/-/g, "_").toUpperCase().slice(0, 12);
  return (
    <div className="os-casefiles">
      <ul className="os-dir" aria-label="Case files">
        {projects.map((f, i) => (
          <li key={f.slug}>
            <button ref={i === 0 ? first : undefined} type="button" aria-pressed={i === sel} onClick={() => setSel(i)}>
              <span className="os-dir-name">{name(f.slug)}</span>
              <span className="os-dir-ext">{f.featured ? "DOC" : "TXT"}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="os-preview" aria-live="polite">
        <p className="os-preview-title">{p.title}</p>
        <p className="meta">
          {p.kind}
          {p.status ? ` · ${p.status}` : ""}
        </p>
        <p>{p.summary}</p>
        <p className="os-preview-stack">{p.tech.join(" · ")}</p>
        <p className="os-preview-links">
          <a href={p.featured ? `#file-${p.slug}` : "#file-on-file"}>Open in the archives</a>
          {p.live && (
            <a href={p.live} target="_blank" rel="noopener noreferrer">
              Live site<span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
          {p.github && (
            <a href={p.github} target="_blank" rel="noopener noreferrer">
              Source<span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </p>
      </div>
    </div>
  );
}

function ReadMe() {
  const ref = useRef(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <div className="os-readme-text" tabIndex={0} ref={ref}>
      <p>README.TXT</p>
      <p>
        This machine belongs to {person.name}, {person.role.toLowerCase()}, {person.location}.
      </p>
      <p>{about.body[1]}</p>
      <p>
        TERMINAL answers a few plain commands. ARCADE holds four small original games: steer with the arrow keys or A/D,
        P pauses, Esc closes a window.
      </p>
      <p>
        <a href={site.resume} download>
          RESUME.PDF
        </a>{" "}
        is on drive C. {person.availability}.
      </p>
      <p>-- end of file --</p>
    </div>
  );
}
