import SkillPageLayout from "./SkillPageLayout.jsx";
import "./GitHubSkillPage.css";

const MATRIX_CHARS = ["0", "1", "{", "}", "<", "/", ">", "="];

export default function GitHubSkillPage() {
  return (
    <SkillPageLayout
      themeClass="github-page"
      sectionKey="github"
      heroImage="/images/github.png"
      heroAlt="GitHub — Batman"
      heroAnimation="up"
      label="BATMAN"
      labelColor="rgba(180,150,255,0.6)"
      title="GITHUB"
      titleShadow="0 0 40px rgba(150,100,255,0.6)"
      badgeText="S TIER"
      badgeBackground="linear-gradient(90deg, #4a2080, #6030a0)"
      powerPercent={88}
      powerGradient="linear-gradient(90deg, #6030a0, #9b6bff)"
      description={[
        "The dark cave where all great code is born.",
        "Every commit, branch and pull request tells a story",
        "of a developer who ships, iterates and never stops.",
      ]}
      stats={[
        { value: "100+", label: "Commits Pushed" },
        { value: "20+", label: "Repositories" },
        { value: "S", label: "Proficiency Rank" },
      ]}
      statBorder="rgba(150,100,255,0.3)"
      statBg="rgba(150,100,255,0.05)"
      decorative={
        <>
          <img src="/images/github.png" alt="" className="github-watermark" />
          <div className="github-bat github-bat-1" />
          <div className="github-bat github-bat-2" />
          <div className="github-matrix">
            {MATRIX_CHARS.map((c, i) => (
              <span key={i} className={`github-matrix-col github-matrix-col-${i}`}>
                {c}
              </span>
            ))}
          </div>
        </>
      }
    />
  );
}
