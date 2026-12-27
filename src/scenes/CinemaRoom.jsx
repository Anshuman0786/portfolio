import { useRef, useState } from "react";
import { interests, film, projects } from "../content.js";
import Plate from "../components/experience/Plate.jsx";
import Particles from "../components/experience/Particles.jsx";
import SnakeGame from "../components/interaction/SnakeGame.jsx";
import { useScene } from "../motion/timeline.js";
import { sfx } from "../audio/audioEngine.js";

// Chapter 06: projection booth. Film canisters project short notes onto the painted screen
// (measured x 63.3–84.6 %, y 15.8–30.8 %). The arcade cabinet opens an original Snake game.
const TRACKS = {
  pan: [0, 0.3],
  push: [0.2, 0.42],
  reels: [0.18, 0.3],
  arcade: [0.4, 0.5],
  out: [0.86, 1, "linear"],
};
const snakeRepo = projects.find((p) => p.slug === "snake-game")?.github;

export default function CinemaRoom() {
  const ref = useRef(null);
  const [reel, setReel] = useState(interests[0].id);
  const [playing, setPlaying] = useState(false);
  useScene(ref, "cinema", TRACKS, { land: 0.32 });
  const selected = interests.find((r) => r.id === reel) ?? interests[0];

  return (
    <section
      id="cinema"
      ref={ref}
      className="scene scene-cinema"
      aria-labelledby="cinema-title"
      style={{ "--fx": 0.5, "--fy": 0.45, "--ox": 0.74, "--oy": 0.3 }}
    >
      <div className="stage">
        <Plate id="cinema">
          <span className="light projector-beam" aria-hidden="true" />
        </Plate>
        <div className="on-art beam-motes" style={{ "--ax": 0.27, "--ay": 0.3, "--aw": 0.36, "--ah": 0.45 }} aria-hidden="true">
          <Particles kind="motes" />
        </div>

        <div className="scrim scrim-left" aria-hidden="true" />
        <div className="scene-copy cinema-copy">
          <p className="meta">Chapter 06</p>
          <h2 id="cinema-title">{film.cinema.heading}</h2>
          <p className="lead">{film.cinema.lead}</p>
          {/* without JavaScript the notes are simply listed */}
          <dl className="interest-list no-js-only">
            {interests.map((r) => (
              <div key={r.id}>
                <dt>{r.label}</dt>
                <dd>{r.text}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="reels js-only" role="group" aria-label="Film canisters: choose one to project" data-at="0.16,1.1">
          {interests.map((r, i) => (
            <button
              key={r.id}
              type="button"
              className={`reel reel-${r.id}`}
              aria-pressed={reel === r.id}
              onClick={() => {
                setReel(r.id);
                sfx("reel");
              }}
            >
              <ReelArt kind={i} />
              <span className="reel-label">{r.label}</span>
            </button>
          ))}
        </div>
        <div
          className="on-art cinema-screen js-only"
          style={{ "--ax": 0.636, "--ay": 0.162, "--aw": 0.206, "--ah": 0.142 }}
          data-at="0.15,1.1"
        >
          <p className="screen-label meta">{selected.label}</p>
          <p className="screen-text" aria-live="polite">
            {selected.text}
          </p>
        </div>
        <div className="on-art arcade-spot js-only" style={{ "--ax": 0.83, "--ay": 0.43, "--aw": 0.13, "--ah": 0.26 }} data-at="0.3,1.1">
          <button type="button" className="btn btn-solid arcade-btn" onClick={() => setPlaying(true)}>
            Play the arcade
          </button>
        </div>
        <p className="arcade-note">
          The cabinet runs a small original Snake. The real one is C++ and raylib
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
        <div className="field field-gold" aria-hidden="true" />
      </div>
      <SnakeGame open={playing} onClose={() => setPlaying(false)} repo={snakeRepo} />
    </section>
  );
}

// Original canister decals: one thematic object each (dunes, aperture, branching path, storyboard).
function ReelArt({ kind }) {
  const decal = [
    <g key="d">
      <circle cx="38" cy="30" r="7" fill="#c78e48" />
      <path d="M12 46 Q 26 36 36 44 T 64 42 L64 52 L12 52 Z" fill="#98836a" />
    </g>,
    <g key="a" fill="none" stroke="#e8ddc5" strokeWidth="2">
      <circle cx="38" cy="38" r="14" />
      {[0, 60, 120, 180, 240, 300].map((r) => (
        <path key={r} d="M38 24 L44 38" transform={`rotate(${r} 38 38)`} />
      ))}
    </g>,
    <g key="g" fill="none" stroke="#e8ddc5" strokeWidth="2" strokeLinecap="round">
      <path d="M38 54 V40 M38 40 L26 26 M38 40 L50 26 M50 26 L56 20 M50 26 L50 18" />
      <circle cx="26" cy="24" r="3" fill="#893d33" stroke="none" />
    </g>,
    <g key="s" fill="none" stroke="#e8ddc5" strokeWidth="1.8">
      <rect x="20" y="24" width="15" height="11" />
      <rect x="41" y="24" width="15" height="11" />
      <rect x="20" y="41" width="15" height="11" />
      <path d="M41 46 h15" stroke="#c78e48" />
    </g>,
  ][kind % 4];
  return (
    <svg className="reel-art" viewBox="0 0 76 76" width="76" height="76" aria-hidden="true">
      <circle cx="38" cy="38" r="36" fill="#3a3027" stroke="#98836a" strokeWidth="2" />
      <circle cx="38" cy="38" r="30" fill="#24261f" />
      {decal}
    </svg>
  );
}
