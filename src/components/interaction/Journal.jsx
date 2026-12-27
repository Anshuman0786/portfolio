import { useEffect, useRef, useState } from "react";
import { journal, talk, person } from "../../content.js";
import { isCine, isPortrait, isReduced } from "../../motion/preferences.js";
import { sfx } from "../../audio/audioEngine.js";
import { scrollToScene } from "../../motion/timeline.js";
import { quadMatrix3d, lerp, smooth } from "../../motion/camera.js";
import { openFocus, focusStore } from "../../motion/focus.js";
import { matchTopic, questionMail } from "../../lib/talk.js";
import { useStore } from "../../lib/store.js";
import { at } from "../experience/World.jsx";

// The journal is the painted notebook itself (V2 §5 ch. 02). Its two DOM pages are mapped onto
// the painted page quads with a projective transform, so the writing sits *on* the paper; page
// turns pivot on the painted spine. The left page is the journal itself. The right page is
// "Talk to me": the visitor asks, the notebook answers in Anshuman's words (content.js `talk`),
// and anything it cannot answer becomes an email to him. Nothing typed here leaves the browser.
// In the flow layout (reduced motion, no JS) the same pages are ordinary blocks.
export const PAGE_W = 420;
export const PAGE_H = 300;
export const LEFT = [
  [458, 522],
  [836, 512],
  [842, 800],
  [402, 782],
];
export const RIGHT = [
  [842, 512],
  [1212, 522],
  [1305, 790],
  [848, 800],
];
const SPINE_T = [839, 506];
const SPINE_B = [845, 804];
const L = quadMatrix3d(PAGE_W, PAGE_H, LEFT);
const R = quadMatrix3d(PAGE_W, PAGE_H, RIGHT);
const lerpPt = (a, b, t, lift = 0) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - lift];

// the turning leaf as a quad at progress u (0 lying on the right page → 1 lying on the left)
function leafQuad(u) {
  const lift = Math.sin(u * Math.PI) * 26;
  if (u < 0.5) {
    const e = Math.min(0.985, smooth(u * 2));
    return [SPINE_T, lerpPt(RIGHT[1], SPINE_T, e, lift), lerpPt(RIGHT[2], SPINE_B, e, lift * 0.6), SPINE_B];
  }
  const e = Math.max(0.015, smooth((u - 0.5) * 2));
  return [lerpPt(SPINE_T, LEFT[0], e, lift), SPINE_T, SPINE_B, lerpPt(SPINE_B, LEFT[3], e, lift * 0.6)];
}

// the open notebook's right-hand page with a little desk around it (art px): what the camera
// frames when the visitor starts talking
const TALK_RECT = { x: 800, y: 486, width: 560, height: 344 };
let msgId = 0;

