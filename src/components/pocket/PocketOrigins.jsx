import { useEffect, useRef, useState } from "react";
import { about, film, journal, person, pocket, talk } from "../../content.js";
import { matchTopic, questionMail } from "../../lib/talk.js";
import { sfx } from "../../audio/audioEngine.js";
import { isReduced } from "../../motion/preferences.js";
import { PocketShot, PocketLink, Portal, Fx, SHOT } from "./PocketArt.jsx";
import { ART, clipOf } from "./geometry.js";

// 02 · Origins. The open notebook on the desk, then a real page of it: readable paper under the
// painting (prose is never squeezed onto the painted pages). Three journal pages on plain
// buttons, and "Talk to me": six written questions or one typed in the visitor's own words,
// answered from content.js as a running conversation. The answers are prepared, and say so;
// nothing typed leaves the page; what the notebook cannot answer becomes an email to Anshuman.
//
// The shot is entered through the observatory's doorway (Portal). In it: rain runs down the two
// panes of the window and nowhere else, the lamp's light wavers a little, and the page being read
// below is written on the painted notebook too, lying in the page's own perspective (decoration:
// the readable text is the paper underneath). The camera sinks from the window to the notebook
// as the shot is scrolled. Turning a page turns a real leaf: the old page swings over on its
// binding, on the paper and on the painted notebook alike.
let askId = 0;
const at = SHOT.origins.at;
const PANE_L = [258, 0, 326, 488];
const PANE_R = [618, 0, 356, 488];
// the right pane, less the lamp that hangs in front of it
const PANE_R_GLASS = [[618, 0], [918, 0], [920, 72], [880, 100], [806, 138], [752, 208], [733, 290], [746, 322], [800, 350], [900, 364], [974, 356], [974, 488], [618, 488]];
// the open notebook: a sheet lying on the desk, hinged along its near edge (see .pocket-nb)
const NOTEBOOK = [60, 319, 970, 831];
const TURN_MS = 640;

