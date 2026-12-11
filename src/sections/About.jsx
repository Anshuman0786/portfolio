import Panel from "../components/Panel.jsx";
import "./About.css";

const STATS = [
  ["3+", "Years coding"],
  ["847", "Coffees"],
  ["∞", "Anime watched"],
  ["S", "Tier dev"],
];

export default function About() {
  return (
    <Panel
      name="about"
      desc="A creative developer obsessed with anime aesthetics, cinematic interfaces, and pixel-perfect experiences. I turn ideas into immersive digital worlds."
    >
      <div className="stat-grid">
        {STATS.map(([num, label]) => (
          <div className="stat-card" key={label}>
            <div className="stat-num">{num}</div>
            <div className="stat-label">{label}</div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
