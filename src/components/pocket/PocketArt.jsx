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
