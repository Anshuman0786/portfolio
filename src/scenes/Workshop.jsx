import { useRef, useState } from "react";
import { skills, film } from "../content.js";
import Plate from "../components/experience/Plate.jsx";
import Terminal from "../components/interaction/Terminal.jsx";
import SoapSecret from "../components/interaction/SoapSecret.jsx";
import { useScene } from "../motion/timeline.js";
import { sfx } from "../audio/audioEngine.js";

// Chapter 03: the CRT wakes, skills are listed in plain text, the live terminal sits in the
// painted screen aperture (measured x 32.4–66.9 %, y 13.3–58.7 %).
const TRACKS = {
  wake: [0.06, 0.22],
  push: [0.25, 0.65],
  keys: [0.65, 0.85],
  out: [0.86, 1, "linear"],
};

export default function Workshop() {
  const ref = useRef(null);
  const [powered, setPowered] = useState(true);
  useScene(ref, "workshop", TRACKS, { land: 0.13 });

  return (
    <section
      id="workshop"
      ref={ref}
      className={`scene scene-workshop${powered ? "" : " is-powered-off"}`}
      aria-labelledby="workshop-title"
      style={{ "--fx": 0.5, "--fy": 0.42, "--ox": 0.5, "--oy": 0.36 }}
    >
      <div className="stage">
        <Plate id="workshop">
          <span className="light crt-glow" aria-hidden="true" />
          <span className="light desk-reflection" aria-hidden="true" />
        </Plate>
        <div className="scrim scrim-left" aria-hidden="true" />
        <div className="scene-copy workshop-copy" data-at="0.04,1.1">
          <p className="meta">Chapter 03</p>
          <h2 id="workshop-title">{film.workshop.heading}</h2>
          <p className="lead">{film.workshop.lead}</p>
          <dl className="skill-groups">
            {skills.map((g) => (
              <div key={g.group}>
                <dt>{g.group}</dt>
                <dd>{g.items.join(" · ")}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="on-art crt-screen js-only" style={{ "--ax": 0.338, "--ay": 0.152, "--aw": 0.318, "--ah": 0.418 }} data-at="0.1,1.1">
          <Terminal
            powered={powered}
            onPower={() => {
              sfx("power");
              setPowered((p) => !p);
            }}
          />
        </div>
        <SoapSecret />
        <div className="crt-vignette" aria-hidden="true" />
        <div className="field field-ink" aria-hidden="true" />
      </div>
    </section>
  );
}
