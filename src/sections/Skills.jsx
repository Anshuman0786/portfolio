import { useMemo, useState } from "react";
import { skills, projects, headings } from "../content.js";
import SplitReveal from "../components/SplitReveal.jsx";
import { scrollTo, finePointer } from "../lib/motion.js";
import "./Skills.css";

const MARQUEE = ["React", "Node.js", "Express", "MongoDB", "WebSockets", "Redis", "Docker", "Shopify", "C++", "REST"];

export default function Skills() {
  // which projects use each skill, computed from content.js
  const usage = useMemo(() => {
    const map = {};
    skills.forEach((g) => g.items.forEach((s) => (map[s] = projects.filter((p) => p.tech.includes(s)))));
    return map;
  }, []);
  const [active, setActive] = useState("React.js");

  return (
    <section id="skills" className="section skills" aria-labelledby="skills-title">
      <div className="skills-marquee" aria-hidden="true">
        <div className="skills-marquee-track">
          {[0, 1].map((k) => (
            <span key={k}>
              {MARQUEE.map((w) => (
                <span key={w}>
                  {w}
                  <i>✦</i>
                </span>
              ))}
            </span>
          ))}
        </div>
      </div>

      <div className="wrap">
        <header className="sec-head">
          <p className="eyebrow" data-reveal>
            <b>03</b> Skills
          </p>
          <SplitReveal id="skills-title" className="h2">
            {headings.skills.title} <span className="accent">{headings.skills.accent}</span>
          </SplitReveal>
          <p className="lead" data-reveal>
            {headings.skills.lead}
          </p>
        </header>

        <div className="skills-layout">
          <div className="skills-groups">
            {skills.map((g, gi) => (
              <div className="skill-group" key={g.group} data-reveal style={{ "--d": gi }}>
                <h3>
                  <span className="skill-group-num">0{gi + 1}</span>
                  {g.group}
                </h3>
                <p className="skill-group-blurb">{g.blurb}</p>
                <ul>
                  {g.items.map((s) => {
                    const n = usage[s].length;
                    return (
                      <li key={s}>
                        <button
                          type="button"
                          className="skill"
                          aria-pressed={active === s}
                          onClick={() => setActive(s)}
                          onMouseEnter={finePointer ? () => setActive(s) : undefined}
                        >
                          <span>{s}</span>
                          {n > 0 && (
                            <span className="skill-count" aria-label={`used in ${n} project${n > 1 ? "s" : ""}`}>
                              {n}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>

          {/* every skill's panel is stacked in one grid cell and only the active one is visible,
              so the box is always as tall as the tallest panel: picking a skill never shifts the page */}
          <aside className="skills-detail" aria-live="polite" data-reveal>
            {Object.entries(usage).map(([skill, used]) => (
              <div className="skills-panel" key={skill} hidden={skill !== active} data-active={skill === active || undefined}>
                <p className="eyebrow">Selected</p>
                <p className="skills-detail-name">{skill}</p>
                {used.length > 0 ? (
                  <>
                    <p className="skills-detail-count">
                      Used in <strong>{used.length}</strong> of my {projects.length} projects
                    </p>
                    <div className="skills-meter" aria-hidden="true">
                      {projects.map((p) => (
                        <span key={p.slug} className={used.includes(p) ? "on" : ""} />
                      ))}
                    </div>
                    <ul className="skills-detail-list">
                      {used.map((p) => (
                        <li key={p.slug}>
                          <a
                            href={`#project-${p.slug}`}
                            onClick={(e) => {
                              e.preventDefault();
                              scrollTo(`#project-${p.slug}`, { offset: -innerHeight * 0.3 });
                            }}
                          >
                            {p.title}
                            <span>{p.kind}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="skills-detail-count">Part of my everyday toolkit and coursework, not tied to a single project.</p>
                )}
              </div>
            ))}
          </aside>
        </div>
      </div>
    </section>
  );
}
