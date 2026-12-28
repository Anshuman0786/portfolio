import { film, pocket, skills } from "../../content.js";
import { ChapterTitle } from "./PocketArt.jsx";
import PocketCRT from "./PocketCRT.jsx";

// 03 · The Workshop. The journal's desk carries on as the bench. What Anshuman works with is
// stated first, in plain sight (three groups from content.js): nobody has to switch a computer
// on, or play a game, to learn it. Then the old machine itself, the whole shot: power it on and
// the camera moves into the glass (PocketCRT). Then the way on to the work.
const chapter = film.chapters.find((c) => c.id === "workshop");

export default function PocketWorkshop() {
  return (
    <section id="workshop" className="pocket-scene pocket-workshop" aria-labelledby="workshop-title">
      <div className="pocket-inner pocket-heading" data-lift>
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
