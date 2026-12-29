import { useEffect, useRef } from "react";
import { person, film } from "../content.js";
import World, { at } from "../components/experience/World.jsx";
import { media } from "../lib/media.js";
import Particles from "../components/experience/Particles.jsx";
import ScarfSecret from "../components/interaction/ScarfSecret.jsx";
import { useScene } from "../motion/timeline.js";
import GateBridge from "../components/experience/GateBridge.jsx";
import World3D from "../components/experience/World3D.jsx";
import FigureCanvas from "../components/experience/FigureCanvas.jsx";
import { useStore } from "../lib/store.js";
import { experienceStore, replayOpening } from "../lib/experience.js";
import { POCKET_QUERY } from "../lib/shell.js";

// 1×1 transparent pixel: on a phone the portrait painting already contains the figure
const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

// Chapter 01: the desert establishing shot. The camera drifts toward the observatory while the
// wanderer stays planted in the foreground and the title stays exactly where it is; the exit
// goes on to the observatory, up its steps and in through the door (motion/gate.js).
const TRACKS = {
  establish: [0, 0.25, "linear"],
  lift: [0.15, 0.4],
};
// observatory (1345, 455); establishing pushes stay ≤ 1.15× so the painting stays sharp
const SHOTS = [
  { t: 0, x: 860, y: 470, zoom: 1.02 },
  { t: 0.45, x: 960, y: 470, zoom: 1.06 },
  { t: 1, x: 1120, y: 470, zoom: 1.14 },
];

// upright: the frame is a tall window that travels across the plain to the observatory and sun
const SHOTS_PORTRAIT = [
  { t: 0, x: 760, y: 470, zoom: 1.0 },
  { t: 0.5, x: 1180, y: 470, zoom: 1.02 },
  { t: 1, x: 1400, y: 450, zoom: 1.08 },
];

export default function Wanderer() {
  const ref = useRef(null);
  useScene(ref, "wanderer", TRACKS, { shots: SHOTS, shotsPortrait: SHOTS_PORTRAIT });
  const reveal = useStore(experienceStore, (s) => s.reveal);

  // After the film leader: title comes into focus, the silhouette and dust emerge.
  useEffect(() => {
    if (!reveal) return undefined;
    const stage = ref.current?.querySelector(".stage");
    if (!stage) return undefined;
    stage.classList.remove("is-revealing");
    void stage.offsetWidth; // restart the CSS animation
    stage.classList.add("is-revealing");
    const id = setTimeout(() => stage.classList.remove("is-revealing"), 1800);
    return () => clearTimeout(id);
  }, [reveal]);

  return (
    <section id="wanderer" ref={ref} className="scene scene-wanderer" aria-labelledby="film-title">
      <div className="stage">
        <World
          plate="wanderer"
          priority
          layers={[{ name: "rocks", depth: 0.05 }]}
          art={
            <>
              {/* the painted sun (1415, 280): a local warm bloom, never a screen-wide flash */}
              <span className="light sun-glow" style={at(1335, 200, 160, 160)} aria-hidden="true" />
              {/* heat shimmer is confined to the far horizon band; it never touches the figure or text */}
              <span className="at shimmer" style={at(0, 585, 1100, 70)} aria-hidden="true" />
            </>
          }
        />
        <World3D />
        <Particles kind="dust" className="dust" />
        <div className="wanderer-figure" data-depth="0.7" data-prop="figure">
          <picture>
          <source media={POCKET_QUERY} srcSet={BLANK} />
          <img
            src={media.character("wanderer-figure.webp")}
            srcSet={`${media.character("wanderer-figure-480.webp")} 480w, ${media.character("wanderer-figure.webp")} 720w`}
            sizes="(max-width: 760px) 64vw, 47vh"
            width="720"
            height="1080"
            alt="Illustrated Anshuman seen from behind: glasses, olive field jacket, canvas satchel and a windblown scarf, looking across the desert"
            decoding="async"
            fetchpriority="high"
          />
          </picture>
          <FigureCanvas />
        </div>
        <div className="hero-copy">
          <h1 id="film-title" className="hero-title">
            <span className="film-title">{film.title}</span>
            <span className="sr-only">: </span>
            <span className="hero-name">{person.name}</span>
          </h1>
          <p className="hero-role">
            {person.role} <span aria-hidden="true">·</span> {person.location}
          </p>
          <p className="hero-sub">{film.subtitle}</p>
          <p className="hero-intro">{person.pitch}</p>
          <div className="hero-actions">
            <a className="btn btn-solid" href="#origins">
              Begin the journey <span aria-hidden="true">↓</span>
            </a>
            <a className="btn" href="#archives">
              Selected work
            </a>
            <button type="button" className="btn btn-quiet js-only" onClick={replayOpening}>
              Replay opening
            </button>
          </div>
          <p className="scroll-hint meta" aria-hidden="true">
            Scroll
          </p>
        </div>
        <ScarfSecret />
        <Particles kind="dustNear" className="dust dust-near" />
        <GateBridge />
      </div>
    </section>
  );
}
