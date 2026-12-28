import { useState } from "react";
import { about, film, journal, person, pocket, talk } from "../../content.js";
import { matchTopic, questionMail } from "../../lib/talk.js";
import { sfx } from "../../audio/audioEngine.js";
import { PocketShot, PocketLink } from "./PocketArt.jsx";

// 02 · Origins. The open notebook on the desk, then a real page of it: readable paper under the
// painting (prose is never squeezed onto the painted pages). Three journal pages on plain
// buttons, and "Talk to me": six written questions or one typed in the visitor's own words,
// answered from content.js. The answers are prepared; nothing typed leaves the page.
let askId = 0;

export default function PocketOrigins() {
  const [page, setPage] = useState(journal[0].id);
  const [asked, setAsked] = useState(null); // { id, q, topic | null, typed }
  const [value, setValue] = useState("");

  const [turned, setTurned] = useState(false); // the page-turn plays only once a page has been turned
  const turn = (id) => {
    if (id === page) return;
    sfx("page");
    setTurned(true);
    setPage(id);
  };
  const ask = (q, topic, typed = false) => {
    const text = q.trim().slice(0, 200);
    if (!text) return;
    setAsked({ id: ++askId, q: text, topic: topic ?? matchTopic(talk.topics, text), typed });
  };

  return (
    <section id="origins" className="pocket-scene pocket-origins" aria-labelledby="origins-title">
      <PocketShot
        id="origins"
        name="origins"
        width={1080}
        height={1440}
        alt="An open notebook on a wooden desk under a brass lamp, beside a window streaked with rain"
        tagline={pocket.taglines.origins}
        lead={film.origins.lead}
      />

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
              className={`pocket-journal-entry${pg.id === page ? " is-current" : ""}`}
              aria-labelledby={`pocket-journal-${pg.id}`}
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
          <div className="pocket-answer" role="status" aria-live="polite">
            {!asked && <p className="pocket-answer-empty">Pick a question to begin.</p>}
            {asked && (
              <div key={asked.id} className="pocket-answer-turn">
                <p className="pocket-answer-q">{asked.q}</p>
                {asked.topic ? (
                  <>
                    {asked.topic.a.map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                    {asked.topic.link && <PocketLink href={asked.topic.link.href}>{asked.topic.link.label}</PocketLink>}
                  </>
                ) : (
                  <>
                    <p>{talk.fallback}</p>
                    <a href={questionMail(person.email, asked.q)}>Send this question by email</a>
                  </>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}
