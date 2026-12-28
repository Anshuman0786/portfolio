import { film, site } from "../../content.js";

export const POCKET_ART = `${site.media}/pocket`;

// One painting. Always carries its intrinsic size (no layout shift) and sits on a frame filled
// with the scene's own hue, so a slow connection shows a quiet placeholder, never a blank hole.
export function PocketArt({ name, width, height, alt, priority = false, className = "" }) {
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
    />
  );
}

// An establishing shot with its chapter title over the painting's quiet area.
export function PocketShot({ id, name, width, height, alt, tagline, lead, children }) {
  const chapter = film.chapters.find((c) => c.id === id);
  return (
    <div className={`pocket-shot pocket-shot-${id}`}>
      <div className="pocket-shot-frame">
        <PocketArt name={name} width={width} height={height} alt={alt} />
        {children}
      </div>
      <div className="pocket-shot-title" data-lift>
        <ChapterTitle chapter={chapter} tagline={tagline} />
        {lead && <p className="pocket-lead">{lead}</p>}
      </div>
    </div>
  );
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

// ─── close shots cut from a painting ────────────────────────────────────────
// A frame that looks at part of a painting, enlarged: the painting is placed so that art point
// (cx, cy) sits at (fx, fy) of the frame, `zoom` times its fitted width. `at(x, y, w, h)` gives
// the CSS box (in % of the frame) of any art-pixel rectangle under that same view, so moving
// parts cut from the painting (a door leaf, a box lid) land exactly on their painted selves.
export function closeShot({ W, H, zoom, cx, cy, fx = 50, fy = 50, ratio }) {
  // ratio = frame height / frame width
  const sx = (zoom * 100) / W; // % of frame width per art px
  const sy = sx / ratio; // % of frame height per art px
  const at = (x, y, w, h) => ({ left: `${fx + (x - cx) * sx}%`, top: `${fy + (y - cy) * sy}%`, width: `${w * sx}%`, height: `${h * sy}%` });
  // a piece of the painting itself for a box at art rect (x, y, w, h): the box, and the style of
  // the (lazily loaded) painting inside it, placed so the box shows exactly that rect
  const piece = (x, y, w, h) => ({
    box: at(x, y, w, h),
    img: { left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%`, width: `${(W / w) * 100}%`, height: `${(H / h) * 100}%` },
  });
  return { at, piece, whole: at(0, 0, W, H) };
}

// A cut-out of a painting (see closeShot().piece): never fetched before it is near the screen.
export function Piece({ name, W, H, cut, className, clipPath }) {
  return (
    <span className={`pocket-piece ${className}`} style={{ ...cut.box, clipPath }} aria-hidden="true">
      <img src={`${POCKET_ART}/${name}.webp`} width={W} height={H} loading="lazy" decoding="async" alt="" style={cut.img} />
    </span>
  );
}
