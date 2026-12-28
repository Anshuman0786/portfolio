import { site } from "../../content.js";
import { ART_W, ART_H } from "../../motion/camera.js";
import { POCKET_QUERY } from "../../lib/shell.js";

export const ART = `${site.media}/art`;
// the small plates are for small landscape screens (the reading layout); a phone held upright
// plays the portrait film, whose camera travels across the full-size painting
const SMALL = "(max-width: 760px) and (orientation: landscape)";

/**
 * Position in native art pixels (1672×941), written as percentages of the world box. In the
 * cinematic layout the world box *is* 1672×941 px and carries the camera matrix, so these are
 * exact source pixels; in the flow layout the box is the plate at its natural aspect, so the same
 * numbers still land on the same painted feature. One coordinate system for art, surfaces and
 * hit targets: nothing is positioned by unrelated viewport percentages.
 */
export const at = (x, y, w, h, extra) => ({
  left: `${(x / ART_W) * 100}%`,
  top: `${(y / ART_H) * 100}%`,
  width: `${(w / ART_W) * 100}%`,
  height: `${(h / ART_H) * 100}%`,
  ...extra,
});

/**
 * A painted plate in its own world space. `art` children are anchored to the painting (lights,
 * particles, hit targets); other children are live surfaces (terminal glass, journal pages,
 * projection) that sit on the painting in the cinematic layout and become ordinary readable
 * blocks in the flow layout.
 */
export default function World({ plate, alt = "", priority = false, art, layers = [], children, className = "" }) {
  const base = `${ART}/${plate}`;
  return (
    <div className={`world world-${plate} ${className}`} data-plate={plate}>
      <div className="world-art">
        <picture>
          {/* phones mount the Pocket Cut, whose hero is this portrait painting: naming it here
              means the browser's early image fetch is the file the phone will actually show */}
          {priority && <source media={POCKET_QUERY} srcSet={`${site.media}/pocket/wanderer.webp`} width="992" height="1586" />}
          <source media={SMALL} srcSet={`${base}-mobile.webp`} width="900" height="507" />
          <img
            src={`${base}.webp`}
            width={ART_W}
            height={ART_H}
            alt={alt}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            fetchpriority={priority ? "high" : undefined}
            className="plate-img"
          />
        </picture>
        {/* depth layers: the same painting again, masked to something near the lens (a rock, a
            chair, the bow of the boat), so it can travel a little further than what is behind it */}
        {layers.map((l) => (
          <picture key={l.name} className={`depth-layer layer-${l.name}`} data-depth={l.depth} aria-hidden="true">
            <source media={SMALL} srcSet={`${base}-mobile.webp`} width="900" height="507" />
            <img src={`${base}.webp`} width={ART_W} height={ART_H} alt="" loading="lazy" decoding="async" className="plate-img" />
          </picture>
        ))}
        {art}
      </div>
      {children}
    </div>
  );
}
