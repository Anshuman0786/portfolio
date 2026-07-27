import { useInView } from "react-intersection-observer";
import "./SkillPageLayout.css";

export default function SkillPageLayout({
  themeClass,
  sectionKey,
  reverse = false,
  heroImage,
  heroAlt,
  heroAnimation = "up",
  label,
  labelColor,
  title,
  titleSize = "6rem",
  titleShadow,
  badgeText,
  badgeBackground,
  badgeColor = "#fff",
  powerPercent,
  powerGradient,
  powerLabelColor = "rgba(255,255,255,0.5)",
  description = [],
  stats = [],
  statBorder,
  statBg,
  decorative,
}) {
  const { ref, inView } = useInView({ threshold: 0.15, triggerOnce: false });

  return (
    <section
      ref={ref}
      data-section={sectionKey}
      className={`skill-page ${themeClass} ${inView ? "active" : ""}`}
      style={{ flexDirection: reverse ? "row-reverse" : "row" }}
    >
      <div className="skill-decor">{decorative}</div>

      <div className="skill-hero">
        <img
          src={heroImage}
          alt={heroAlt}
          className={`skill-hero-img hero-${heroAnimation}`}
          onLoad={() => console.log(`[${themeClass}] hero image loaded:`, heroImage)}
          onError={() => console.error(`[${themeClass}] hero image FAILED to load:`, heroImage)}
        />
      </div>

      <div className="skill-content">
        <span className="skill-label" style={{ color: labelColor }}>
          {label}
        </span>
        <h2
          className="skill-title"
          style={{ fontSize: titleSize, textShadow: titleShadow }}
        >
          {title}
        </h2>
        <span
          className="skill-badge"
          style={{ background: badgeBackground, color: badgeColor }}
        >
          {badgeText}
        </span>

        <div className="skill-power">
          <span className="skill-power-label" style={{ color: powerLabelColor }}>
            POWER LEVEL
          </span>
          <div className="skill-power-track">
            <div
              className="skill-power-fill"
              style={{
                width: inView ? `${powerPercent}%` : 0,
                background: powerGradient,
                boxShadow: `0 0 14px ${powerGradient?.match(/#[0-9a-fA-F]{3,6}/)?.[0] || "transparent"}`,
              }}
            />
          </div>
        </div>

        <div className="skill-description">
          {description.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>

        <div className="skill-stats">
          {stats.map((s, i) => (
            <div
              className="skill-stat-box"
              key={i}
              style={{ borderColor: statBorder, background: statBg }}
            >
              <div className="skill-stat-value">{s.value}</div>
              <div className="skill-stat-label">{s.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
