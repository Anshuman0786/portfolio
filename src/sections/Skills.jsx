import Panel from "../components/Panel.jsx";
import "./Skills.css";

const SKILLS = ["React", "JavaScript", "HTML / CSS", "GSAP", "Java", "AI Tools", "Figma", "Node.js"];

export default function Skills() {
  return (
    <Panel
      name="skills"
      desc="Frontend sorcery, cinematic UI, and cutting-edge tooling. Rated S-tier in crafting premium interfaces."
    >
      <div className="skill-tags">
        {SKILLS.map((s) => (
          <span className="tag" key={s}>{s}</span>
        ))}
      </div>
    </Panel>
  );
}