export default function PocketOrigins() {
  const [page, setPage] = useState(journal[0].id);
  const [thread, setThread] = useState([]); // [{ id, q, topic | null, typed }]
  const [value, setValue] = useState("");
  const log = useRef(null);
  useEffect(() => {
    const el = log.current?.lastElementChild;
    if (el && thread.length > 1) el.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [thread]);
  const asked = thread[thread.length - 1] ?? null;

  const [turned, setTurned] = useState(false); // the page-turn plays only once a page has been turned
  const [leaving, setLeaving] = useState(null); // the page swinging over, while it does
  const turnTimer = useRef(0);
  useEffect(() => () => clearTimeout(turnTimer.current), []);
  const turn = (id) => {
    if (id === page) return;
    sfx("page");
    setTurned(true);
    setLeaving(isReduced() ? null : page);
    setPage(id);
    clearTimeout(turnTimer.current);
    turnTimer.current = setTimeout(() => setLeaving(null), TURN_MS);
  };
  const open = journal.find((pg) => pg.id === page) ?? journal[0];
  const ask = (q, topic, typed = false) => {
    const text = q.trim().slice(0, 200);
    if (!text) return;
    setThread((t) => [...t, { id: ++askId, q: text, topic: topic ?? matchTopic(talk.topics, text), typed }].slice(-8));
  };

  return (
    <section id="origins" className="pocket-scene pocket-origins" aria-labelledby="origins-title">
      <PocketShot
        id="origins"
        alt="An open notebook on a wooden desk under a brass lamp, beside a window streaked with rain"
        tagline={pocket.taglines.origins}
        lead={film.origins.lead}
        from={<Portal id="origins" inner />}
      >
        <Fx kind="rain" className="pocket-rain" box={at(...PANE_L)} opts={{ n: 34 }} />
        <Fx kind="rain" className="pocket-rain" box={at(...PANE_R)} style={{ clipPath: `polygon(${clipOf(PANE_R_GLASS, ART.origins, PANE_R)})` }} opts={{ n: 30 }} />
        <span className="pocket-glow pocket-glow-lamp" style={at(520, 20, 740, 740)} aria-hidden="true" />
        <span className="pocket-glow pocket-glow-pool" style={at(240, 620, 860, 600)} aria-hidden="true" />
        <div className="pocket-nb" style={at(...NOTEBOOK)} aria-hidden="true">
          <p className="pocket-nb-page is-left">
            <span>{open.title}</span>
          </p>
          <p className="pocket-nb-page is-right">{open.lines[0]}</p>
          {turned && leaving && <span key={leaving} className="pocket-nb-leaf" />}
        </div>
      </PocketShot>

      <div className="pocket-paper pocket-inner pocket-notebook">
        <h3>{pocket.notes}</h3>
        <p>{about.body[0]}</p>

        <div className="pocket-tabs js-only" role="group" aria-label="Journal pages">
          {journal.map((pg) => (
            <button key={pg.id} type="button" aria-pressed={pg.id === page} onClick={() => turn(pg.id)}>
              {pg.title}
            </button>
          ))}
        </div>
        <div className={`pocket-journal${turned ? " is-turned" : ""}`}>
          {journal.map((pg) => (
            <section
              key={pg.id}
              className={`pocket-journal-entry${pg.id === page ? " is-current" : ""}${pg.id === leaving ? " is-leaving" : ""}`}
              aria-labelledby={`pocket-journal-${pg.id}`}
              aria-hidden={pg.id === leaving ? "true" : undefined}
            >
              <h4 id={`pocket-journal-${pg.id}`}>{pg.title}</h4>
              {pg.lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </section>
          ))}
        </div>

        <hr />

        <section className="pocket-talk js-only" aria-labelledby="pocket-talk-title">
          <h3 id="pocket-talk-title">{talk.heading}</h3>
          <p>{talk.prompt}</p>
          <p className="pocket-fine">{pocket.talkNote}</p>
          <ul className="pocket-questions" aria-label="Questions to ask">
            {talk.topics.map((t) => (
              <li key={t.id}>
                <button type="button" aria-pressed={!!asked && !asked.typed && asked.topic?.id === t.id} onClick={() => ask(t.q, t)}>
                  {t.q}
                </button>
              </li>
            ))}
          </ul>
          <form
            className="pocket-ask"
            onSubmit={(e) => {
              e.preventDefault();
              ask(value, null, true);
              setValue("");
            }}
          >
            <label htmlFor="pocket-ask-input">Or ask in your own words</label>
            <div className="pocket-field-line">
              <input
                id="pocket-ask-input"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                maxLength={200}
                autoComplete="off"
                enterKeyHint="send"
                placeholder="What have you built?"
              />
              <button type="submit" disabled={!value.trim()}>
                Ask
              </button>
            </div>
          </form>
          {/* the conversation so far: each question and the notebook's written answer, in order */}
          <div ref={log} className="pocket-answer" role="log" aria-live="polite" aria-label="Conversation">
            {!thread.length && <p className="pocket-answer-empty">Pick a question to begin.</p>}
            {thread.map((m) => (
              <div key={m.id} className="pocket-answer-turn">
                <p className="pocket-answer-q">{m.q}</p>
                {m.topic ? (
                  <>
                    {m.topic.a.map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                    {m.topic.link && <PocketLink href={m.topic.link.href}>{m.topic.link.label}</PocketLink>}
                  </>
                ) : (
                  <>
                    <p>{talk.fallback}</p>
                    <a href={questionMail(person.email, m.q)}>Send this question by email</a>
                  </>
                )}
              </div>
            ))}
          </div>
          <p className="pocket-fine">
            Something else? <a href={`mailto:${person.email}`}>Write to me directly</a>.
          </p>
        </section>
      </div>
    </section>
  );
}
