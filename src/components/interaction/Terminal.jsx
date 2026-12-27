import { useEffect, useRef, useState } from "react";
import { person, skills, projects, socials } from "../../content.js";
import { discover } from "../../lib/discoveries.js";
import { sfx } from "../../audio/audioEngine.js";

// A pretend shell. Commands are a fixed lookup table: no eval, no network, no navigation.
// Output is rendered as React text, so anything typed is escaped.
const github = socials.find((s) => s.label === "GitHub");
const featured = projects.filter((p) => p.featured);

const COMMANDS = {
  help: () => [
    "Available commands:",
    "  whoami     who is at this desk",
    "  skills     what the workshop runs on",
    "  projects   the case files",
    "  github     where the code lives",
    "  contact    how to reach me",
    "  clear      wipe the screen",
  ],
  whoami: () => [`${person.name}: ${person.role}`, `${person.location}. ${person.availability}.`],
  skills: () => skills.flatMap((g) => [`[${g.group}]`, `  ${g.items.join(" · ")}`]),
  projects: () => [
    ...featured.map((p, i) => `  ${String(i + 1).padStart(2, "0")}  ${p.title} (${p.kind})`),
    `  + ${projects.length - featured.length} more on file. Open The Archives for each case.`,
  ],
  github: () => [{ text: github.href, href: github.href }],
  contact: () => [{ text: person.email, href: `mailto:${person.email}` }],
  film: () => {
    discover("film");
    return ["INT. WORKSHOP. NIGHT.", "A cursor blinks on an unfinished line.", "It keeps blinking. That's the point.", "(clue logged)"];
  },
};
const CHIPS = ["help", "whoami", "skills", "projects", "github", "clear"];

let lineId = 0;
const line = (content, kind = "out") => ({ id: ++lineId, kind, content });

export default function Terminal({ powered = true, onPower }) {
  const [lines, setLines] = useState(() => [line("THE WORKSHOP · terminal ready. Type help, or pick a command below.", "sys")]);
  const [value, setValue] = useState("");
  const history = useRef([]);
  const cursor = useRef(-1);
  const log = useRef(null);

  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const run = (raw) => {
    const cmd = raw.trim().toLowerCase().slice(0, 40);
    if (!cmd) return;
    sfx("key");
    history.current = [cmd, ...history.current].slice(0, 20);
    cursor.current = -1;
    if (cmd === "clear") return setLines([]);
    const fn = Object.hasOwn(COMMANDS, cmd) ? COMMANDS[cmd] : null;
    const out = fn ? fn() : [`command not found: ${cmd}`, "Type help for the list."];
    setLines((prev) => [...prev, line(`$ ${cmd}`, "cmd"), ...out.map((o) => line(o, fn ? "out" : "err"))].slice(-80));
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const h = history.current;
      if (!h.length) return;
      e.preventDefault();
      cursor.current = Math.max(-1, Math.min(h.length - 1, cursor.current + (e.key === "ArrowUp" ? 1 : -1)));
      setValue(cursor.current === -1 ? "" : h[cursor.current]);
    }
  };

  return (
    <div className={`terminal${powered ? "" : " is-off"}`}>
      <div className="terminal-bar">
        <span className="meta">Workshop · tty1</span>
        <button type="button" className="tool terminal-power" aria-pressed={powered} onClick={onPower}>
          {powered ? "Power off" : "Power on"}
        </button>
      </div>
      <div ref={log} className="terminal-log" role="log" aria-live="polite" aria-label="Terminal output" tabIndex={0}>
        {powered ? (
          lines.map((l) => (
            <p key={l.id} className={`tl tl-${l.kind}`}>
              {typeof l.content === "string" ? (
                l.content
              ) : (
                <a href={l.content.href} target={l.content.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">
                  {l.content.text}
                </a>
              )}
            </p>
          ))
        ) : (
          <p className="tl tl-sys">Standby. Press Power on.</p>
        )}
      </div>
      <form
        className="terminal-form"
        onSubmit={(e) => {
          e.preventDefault();
          run(value);
          setValue("");
        }}
      >
        <label htmlFor="terminal-input" className="terminal-prompt">
          <span aria-hidden="true">$</span>
          <span className="sr-only">Command</span>
        </label>
        <input
          id="terminal-input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck="false"
          maxLength={40}
          disabled={!powered}
          placeholder={powered ? "type help" : ""}
        />
        <button type="submit" className="tool" disabled={!powered}>
          Run
        </button>
      </form>
      <div className="terminal-chips" aria-label="Suggested commands" role="group">
        {CHIPS.map((c) => (
          <button key={c} type="button" className="tool chip" disabled={!powered} onClick={() => run(c)}>
            {c}
          </button>
        ))}
      </div>
    </div>
  );
}
