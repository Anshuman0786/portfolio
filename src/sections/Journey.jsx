import { useEffect, useRef } from "react";
import { journey, headings } from "../content.js";
import { gsap, reducedMotion } from "../lib/motion.js";
import SplitReveal from "../components/SplitReveal.jsx";
import "./Journey.css";

const KIND = { goal: "Next", work: "Work", learning: "Practice", education: "Education" };

export default function Journey() {
  const list = useRef(null);

  // the orange line fills as you scroll through the timeline
  useEffect(() => {
    if (reducedMotion) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".jr-fill",
        { scaleY: 0 },
        { scaleY: 1, ease: "none", scrollTrigger: { trigger: list.current, start: "top 70%", end: "bottom 60%", scrub: true } },
      );
    }, list);
    return () => ctx.revert();
  }, []);

  return (
    <section id="journey" className="section journey" aria-labelledby="journey-title">
      <div className="wrap journey-grid">
        <header className="sec-head journey-head">
          <p className="eyebrow" data-reveal>
            <b>05</b> Journey
          </p>
          <SplitReveal id="journey-title" className="h2">
            {headings.journey.title} <span className="accent">{headings.journey.accent}</span>
          </SplitReveal>
        </header>

        <div className="jr-wrap" ref={list}>
          <span className="jr-line" aria-hidden="true">
            <span className="jr-fill" />
          </span>
          <ol className="jr-list">
          {journey.map((j) => (
            <li key={j.title} className={`jr-item jr-${j.kind}`} data-reveal>
              <span className="jr-dot" aria-hidden="true" />
              <div className="jr-when">
                {j.when && <span>{j.when}</span>}
                <span className="jr-kind">{KIND[j.kind]}</span>
              </div>
              <div className="jr-body">
                <h3>{j.title}</h3>
                <p className="jr-place">{j.place}</p>
                <p className="jr-text">{j.text}</p>
              </div>
            </li>
          ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
