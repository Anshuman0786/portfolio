import { useEffect, useRef, useState } from "react";
import { film, discoveries as DISCOVERY_LIST } from "../../content.js";
import { useStore } from "../../lib/store.js";
import { chapterStore } from "../../motion/timeline.js";
import { motionStore, setReducedMotion } from "../../motion/preferences.js";
import GraphicsSetting from "./GraphicsSetting.jsx";
import { audioStore, toggleSound, setVolume } from "../../audio/audioEngine.js";
import { discoveryStore, resetDiscoveries, TOTAL_DISCOVERIES } from "../../lib/discoveries.js";
import { replayOpening } from "../../lib/experience.js";
import { closeFocus } from "../../motion/focus.js";
import { backStore, goBack } from "../../lib/back.js";

// Persistent minimal top bar: wordmark, Back, Chapters (drawer), Next, sound, recruiter view.
// Back is one step, always: out of whatever is open (a game, a program, a focused object: see
// lib/back.js), otherwise to the previous chapter. Back and Next between chapters are ordinary
// links, so each jump is a history entry and the reel lands on the chapter's reading beat.
export default function ChapterNav() {
  const active = useStore(chapterStore, (s) => s.id);
  const chapter = film.chapters.find((c) => c.id === active) ?? film.chapters[0];
  const sound = useStore(audioStore);
  const way = useStore(backStore);
  const at = Math.max(0, film.chapters.findIndex((c) => c.id === chapter.id));
  const prev = film.chapters[at - 1];
  const next = film.chapters[at + 1];
  const [open, setOpen] = useState(false);
  const dialog = useRef(null);
  const opener = useRef(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // "M" toggles sound anywhere except while typing or playing the game.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "m" && e.key !== "M") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t.closest?.("input, textarea, select, [contenteditable], canvas, [data-keys]")) return;
      toggleSound();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <header className="topbar">
        <a className="wordmark" href="#wanderer" aria-label="The Unfinished: back to the beginning">
          The Unfinished
        </a>
        <nav className="topbar-actions" aria-label="Site">
          {way.label ? (
            <button type="button" className="topbar-btn step-btn back-btn js-only" onClick={() => goBack()}>
              <span aria-hidden="true">←</span> {way.label}
            </button>
          ) : prev ? (
            <a className="topbar-btn step-btn back-btn js-only" href={`#${prev.id}`} aria-label={`Back: ${prev.label}`}>
              <span aria-hidden="true">←</span> Back
            </a>
          ) : (
            <span className="topbar-btn step-btn back-btn is-off js-only" aria-disabled="true">
              <span aria-hidden="true">←</span> Back
            </span>
          )}
          <button
            ref={opener}
            type="button"
            className="topbar-btn chapters-btn js-only"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls="chapter-drawer"
            onClick={() => {
              closeFocus({ instant: true });
              setOpen(true);
            }}
          >
            <span className="chapters-label">Chapters</span>
            <span className="chapters-current" aria-hidden="true">
              {chapter.no} · {chapter.label}
            </span>
            <span className="sr-only">, current: {chapter.label}</span>
          </button>
          {next ? (
            <a className="topbar-btn step-btn next-btn js-only" href={`#${next.id}`} aria-label={`Next: ${next.label}`}>
              Next <span aria-hidden="true">→</span>
            </a>
          ) : (
            <span className="topbar-btn step-btn next-btn is-off js-only" aria-disabled="true">
              Next <span aria-hidden="true">→</span>
            </span>
          )}
          <button
            type="button"
            className="topbar-btn sound-btn js-only"
            aria-pressed={sound.on}
            onClick={() => toggleSound()}
            title="Toggle sound (M)"
          >
            <SoundIcon on={sound.on} />
            <span>{sound.on ? "Sound on" : "Sound off"}</span>
          </button>
          <a className="topbar-btn no-js-only" href="#archives">
            Work
          </a>
          <a className="topbar-btn recruiter-btn" href="/recruiter/">
            Recruiter view
          </a>
        </nav>
      </header>

      <ReelBar active={active} openDrawer={() => {
        closeFocus({ instant: true });
        setOpen(true);
      }} />

      <dialog
        id="chapter-drawer"
        ref={dialog}
        className="drawer"
        aria-label="Chapters and settings"
        onClose={() => {
          setOpen(false);
          opener.current?.focus({ preventScroll: true });
        }}
        onClick={(e) => e.target === dialog.current && setOpen(false)}
      >
        <DrawerBody active={active} close={() => setOpen(false)} />
      </dialog>
    </>
  );
}

