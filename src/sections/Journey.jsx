import Panel from "../components/Panel.jsx";
import "./Journey.css";

const CHAPTERS = [
  ["Chapter 01 — The Beginning", "2022 · Wrote first HTML page. Never looked back."],
  ["Chapter 02 — React Era", "2023 · Fell deep into React, GSAP, and anime aesthetics."],
  ["Chapter 03 — Going Premium", "2024 · Started building cinematic, production-grade UIs."],
  ["Chapter 04 — Now", "2025 · Building the future, one pixel at a time."],
];

export default function Journey() {
  return (
    <Panel name="journey" desc="From first line of code to building immersive digital worlds.">
      <div className="timeline">
        {CHAPTERS.map(([title, text]) => (
          <div className="tline-item" key={title}>
            <div className="tline-dot" />
            <div>
              <h4>{title}</h4>
              <p>{text}</p>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
