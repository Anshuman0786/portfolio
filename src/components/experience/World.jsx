import { site } from "../../content.js";
import { ART_W, ART_H } from "../../motion/camera.js";

export const ART = `${site.media}/art`;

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
export default function World({ plate, alt = "", priority = false, art, children, className = "" }) {
  const base = `${ART}/${plate}`;
  return (
    <div className={`world world-${plate} ${className}`} data-plate={plate}>
      <div className="world-art">
        <picture>
          <source media="(max-width: 760px)" srcSet={`${base}-mobile.webp`} width="900" height="507" />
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
        {art}
      </div>
      {children}
    </div>
  );
}
