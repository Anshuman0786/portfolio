import { film, pocket, skills } from "../../content.js";
import { ChapterTitle } from "./PocketArt.jsx";
import PocketCRT from "./PocketCRT.jsx";

// 03 · The Workshop. The journal's desk carries on as the bench; the old computer is the whole
// shot. Power it on and the camera moves into the glass (PocketCRT). The real skills sit under
// it as three plain groups.
const chapter = film.chapters.find((c) => c.id === "workshop");

export default function PocketWorkshop() {
  return (
    <section id="workshop" className="pocket-scene pocket-workshop" aria-labelledby="workshop-title">
      <div className="pocket-inner pocket-heading" data-lift>
        <ChapterTitle chapter={chapter} tagline={pocket.taglines.workshop} />
        <p className="pocket-lead">{film.workshop.lead}</p>
        <p className="pocket-cue js-only">{pocket.powerCue}</p>
      </div>

      <PocketCRT />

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
      </div>
    </section>
  );
}
