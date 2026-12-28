import { useState } from "react";
import { person, film } from "../../content.js";
import { useStore } from "../../lib/store.js";
import { audioStore, enableSound } from "../../audio/audioEngine.js";
import { PocketArt } from "./PocketArt.jsx";
import { useLeader } from "./useLeader.js";

// 01 · The Wanderer. One small viewport: the title high in the dark sky, the figure and the
// observatory left clear below it, and the two ways on (the work, or the story) within reach of
// a thumb. The text is here from the first byte; the painting and the optional opening never
// hold it back.
export default function PocketHero() {
  const sound = useStore(audioStore);
  const { digit, run } = useLeader();
  const [blocked, setBlocked] = useState(false);

  const opening = async () => {
    if (!audioStore.get().on) {
      // the leader starts the score itself once the countdown has run
      const ok = await enableSound({ music: false });
      setBlocked(!ok);
      if (!ok) return;
    }
    run();
  };

  return (
    <section id="wanderer" className="pocket-scene pocket-hero" aria-labelledby="film-title">
      <PocketArt
        name="wanderer"
        width={992}
        height={1586}
        priority
        className="pocket-hero-art"
        alt="Illustrated Anshuman seen from behind, scarf in the wind, looking across a dusty desert toward a domed observatory under a low sun"
      />
      <div className="pocket-hero-title">
        <h1 id="film-title" className="pocket-h1">
          <span className="pocket-h1-title">
            The{" "}
            <br />
            Unfinished<span className="pocket-dot" aria-hidden="true">.</span>
          </span>
          <span className="sr-only">: </span>
          <span className="pocket-h1-name">{person.name}</span>
        </h1>
        <p className="pocket-hero-role">
          {person.role}
          <br />
          {film.subtitle}
        </p>
      </div>
      <div className="pocket-hero-bottom">
        {digit !== null && (
          <p className="pocket-hero-count" aria-hidden="true">
            <span key={digit}>{digit}</span>
          </p>
        )}
        <a href="#archives" className="pocket-cta">
          Explore my work <span aria-hidden="true">↓</span>
        </a>
        <a href="#origins" className="pocket-quiet">
          Continue the story <span aria-hidden="true">↓</span>
        </a>
        <p className="pocket-hero-more">
          <a href="/recruiter/">Recruiter view</a>
          <button type="button" className="js-only" onClick={opening} disabled={digit !== null}>
            {sound.on ? "Replay the opening" : "Play the opening with sound"}
          </button>
        </p>
        {blocked && (
          <p className="pocket-hero-note" role="status">
            The browser blocked audio. The story continues silently.
          </p>
        )}
      </div>
    </section>
  );
}
