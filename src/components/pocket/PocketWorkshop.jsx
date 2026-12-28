import { film, pocket, skills } from "../../content.js";
import { ChapterTitle, POCKET_ART } from "./PocketArt.jsx";
import { ART, closeShot } from "./geometry.js";
import PocketCRT from "./PocketCRT.jsx";

// 03 · The Workshop. The journal's desk carries on as the bench. What Anshuman works with is
// stated first, in plain sight (three groups from content.js): nobody has to switch a computer
// on, or play a game, to learn it. Then the old machine itself, the whole shot: power it on and
// the camera moves into the glass (PocketCRT). Then the way on to the work.
const chapter = film.chapters.find((c) => c.id === "workshop");

// The way in from Origins is one move along the desk: the frame starts on the notebook and
// travels right, over the same lamp-lit wood, until it is over the bench in front of the
// computer. Two paintings, cut at desk height to one scale and joined where both are bare wood;
// the join is a soft overlap, so there is no line to cross. Driven by the scroll, both ways.
const PAN_RATIO = 0.694;
const PAN_FROM = closeShot({ ...ART.origins, zoom: 1, cx: 0, cy: 690, fx: 0, fy: 0, ratio: PAN_RATIO });
const PAN_TO = closeShot({ ...ART.workshop, zoom: 1.09, cx: 78, cy: 1066, fx: 0, fy: 0, ratio: PAN_RATIO }); // from just right of the mug

function DeskPan() {
  const img = (art, shot) => <img className="pocket-art" src={`${POCKET_ART}/${art.name}.webp`} width={art.W} height={art.H} loading="lazy" decoding="async" alt="" draggable="false" style={shot.whole} />;
  return (
    <div className="pocket-pan" data-pm="" aria-hidden="true">
      <div className="pocket-pan-strip">
        <div className="pocket-pan-shot is-to">{img(ART.workshop, PAN_TO)}</div>
        <div className="pocket-pan-shot is-from">{img(ART.origins, PAN_FROM)}</div>
      </div>
    </div>
  );
}

export default function PocketWorkshop() {
  return (
    <section id="workshop" className="pocket-scene pocket-workshop" aria-labelledby="workshop-title">
      <DeskPan />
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
