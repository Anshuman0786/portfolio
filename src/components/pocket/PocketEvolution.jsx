import { milestones, pocket, site, film } from "../../content.js";
import { PocketShot, PocketLink, Portal, Piece, SHOT } from "./PocketArt.jsx";
import { ART, DOOR, PORTALS } from "./geometry.js";

// 05 · Evolution. The evidence board, then its red thread running down the gutter with the six
// real milestones pinned to it, oldest first, one to a row. Dates are shown only where
// content.js has one. Each card can show the evidence behind it, in place.
//
// The room is entered through the archive's far door (Portal): the camera comes down the aisle,
// the two leaves (the painting's own door, cut at the seam and hung on their outer edges) swing
// open on their hinges, the board is there through the arch, and the camera goes through. All of
// it follows the scroll, forwards and back. Below, the thread is drawn down the gutter as far as
// the page has been read, and the notes hang a little off the wall: each moves at its own pace.
const SHOT_D = PORTALS.evolution.shot;
const DOOR_H = DOOR.floor - DOOR.top;
const RISE = ((DOOR.spring - DOOR.top) / DOOR_H) * 100;
const halfArch = (flip) => {
  const pts = [[0, 100], [0, RISE]];
  for (let i = 1; i <= 8; i++) {
    const a = Math.PI + (Math.PI / 2) * (i / 8);
    pts.push([100 + 100 * Math.cos(a), RISE + RISE * Math.sin(a)]);
  }
  pts.push([100, 100]);
  return `polygon(${pts.map(([x, y]) => `${(flip ? 100 - x : x).toFixed(2)}% ${y.toFixed(2)}%`).join(", ")})`;
};
const leaf = (x, w, side, flip) => (
  <Piece name="archives" W={ART.archives.W} H={ART.archives.H} cut={SHOT_D.piece(x, DOOR.top, w, DOOR_H)} className={`pm-leaf pm-leaf-${side}`} clipPath={halfArch(flip)} />
);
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
        from={
          <Portal id="evolution" tint>
            {leaf(DOOR.left, DOOR.seam - DOOR.left, "left", false)}
            {leaf(DOOR.seam, DOOR.right - DOOR.seam, "right", true)}
          </Portal>
        }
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
