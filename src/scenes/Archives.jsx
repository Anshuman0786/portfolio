import { useRef, useState } from "react";
import { projects, film } from "../content.js";
import Plate from "../components/experience/Plate.jsx";
import ProjectDossier from "../components/interaction/ProjectDossier.jsx";
import BoxSecret from "../components/interaction/BoxSecret.jsx";
import { useScene, scrollToScene } from "../motion/timeline.js";

// Chapter 04: the most important chapter. Real projects only; each file is
// overview → what was built → result → stack → evidence links.
const featured = projects.filter((p) => p.featured);
const onFile = projects.filter((p) => !p.featured);
const SLOTS = featured.length + (onFile.length ? 1 : 0);

const TRACK_FROM = 0.22;
const TRACK_TO = 0.8;
const TRACKS = {
  approach: [0, 0.14],
  drawer: [0.06, 0.18],
  index: [0.12, 0.22],
  rail: [0.18, 0.24],
  out: [0.86, 1, "linear"],
};
const clamp = (v) => Math.min(1, Math.max(0, v));
const smooth = (x) => x * x * (3 - 2 * x);
// stepped travel: each file holds still for half of its segment so it can be read
function travel(u) {
  const x = u * (SLOTS - 1);
  const i = Math.floor(x);
  const f = x - i;
  return Math.min(SLOTS - 1, i + smooth(clamp((f - 0.25) / 0.5))) / (SLOTS - 1 || 1);
}
const slotT = (i) => TRACK_FROM + (TRACK_TO - TRACK_FROM) * (i / (SLOTS - 1 || 1));

