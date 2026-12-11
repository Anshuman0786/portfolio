import Panel from "../components/Panel.jsx";
import "./Projects.css";

const PROJECTS = [
  { name: "Project One", text: "A cinematic anime-style landing page with particle effects.", tags: ["React", "GSAP"] },
  { name: "Project Two", text: "AI-powered dashboard with futuristic UI design.", tags: ["JS", "API"] },
  { name: "Project Three", text: "Immersive 3D portfolio scene with WebGL.", tags: ["Three.js"] },
];

export default function Projects() {
  return (
    <Panel name="projects" desc="Futuristic web experiences, anime-inspired concepts and premium interfaces.">
      <div className="project-cards">
        {PROJECTS.map((p) => (
          <div className="pcard" key={p.name}>
            <h3>{p.name}</h3>
            <p>{p.text}</p>
            <div className="pcard-tags">
              {p.tags.map((t) => (
                <span className="tag" key={t}>{t}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
