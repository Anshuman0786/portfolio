import SkillPageLayout from "./SkillPageLayout.jsx";
import "./VSCodeSkillPage.css";

const KEYWORDS = ["const", "import", "export", "function", "async", "return"];

export default function VSCodeSkillPage() {
  return (
    <SkillPageLayout
      themeClass="vscode-page"
      sectionKey="vscode"
      reverse
      heroImage="/images/VS%20Code.png"
      heroAlt="VS Code — Superman"
      heroAnimation="right"
      label="SUPERMAN"
      labelColor="rgba(100,160,255,0.7)"
      title="VS CODE"
      titleShadow="0 0 40px rgba(30,120,255,0.9)"
      badgeText="S TIER"
      badgeBackground="linear-gradient(90deg, #1e78ff, #0050cc)"
      powerPercent={80}
      powerGradient="linear-gradient(90deg, #1e78ff, #66aaff)"
      description={[
        "The fortress of solitude for every developer.",
        "My primary weapon of choice for crafting",
        "pixel-perfect, production-grade code at warp speed.",
      ]}
      stats={[
        { value: "Daily Driver", label: "Primary Editor" },
        { value: "30+", label: "Extensions Used" },
        { value: "S", label: "Proficiency Rank" },
      ]}
      statBorder="rgba(30,120,255,0.3)"
      statBg="rgba(30,120,255,0.05)"
      decorative={
        <>
          <img src="/images/VS%20Code.png" alt="" className="vscode-watermark" />
          <div className="vscode-energy-lines" />
          {KEYWORDS.map((word, i) => (
            <span key={word} className={`vscode-keyword vscode-keyword-${i}`}>
              {word}
            </span>
          ))}
        </>
      }
    />
  );
}
