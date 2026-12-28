import { useRef, useState } from "react";
import { interests, film, projects } from "../content.js";
import World, { at } from "../components/experience/World.jsx";
import Particles from "../components/experience/Particles.jsx";
import ArcadeScreen from "../components/interaction/ArcadeScreen.jsx";
import { useScene } from "../motion/timeline.js";
import Bridge from "../components/experience/Bridge.jsx";
import { openFocus, closeFocus, focusStore } from "../motion/focus.js";
import { isCine, motionStore } from "../motion/preferences.js";
import { useStore } from "../lib/store.js";
import { quadMatrix3d } from "../motion/camera.js";
import { SCREEN } from "../motion/transitions.js";
import { sfx } from "../audio/audioEngine.js";

// Chapter 06: the projection booth. The film canisters actually painted on the shelf and table
// are the selectors: each projects a note onto the real screen (mapped onto its quad). The arcade
// cabinet is a hit target pinned to its face; the camera moves to it and a front-on bezel built
// from the cabinet's own materials rises over the painted glass so the game is readable.
// The exit projects the lake onto the screen and goes through it (motion/transitions).
const TRACKS = {
  reels: [0.1, 0.24],
  arcade: [0.5, 0.62],
};
const SHOTS = [
  { t: 0, x: 640, y: 470, zoom: 1.05 },
  { t: 0.3, x: 560, y: 430, zoom: 1.04 },
  { t: 0.6, x: 1180, y: 430, zoom: 1.04 },
  { t: 1, x: 1236, y: 330, zoom: 1.08 },
];
// upright: the projector, along its beam to the cabinet, then up to the screen
const SHOTS_PORTRAIT = [
  { t: 0, x: 640, y: 470, zoom: 1.05 },
  { t: 0.12, x: 380, y: 470, zoom: 1.05 },
  { t: 0.34, x: 380, y: 470, zoom: 1.05 },
  { t: 0.52, x: 1470, y: 500, zoom: 1.05 },
  { t: 0.72, x: 1470, y: 500, zoom: 1.05 },
  { t: 0.9, x: 1236, y: 330, zoom: 1.08 },
  { t: 1, x: 1236, y: 330, zoom: 1.1 },
];
// painted canisters (art px)
const CANS = [
  [6, 712, 254, 96],
  [438, 590, 128, 58],
  [198, 112, 100, 136],
  [194, 318, 86, 124],
];
const CABINET = { x: 1380, y: 415, width: 245, height: 231 };
// the cabinet's own tube face, measured on cinema.webp (inner corners, inset 2 px). The games run
// on this quad, in the painting's coordinates: the camera goes to the real cabinet, nothing is
// built over it.
const CAB_GLASS = [
  [1472, 477],
  [1550, 478],
  [1540, 556],
  [1455, 555],
];
// what the camera frames when the cabinet is used: the glass with its bezel around it
const CAB_FOCUS = { x: 1436, y: 458, width: 136, height: 116 };
const CAB_W = 440;
const CAB_H = 420;
const CAB_M = quadMatrix3d(CAB_W, CAB_H, CAB_GLASS);
const SCREEN_M = quadMatrix3d(360, 150, SCREEN);
const snakeRepo = projects.find((p) => p.slug === "snake-game")?.github;