export default function Journal() {
  const [page, setPage] = useState(0);
  const [turning, setTurning] = useState(false);
  const [thread, setThread] = useState([]); // [{ id, q, topic | null }]
  const [value, setValue] = useState("");
  const leaf = useRef(null);
  const raf = useRef(0);
  const firstTab = useRef(null);
  const target = useRef(0); // the page being turned to (equals `page` at rest)
  const root = useRef(null);
  const rightPage = useRef(null);
  const log = useRef(null);
  const focus = useStore(focusStore);
  const talking = focus.id === "notebook" && focus.state !== "story";

  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thread]);

  const goTo = (next) => {
    target.current = next;
    const el = leaf.current;
    if (turning) {
      // a second click mid-turn is never dropped: finish instantly on the requested page
      cancelAnimationFrame(raf.current);
      if (el) el.style.visibility = "hidden";
      setTurning(false);
      setPage(next);
      return;
    }
    if (next === page) return;
    sfx("page");
    if (isReduced() || !isCine() || !el) return setPage(next);
    const dir = next > page ? 1 : -1;
    setTurning(true);
    const t0 = performance.now();
    const DUR = 520;
    let swapped = false;
    cancelAnimationFrame(raf.current);
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / DUR);
      const u = dir > 0 ? p : 1 - p;
      el.style.transform = quadMatrix3d(PAGE_W, PAGE_H, leafQuad(u));
      el.style.setProperty("--fold", Math.sin(p * Math.PI).toFixed(3));
      el.style.visibility = "visible";
      if (!swapped && p >= 0.5) {
        swapped = true;
        setPage(next);
      }
      if (p < 1) raf.current = requestAnimationFrame(tick);
      else {
        el.style.visibility = "hidden";
        setTurning(false);
      }
    };
    raf.current = requestAnimationFrame(tick);
  };
  const turn = (dir) => goTo((target.current + dir + journal.length) % journal.length);

  // talking brings the page up to the lens (a camera move layered on the scroll position)
  const lean = (opener) => {
    // upright, the portrait camera already frames this page edge to edge
    if (!isCine() || isPortrait() || talking) return;
    openFocus({
      id: "notebook",
      scene: "origins",
      stage: root.current?.closest(".stage"),
      surface: rightPage.current,
      rect: TALK_RECT,
      maxZoom: 2.5,
      top: 30,
      opener,
      backLabel: "Back to the desk",
    });
  };

  const ask = (q, topic) => {
    const text = q.trim().slice(0, 200);
    if (!text) return;
    sfx("pencil");
    setThread((t) => [...t, { id: ++msgId, q: text, topic: topic ?? matchTopic(talk.topics, text) }].slice(-12));
  };

  return (
    <div className="journal" ref={root}>
      {/* the painted notebook: in the film, arriving (or this button) brings it into reading view */}
      <button
        type="button"
        className="at hotspot journal-open js-only"
        style={at(400, 505, 905, 300)}
        data-at="-0.2,0.24"
        onClick={() => {
          scrollToScene("origins", 0.3);
          requestAnimationFrame(() => firstTab.current?.focus({ preventScroll: true }));
        }}
      >
        <span className="hotspot-label">Open notebook</span>
      </button>

      <nav className="surface journal-tabs js-only" style={at(476, 478, 340, 36)} aria-label="Journal pages">
        {journal.map((pg, i) => (
          <button
            key={pg.id}
            ref={i === 0 ? firstTab : undefined}
            type="button"
            className="jtab"
            aria-current={i === page ? "page" : undefined}
            onClick={() => goTo(i)}
          >
            {pg.title}
          </button>
        ))}
      </nav>

      <div className="surface journal-page journal-left on-paper" style={{ transform: L }}>
        <p className="meta page-meta">The journal</p>
        {journal.map((pg, i) => (
          <section key={pg.id} className={`journal-entry${i === page ? " is-current" : ""}`} aria-labelledby={`journal-${pg.id}`}>
            <h3 id={`journal-${pg.id}`}>{pg.title}</h3>
            {pg.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </section>
        ))}
        <p className="page-turns js-only">
          <button type="button" className="page-turn" onClick={() => turn(-1)}>
            <span aria-hidden="true">‹</span> Previous page
          </button>
          <span className="page-count" aria-live="polite">
            Page {page + 1} of {journal.length}
          </span>
          <button type="button" className="page-turn" onClick={() => turn(1)}>
            Next page <span aria-hidden="true">›</span>
          </button>
        </p>
      </div>

      <section
        ref={rightPage}
        className={`surface journal-page journal-right on-paper js-only talk${talking ? " is-talking" : ""}`}
        style={{ transform: R }}
        aria-labelledby="talk-title"
      >
        <h3 id="talk-title" className="talk-title">
          {talk.heading}
        </h3>
        <div ref={log} className="talk-log" role="log" aria-live="polite" aria-label="Conversation" tabIndex={thread.length ? 0 : -1}>
          {thread.length === 0 && <p className="talk-prompt">{talk.prompt}</p>}
          {thread.map((m) => (
            <div key={m.id} className="talk-turn">
              <p className="talk-q">{m.q}</p>
              {m.topic ? (
                <div className="talk-a">
                  {m.topic.a.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                  {m.topic.link && (
                    <a
                      href={m.topic.link.href}
                      {...(/^https?:/.test(m.topic.link.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    >
                      {m.topic.link.label}
                    </a>
                  )}
                </div>
              ) : (
                <div className="talk-a">
                  <p>{talk.fallback}</p>
                  <a href={questionMail(person.email, m.q)}>Send this question by email</a>
                </div>
              )}
            </div>
          ))}
        </div>
        <ul className="talk-chips" aria-label="Questions to ask">
          {talk.topics.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                className="talk-chip"
                onClick={(e) => {
                  lean(e.currentTarget);
                  ask(t.q, t);
                }}
              >
                {t.q}
              </button>
            </li>
          ))}
        </ul>
        <form
          className="talk-form"
          onSubmit={(e) => {
            e.preventDefault();
            ask(value);
            setValue("");
          }}
        >
          <label htmlFor="talk-input" className="sr-only">
            Ask in your own words
          </label>
          <input
            id="talk-input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onFocus={(e) => lean(e.currentTarget)}
            maxLength={200}
            autoComplete="off"
            placeholder="Or ask in your own words…"
          />
          <button type="submit" className="talk-send" disabled={!value.trim()}>
            Ask
          </button>
        </form>
      </section>

      <div ref={leaf} className="surface journal-leaf js-only" aria-hidden="true" />
    </div>
  );
}
