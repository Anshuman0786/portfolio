import { useRef, useState } from "react";
import { journal } from "../../content.js";
import { isReduced } from "../../motion/preferences.js";
import { sfx } from "../../audio/audioEngine.js";
import JournalCanvas from "./JournalCanvas.jsx";

// The journal: printed biography on the left page (real DOM text), sketch page on the right.
// Without JavaScript every page simply shows in order.
export default function Journal() {
  const [page, setPage] = useState(0);
  const [turning, setTurning] = useState(0); // -1 back, 1 forward
  const timer = useRef(0);

  const turn = (dir) => {
    const next = (page + dir + journal.length) % journal.length;
    sfx("page");
    if (isReduced()) return setPage(next);
    clearTimeout(timer.current);
    setTurning(dir);
    timer.current = setTimeout(() => {
      setPage(next);
      timer.current = setTimeout(() => setTurning(0), 220);
    }, 200);
  };

  return (
    <div className="journal" data-at="0.2,0.9">
      <div className="book">
        <div className={`page page-left on-paper${turning ? (turning > 0 ? " is-turning" : " is-turning-back") : ""}`}>
          <p className="meta page-meta">The journal</p>
          {journal.map((pg, i) => (
            <section
              key={pg.id}
              className={`journal-page${i === page ? " is-current" : ""}`}
              aria-labelledby={`journal-${pg.id}`}
            >
              <h3 id={`journal-${pg.id}`}>{pg.title}</h3>
              {pg.lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </section>
          ))}
          <div className="page-turn js-only">
            <button type="button" className="btn" onClick={() => turn(-1)}>
              <span aria-hidden="true">←</span> Previous page
            </button>
            <span className="page-count" aria-live="polite">
              Page {page + 1} of {journal.length}
            </span>
            <button type="button" className="btn" onClick={() => turn(1)}>
              Next page <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
        <div className="page page-right on-paper js-only">
          <JournalCanvas page={page} pageTitle={journal[page].title} />
        </div>
      </div>
    </div>
  );
}
