import SkillPage from "./SkillPage.jsx";
import "./JS.css";

export default function JSPage() {
  return (
    <SkillPage
      theme="js-page"
      section="javascript"
      reverse
      image="/images/javascript.webp"
      imageAlt="JavaScript — The Flash"
      slideFrom="right"
      label="THE FLASH"
      title="JAVASCRIPT"
      badge="S TIER"
      power={85}
      description={[
        "The speed force of the web — raw, dynamic, unstoppable.",
        "I wield JavaScript to create interactions so fast",
        "they feel like they break the laws of physics.",
      ]}
      stats={[
        ["3+ Years", "Experience"],
        ["ES6+", "Modern Syntax"],
        ["S", "Proficiency Rank"],
      ]}
      decor={
        <>
          <img src="/images/javascript.webp" alt="" className="skill-watermark js-watermark" loading="lazy" />
          <div className="js-bolt" />
          <div className="js-bolt" />
          <div className="js-bolt" />
          <div className="js-speed-lines" />
        </>
      }
    />
  );
}
