import { useRef, useState } from "react";
import { milestones, film } from "../content.js";
import { useScene, viewport } from "../motion/timeline.js";
import { site } from "../content.js";
import { ART } from "../components/experience/World.jsx";

// Chapter 05: the investigation wall. Real milestones are pinned documents on a dark olive board,
// joined by the same rust thread that left the archive folder; under each, the evidence that
// backs it. The camera tracks along the wall with scroll. Click a document to bring it closer.
// The last thing pinned is a photograph of the projection booth: the camera moves in on it until
// the print is the frame, and the next chapter is the room in the picture.
const TRACKS = {
  head: [0, 0.15],
};
const clamp = (v) => Math.min(1, Math.max(0, v));
const ext = (href) => /^https?:/.test(href);

export default function Evolution() {
  const ref = useRef(null);
  const wall = useRef(null);
  const max = useRef(0);
  const [inspect, setInspect] = useState(null);

  useScene(ref, "evolution", TRACKS, {
    onMeasure() {
      const el = wall.current;
      if (!el) return;
      el.style.transform = "";
      // the print has the frame's own proportions, so the booth inside it is already the next shot
      const { vw, vh } = viewport();
      const print = el.querySelector(".booth-print");
      if (print) print.style.aspectRatio = `${vw} / ${vh}`;
      max.current = Math.max(0, el.scrollWidth - el.parentElement.clientWidth);
    },
    onUpdate(t) {
      const el = wall.current;
      if (!el) return;
      const shift = -max.current * clamp((t - 0.05) / 0.85);
      el.style.transform = `translate3d(${shift.toFixed(1)}px,0,0)`;
      el.parentElement.style.setProperty("--pan", shift.toFixed(1));
    },
    onReset() {
      if (wall.current) wall.current.style.transform = "";
    },
  });

  return (
    <section id="evolution" ref={ref} className="scene scene-evolution" aria-labelledby="evolution-title" style={{ "--count": milestones.length }}>
      <div className="stage">
        <div className="dom-cam">
        <div className="wall-texture" aria-hidden="true" />
        <span className="wall-lamp" aria-hidden="true" />
        <header className="evolution-head">
          <p className="meta">Chapter 05</p>
          <h2 id="evolution-title">{film.evolution.heading}</h2>
          <p className="lead">{film.evolution.lead}</p>
        </header>
        <div className="wall-window">
          <ol className="wall" ref={wall}>
            <svg className="string" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 3 Q 8 7 16.6 3 T 33.3 3 T 50 3 T 66.6 3 T 83.3 3 T 100 3" />
            </svg>
            {milestones.map((m, i) => (
              <li key={m.id} className={`pin-col${inspect === m.id ? " is-inspected" : ""}`} style={{ "--i": i }}>
                <article className="note">
                  <span className="pin" aria-hidden="true" />
                  {m.when && <p className="note-when">{m.when}</p>}
                  <h3>{m.title}</h3>
                  <p>{m.text}</p>
                  {m.href && (
                    <a href={m.href} target="_blank" rel="noopener noreferrer" className="note-link">
                      {m.hrefLabel}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  )}
                  <button
                    type="button"
                    className="note-inspect js-only"
                    aria-expanded={inspect === m.id}
                    onClick={() => setInspect((v) => (v === m.id ? null : m.id))}
                  >
                    {inspect === m.id ? "Pin it back" : "Look closer"}
                    <span className="sr-only">: {m.title}</span>
                  </button>
                </article>
                {m.evidence && (
                  <div className={`evidence evidence-${m.evidence.kind}`}>
                    <span className="evidence-thread" aria-hidden="true" />
                    <p className="meta">{m.evidence.label}</p>
                    {m.evidence.kind === "photo" ? (
                      <figure className="evidence-photo">
                        <img src={`${site.media}/evidence/preza.webp`} width="640" height="400" loading="lazy" alt="Screenshot of the live preza.co.in storefront" />
                      </figure>
                    ) : null}
                    <p className="evidence-text">{m.evidence.text}</p>
                    {m.evidence.href && (
                      <a
                        href={m.evidence.href}
                        {...(ext(m.evidence.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                        {...(m.evidence.href.endsWith(".pdf") ? { download: "" } : {})}
                      >
                        {m.evidence.hrefLabel}
                        {ext(m.evidence.href) && <span className="sr-only"> (opens in a new tab)</span>}
                      </a>
                    )}
                  </div>
                )}
              </li>
            ))}
            <li className="pin-col pin-photo">
              <a className="booth-photo" href="#cinema">
                <span className="pin" aria-hidden="true" />
                <span className="booth-print">
                  <img src={`${ART}/cinema.webp`} width="1672" height="941" loading="lazy" decoding="async" alt="" />
                </span>
                <span className="booth-caption">
                  Off the clock <span className="sr-only">: on to chapter 06, Beyond the Code</span>
                </span>
              </a>
            </li>
          </ol>
        </div>
        </div>
      </div>
    </section>
  );
}
