import { useEffect, useRef } from "react";
import { person, film } from "../content.js";
import Plate, { ART } from "../components/experience/Plate.jsx";
import Particles from "../components/experience/Particles.jsx";
import ScarfSecret from "../components/interaction/ScarfSecret.jsx";
import { useScene } from "../motion/timeline.js";
import { useStore } from "../lib/store.js";
import { experienceStore, showStartPanel } from "../lib/experience.js";

// Chapter 01: desert establishing shot, rear view → three-quarter portrait, sun → lamp match cut.
const TRACKS = {
  establish: [0, 0.18, "linear"],
  lift: [0.18, 0.4],
  push: [0.4, 0.7],
  portrait: [0.44, 0.62],
  glow: [0.7, 0.88],
  out: [0.88, 1, "linear"],
};

export default function Wanderer() {
  const ref = useRef(null);
  useScene(ref, "wanderer", TRACKS);
  const reveal = useStore(experienceStore, (s) => s.reveal);

  // After the film leader: title comes into focus, the silhouette and dust emerge (brief §2, 3550–5000 ms).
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
        <Plate id="desert" focal={[0.55, 0.55]} priority>
          {/* sun position measured from the plate: 84% / 25% */}
          <span className="light sun-glow" aria-hidden="true" />
        </Plate>
        <div className="wanderer-figure">
          <img
            src={`${ART}/wanderer.webp`}
            srcSet={`${ART}/wanderer-480.webp 480w, ${ART}/wanderer.webp 720w`}
            sizes="(max-width: 760px) 64vw, 47vh"
            width="720"
            height="1080"
            alt="Illustrated Anshuman seen from behind: glasses, olive field jacket, canvas satchel and a windblown scarf, looking across the desert"
            decoding="async"
            fetchpriority="high"
          />
        </div>
        <figure className="portrait-insert" data-at="0.42,1.2">
          <img
            src={`${ART}/portrait.webp`}
            width="600"
            height="700"
            loading="lazy"
            decoding="async"
            alt="Three-quarter portrait of illustrated Anshuman: dark rectangular glasses, loose black waves and an olive field jacket"
          />
        </figure>
        <Particles kind="dust" className="dust" />
        <div className="scrim scrim-left" aria-hidden="true" />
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
            <button type="button" className="btn btn-quiet js-only" onClick={showStartPanel}>
              Replay opening
            </button>
          </div>
          <p className="scroll-hint meta" aria-hidden="true">
            Scroll
          </p>
        </div>
        <ScarfSecret />
        <div className="field field-amber" aria-hidden="true" />
      </div>
    </section>
  );
}