export default function CinemaRoom() {
  const ref = useRef(null);
  const cabBtn = useRef(null);
  const [reel, setReel] = useState(interests[0].id);
  const [playing, setPlaying] = useState(false);
  const focus = useStore(focusStore);
  const cine = useStore(motionStore, (m) => m.cine);
  useScene(ref, "cinema", TRACKS, { shots: SHOTS, shotsPortrait: SHOTS_PORTRAIT, land: 0.3 });
  const selected = interests.find((r) => r.id === reel) ?? interests[0];

  const choose = (id) => {
    setReel(id);
    sfx("reel");
  };

  const openCabinet = () => {
    sfx("click");
    if (!isCine()) return setPlaying(true);
    openFocus({
      id: "cabinet",
      scene: "cinema",
      stage: ref.current.querySelector(".stage"),
      surface: ref.current.querySelector(".cab-screen"),
      rect: CAB_FOCUS,
      maxZoom: 6.4,
      padding: 36,
      opener: cabBtn.current,
      backLabel: "Back to room",
      onEntered: () => setPlaying(true),
      onLeave: () => setPlaying(false),
      onExit: () => setPlaying(false),
    });
  };

  return (
    <section id="cinema" ref={ref} className="scene scene-cinema" aria-labelledby="cinema-title">
      <div className="stage">
        <World
          plate="cinema"
          layers={[{ name: "chair", depth: 0.08 }]}
          art={
            <>
              <span className="light lens-glow" style={at(400, 440, 110, 110)} aria-hidden="true" />
              {/* projector light only between the lens and the wall it falls on */}
              <span className="at beam" style={at(455, 380, 560, 260)} aria-hidden="true">
                <Particles kind="motes" />
              </span>
              <span className="light reel-hub" style={at(372, 268, 96, 96)} aria-hidden="true" />
              <span className="light booth-lamp" style={at(420, 70, 180, 140)} aria-hidden="true" />
              {interests.map((r, i) => (
                <button
                  key={r.id}
                  type="button"
                  className={`at hotspot canister can-${i} js-only`}
                  style={at(...CANS[i])}
                  aria-pressed={reel === r.id}
                  onClick={() => choose(r.id)}
                  data-at="0.08,1.1"
                  data-focus-dim
                >
                  <span className="hotspot-label">Canister: {r.label}</span>
                </button>
              ))}
              <button
                ref={cabBtn}
                type="button"
                className="at hotspot cabinet-hit js-only"
                style={at(CABINET.x, CABINET.y, CABINET.width, CABINET.height)}
                onClick={openCabinet}
                data-at="0.4,1.1"
                data-focus-dim
              >
                <span className="hotspot-label">Play the arcade cabinet</span>
              </button>
            </>
          }
        >
          {/* the projection sits on the painted screen's own perspective plane */}
          <div className="surface cinema-screen js-only" style={{ ...at(0, 0, 360, 150), transform: SCREEN_M }} aria-live="polite">
            <p className="screen-label meta">{selected.label}</p>
            <p className="screen-text">{selected.text}</p>
          </div>
          {/* the cabinet's game, on the cabinet's own glass (same perspective plane as the paint) */}
          <div
            className="surface cab-screen js-only"
            style={{ ...at(0, 0, CAB_W, CAB_H), transform: CAB_M }}
            hidden={!(playing && cine)}
            role="region"
            aria-label="Arcade cabinet"
          >
            {playing && cine && <ArcadeScreen hostId="cabinet" active onBack={() => closeFocus()} backLabel="Back to room" />}
          </div>
        </World>
        <div className="scene-copy cinema-copy" data-focus-dim>
          <p className="meta">Chapter 06</p>
          <h2 id="cinema-title">{film.cinema.heading}</h2>
          <p className="lead">{film.cinema.lead}</p>
          <dl className="interest-list no-js-only">
            {interests.map((r) => (
              <div key={r.id}>
                <dt>{r.label}</dt>
                <dd>{r.text}</dd>
              </div>
            ))}
          </dl>
          {/* reading alternative for the canisters (also the flow layout's selector) */}
          <div className="reel-tags js-only" role="group" aria-label="Project a film canister">
            {interests.map((r) => (
              <button key={r.id} type="button" className="reel-tag" aria-pressed={reel === r.id} onClick={() => choose(r.id)}>
                {r.label}
              </button>
            ))}
          </div>
          <p className="screen-flow js-only" aria-live="polite">
            <span className="meta">On screen · {selected.label}</span> {selected.text}
          </p>
          <p className="arcade-note">
            <button type="button" className="linklike js-only" onClick={openCabinet}>
              Play the arcade cabinet
            </button>{" "}
            · four small original games. The real Snake is C++ and raylib
            {snakeRepo && (
              <>
                :{" "}
                <a href={snakeRepo} target="_blank" rel="noopener noreferrer">
                  source on GitHub<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </>
            )}
            .
          </p>
        </div>
        {/* reading layout only (no camera to move): the cabinet as a plain block in the page */}
        {!cine && <CabinetBlock open={playing} onBack={() => setPlaying(false)} />}
        <Bridge id="screen" />
      </div>
    </section>
  );
}

// The reading layout has no camera, so the cabinet's game is a plain block in the page there.
function CabinetBlock({ open, onBack }) {
  if (!open) return null;
  return (
    <div className="cabinet-close" role="region" aria-label="Arcade cabinet">
      <div className="cab-bezel">
        <span className="cab-marquee" aria-hidden="true" />
        <div className="cab-glass">
          <ArcadeScreen hostId="cabinet" active={open} onBack={onBack} backLabel="Back to room" />
        </div>
      </div>
    </div>
  );
}
