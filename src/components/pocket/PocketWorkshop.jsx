import { film, pocket, skills } from "../../content.js";
import { ChapterTitle } from "./PocketArt.jsx";
import { BRIDGES } from "./pocketBridges.js";
import PocketCRT from "./PocketCRT.jsx";

// 03 · The Workshop. The journal's desk carries on as the bench. What Anshuman works with is
// stated first, in plain sight (three groups from content.js): nobody has to switch a computer
// on, or play a game, to learn it. Then the old machine itself, the whole shot: power it on and
// the camera moves into the glass (PocketCRT). Then the way on to the work.
const chapter = film.chapters.find((c) => c.id === "workshop");

// The way in from Origins is one move along one desk: a painting made for this shot, with the
// notebook at its left end and the computer's keyboard at its right. The stage holds still while
// the camera travels it (pocketBridges.js, "desk"); still, it is simply that painting.
const DESK = BRIDGES.desk.plate;

function DeskStage() {
  return (
    <div className="pocket-desk" data-pm="" data-pm-bridge="desk" aria-hidden="true">
      <div className="pocket-desk-stage">
        <div className="pm-plate" style={{ width: DESK.W, height: DESK.H }}>
          <img src={DESK.src} width={DESK.W} height={DESK.H} loading="lazy" decoding="async" alt="" draggable="false" />
        </div>
      </div>
    </div>
  );
}

export default function PocketWorkshop() {
  return (
    <section id="workshop" className="pocket-scene pocket-workshop" aria-labelledby="workshop-title">
      <DeskStage />
      <div className="pocket-inner pocket-heading">
        <ChapterTitle chapter={chapter} tagline={pocket.taglines.workshop} />
        <p className="pocket-lead">{film.workshop.lead}</p>
      </div>

      <div className="pocket-inner pocket-skills">
        <h3>{pocket.tools}</h3>
        <dl>
          {skills.map((g) => (
            <div key={g.group}>
              <dt>{g.group}</dt>
              <dd>{g.items.join(" · ")}</dd>
            </div>
          ))}
        </dl>
        <p className="pocket-cue js-only">{pocket.powerCue}</p>
      </div>

      <PocketCRT />

      <p className="pocket-inner pocket-onward">
        <a href="#archives" className="pocket-cta">
          See the work <span aria-hidden="true">↓</span>
        </a>
      </p>
    </section>
  );
}
