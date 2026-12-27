import { useEffect, useRef } from "react";
import { isReduced } from "../../motion/preferences.js";
import { sfx } from "../../audio/audioEngine.js";

// An opened case file. The folder lifts out of its drawer slot toward the camera (it starts at
// the card's own rectangle, FLIP) and its cover swings open on the left edge to reveal the
// sheet. No dimmed backdrop: the archive stays visible around it. Dialog semantics only for focus
// isolation; Escape or Close returns focus to the button that opened it.
export default function ProjectDossier({ project, onClose }) {
  const dialog = useRef(null);
  const opener = useRef(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (project && !d.open) {
      opener.current = document.activeElement;
      const card = opener.current?.closest?.(".dossier-card, .onfile-list li, .wall-drawer");
      d.showModal();
      d.classList.toggle("is-instant", isReduced());
      d.classList.remove("is-open");
      const file = d.querySelector(".dossier-file");
      const from = card?.getBoundingClientRect();
      const to = file?.getBoundingClientRect();
      if (from && to && from.width && to.width) {
        d.style.setProperty("--lx", `${from.left - to.left}px`);
        d.style.setProperty("--ly", `${from.top - to.top}px`);
        d.style.setProperty("--ls", `${Math.min(1, from.width / to.width)}`);
      } else {
        d.style.setProperty("--lx", "0px");
        d.style.setProperty("--ly", "24px");
        d.style.setProperty("--ls", "0.96");
      }
      void d.offsetWidth;
      d.classList.add("is-open");
      sfx("drawer");
    }
    if (!project && d.open) d.close();
  }, [project]);

  const p = project;
  return (
    <dialog
      ref={dialog}
      className="dossier-dialog"
      aria-labelledby="dossier-title"
      onClose={() => {
        onClose();
        const o = opener.current;
        if (o && document.contains(o)) o.focus({ preventScroll: true });
      }}
      onClick={(e) => e.target === dialog.current && dialog.current.close()}
    >
      {p && (
        <div className="dossier-file">
          <div className="dossier-cover" aria-hidden="true">
            <span className="meta">Case file</span>
            <span className="dossier-cover-title">{p.title}</span>
          </div>
          <article className="dossier-sheet on-paper">
            <header className="dossier-head">
              <p className="meta">
                {p.kind}
                {p.year ? ` · ${p.year}` : ""}
                {p.status ? ` · ${p.status}` : ""}
              </p>
              <h2 id="dossier-title">{p.title}</h2>
              <p className="dossier-role">{p.role}</p>
            </header>
            <p className="dossier-overview">{p.summary}</p>
            {p.problem && (
              <section>
                <h3>Problem</h3>
                <p>{p.problem}</p>
              </section>
            )}
            <section>
              <h3>What was built</h3>
              <ul>
                {p.points.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
            </section>
            {p.outcome && (
              <section>
                <h3>Result</h3>
                <p>{p.outcome}</p>
              </section>
            )}
            {p.lessons && (
              <section>
                <h3>What it taught</h3>
                <p>{p.lessons}</p>
              </section>
            )}
            <section>
              <h3>Stack</h3>
              <ul className="stack">
                {p.tech.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
            <footer className="dossier-actions">
              {p.live && (
                <a className="btn btn-solid" href={p.live} target="_blank" rel="noopener noreferrer">
                  Visit live site<span className="sr-only"> (opens in a new tab)</span>
                </a>
              )}
              {p.github && (
                <a className="btn" href={p.github} target="_blank" rel="noopener noreferrer">
                  Source on GitHub<span className="sr-only"> (opens in a new tab)</span>
                </a>
              )}
              <form method="dialog">
                <button className="btn" type="submit">
                  Close file
                </button>
              </form>
            </footer>
          </article>
        </div>
      )}
    </dialog>
  );
}