export default function Archives() {
  const ref = useRef(null);
  const track = useRef(null);
  const max = useRef(0);
  const [current, setCurrent] = useState(0);
  const currentRef = useRef(0);
  currentRef.current = current;
  const [open, setOpen] = useState(null);

  useScene(ref, "archives", TRACKS, {
    land: 0.24, // index and rail fully in; file 1 still at rest (travel holds until ≈0.244)
    onMeasure() {
      const el = track.current;
      if (el) max.current = Math.max(0, el.scrollWidth - el.parentElement.clientWidth);
    },
    onUpdate(t) {
      const u = clamp((t - TRACK_FROM) / (TRACK_TO - TRACK_FROM));
      const pos = travel(u);
      if (track.current) track.current.style.transform = `translate3d(${(-max.current * pos).toFixed(1)}px,0,0)`;
      const idx = Math.round(pos * (SLOTS - 1));
      setCurrent((c) => (c === idx ? c : idx));
    },
    onReset() {
      if (track.current) track.current.style.transform = "";
    },
    onFocus(target) {
      const slot = target.closest?.(".dossier-slot");
      if (!slot) return false;
      const i = Number(slot.dataset.slot);
      if (i !== currentRef.current) scrollToScene("archives", slotT(i));
      return true;
    },
  });

  const goTo = (i, e) => {
    const target = document.getElementById(i < featured.length ? `file-${featured[i].slug}` : "file-on-file");
    if (!document.documentElement.classList.contains("cine")) return; // native anchor jump
    e?.preventDefault();
    history.replaceState(null, "", `#${target?.id ?? "archives"}`);
    scrollToScene("archives", slotT(i));
  };

  return (
    <section
      id="archives"
      ref={ref}
      className="scene scene-archives"
      aria-labelledby="archives-title"
      style={{ "--n": SLOTS, "--fx": 0.5, "--fy": 0.5, "--ox": 0.5, "--oy": 0.52 }}
    >
      <div className="stage">
        <Plate id="archive" />
        <div className="scrim scrim-archive" aria-hidden="true" />
        <BoxSecret />
        <div className="drawer-lip" aria-hidden="true" />
        <header className="archives-head">
          <p className="meta">Chapter 04</p>
          <h2 id="archives-title">{film.archives.heading}</h2>
          <p className="lead">{film.archives.lead}</p>
        </header>
        <nav className="archive-index" aria-label="Project index" data-at="0.1,1.1">
          <p className="meta index-count">
            {featured.length} featured files{onFile.length ? ` · ${onFile.length} more on file` : ""}
          </p>
          <ol>
            {featured.map((p, i) => (
              <li key={p.slug}>
                <a href={`#file-${p.slug}`} aria-current={i === current ? "true" : undefined} onClick={(e) => goTo(i, e)}>
                  <span className="idx-no">{String(i + 1).padStart(2, "0")}</span>
                  <span className="idx-title">{p.title}</span>
                </a>
              </li>
            ))}
            {onFile.length > 0 && (
              <li>
                <a href="#file-on-file" aria-current={current === SLOTS - 1 ? "true" : undefined} onClick={(e) => goTo(SLOTS - 1, e)}>
                  <span className="idx-no">+{onFile.length}</span>
                  <span className="idx-title">Also on file</span>
                </a>
              </li>
            )}
          </ol>
        </nav>
        <div className="track-window" data-at="0.16,1.1">
          <ol className="dossier-track" ref={track}>
            {featured.map((p, i) => (
              <li key={p.slug} id={`file-${p.slug}`} className="dossier-slot" data-slot={i}>
                <article className="dossier-card on-paper" aria-labelledby={`card-${p.slug}`}>
                  <div className="card-tab meta" aria-hidden="true">
                    File {String(i + 1).padStart(2, "0")}
                  </div>
                  <p className="meta card-meta">
                    {p.kind}
                    {p.status ? ` · ${p.status}` : ""}
                  </p>
                  <h3 id={`card-${p.slug}`}>{p.title}</h3>
                  <p className="card-role">{p.role}</p>
                  <p className="card-summary">{p.summary}</p>
                  {p.outcome && (
                    <p className="card-outcome">
                      <span className="meta">Result</span> {p.outcome}
                    </p>
                  )}
                  <ul className="stack" aria-label="Stack">
                    {p.tech.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                  <div className="card-actions">
                    <button type="button" className="btn btn-solid js-only" onClick={() => setOpen(p)} aria-label={`Open the file: ${p.title}`}>
                      Open the file
                    </button>
                    <a className="btn no-js-only" href={`/recruiter/#project-${p.slug}`} aria-label={`Read the case: ${p.title}`}>
                      Read the case
                    </a>
                    {p.live && (
                      <a className="btn" href={p.live} target="_blank" rel="noopener noreferrer">
                        Live site<span className="sr-only"> for {p.title} (opens in a new tab)</span>
                      </a>
                    )}
                    {p.github && (
                      <a className="btn" href={p.github} target="_blank" rel="noopener noreferrer">
                        Source<span className="sr-only"> code of {p.title} on GitHub (opens in a new tab)</span>
                      </a>
                    )}
                  </div>
                </article>
              </li>
            ))}
            {onFile.length > 0 && (
              <li id="file-on-file" className="dossier-slot" data-slot={SLOTS - 1}>
                <article className="dossier-card on-paper card-onfile" aria-labelledby="card-onfile">
                  <div className="card-tab meta" aria-hidden="true">
                    Index
                  </div>
                  <h3 id="card-onfile">Also on file</h3>
                  <ul className="onfile-list">
                    {onFile.map((p) => (
                      <li key={p.slug}>
                        <h4>{p.title}</h4>
                        <p className="meta">{p.kind}</p>
                        <p>{p.summary}</p>
                        <button type="button" className="btn js-only" onClick={() => setOpen(p)} aria-label={`Open the file: ${p.title}`}>
                      Open the file
                        </button>
                      </li>
                    ))}
                  </ul>
                </article>
              </li>
            )}
          </ol>
        </div>
        <div className="track-controls js-only" data-at="0.16,1.1">
          <button
            type="button"
            className="btn"
            onClick={() => goTo(Math.max(0, current - 1))}
            disabled={current === 0}
          >
            <span aria-hidden="true">←</span> Previous file
          </button>
          <p className="track-status" aria-live="polite">
            File {current + 1} of {SLOTS}
          </p>
          <span className="track-progress" aria-hidden="true">
            <span style={{ transform: `scaleX(${(current + 1) / SLOTS})` }} />
          </span>
          <button
            type="button"
            className="btn"
            onClick={() => goTo(Math.min(SLOTS - 1, current + 1))}
            disabled={current === SLOTS - 1}
          >
            Next file <span aria-hidden="true">→</span>
          </button>
        </div>
        <div className="field field-paper" aria-hidden="true" />
      </div>
      <ProjectDossier project={open} onClose={() => setOpen(null)} />
    </section>
  );
}
