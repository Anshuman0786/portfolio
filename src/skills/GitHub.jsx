import SkillPage from "./SkillPage.jsx";
import "./GitHub.css";

const MATRIX_CHARS = ["0", "1", "{", "}", "<", "/", ">", "="];

export default function GitHubPage() {
  return (
    <SkillPage
      theme="github-page"
      section="github"
      image="/images/github.webp"
      imageAlt="GitHub — Batman"
      label="BATMAN"
      title="GITHUB"
      badge="S TIER"
      power={88}
      description={[
        "The dark cave where all great code is born.",
        "Every commit, branch and pull request tells a story",
        "of a developer who ships, iterates and never stops.",
      ]}
      stats={[
        ["100+", "Commits Pushed"],
        ["20+", "Repositories"],
        ["S", "Proficiency Rank"],
      ]}
      decor={
        <>
          <img src="/images/github.webp" alt="" className="skill-watermark github-watermark" loading="lazy" />
          <div className="github-bat" />
          <div className="github-bat small" />
          <div className="github-matrix">
            {MATRIX_CHARS.map((c, i) => (
              <span key={i}>{c}</span>
            ))}
          </div>
        </>
      }
    />
  );
}
