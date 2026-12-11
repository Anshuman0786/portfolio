import SkillPage from "./SkillPage.jsx";
import "./React.css";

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

export default function ReactPage() {
  return (
    <SkillPage
      theme="react-page"
      section="react"
      image="/images/react.webp"
      imageAlt="React — Iron Man"
      label="IRON MAN"
      title="REACT"
      badge="S+ TIER"
      power={90}
      description={[
        "The arc reactor of modern web development.",
        "I build fast, scalable, component-driven interfaces",
        "with React that power futuristic digital experiences.",
      ]}
      stats={[
        ["2+ Years", "Experience"],
        ["50+", "Components Built"],
        ["S+", "Proficiency Rank"],
      ]}
      decor={
        <>
          <Atom className="react-atom-glow" />
          <Atom className="react-atom-watermark" />
          <div className="react-circuit-lines" />
        </>
      }
    />
  );
}
