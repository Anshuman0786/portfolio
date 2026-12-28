import { useRef, useState } from "react";
import { person, socials, site, film, credits } from "../content.js";
import World, { at } from "../components/experience/World.jsx";
import ContactLetter from "../components/interaction/ContactLetter.jsx";
import { useScene } from "../motion/timeline.js";
import { LAKE_POSE, LAKE_POSE_PORTRAIT } from "../motion/transitions.js";
import { useStore } from "../lib/store.js";
import { discoveryStore, resetDiscoveries, TOTAL_DISCOVERIES } from "../lib/discoveries.js";
import { showStartPanel } from "../lib/experience.js";

// Chapter 07: the lake at sunset from the boat's bow: the same image the booth projected, so
// the film arrives here *through* the screen. Clear next actions; a weathered letter lies on the
// bow deck and rises to the camera as the contact form. Credits roll with the visitor's scroll.
const TRACKS = {
  headline: [0, 0.2],
  roll: [0.45, 1, "linear"],
};
// the first shot is the projection's own framing (LAKE_POSE), so the match through the screen is exact
const SHOTS = [
  { t: 0, ...LAKE_POSE },
  { t: 0.14, x: 836, y: 560, zoom: 1.06 }, // tilt down to the bow deck: the letter is in frame
  { t: 1, x: 836, y: 566, zoom: 1.1 },
];
const SHOTS_PORTRAIT = [
  { t: 0, ...LAKE_POSE_PORTRAIT },
  { t: 0.16, x: 930, y: 560, zoom: 1.06 },
  { t: 1, x: 900, y: 566, zoom: 1.1 },
];
const linkedin = socials.find((s) => s.label === "LinkedIn");
const github = socials.find((s) => s.label === "GitHub");
const others = socials.filter((s) => s !== linkedin && s !== github);

export default function Epilogue() {
  const ref = useRef(null);
  const [writing, setWriting] = useState(false);
  const found = useStore(discoveryStore);
  useScene(ref, "epilogue", TRACKS, { shots: SHOTS, shotsPortrait: SHOTS_PORTRAIT, land: 0.3 });
  const letterBtn = useRef(null);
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
        <World
          plate="epilogue"
          layers={[
            { name: "boat", depth: 0.06 },
            { name: "tree", depth: 0.03 },
          ]}
          art={
            <>
              <span className="light sun-low" style={at(1016, 373, 140, 140)} aria-hidden="true" />
              {/* shimmer only on the water, in the sun's path */}
              <div className="at ripple" style={at(960, 560, 280, 200)} aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              {/* a weathered letter lying on the bow deck */}
              <button
                ref={letterBtn}
                type="button"
                className="at deck-letter js-only"
                style={at(905, 838, 130, 62)}
                onClick={() => setWriting(true)}
                data-at="0,1.2"
              >
                <span className="hotspot-label">Pick up the letter on the deck</span>
              </button>
            </>
          }
        />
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
              <button type="button" className="btn btn-quiet" onClick={() => setWriting(true)} data-letter-opener>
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
        <div className="projection" data-occ="projection" aria-hidden="true" />
      </div>
      <ContactLetter open={writing} onClose={() => setWriting(false)} from={letterBtn} />
    </section>
  );
}
