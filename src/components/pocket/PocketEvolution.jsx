import { milestones, pocket, film } from "../../content.js";
import { media } from "../../lib/media.js";
import { PocketShot, PocketLink, SHOT } from "./PocketArt.jsx";

// 05 · Evolution. The evidence board, then its red thread running down the gutter with the six
// real milestones pinned to it, oldest first, one to a row. Dates are shown only where
// content.js has one. Each card can show the evidence behind it, in place.
//
// The room is entered through the archive's far double door, painted close for this one shot:
// the two leaves are that painting's own door, cut along the seam and hung on their outer edges.
// They swing open on their hinges, the board is there through the arch, and the camera walks
// through (pocketBridges.js, "evolution"). All of it follows the scroll, forwards and back. Below,
// the thread is drawn down the gutter as far as the page has been read, and the notes hang a
// little off the wall: each moves at its own pace.
const at = SHOT.evolution.at;
// how far off the wall each note hangs (its pace against the scroll), in card order
const DEPTH = [0.5, 1, 0.3, 0.85, 0.45, 0.7];
export default function PocketEvolution() {
  return (
    <section id="evolution" className="pocket-scene pocket-evolution" aria-labelledby="evolution-title">
      <PocketShot
        id="evolution"
        alt="A dark green pinboard under a lamp, with notes and photographs joined by a red thread"
        tagline={pocket.taglines.evolution}
        lead={film.evolution.lead}
        bridge
      >
        <span className="pocket-glow pocket-glow-board" style={at(150, 60, 720, 720)} aria-hidden="true" />
      </PocketShot>
      <ol className="pocket-inner pocket-timeline" data-pm="">
        {milestones.map((m, i) => (
          <li key={m.id} className="pocket-pin" style={{ "--tilt": i % 2 ? "0.5deg" : "-0.5deg", "--depth": DEPTH[i % DEPTH.length] }}>
            <article className="pocket-note">
              {m.when && <p className="pocket-note-when">{m.when}</p>}
              <h3>{m.title}</h3>
              <p>{m.text}</p>
              {m.href && (
                <p className="pocket-note-links">
                  <PocketLink href={m.href}>{m.hrefLabel}</PocketLink>
                </p>
              )}
              {m.evidence && (
                <details className="pocket-evidence">
                  <summary>
                    <span className="pocket-file-mark" aria-hidden="true" />
                    Evidence: {m.evidence.label}
                  </summary>
                  {m.evidence.kind === "photo" && (
                    <img
                      src={media.project("preza-storefront")}
                      width="640"
                      height="400"
                      loading="lazy"
                      decoding="async"
                      alt="Screenshot of the live preza.co.in storefront"
                    />
                  )}
                  <p>{m.evidence.text}</p>
                  {m.evidence.href && (
                    <p className="pocket-note-links">
                      <PocketLink href={m.evidence.href} download={m.evidence.href.endsWith(".pdf")}>
                        {m.evidence.hrefLabel}
                      </PocketLink>
                    </p>
                  )}
                </details>
              )}
            </article>
          </li>
        ))}
      </ol>
      <p className="pocket-inner pocket-onward pocket-onward-quiet">
        <a href="#cinema">
          Off the clock: the projection room <span aria-hidden="true">↓</span>
        </a>
      </p>
    </section>
  );
}
