import useInView from "../hooks/useInView.js";
import "./SkillPage.css";

// Shared layout for the 4 full-screen skill pages. Colors come from each page's CSS file.
export default function SkillPage({
  theme, // css class, e.g. "react-page"
  section, // name used by the runner strip
  reverse = false, // image on the right instead of left
  image,
  imageAlt,
  slideFrom = "up", // "up" or "right"
  label,
  title,
  badge,
  power,
  description,
  stats,
  decor,
}) {
  const [ref, inView] = useInView();

  return (
    <section
      ref={ref}
      data-section={section}
      className={`skill-page ${theme} ${reverse ? "reverse" : ""} ${inView ? "active" : ""}`}
      style={{ "--power": `${power}%` }}
    >
      <div className="skill-decor">{decor}</div>

      <div className="skill-hero">
        <img src={image} alt={imageAlt} className={`skill-hero-img from-${slideFrom}`} loading="lazy" />
      </div>

      <div className="skill-content">
        <span className="skill-label">{label}</span>
        <h2 className="skill-title">{title}</h2>
        <span className="skill-badge">{badge}</span>

        <div className="skill-power">
          <span className="skill-power-label">POWER LEVEL</span>
          <div className="skill-power-track">
            <div className="skill-power-fill" />
          </div>
        </div>

        <div className="skill-description">
          {description.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>

        <div className="skill-stats">
          {stats.map(([value, name]) => (
            <div className="skill-stat-box" key={name}>
              <div className="skill-stat-value">{value}</div>
              <div className="skill-stat-label">{name}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
