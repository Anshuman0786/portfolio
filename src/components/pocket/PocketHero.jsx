import { useState } from "react";
import { person, film, site } from "../../content.js";
import { useStore } from "../../lib/store.js";
import { audioStore, enableSound } from "../../audio/audioEngine.js";
import { PocketArt } from "./PocketArt.jsx";
import { useLeader } from "./useLeader.js";

// 01 · The Wanderer. Who Anshuman is, what he does, and the three things a visitor most often
// wants (the projects, the résumé, a way to get in touch) are on the first screen, before any
// interaction. The title sits high in the dark sky; the figure and the observatory stay clear
// below it. The text is here from the first byte and is never clipped: the painting is cropped to
// fit the words, not the other way round. The opening with sound is optional and never a gate.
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
          {person.role} <span aria-hidden="true">·</span> {person.location}
        </p>
        <p className="pocket-hero-pitch">{person.pitch}</p>
      </div>
      <div className="pocket-hero-bottom">
        {digit !== null && (
          <p className="pocket-hero-count" aria-hidden="true">
            <span key={digit}>{digit}</span>
          </p>
        )}
        <p className="pocket-hero-avail">{person.availability}</p>
        <div className="pocket-hero-actions">
          <a href="#archives" className="pocket-cta">
            View projects <span aria-hidden="true">↓</span>
          </a>
          <a href={site.resume} className="pocket-cta pocket-cta-quiet">
            Résumé
          </a>
          <a href="#epilogue" className="pocket-cta pocket-cta-quiet">
            Contact
          </a>
        </div>
        <p className="pocket-hero-more">
          <a href="#origins">
            Read the story <span aria-hidden="true">↓</span>
          </a>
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
