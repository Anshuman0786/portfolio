import SkillPageLayout from "./SkillPageLayout.jsx";
import "./ReactSkillPage.css";

const Atom = ({ className }) => (
  <svg viewBox="0 0 100 100" className={className}>
    <g fill="none" stroke="currentColor" strokeWidth="3">
      <ellipse cx="50" cy="50" rx="45" ry="18" />
      <ellipse cx="50" cy="50" rx="45" ry="18" transform="rotate(60 50 50)" />
      <ellipse cx="50" cy="50" rx="45" ry="18" transform="rotate(120 50 50)" />
    </g>
    <circle cx="50" cy="50" r="7" fill="currentColor" />
  </svg>
);

export default function ReactSkillPage() {
  return (
    <SkillPageLayout
      themeClass="react-page"
      sectionKey="react"
      heroImage="/images/react.png"
      heroAlt="React — Iron Man"
      heroAnimation="up"
      label="IRON MAN"
      labelColor="rgba(255,100,50,0.7)"
      title="REACT"
      titleShadow="0 0 40px rgba(255,100,50,0.8)"
      badgeText="S+ TIER"
      badgeBackground="linear-gradient(90deg, #ff4500, #ff6b00)"
      powerPercent={90}
      powerGradient="linear-gradient(90deg, #ffb300, #ff3d00)"
      powerLabelColor="rgba(255,180,50,0.8)"
      description={[
        "The arc reactor of modern web development.",
        "I build fast, scalable, component-driven interfaces",
        "with React that power futuristic digital experiences.",
      ]}
      stats={[
        { value: "2+ Years", label: "Experience" },
        { value: "50+", label: "Components Built" },
        { value: "S+", label: "Proficiency Rank" },
      ]}
      statBorder="rgba(255,100,50,0.3)"
      statBg="rgba(255,100,50,0.05)"
      decorative={
        <>
          <Atom className="react-atom-glow" />
          <Atom className="react-atom-watermark" />
          <div className="react-circuit-lines" />
        </>
      }
    />
  );
}
