import { useEffect, useRef, useState } from "react";
import { interests, film, projects } from "../content.js";
import World, { at } from "../components/experience/World.jsx";
import Particles from "../components/experience/Particles.jsx";
import ArcadeScreen from "../components/interaction/ArcadeScreen.jsx";
import { useScene, getScene, viewport } from "../motion/timeline.js";
import { openFocus, closeFocus, focusStore } from "../motion/focus.js";
import { isCine, isReduced } from "../motion/preferences.js";
import { useStore } from "../lib/store.js";
import { quadMatrix3d, projectQuad, quadBounds } from "../motion/camera.js";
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
const CAB_GLASS = [
  [1452, 470],
  [1560, 466],
  [1552, 562],
  [1448, 560],
];
const SCREEN_M = quadMatrix3d(360, 150, SCREEN);
const snakeRepo = projects.find((p) => p.slug === "snake-game")?.github;

export default function CinemaRoom() {
  const ref = useRef(null);
  const cabBtn = useRef(null);
  const [reel, setReel] = useState(interests[0].id);
  const [playing, setPlaying] = useState(false);
  const focus = useStore(focusStore);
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
      surface: ref.current.querySelector(".cabinet-close"),
      rect: CABINET,
      maxZoom: 2.1,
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
        <CabinetCloseup open={playing} onBack={() => (isCine() ? closeFocus() : setPlaying(false))} />
      </div>
    </section>
  );
}

// Front-on cabinet bezel built from the cabinet's materials (tan wood, rust stripe, dark glass).
// It rises from the painted glass's projected rectangle to a readable size, under the cabinet's
// edge, and sinks back on exit. In the flow layout it is simply the cabinet block in place.
function CabinetCloseup({ open, onBack }) {
  const el = useRef(null);
  useEffect(() => {
    const node = el.current;
    if (!open || !node || !isCine()) return;
    const cam = getScene("cinema")?.cam;
    const r = node.getBoundingClientRect();
    if (cam && r.width) {
      const g = quadBounds(projectQuad(cam, CAB_GLASS));
      node.style.setProperty("--gx", `${g.x + g.width / 2 - (r.left + r.width / 2)}px`);
      node.style.setProperty("--gy", `${g.y + g.height / 2 - (r.top + r.height / 2)}px`);
      node.style.setProperty("--gs", `${Math.max(0.05, g.width / r.width)}`);
    }
    node.classList.remove("is-risen");
    void node.offsetWidth;
    node.classList.toggle("is-instant", isReduced());
    node.classList.add("is-risen");
    void viewport;
  }, [open]);
  if (!open) return <div className="cabinet-close" ref={el} hidden />;
  return (
    <div className="cabinet-close" ref={el} role="region" aria-label="Arcade cabinet">
      <div className="cab-bezel">
        <span className="cab-marquee" aria-hidden="true" />
        <div className="cab-glass">
          <ArcadeScreen hostId="cabinet" active={open} onBack={onBack} backLabel="Back to room" />
        </div>
        <span className="cab-deck" aria-hidden="true">
          <i />
          <b />
          <b />
        </span>
      </div>
    </div>
  );
}
