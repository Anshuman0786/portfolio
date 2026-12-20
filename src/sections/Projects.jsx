import { useEffect, useRef, useState } from "react";
import { projects } from "../content.js";
import { gsap, finePointer, reducedMotion, stopScroll, resumeScroll } from "../lib/motion.js";
import SplitReveal from "../components/SplitReveal.jsx";
import ProjectArt from "../components/ProjectArt.jsx";
import { ArrowUpRight, Close } from "../components/Icons.jsx";
import "./Projects.css";

const pad = (n) => String(n).padStart(2, "0");
const ext = { target: "_blank", rel: "noopener noreferrer" };

// A project can show a real screenshot instead of the illustration:
// add `image: "/images/projects/preza.webp"` to it in content.js.
const Visual = ({ p, className }) =>
  p.image ? (
    <img className={className} src={p.image} alt="" loading="lazy" decoding="async" width="800" height="520" />
  ) : (
    <ProjectArt kind={p.preview} className={className} />
  );

export default function Projects() {
  const [hover, setHover] = useState(-1);
  const [open, setOpen] = useState(-1);
  const preview = useRef(null);
  const list = useRef(null);

  // floating preview that trails the cursor (desktop only)
  useEffect(() => {
    if (!finePointer) return;
    const el = preview.current;
    const d = reducedMotion ? 0 : 0.6;
    const x = gsap.quickTo(el, "x", { duration: d, ease: "power3" });
    const y = gsap.quickTo(el, "y", { duration: d, ease: "power3" });
    const move = (e) => {
      x(e.clientX);
      y(e.clientY);
    };
    const node = list.current;
    node.addEventListener("pointermove", move);
    return () => node.removeEventListener("pointermove", move);
  }, []);

  return (
    <section id="work" className="section projects" aria-labelledby="work-title">
      <div className="wrap">
        <header className="sec-head projects-head">
          <p className="eyebrow" data-reveal>
            <b>04</b> Selected work
          </p>
          <SplitReveal id="work-title" className="h2">
            Things I've <span className="accent">built &amp; shipped.</span>
          </SplitReveal>
          <p className="lead" data-reveal>
            {projects.length} projects, from a live client store to real-time systems. Open any of them for the case study.
          </p>
        </header>

        <ol className="proj-list" ref={list} onPointerLeave={() => setHover(-1)}>
          {projects.map((p, i) => (
            <li key={p.slug} id={`project-${p.slug}`} data-hurdle data-reveal>
              <button
                type="button"
                className="proj-row"
                data-cursor-label="View"
                aria-haspopup="dialog"
                aria-label={`${p.title}, ${p.kind}${p.status ? `, ${p.status}` : ""}: open case study`}
                onPointerEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onClick={() => setOpen(i)}
              >
                <span className="proj-num">{pad(i + 1)}</span>
                <span className="proj-main">
                  <span className="proj-title">
                    {p.title}
                    {p.status && (
                      <span className="proj-live">
                        <i aria-hidden="true" />
                        {p.status}
                      </span>
                    )}
                  </span>
                  <span className="proj-summary">{p.summary}</span>
                  <span className="proj-tags">
                    {p.tech.slice(0, 4).map((t) => (
                      <span className="tag" key={t}>
                        {t}
                      </span>
                    ))}
                  </span>
                </span>
                <span className="proj-meta">
                  <span>{p.kind}</span>
                  <span>{p.role}</span>
                </span>
                <span className="proj-thumb" aria-hidden="true">
                  <Visual p={p} />
                </span>
                <span className="proj-arrow" aria-hidden="true">
                  <ArrowUpRight />
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      {finePointer && (
        <div className={`proj-preview ${hover >= 0 ? "is-on" : ""}`} ref={preview} aria-hidden="true">
          <div className="proj-preview-inner">
            <div className="proj-preview-strip" style={{ transform: `translateY(${-Math.max(hover, 0) * 100}%)` }}>
              {projects.map((p) => (
                <Visual key={p.slug} p={p} className="proj-preview-art" />
              ))}
            </div>
          </div>
        </div>
      )}

      <ProjectDialog index={open} onClose={() => setOpen(-1)} />
    </section>
  );
}

function ProjectDialog({ index, onClose }) {
  const ref = useRef(null);
  const p = projects[index];

  useEffect(() => {
    const d = ref.current;
    if (index >= 0 && !d.open) {
      d.showModal();
      stopScroll();
    }
  }, [index]);

  const close = () => ref.current.close();

  return (
    <dialog
      ref={ref}
      className="proj-dialog"
      aria-labelledby="proj-dialog-title"
      onClose={() => {
        resumeScroll();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && close()}
    >
      {p && (
        <article className="proj-dialog-body" data-lenis-prevent>
          <button type="button" className="proj-dialog-close" onClick={close} aria-label="Close case study">
            <Close />
          </button>
          <p className="eyebrow">
            <b>{pad(index + 1)}</b> {p.kind}
          </p>
          <h2 id="proj-dialog-title" className="proj-dialog-title">
            {p.title}
          </h2>
          <p className="proj-dialog-summary">{p.summary}</p>

          <Visual p={p} className="proj-dialog-art" />

          <dl className="proj-dialog-facts">
            <div>
              <dt>Role</dt>
              <dd>{p.role}</dd>
            </div>
            <div>
              <dt>Outcome</dt>
              <dd>{p.outcome}</dd>
            </div>
            {p.year && (
              <div>
                <dt>Year</dt>
                <dd>{p.year}</dd>
              </div>
            )}
          </dl>

          <h3 className="proj-dialog-h3">What I built</h3>
          <ul className="proj-dialog-points">
            {p.points.map((pt) => (
              <li key={pt}>{pt}</li>
            ))}
          </ul>

          <h3 className="proj-dialog-h3">Stack</h3>
          <div className="proj-dialog-tags">
            {p.tech.map((t) => (
              <span className="tag" key={t}>
                {t}
              </span>
            ))}
          </div>

          {(p.live || p.github) && (
            <div className="proj-dialog-links">
              {p.live && (
                <a className="btn btn-primary" href={p.live} {...ext}>
                  Visit live site <ArrowUpRight />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              )}
              {p.github && (
                <a className="btn btn-ghost" href={p.github} {...ext}>
                  Source on GitHub <ArrowUpRight />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              )}
            </div>
          )}
        </article>
      )}
    </dialog>
  );
}
