import { useRef } from "react";
import { about, film } from "../content.js";
import Plate from "../components/experience/Plate.jsx";
import Particles from "../components/experience/Particles.jsx";
import Journal from "../components/interaction/Journal.jsx";
import { useScene } from "../motion/timeline.js";

// Chapter 02: lamp match cut → rainy desk → the journal lifts into a first-person reading view.
const TRACKS = {
  push: [0, 0.26],
  copy: [0.22, 0.32],
  book: [0.2, 0.32],
  close: [0.8, 0.92],
  out: [0.9, 1, "linear"],
};

export default function Origins() {
  const ref = useRef(null);
  useScene(ref, "origins", TRACKS, { land: 0.33 });
  return (
    <section
      id="origins"
      ref={ref}
      className="scene scene-origins"
      aria-labelledby="origins-title"
      style={{ "--fx": 0.5, "--fy": 0.58 }}
    >
      <div className="stage">
        <Plate id="journal">
          <span className="light lamp-glow" aria-hidden="true" />
        </Plate>
        {/* rain stays inside the painted window (measured: x 28–69 %, y 0–42 %) */}
        <div className="on-art rain-window" style={{ "--ax": 0.285, "--ay": 0.0, "--aw": 0.4, "--ah": 0.41 }}>
          <Particles kind="rain" />
        </div>
        <div className="scrim scrim-top" aria-hidden="true" />
        <div className="scene-copy origins-copy">
          <p className="meta">Chapter 02</p>
          <h2 id="origins-title">{film.origins.heading}</h2>
          <p className="lead">{film.origins.lead}</p>
          <p>{about.body[0]}</p>
        </div>
        <Journal />
        <div className="bezel-cut" aria-hidden="true" />
        <div className="field field-ink" aria-hidden="true" />
      </div>
    </section>
  );
}
