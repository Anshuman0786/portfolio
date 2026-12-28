import { milestones, pocket, site, film } from "../../content.js";
import { PocketShot, PocketLink } from "./PocketArt.jsx";

// 05 · Evolution. The evidence board, then its red thread running down the gutter with the six
// real milestones pinned to it, oldest first, one to a row. Dates are shown only where
// content.js has one. Each card can show the evidence behind it, in place.
export default function PocketEvolution() {
  return (
    <section id="evolution" className="pocket-scene pocket-evolution" aria-labelledby="evolution-title">
      <PocketShot
        id="evolution"
        name="evolution"
        width={992}
        height={1586}
        alt="A dark green pinboard under a lamp, with notes and photographs joined by a red thread"
        tagline={pocket.taglines.evolution}
        lead={film.evolution.lead}
      />
      <ol className="pocket-inner pocket-timeline">
        {milestones.map((m, i) => (
          <li key={m.id} className="pocket-pin" style={{ "--tilt": i % 2 ? "0.5deg" : "-0.5deg" }}>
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
                      src={`${site.media}/evidence/preza.webp`}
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
