import { useRef } from "react";
import { milestones, film } from "../content.js";
import { useScene } from "../motion/timeline.js";

// Chapter 05: paper evidence wall. A real ordered list, styled as pinned notes and red string.
const TRACKS = {
  strip: [0.8, 1, "linear"],
  out: [0.9, 1, "linear"],
};
const clamp = (v) => Math.min(1, Math.max(0, v));

export default function Evolution() {
  const ref = useRef(null);
  const wall = useRef(null);
  const max = useRef(0);
  const notes = useRef([]);

  useScene(ref, "evolution", TRACKS, {
    onMeasure() {
      const el = wall.current;
      if (!el) return;
      el.style.transform = "";
      max.current = Math.max(0, el.scrollWidth - el.parentElement.clientWidth);
      notes.current = [...el.querySelectorAll(".note")].map((n) => ({ n, c: n.offsetLeft + n.offsetWidth / 2 }));
    },
    onUpdate(t) {
      const el = wall.current;
      if (!el) return;
      const shift = -max.current * clamp((t - 0.08) / 0.72);
      el.style.transform = `translate3d(${shift.toFixed(1)}px,0,0)`;
      // a note "develops" as it crosses into the left two-thirds of the frame
      const vw = window.innerWidth;
      for (const { n, c } of notes.current) n.style.setProperty("--shown", clamp((vw * 0.82 - c - shift) / (vw * 0.18)).toFixed(3));
    },
    onReset() {
      const el = wall.current;
      if (!el) return;
      el.style.transform = "";
      for (const note of el.querySelectorAll(".note")) note.style.removeProperty("--shown");
    },
  });

  return (
    <section
      id="evolution"
      ref={ref}
      className="scene scene-evolution on-paper"
      aria-labelledby="evolution-title"
      style={{ "--count": milestones.length }}
    >
      <div className="stage">
        <div className="wall-texture" aria-hidden="true" />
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
              <li key={m.id} className="note" style={{ "--i": i }}>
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
              </li>
            ))}
          </ol>
        </div>
        <div className="film-strip" aria-hidden="true">
          <span className="sprockets" />
          <span className="frames" />
          <span className="sprockets" />
        </div>
        <div className="field field-ink" aria-hidden="true" />
      </div>
    </section>
  );
}
