import { useRef } from "react";
import { about, film } from "../content.js";
import World, { at } from "../components/experience/World.jsx";
import Particles from "../components/experience/Particles.jsx";
import Journal from "../components/interaction/Journal.jsx";
import { useScene } from "../motion/timeline.js";

// Chapter 02: inside the observatory: a rainy desk at night. Arrival settles the camera over the
// real notebook until the pages fill most of the frame; the exit turns a leaf past the lens.
const TRACKS = {
  copy: [0.12, 0.3],
};
const SHOTS = [
  { t: 0, x: 836, y: 520, zoom: 1.04 },
  { t: 0.28, x: 850, y: 640, zoom: 1.2 },
  { t: 1, x: 850, y: 650, zoom: 1.22 },
];

export default function Origins() {
  const ref = useRef(null);
  useScene(ref, "origins", TRACKS, { shots: SHOTS, land: 0.32 });
  return (
    <section id="origins" ref={ref} className="scene scene-origins" aria-labelledby="origins-title">
      <div className="stage">
        <World
          plate="journal"
          art={
            <>
              <span className="light lamp-glow" style={at(1180, 120, 300, 300)} aria-hidden="true" />
              {/* rain only inside the painted window glass (x 465–1235, y 0–383) */}
              <div className="at rain-window" style={at(465, 0, 770, 383)} aria-hidden="true">
                <Particles kind="rain" />
              </div>
              <span className="light page-pool" style={at(380, 470, 980, 380)} aria-hidden="true" />
            </>
          }
        >
          <Journal />
        </World>
        <div className="scene-copy origins-copy">
          <p className="meta">Chapter 02</p>
          <h2 id="origins-title">{film.origins.heading}</h2>
          <p className="lead">{film.origins.lead}</p>
          <p className="origins-bio">{about.body[0]}</p>
        </div>
        <div className="shade shade-door" data-occ="shade" aria-hidden="true" />
        <div className="occ occ-leaf" data-occ="leaf" aria-hidden="true">
          <span className="leaf-fold" />
        </div>
      </div>
    </section>
  );
}
