import { site } from "../../content.js";

export const ART = `${site.media}/art`;

/**
 * A full-bleed painted plate. The inner frame keeps the art's 1672×941 aspect and covers the
 * stage around a focal point, so children positioned in % of the frame stay locked to features
 * of the painting (the sun, the CRT screen, the projector lens) at every viewport size.
 */
export default function Plate({ id, focal = [0.5, 0.5], priority = false, alt = "", className = "", children }) {
  const base = `${ART}/${id}`;
  return (
    <div className={`plate plate-${id} ${className}`} style={{ "--fx": focal[0], "--fy": focal[1] }}>
      <div className="plate-frame">
        <picture>
          <source media="(max-width: 760px)" srcSet={`${base}-mobile.webp`} width="900" height="506" />
          <img
            src={`${base}.webp`}
            width="1672"
            height="941"
            alt={alt}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            fetchpriority={priority ? "high" : undefined}
            className="plate-img"
          />
        </picture>
        {children}
      </div>
    </div>
  );
}
