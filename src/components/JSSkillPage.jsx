import SkillPageLayout from "./SkillPageLayout.jsx";
import "./JSSkillPage.css";

export default function JSSkillPage() {
  return (
    <SkillPageLayout
      themeClass="js-page"
      sectionKey="javascript"
      reverse
      heroImage="/images/javascript.png"
      heroAlt="JavaScript — The Flash"
      heroAnimation="right"
      label="THE FLASH"
      labelColor="rgba(255,220,0,0.7)"
      title="JAVASCRIPT"
      titleSize="5rem"
      titleShadow="0 0 40px rgba(255,220,0,0.9)"
      badgeText="S TIER"
      badgeBackground="linear-gradient(90deg, #ffdc00, #ffaa00)"
      badgeColor="#000"
      powerPercent={85}
      powerGradient="linear-gradient(90deg, #ffdc00, #ffaa00)"
      powerLabelColor="rgba(255,220,0,0.7)"
      description={[
        "The speed force of the web — raw, dynamic, unstoppable.",
        "I wield JavaScript to create interactions so fast",
        "they feel like they break the laws of physics.",
      ]}
      stats={[
        { value: "3+ Years", label: "Experience" },
        { value: "ES6+", label: "Modern Syntax" },
        { value: "S", label: "Proficiency Rank" },
      ]}
      statBorder="rgba(255,220,0,0.3)"
      statBg="rgba(255,220,0,0.05)"
      decorative={
        <>
          <img src="/images/javascript.png" alt="" className="js-watermark" />
          <div className="js-bolt js-bolt-1" />
          <div className="js-bolt js-bolt-2" />
          <div className="js-bolt js-bolt-3" />
          <div className="js-speed-lines" />
        </>
      }
    />
  );
}
