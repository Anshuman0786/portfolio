import { useRef, useState } from "react";
import { person, socials, site, film, credits } from "../content.js";
import Plate from "../components/experience/Plate.jsx";
import ContactLetter from "../components/interaction/ContactLetter.jsx";
import { useScene } from "../motion/timeline.js";
import { useStore } from "../lib/store.js";
import { discoveryStore, resetDiscoveries, TOTAL_DISCOVERIES } from "../lib/discoveries.js";
import { showStartPanel } from "../lib/experience.js";

// Chapter 07: lake at sunset from the boat's bow. Clear next actions, then a credit roll that
// moves only with the visitor's own scroll.
const TRACKS = {
  glide: [0, 0.5, "linear"],
  headline: [0.2, 0.42],
  roll: [0.5, 1, "linear"],
};
const linkedin = socials.find((s) => s.label === "LinkedIn");
const github = socials.find((s) => s.label === "GitHub");
const others = socials.filter((s) => s !== linkedin && s !== github);

export default function Epilogue() {
  const ref = useRef(null);
  const [writing, setWriting] = useState(false);
  const found = useStore(discoveryStore);
  useScene(ref, "epilogue", TRACKS, { land: 0.43 });
  const allFound = found.length === TOTAL_DISCOVERIES;

  return (
    <section
      id="epilogue"
      ref={ref}
      className="scene scene-epilogue"
      aria-labelledby="epilogue-title"
      style={{ "--fx": 0.55, "--fy": 0.55, "--ox": 0.65, "--oy": 0.5 }}
    >
      <div className="stage">
        <Plate id="lake">
          <span className="light sun-low" aria-hidden="true" />
        </Plate>
        <div className="on-art ripple" style={{ "--ax": 0.6, "--ay": 0.6, "--aw": 0.135, "--ah": 0.2 }} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="scrim scrim-left" aria-hidden="true" />
        <div className="epilogue-copy">
          <p className="meta">Chapter 07</p>
          <h2 id="epilogue-title">{film.epilogue.heading}</h2>
          <p className="epilogue-name">
            {person.name} <span aria-hidden="true">·</span> {person.availability}
          </p>
          <p className="lead">{film.epilogue.lead}</p>
          <ul className="contact-actions">
            <li>
              <a className="btn btn-solid" href={`mailto:${person.email}`}>
                Email {person.email}
              </a>
            </li>
            <li>
              <a className="btn" href={site.resume} download>
                Download résumé (PDF)
              </a>
            </li>
            <li>
              <a className="btn" href={github.href} target="_blank" rel="noopener noreferrer">
                GitHub<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </li>
            <li>
              <a className="btn" href={linkedin.href} target="_blank" rel="noopener noreferrer">
                LinkedIn<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </li>
            <li className="js-only">
              <button type="button" className="btn btn-quiet" onClick={() => setWriting(true)}>
                Write a letter
              </button>
            </li>
          </ul>
          <p className="also">
            Also on{" "}
            {others.map((s, i) => (
              <span key={s.label}>
                {i > 0 && " and "}
                <a href={s.href} target="_blank" rel="noopener noreferrer">
                  {s.label}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </span>
            ))}
            .
          </p>
          {allFound && (
            <div className="alt-ending" role="status">
              <p className="alt-ending-line">Still unfinished. Still building.</p>
              <p className="meta">All {TOTAL_DISCOVERIES} discoveries found</p>
            </div>
          )}
        </div>
        <div className="credits">
          <dl>
            {credits.map((c) => (
              <div key={c.role}>
                <dt>{c.role}</dt>
                <dd>{c.name}</dd>
              </div>
            ))}
          </dl>
          <p className="credits-links">
            <a href="#wanderer">Back to the beginning ↑</a>
            <button type="button" className="linklike js-only" onClick={showStartPanel}>
              Replay intro
            </button>
            {found.length > 0 && (
              <button type="button" className="linklike js-only" onClick={resetDiscoveries}>
                Reset discoveries ({found.length}/{TOTAL_DISCOVERIES})
              </button>
            )}
          </p>
        </div>
      </div>
      <ContactLetter open={writing} onClose={() => setWriting(false)} />
    </section>
  );
}
