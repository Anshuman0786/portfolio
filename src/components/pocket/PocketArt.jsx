import { film, site } from "../../content.js";
import { SHOTS, PORTALS, coverShot, clipOf, holeOf } from "./geometry.js";

export { closeShot } from "./geometry.js";
export const POCKET_ART = `${site.media}/pocket`;

// One painting. Always carries its intrinsic size (no layout shift) and sits on a frame filled
// with the scene's own hue, so a slow connection shows a quiet placeholder, never a blank hole.
export function PocketArt({ name, width, height, alt, priority = false, className = "", style }) {
  return (
    <img
      className={`pocket-art ${className}`}
      src={`${POCKET_ART}/${name}.webp`}
      width={width}
      height={height}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchpriority={priority ? "high" : undefined}
      draggable="false"
      style={style}
    />
  );
}

// where things are in each establishing shot: SHOT.origins.at(x, y, w, h) is the CSS box of an
// art-pixel rectangle of that chapter's painting, as the frame crops it
export const SHOT = Object.fromEntries(Object.entries(SHOTS).map(([id, s]) => [id, coverShot(s)]));

// An establishing shot with its chapter title over the painting's quiet area.
//   .pocket-shot        the frame the camera follows (pocketMotion.js writes its progress here)
//   .pm-portal          holds the picture to the opening it is entered through (see Portal)
//   .pm-cam             the scroll camera: the painting and everything registered with it
//   layers              pictures that move on their own (a nearer plane of the same painting)
//   from                the scene being left, lying over this one until the camera is through
export function PocketShot({ id, alt, tagline, lead, children, layers, from, pass }) {
  const chapter = film.chapters.find((c) => c.id === id);
  const { art } = SHOTS[id];
  const P = from && PORTALS[id] && !pass ? PORTALS[id] : null;
  const span = pass ?? P?.window; // the part of the frame's rise over which the way in plays
  return (
    <div
      className={`pocket-shot pocket-shot-${id}`}
      data-pm=""
      data-pm-pass={span ? span.join(",") : undefined}
      data-pm-portal={P ? id : undefined}
      style={P ? { "--hx": `${P.start[0].toFixed(3)}%`, "--hy": `${P.start[1].toFixed(3)}%`, "--fx": `${P.focus[0]}%`, "--fy": `${P.focus[1]}%` } : undefined}
    >
      <div className="pocket-shot-frame">
        <div className="pm-portal">
          <div className="pm-cam" data-fx-host="">
            <PocketArt name={art.name} width={art.W} height={art.H} alt={alt} style={SHOT[id].whole} />
            {children}
          </div>
          {layers}
        </div>
        {from}
      </div>
      <div className="pocket-shot-title">
        <ChapterTitle chapter={chapter} tagline={tagline} />
        {lead && <p className="pocket-lead">{lead}</p>}
      </div>
    </div>
  );
}

// The scene being left, over the frame of the one being entered: its painting with the opening
// cut out (geometry.js, PORTALS). `inner` keeps what the painter put inside the opening and lets
// it thin out as the camera closes in; `tint` is the dimness of a room, a print or a projection
// seen from outside, which clears the same way. Children are moving parts (the door's leaves).
export function Portal({ id, inner = false, tint = false, children }) {
  const P = PORTALS[id];
  const { art } = P;
  const img = { src: `${POCKET_ART}/${art.name}.webp`, width: art.W, height: art.H, loading: "lazy", decoding: "async", alt: "", draggable: "false" };
  return (
    <div className={`pm-from pm-from-${id}`} aria-hidden="true">
      {inner && <img {...img} className="pocket-art pm-from-inner" style={{ ...P.shot.whole, clipPath: `polygon(${clipOf(P.hole, art)})` }} />}
      {tint && <span className="pm-from-tint" style={{ ...P.shot.at(...P.box), clipPath: `polygon(${clipOf(P.hole, art, P.box)})` }} />}
      <img {...img} className="pocket-art pm-from-wall" style={{ ...P.shot.whole, clipPath: holeOf(P.hole, art) }} />
      {children}
    </div>
  );
}

// Atmosphere drawn on a canvas inside a frame (pocketFx.js): dust, rain, or a warp of the painting.
export function Fx({ kind, opts, box, className = "", style }) {
  return <canvas className={`pocket-fx ${className}`} data-fx={kind} data-fx-opts={opts ? JSON.stringify(opts) : undefined} style={{ ...box, ...style }} aria-hidden="true" />;
}

// "04 · The Archives" over the chapter's tagline, as one heading: screen readers hear the
// chapter name first, sighted readers see the line.
export function ChapterTitle({ chapter, tagline }) {
  return (
    <h2 id={`${chapter.id}-title`} className="pocket-h2">
      <span className="pocket-eyebrow">
        {chapter.no} <span aria-hidden="true">·</span> {chapter.label}
      </span>
      <span className="sr-only">: </span>
      <span className="pocket-tagline">{tagline}</span>
    </h2>
  );
}

export const isExternal = (href) => /^https?:/.test(href);

// Link that opens outside sites in a new tab (and says so), and keeps in-page and mail links plain.
export function PocketLink({ href, children, className, download }) {
  const ext = isExternal(href);
  return (
    <a
      className={className}
      href={href}
      {...(ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      {...(download ? { download: "" } : {})}
    >
      {children}
      {ext && (
        <>
          <span aria-hidden="true"> ↗</span>
          <span className="sr-only"> (opens in a new tab)</span>
        </>
      )}
    </a>
  );
}

// A cut-out of a painting (see closeShot().piece): never fetched before it is near the screen.
export function Piece({ name, W, H, cut, className, clipPath }) {
  return (
    <span className={`pocket-piece ${className}`} style={{ ...cut.box, clipPath }} aria-hidden="true">
      <img src={`${POCKET_ART}/${name}.webp`} width={W} height={H} loading="lazy" decoding="async" alt="" style={cut.img} />
    </span>
  );
}
