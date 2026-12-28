import { Fragment, useState } from "react";
import { film, interests, pocket } from "../../content.js";
import { sfx } from "../../audio/audioEngine.js";
import { PocketShot, POCKET_ART, closeShot } from "./PocketArt.jsx";

// the last look at the booth: its screen, close, with the lake of the epilogue projected on it
// (cinema.webp's matte screen is x 216–734, y 411–705 of 941×1672)
const SCREEN = closeShot({ W: 941, H: 1672, zoom: 1.5, cx: 475, cy: 560, fx: 50, fy: 50, ratio: 0.62 });
import { useLeader } from "./useLeader.js";

// 06 · Beyond the Code. The projection room. Choosing a reel changes what is on the painted
// screen (its title, in the projector's own light) and the readable note under the room; the
// screen is decoration, the note is the content. The film leader can be run on the screen as a
// voluntary 3–2–1, with its real clicks if sound is on.
export default function PocketCinema() {
  const [reel, setReel] = useState(interests[0].id);
  const { digit, run } = useLeader();
  const current = interests.find((i) => i.id === reel);
  // the cabinet's games live in the workshop computer on a phone: go there, and come back here
  const toArcade = () => window.dispatchEvent(new CustomEvent("pocket:arcade", { detail: { from: "cinema", label: "Back to Beyond the Code" } }));

  const choose = (id) => {
    if (id === reel) return;
    sfx("reel");
    setReel(id);
  };

  return (
    <section id="cinema" className="pocket-scene pocket-cinema" aria-labelledby="cinema-title">
      <PocketShot
        id="cinema"
        name="cinema"
        width={941}
        height={1672}
        alt="A small projection booth: an old film projector throws a warm beam toward a screen framed by red curtains and empty seats"
        tagline={pocket.taglines.cinema}
        lead={film.cinema.lead}
      >
        <span className="pocket-beam" aria-hidden="true" />
        <div className={`pocket-projection${digit !== null ? " is-leader" : ""}`} aria-hidden="true">
          {digit !== null ? (
            <span key={`d${digit}`} className="pocket-projection-digit">
              {digit}
            </span>
          ) : (
            <span key={reel} className="pocket-projection-title">
              {current.label}
            </span>
          )}
        </div>
      </PocketShot>

      <div className="pocket-inner pocket-reels">
        <p className="pocket-cue">{pocket.reelsCue}</p>
        <div className="pocket-tabs js-only" role="group" aria-label="Reels">
          {interests.map((it) => (
            <button key={it.id} type="button" aria-pressed={it.id === reel} onClick={() => choose(it.id)}>
              {it.label}
            </button>
          ))}
        </div>
        <div className="pocket-reel-notes" aria-live="polite">
          {interests.map((it) => (
            <section key={it.id} className={`pocket-reel-note${it.id === reel ? " is-current" : ""}`}>
              {/* the arrow is set in the body face: the display face would fetch a whole extra subset for it */}
              <h3>
                {it.label.split("→").map((part, i) => (
                  <Fragment key={part}>
                    {i > 0 && <span className="pocket-arrow">→</span>}
                    {part}
                  </Fragment>
                ))}
              </h3>
              <p>{it.text}</p>
            </section>
          ))}
        </div>
        <p className="pocket-row">
          <button type="button" className="pocket-ghost js-only" onClick={run} disabled={digit !== null}>
            {digit !== null ? "Leader running…" : "Run the film leader (3 · 2 · 1)"}
          </button>
          <a href="#workshop" className="pocket-ghost" onClick={toArcade}>
            Play the arcade in the workshop
          </a>
        </p>
        <p className="pocket-fine">
          Four small original games run on the workshop computer. What I build for a living is in <a href="#archives">the archives</a>.
        </p>
      </div>

      {/* the way out: the lake is on the booth's screen first, then it is the whole frame below */}
      <div className="pocket-screen-close" aria-hidden="true">
        <div className="pocket-closeshot" style={{ "--ratio": "1 / 0.62" }}>
          <img className="pocket-art" src={`${POCKET_ART}/cinema.webp`} width="941" height="1672" loading="lazy" decoding="async" alt="" style={SCREEN.whole} />
          <span className="pocket-screen-lake" style={SCREEN.at(220, 415, 510, 286)}>
            <img src={`${POCKET_ART}/epilogue.webp`} width="992" height="1586" loading="lazy" decoding="async" alt="" />
          </span>
        </div>
      </div>
    </section>
  );
}