// The portrait film's navigation: a thumb-height reel at the foot of the frame. Previous and next
// chapter on either side, the current chapter in the middle (it opens the reel index), and a
// thin line of film above it that fills as the story plays. It is viewport chrome, never moved
// by the camera; the wide cut does not show it.
function ReelBar({ active, openDrawer }) {
  const progress = useStore(chapterStore, (s) => s.progress);
  const list = film.chapters;
  const i = Math.max(0, list.findIndex((c) => c.id === active));
  const prev = list[i - 1];
  const next = list[i + 1];
  const done = (i + Math.min(1, Math.max(0, progress))) / list.length;
  return (
    <nav className="reel-bar js-only" aria-label="Chapters">
      <span className="reel-line" aria-hidden="true">
        <span style={{ transform: `scaleX(${done.toFixed(3)})` }} />
        {list.map((c, n) => (
          <i key={c.id} style={{ left: `${(n / list.length) * 100}%` }} />
        ))}
      </span>
      {prev ? (
        <a className="reel-step" href={`#${prev.id}`} aria-label={`Previous chapter: ${prev.label}`}>
          <span aria-hidden="true">‹</span>
        </a>
      ) : (
        <span className="reel-step is-off" aria-hidden="true">
          ‹
        </span>
      )}
      <button type="button" className="reel-now" onClick={openDrawer} aria-haspopup="dialog">
        <span className="reel-no" aria-hidden="true">
          {list[i].no}
        </span>
        <span className="reel-label">{list[i].label}</span>
        <span className="sr-only">: open the chapter list</span>
      </button>
      {next ? (
        <a className="reel-step" href={`#${next.id}`} aria-label={`Next chapter: ${next.label}`}>
          <span aria-hidden="true">›</span>
        </a>
      ) : (
        <span className="reel-step is-off" aria-hidden="true">
          ›
        </span>
      )}
    </nav>
  );
}

function DrawerBody({ active, close }) {
  const sound = useStore(audioStore);
  const motion = useStore(motionStore);
  const found = useStore(discoveryStore);

  const go = (e, id) => {
    // let the dialog close first so focus returns to the page, then follow the anchor
    e.preventDefault();
    close();
    closeFocus({ instant: true }); // a focused object closes first, then the reel jumps
    requestAnimationFrame(() => {
      const target = document.getElementById(id);
      if (!target) return;
      history.pushState(null, "", `#${id}`);
      target.scrollIntoView({ behavior: "instant", block: "start" });
      const heading = target.querySelector("h1, h2");
      if (!heading) return;
      heading.setAttribute("tabindex", "-1");
      // the reel reveals the stage on its next frame (a hidden stage can't take focus): focus
      // after it, and retry once if the stage is still settling
      const focusIt = (tries) => {
        heading.focus({ preventScroll: true });
        if (document.activeElement !== heading && tries > 0) requestAnimationFrame(() => focusIt(tries - 1));
      };
      requestAnimationFrame(() => requestAnimationFrame(() => focusIt(10)));
    });
  };

  return (
    <div className="drawer-inner">
      <div className="drawer-head">
        <p className="meta">Reel index</p>
        <button type="button" className="btn btn-quiet drawer-close" onClick={close}>
          Close
        </button>
      </div>
      <ol className="drawer-chapters">
        {film.chapters.map((c) => (
          <li key={c.id}>
            <a href={`#${c.id}`} aria-current={c.id === active ? "true" : undefined} onClick={(e) => go(e, c.id)}>
              <span className="drawer-no">{c.no}</span>
              <span className="drawer-label">{c.label}</span>
              <span className="drawer-short">{c.short}</span>
            </a>
          </li>
        ))}
      </ol>

      <section className="drawer-settings" aria-labelledby="settings-title">
        <h2 id="settings-title" className="meta">
          Settings
        </h2>
        <div className="setting">
          <button type="button" className="btn" aria-pressed={sound.on} onClick={() => toggleSound()}>
            {sound.on ? "Sound on" : "Sound off"}
          </button>
          <label className="volume">
            <span>Volume</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={sound.volume}
              onChange={(e) => setVolume(Number(e.target.value))}
            />
          </label>
        </div>
        {sound.blocked && <p className="setting-note">The browser blocked audio. The film continues silently.</p>}
        <p className="setting-note">
          Press <kbd>M</kbd> to toggle sound. Audio is never loaded until you turn it on.
        </p>
        <GraphicsSetting />
        <div className="setting">
          <button type="button" className="btn" aria-pressed={motion.reduced} onClick={() => setReducedMotion(!motion.reduced)}>
            Reduce motion
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              close();
              replayOpening();
            }}
          >
            Replay intro
          </button>
        </div>
        <div className="setting discoveries">
          <p>
            Discoveries: {found.length} of {TOTAL_DISCOVERIES}
            <span className="sr-only">. Found: {DISCOVERY_LIST.filter((d) => found.includes(d.id)).map((d) => d.label).join(", ") || "none"}</span>
          </p>
          <button type="button" className="btn btn-quiet" onClick={resetDiscoveries} disabled={!found.length}>
            Reset discoveries
          </button>
        </div>
        <p className="setting-note">Discoveries and best scores are stored only in this browser. Nothing you type is sent anywhere.</p>
      </section>
    </div>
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
