import { useEffect, useRef, useState } from "react";
import { film, site } from "../../content.js";
import { useStore } from "../../lib/store.js";
import { chapterStore } from "../../lib/chapter.js";
import { motionStore, setReducedMotion } from "../../motion/preferences.js";
import GraphicsSetting from "../experience/GraphicsSetting.jsx";
import { audioStore, toggleSound } from "../../audio/audioEngine.js";
import { backStore, goBack } from "../../lib/back.js";
import { jumpToChapter } from "./usePocketScroll.js";

// The one piece of chrome: a sticky bar with Back, the title, where you are (03 / 07 and a
// hairline of progress), Next, sound, and the chapter menu. The menu is a plain disclosure, not a
// modal: Escape or a tap outside closes it, choosing a chapter closes it and follows the link.
//
// Back is always there and always one step: out of whatever is open (a game, a program, the
// computer: lib/back.js), otherwise to the previous chapter. Back and Next land on the chapter
// itself, past its way in, at once; the jump is a real history entry, so the browser's own Back
// returns from it.
export default function PocketNav() {
  const active = useStore(chapterStore, (s) => s.id);
  const sound = useStore(audioStore);
  const motion = useStore(motionStore);
  const way = useStore(backStore);
  const [open, setOpen] = useState(false);
  const button = useRef(null);
  const menu = useRef(null);
  const list = film.chapters;
  const i = Math.max(0, list.findIndex((c) => c.id === active));
  const prev = list[i - 1];
  const next = list[i + 1];
  const back = () => {
    setOpen(false);
    if (!goBack() && prev) jumpToChapter(prev.id);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      setOpen(false);
      button.current?.focus({ preventScroll: true });
    };
    const onDown = (e) => {
      if (menu.current?.contains(e.target) || button.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <>
      <header className={`pocket-top${way.label ? " has-way-back" : ""}`}>
        <button
          type="button"
          className="pocket-top-btn pocket-back js-only"
          onClick={back}
          disabled={!way.label && !prev}
          aria-label={way.label ?? (prev ? `Back: ${prev.label}` : "Back (this is the first chapter)")}
        >
          <span aria-hidden="true">←</span>
          <span className="pocket-back-label" aria-hidden="true">
            {way.label ?? "Back"}
          </span>
        </button>
        <a className="pocket-brand" href="#wanderer" aria-label={`${film.title}: back to the beginning`}>
          {film.title}
        </a>
        <p className="pocket-count">
          <span aria-hidden="true">
            {list[i].no} / {String(list.length).padStart(2, "0")}
          </span>
          <span className="sr-only">
            Chapter {i + 1} of {list.length}: {list[i].label}
          </span>
        </p>
        <button
          type="button"
          className="pocket-top-btn pocket-next js-only"
          onClick={() => {
            setOpen(false);
            if (next) jumpToChapter(next.id);
          }}
          disabled={!next}
          aria-label={next ? `Next: ${next.label}` : "Next (this is the last chapter)"}
        >
          <span aria-hidden="true">→</span>
        </button>
        <button
          type="button"
          className="pocket-top-btn pocket-sound js-only"
          aria-pressed={sound.on}
          onClick={() => toggleSound()}
        >
          <SoundIcon on={sound.on} />
          <span>{sound.on ? "Sound on" : "Sound off"}</span>
        </button>
        <button
          ref={button}
          type="button"
          className="pocket-top-btn pocket-chapters js-only"
          aria-expanded={open}
          aria-controls="pocket-menu"
          onClick={() => setOpen((v) => !v)}
        >
          Chapters
        </button>
        <span className="pocket-progress" aria-hidden="true">
          <span />
        </span>
      </header>

      <nav id="pocket-menu" ref={menu} className="pocket-menu" aria-label="Chapters" hidden={!open}>
        <ol>
          {list.map((c) => (
            <li key={c.id}>
              <a href={`#${c.id}`} aria-current={c.id === active ? "location" : undefined} onClick={() => setOpen(false)}>
                <span className="pocket-menu-no">{c.no}</span>
                <span className="pocket-menu-label">{c.label}</span>
                <span className="pocket-menu-short">{c.short}</span>
              </a>
            </li>
          ))}
        </ol>
        <div className="pocket-menu-more">
          <a href="/recruiter/" className="pocket-menu-recruiter">
            Recruiter view <span aria-hidden="true">→</span>
          </a>
          <a href={site.resume}>Résumé (PDF)</a>
          <button type="button" aria-pressed={motion.reduced} onClick={() => setReducedMotion(!motion.reduced)}>
            <span className="pocket-check" aria-hidden="true" />
            Reduce motion
          </button>
        </div>
        <GraphicsSetting className="pocket-gfx" />
        {sound.blocked && <p className="pocket-menu-note">The browser blocked audio. The story continues silently.</p>}
      </nav>
    </>
  );
}

function SoundIcon({ on }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none" />
      {on ? (
        <>
          <path d="M15.5 9a4 4 0 0 1 0 6" />
          <path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
        </>
      ) : (
        <path d="M16 9.5l5 5M21 9.5l-5 5" />
      )}
    </svg>
  );
}
