import { useRef } from "react";
import { about, film } from "../content.js";
import World, { at } from "../components/experience/World.jsx";
import Particles from "../components/experience/Particles.jsx";
import { useNotebook, NotebookPages } from "../components/interaction/Notebook.jsx";
import { useScene, getScene, scrollToScene } from "../motion/timeline.js";
import { useStore } from "../lib/store.js";
import { motionStore } from "../motion/preferences.js";
import Bridge from "../components/experience/Bridge.jsx";

// Chapter 02: inside the observatory: a rainy desk at night. Arrival settles the camera over the
// real notebook until the pages fill most of the frame; the exit pushes into the paper itself.
const TRACKS = {
  copy: [0.12, 0.3],
};
const SHOTS = [
  { t: 0, x: 836, y: 520, zoom: 1.04 },
  { t: 0.28, x: 850, y: 640, zoom: 1.2 },
  { t: 1, x: 850, y: 650, zoom: 1.22 },
];

// upright: down from the lamp and the rain to the left page, read it, then across the spine to
// the right page
const SHOTS_PORTRAIT = [
  { t: 0, x: 1120, y: 300, zoom: 1.0 },
  { t: 0.26, x: 646, y: 640, zoom: 1.08 },
  { t: 0.52, x: 646, y: 640, zoom: 1.08 },
  { t: 0.7, x: 1056, y: 640, zoom: 1.08 },
  { t: 1, x: 1056, y: 644, zoom: 1.08 },
];

export default function Origins() {
  const ref = useRef(null);
  useScene(ref, "origins", TRACKS, { shots: SHOTS, shotsPortrait: SHOTS_PORTRAIT, land: 0.32 });
  const cine = useStore(motionStore, (m) => m.cine);
  // the notebook is the painted one: its pages are laid on the paper only while the film runs
  const nb = useNotebook({
    mode: "desktop",
    lay: cine,
    plate: () => ref.current?.querySelector(".plate-img"),
    scale: () => (getScene("origins")?.cam?.k ?? 1) * Math.min(window.devicePixelRatio || 1, 2),
  });
  return (
    <section id="origins" ref={ref} className="scene scene-origins" aria-labelledby="origins-title">
      <div className="stage">
        <World
          plate="origins"
          layers={[
            { name: "chair", depth: 0.07 },
            { name: "lamp", depth: 0.03 },
          ]}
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
          {/* arriving (or this button) brings the notebook into reading view */}
          <button
            type="button"
            className="at hotspot journal-open js-only"
            style={at(400, 505, 905, 300)}
            data-at="-0.2,0.24"
            onClick={() => {
              scrollToScene("origins", 0.3);
              requestAnimationFrame(() => ref.current?.querySelector(".nb-turn:not([hidden])")?.focus({ preventScroll: true }));
            }}
          >
            <span className="hotspot-label">Open notebook</span>
          </button>
          <NotebookPages nb={nb} controls />
        </World>
        <div className="scene-copy origins-copy" data-focus-dim>
          <p className="meta">Chapter 02</p>
          <h2 id="origins-title">{film.origins.heading}</h2>
          <p className="lead">{film.origins.lead}</p>
          <p className="origins-bio">{about.body[0]}</p>
        </div>
        <Bridge id="desk" />
      </div>
    </section>
  );
}
