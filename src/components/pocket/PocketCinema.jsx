import { useState } from "react";
import { film, interests, pocket } from "../../content.js";
import { sfx } from "../../audio/audioEngine.js";
import { PocketShot } from "./PocketArt.jsx";
import { useLeader } from "./useLeader.js";

// 06 · Beyond the Code. The projection room. Choosing a reel changes what is on the painted
// screen (its title, in the projector's own light) and the readable note under the room; the
// screen is decoration, the note is the content. The film leader can be run on the screen as a
// voluntary 3–2–1, with its real clicks if sound is on.
export default function PocketCinema() {
  const [reel, setReel] = useState(interests[0].id);
  const { digit, run } = useLeader();
  const current = interests.find((i) => i.id === reel);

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
              <h3>{it.label}</h3>
              <p>{it.text}</p>
            </section>
          ))}
        </div>
        <button type="button" className="pocket-ghost js-only" onClick={run} disabled={digit !== null}>
          {digit !== null ? "Leader running…" : "Run the film leader (3 · 2 · 1)"}
        </button>
      </div>
    </section>
  );
}
