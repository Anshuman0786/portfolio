import SkillPage from "./SkillPage.jsx";
import "./VSCode.css";

const KEYWORDS = ["const", "import", "export", "function", "async", "return"];

export default function VSCodePage() {
  return (
    <SkillPage
      theme="vscode-page"
      section="vscode"
      reverse
      image="/images/vscode.webp"
      imageAlt="VS Code — Superman"
      slideFrom="right"
      label="SUPERMAN"
      title="VS CODE"
      badge="S TIER"
      power={80}
      description={[
        "The fortress of solitude for every developer.",
        "My primary weapon of choice for crafting",
        "pixel-perfect, production-grade code at warp speed.",
      ]}
      stats={[
        ["Daily Driver", "Primary Editor"],
        ["30+", "Extensions Used"],
        ["S", "Proficiency Rank"],
      ]}
      decor={
        <>
          <img src="/images/vscode.webp" alt="" className="skill-watermark vscode-watermark" loading="lazy" />
          <div className="vscode-energy-lines" />
          {KEYWORDS.map((word) => (
            <span key={word} className="vscode-keyword">{word}</span>
          ))}
        </>
      }
    />
  );
}
