import { media } from "../../lib/media.js";
import { Fragment, useState } from "react";
import { film, interests, pocket } from "../../content.js";
import { sfx } from "../../audio/audioEngine.js";
import { PocketShot, Fx, SHOT } from "./PocketArt.jsx";
import { ART, clipOf } from "./geometry.js";
import { useLeader } from "./useLeader.js";

// 06 · Beyond the Code. The projection room. Choosing a reel changes what is on the painted
// screen (its title, in the projector's own light) and the readable note under the room; the
// screen is decoration, the note is the content. The film leader can be run on the screen as a
// voluntary 3–2–1, with its real clicks if sound is on.
//
// The booth is entered through a photograph: one of the prints pinned to the evidence board is
// this room, and the camera goes into it until the print is the frame (pocketBridges.js). In the booth the
// two reels turn (each is the painting's own reel face, turned in its own tilted plane), dust
// hangs in the projector's beam, and the lamp and the light on the screen waver slightly.
const at = SHOT.cinema.at;
const { W, H } = ART.cinema;
// the reels' front faces: [centre x, centre y, half width, half height] of each ellipse, and the
// part of the left one that the projector does not hide
const REELS = [
  { id: "a", e: [117, 950, 53, 123], seen: [[55, 815], [180, 815], [180, 984], [152, 988], [150, 1008], [122, 1012], [92, 1040], [84, 1080], [55, 1080]] },
  { id: "b", e: [321, 953, 51, 131] },
];
// the beam, from the lens out across the booth
const BEAM = [380, 950, 400, 320];
const BEAM_SHAPE = [[384, 1112], [700, 958], [780, 990], [780, 1240], [700, 1262], [384, 1152]];

function Reel({ id, e: [cx, cy, rx, ry], seen }) {
  const box = [cx - rx, cy - ry, rx * 2, ry * 2];
  const k = rx / ry; // how far the face is turned from the lens
  return (
    <span className={`pocket-reel is-${id}`} style={{ ...at(...box), clipPath: seen ? `polygon(${clipOf(seen, ART.cinema, box)})` : undefined }} aria-hidden="true">
      <span className="pocket-reel-plane" style={{ width: `${100 / k}%`, marginLeft: `${-50 / k}%`, transform: `scaleX(${k.toFixed(4)})` }}>
        <span className="pocket-reel-face">
          <img
            src={media.mobile("cinema")}
            width={W}
            height={H}
            loading="lazy"
            decoding="async"
            alt=""
            draggable="false"
            style={{ left: `${(-box[0] / box[2]) * 100}%`, top: `${(-box[1] / box[3]) * 100}%`, width: `${(W / box[2]) * 100}%`, height: `${(H / box[3]) * 100}%` }}
          />
        </span>
      </span>
    </span>
  );
}
export default function PocketCinema() {
  const [reel, setReel] = useState(interests[0].id);
  const { digit, run } = useLeader();
  const current = interests.find((i) => i.id === reel);
  // the cabinet's games live in the workshop computer on a phone: go there, and come back here
  const toArcade = () => window.dispatchEvent(new CustomEvent("pocket:arcade", { detail: { from: "cinema", label: "Back to Beyond the Code" } }));

  const choose = (id) => {
    if (id === reel) return;
    sfx("reel");
    setReel(id);
  };

  return (
    <section id="cinema" className="pocket-scene pocket-cinema" aria-labelledby="cinema-title">
      <PocketShot
        id="cinema"
        alt="A small projection booth: an old film projector throws a warm beam toward a screen framed by red curtains and empty seats"
        tagline={pocket.taglines.cinema}
        lead={film.cinema.lead}
        bridge
      >
        {REELS.map((r) => (
          <Reel key={r.id} {...r} />
        ))}
        <span className="pocket-glow pocket-glow-booth" style={at(40, -80, 520, 520)} aria-hidden="true" />
        <span className="pocket-beam" aria-hidden="true" />
        <Fx
          kind="dust"
          className="pocket-beam-dust"
          box={at(...BEAM)}
          style={{ clipPath: `polygon(${clipOf(BEAM_SHAPE, ART.cinema, BEAM)})` }}
          opts={{ n: 34, depth: 3, speed: 7, angle: -24, size: [0.6, 1.9], alpha: 0.75, sway: 8, parallax: 16, rgb: "255,226,168" }}
        />
        <div className={`pocket-projection${digit !== null ? " is-leader" : ""}`} aria-hidden="true">
          {digit !== null ? (
            <span key={`d${digit}`} className="pocket-projection-digit">
              {digit}
            </span>
          ) : (
            <span key={reel} className="pocket-projection-title">
              {current.label}
            </span>
          )}
        </div>
      </PocketShot>

      <div className="pocket-inner pocket-reels">
        <p className="pocket-cue">{pocket.reelsCue}</p>
        <div className="pocket-tabs js-only" role="group" aria-label="Reels">
          {interests.map((it) => (
            <button key={it.id} type="button" aria-pressed={it.id === reel} onClick={() => choose(it.id)}>
              {it.label}
            </button>
          ))}
        </div>
        <div className="pocket-reel-notes" aria-live="polite">
          {interests.map((it) => (
            <section key={it.id} className={`pocket-reel-note${it.id === reel ? " is-current" : ""}`}>
              {/* the arrow is set in the body face: the display face would fetch a whole extra subset for it */}
              <h3>
                {it.label.split("→").map((part, i) => (
                  <Fragment key={part}>
                    {i > 0 && <span className="pocket-arrow">→</span>}
                    {part}
                  </Fragment>
                ))}
              </h3>
              <p>{it.text}</p>
            </section>
          ))}
        </div>
        <p className="pocket-row">
          <button type="button" className="pocket-ghost js-only" onClick={run} disabled={digit !== null}>
            {digit !== null ? "Leader running…" : "Run the film leader (3 · 2 · 1)"}
          </button>
          <a href="#workshop" className="pocket-ghost" onClick={toArcade}>
            Play the arcade in the workshop
          </a>
        </p>
        <p className="pocket-fine">
          Four small original games run on the workshop computer. What I build for a living is in <a href="#archives">the archives</a>.
        </p>
      </div>
    </section>
  );
}
