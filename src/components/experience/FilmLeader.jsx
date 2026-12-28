import { useEffect, useRef, useState } from "react";
import { person, film } from "../../content.js";
import { useStore, session, KEYS } from "../../lib/store.js";
import { experienceStore, showStartPanel, startLeader, enterStory } from "../../lib/experience.js";
import { isReduced } from "../../motion/preferences.js";
import { enableSound, disableSound, playLeader, stopLeader } from "../../audio/audioEngine.js";

// Chapter 00: entrance + mechanical film leader. Client-only overlay; the page underneath is
// complete, prerendered HTML and is never gated on this. Timings follow brief §2:
//   0–300 fade to leader · 300–1300 "3" · 1300–2300 "2" · 2300–3300 "1" · 3300–3550 gate · fade
const GATE = 3300;
const END = 3550;
const SLOW_MS = 4000;

function shouldOpen() {
  if (isReduced()) return false;
  if (location.hash) return false;
  // back/forward restores content, never the overlay
  if (performance.getEntriesByType?.("navigation")[0]?.type === "back_forward") return false;
  return !session.get(KEYS.intro);
}

// Real progress: hero plate, character cutout and the display font.
function watchAssets(signal, onProgress) {
  const imgs = [document.querySelector(".world-wanderer .plate-img"), document.querySelector(".wanderer-figure img")].filter(Boolean);
  const jobs = [
    ...imgs.map((img) => (img.complete ? Promise.resolve() : img.decode().catch(() => {}))),
    document.fonts ? document.fonts.load('500 1em "Cormorant Garamond Variable"').catch(() => {}) : Promise.resolve(),
  ];
  let done = 0;
  onProgress(0, jobs.length);
  return Promise.all(
    jobs.map((j) =>
      j.then(() => {
        if (!signal.aborted) onProgress(++done, jobs.length);
      }),
    ),
  );
}

export default function FilmLeader() {
  const state = useStore(experienceStore, (s) => s.state);
  const dialog = useRef(null);
  const [progress, setProgress] = useState({ done: 0, total: 3 });
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  const [digit, setDigit] = useState(3);
  const [phase, setPhase] = useState("fade"); // fade | count | gate
  const raf = useRef(0);
  const leaderT0 = useRef(null);
  const visible = state === "idle" || state === "leader";

  // boot: decide whether the overlay opens, then lift the pre-paint cover
  useEffect(() => {
    window.__unfinishedBooted = true;
    if (shouldOpen()) showStartPanel();
    else {
      enterStory(false);
      document.documentElement.classList.remove("intro-pending");
    }
    const onShow = (e) => e.persisted && finish(false);
    addEventListener("pageshow", onShow);
    return () => removeEventListener("pageshow", onShow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // asset readiness while the start panel is up; abortable so a late load can't reopen anything
  useEffect(() => {
    if (state !== "idle") return undefined;
    const ac = new AbortController();
    setSlow(false);
    const slowTimer = setTimeout(() => !ac.signal.aborted && setSlow(true), SLOW_MS);
    watchAssets(ac.signal, (done, total) => setProgress({ done, total })).then(() => {
      if (!ac.signal.aborted) setReady(true);
    });
    return () => {
      ac.abort();
      clearTimeout(slowTimer);
    };
  }, [state]);

  // modal open/close follows the experience state
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (visible && !d.open) d.showModal();
    if (!visible && d.open) d.close();
    document.documentElement.classList.remove("intro-pending");
  }, [visible]);

  // countdown on the monotonic clock; the CSS sweep turns once per second
  useEffect(() => {
    if (state !== "leader") return undefined;
    const t0 = leaderT0.current ?? performance.now(); // same clock the audio cues were scheduled on
    setPhase("fade");
    setDigit(3);
    const loop = (now) => {
      const t = now - t0;
      if (t >= END) return finish(true);
      setPhase(t < 300 ? "fade" : t < GATE ? "count" : "gate");
      setDigit(t < 1300 ? 3 : t < 2300 ? 2 : 1);
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  function finish(animate) {
    cancelAnimationFrame(raf.current);
    stopLeader();
    session.set(KEYS.intro, "1");
    enterStory(animate && !isReduced());
  }

  const begin = async (withSound) => {
    if (withSound) await enableSound({ music: false });
    else disableSound();
    if (isReduced()) return finish(false);
    leaderT0.current = performance.now();
    startLeader();
    if (withSound) playLeader(leaderT0.current);
  };

  const skip = () => finish(false);

  return (
    <dialog
      ref={dialog}
      className={`film-overlay state-${state} phase-${phase}`}
      aria-label={state === "leader" ? "Film countdown" : `${film.title}: opening`}
      onCancel={(e) => {
        e.preventDefault();
        skip();
      }}
    >
      {state === "idle" && (
        <div className="start-panel">
          <div className="aperture" aria-hidden="true">
            <span />
          </div>
          <p className="meta start-kicker">A film in progress</p>
          <p className="start-title">{film.title}</p>
          <p className="start-name">{person.name}</p>
          <div className="start-actions">
            <button type="button" className="btn btn-solid start-begin" onClick={() => begin(true)} disabled={!ready && !slow} autoFocus>
              Begin film with sound
            </button>
            <div className="start-secondary">
              <button type="button" className="btn" onClick={() => begin(false)} disabled={!ready && !slow}>
                Enter silently
              </button>
              <button type="button" className="btn" onClick={skip}>
                Skip intro
              </button>
              <a className="btn" href="/recruiter/">
                Recruiter view
              </a>
            </div>
          </div>
          <p className="start-status meta" role="status">
            {ready
              ? "Opening scene ready."
              : slow
                ? "Taking longer than usual. You can start anyway, or skip."
                : `Preparing opening scene · ${progress.done} of ${progress.total}`}
          </p>
        </div>
      )}
      {state === "leader" && (
        <div className="leader">
          <div className="leader-ring" aria-hidden="true">
            <span className="leader-sweep" />
            <span className="leader-cross" />
            <span className="leader-digit">{phase === "gate" ? "" : digit}</span>
          </div>
          <p className="sr-only" aria-live="off">
            Countdown
          </p>
          <button type="button" className="btn leader-skip" onClick={skip}>
            Skip intro
          </button>
        </div>
      )}
    </dialog>
  );
}
