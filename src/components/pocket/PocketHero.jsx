import { media } from "../../lib/media.js";
import { useState } from "react";
import { person, film, site } from "../../content.js";
import { useStore } from "../../lib/store.js";
import { audioStore, enableSound } from "../../audio/audioEngine.js";
import { PocketArt, Fx } from "./PocketArt.jsx";
import { ART } from "./geometry.js";
import { useLeader } from "./useLeader.js";

// 01 · The Wanderer. Who Anshuman is, what he does, and the three things a visitor most often
// wants (the projects, the résumé, a way to get in touch) are on the first screen, before any
// interaction. The title sits high in the dark sky; the figure and the observatory stay clear
// below it. The text is here from the first byte and is never clipped: the painting is cropped to
// fit the words, not the other way round. The opening with sound is optional and never a gate.
//
// The shot is alive before anything is touched, and none of it is needed to read the page: dust
// drifts across in three depths, the air shimmers over the horizon, the loose end of the scarf
// moves in the wind. As the page is scrolled the camera closes in on the observatory, and the
// ground the figure stands on (a second plane of the same painting, masked to everything this
// side of the far hills) comes forward 1.4 times as fast as the hills and the sky behind it.
const { W, H } = ART.wanderer;
const pc = (x, y, w, h) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` });
const HEAT = { artW: W, axis: "x", amp: 0.7, bands: 26, speed: 2.4, wave: 1.15 };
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
    <section id="wanderer" className="pocket-scene pocket-hero" aria-labelledby="film-title" data-pm="">
      <div className="pocket-hero-stage">
        <div className="pocket-hero-cam pocket-hero-far" data-fx-host="">
          <PocketArt
            name="wanderer"
            width={W}
            height={H}
            priority
            className="pocket-hero-art"
            alt="Illustrated Anshuman seen from behind, scarf in the wind, looking across a dusty desert toward a domed observatory under a low sun"
          />
          {/* heat over the far hills, either side of the figure's head */}
          <Fx kind="warp" className="pocket-heat is-left" box={pc(0, 772, 428, 112)} opts={{ ...HEAT, src: [0, 772, 428, 112] }} />
          <Fx kind="warp" className="pocket-heat is-right" box={pc(548, 772, 444, 112)} opts={{ ...HEAT, src: [548, 772, 444, 112] }} />
          {/* the loose end of the scarf */}
          <Fx
            kind="warp"
            className="pocket-scarf"
            box={pc(206, 872, 270, 172)}
            opts={{ artW: W, src: [206, 872, 270, 172], axis: "y", amp: 1.5, bands: 30, speed: 3.1, wave: 0.42, grow: 0.92, flip: true }}
          />
        </div>
        <div className="pocket-hero-cam pocket-hero-near" aria-hidden="true">
          <img className="pocket-art" src={media.mobile("wanderer")} width={W} height={H} alt="" decoding="async" draggable="false" />
        </div>
        <Fx kind="dust" className="pocket-hero-dust" opts={{ n: 36, depth: 3, speed: 15, angle: 174, size: [0.7, 2.4], alpha: 0.42, sway: 9, parallax: 70, rgb: "255,224,170" }} />
      </div>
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
