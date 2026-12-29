import PocketWorld3D from "./PocketWorld3D.jsx";
import { film } from "../../content.js";
import { media } from "../../lib/media.js";
import { SHOTS, artBox, clipOf, holeOf } from "./geometry.js";
import { BRIDGES } from "./pocketBridges.js";

export { closeShot } from "./geometry.js";

// One painting. Always carries its intrinsic size (no layout shift) and sits on a frame filled
// with the scene's own hue, so a slow connection shows a quiet placeholder, never a blank hole.
export function PocketArt({ name, width, height, alt, priority = false, className = "", style }) {
  return (
    <img
      className={`pocket-art ${className}`}
      src={media.mobile(name)}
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
// art-pixel rectangle of that chapter's painting, inside the box that carries the painting
export const SHOT = Object.fromEntries(Object.entries(SHOTS).map(([id, s]) => [id, { at: artBox(s.art) }]));

// A painting in its own space: a box of the painting's shape that covers whatever frame it is
// in (pocket.css, .pm-world). Children are placed in the painting's pixels and ride with it.
export function World({ art, focus = [0.5, 0.5], children }) {
  return (
    <div className="pm-world" style={{ "--art-w": art.W, "--art-h": art.H, "--art-px": focus[0], "--art-py": focus[1] }}>
      {children}
    </div>
  );
}

// An establishing shot with its chapter title over the painting's quiet area.
//   .pocket-shot        the frame the camera follows (pocketMotion.js writes its progress here);
//                       while the camera runs it is one screen taller than its stage, and the
//                       stage holds still while the way in plays (pocket.css, "stages")
//   .pm-portal          holds the picture behind the opening it is entered through
//   .pm-cam             the scroll camera: the painting and everything registered with it
//   layers              pictures that move on their own (a nearer plane of the same painting)
//   bridge              this chapter is entered by one of BRIDGES (pocketBridges.js); "reel" when
//                       the way in is drawn on a canvas rather than posed from a painting
//   below               what else stands on the stage, under the title (a row of controls)
export function PocketShot({ id, alt, tagline, lead, children, layers, bridge = false, below, frameProps }) {
  const chapter = film.chapters.find((c) => c.id === id);
  const shot = SHOTS[id];
  const { art } = shot;
  return (
    <div className={`pocket-shot pocket-shot-${id}`} data-pm="" data-pm-bridge={bridge ? id : undefined}>
      <div className="pocket-shot-stage">
        <div className="pocket-shot-frame" {...frameProps}>
          <div className="pm-portal">
            <div className="pm-cam" data-fx-host="">
              <World art={art} focus={shot.focus}>
                <PocketArt name={art.name} width={art.W} height={art.H} alt={alt} />
                {children}
              </World>
            </div>
            {layers}
          </div>
          {bridge === "reel" ? (
            <>
              <canvas className="pm-reel" aria-hidden="true" />
              <PocketWorld3D />
            </>
          ) : (
            bridge && <BridgePlate id={id} />
          )}
        </div>
        <div className="pocket-shot-title">
          <ChapterTitle chapter={chapter} tagline={tagline} />
          {lead && <p className="pocket-lead">{lead}</p>}
        </div>
        {below}
      </div>
    </div>
  );
}

// The scene being left, lying over the stage of the one being entered: its painting in its own
// pixels (.pm-plate, which the controller moves as the camera), with the opening cut out of it.
// `inner` keeps what the painter put inside the opening and lets it thin out as the camera closes
// in; `tint` is the dimness of a room or a print seen from outside, which clears the same way;
// `leaves` are the door's two halves, each the painting's own, hung on its outer edge.
export function BridgePlate({ id }) {
  const B = BRIDGES[id];
  const { plate } = B;
  const img = { src: plate.src, width: plate.W, height: plate.H, loading: "lazy", decoding: "async", alt: "", draggable: "false" };
  const art = plate;
  const box = B.box && [B.box.left, B.box.top, B.box.right - B.box.left, B.box.bottom - B.box.top];
  return (
    <div className={`pm-from pm-from-${id}`} aria-hidden="true">
      <div className="pm-plate" style={{ width: plate.W, height: plate.H }}>
        {B.inner && <img {...img} className="pm-from-inner" style={{ clipPath: `polygon(${clipOf(B.hole, art)})` }} />}
        {B.tint && <span className="pm-from-tint" style={{ ...artBox(art)(...box), clipPath: `polygon(${clipOf(B.hole, art, box)})` }} />}
        <img {...img} className="pm-from-wall" style={B.hole ? { clipPath: holeOf(B.hole, art) } : undefined} />
        {B.leaves?.map((pts, i) => (
          <img
            key={i}
            {...img}
            className={`pm-leaf pm-leaf-${i ? "right" : "left"}`}
            style={{ clipPath: `polygon(${clipOf(pts, art)})`, transformOrigin: `${((B.hinges[i] / plate.W) * 100).toFixed(3)}% 50%` }}
          />
        ))}
      </div>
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
      <img src={media.mobile(name)} width={W} height={H} loading="lazy" decoding="async" alt="" style={cut.img} />
    </span>
  );
}
