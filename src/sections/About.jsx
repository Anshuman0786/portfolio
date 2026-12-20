import { about, person } from "../content.js";
import SplitReveal from "../components/SplitReveal.jsx";
import "./About.css";

export default function About() {
  return (
    <section id="about" className="section about on-cream" aria-labelledby="about-title">
      <div className="wrap about-grid">
        <div className="about-copy">
          <p className="eyebrow" data-reveal>
            <b>02</b> About me
          </p>
          <SplitReveal id="about-title" className="h2 about-title">
            {about.heading}
          </SplitReveal>
          <div className="about-body">
            {about.body.map((p, i) => (
              <p key={i} data-reveal style={{ "--d": i }}>
                {p}
              </p>
            ))}
            {about.personal && <p data-reveal>{about.personal}</p>}
          </div>
        </div>

        <figure className="about-figure" data-reveal>
          <img
            src="/images/avatar.webp"
            alt={`Illustrated avatar of ${person.name}: glasses, curly hair, black jacket, leaning on a big orange letter A`}
            width="430"
            height="720"
            loading="lazy"
            decoding="async"
          />
          <figcaption>
            <span>That's me, also the guy running at the bottom of your screen.</span>
          </figcaption>
        </figure>
      </div>

      <div className="wrap">
        <ul className="about-stats">
          {about.stats.map((s, i) => (
            <li key={s.label} data-reveal style={{ "--d": i }}>
              <strong>{s.value}</strong>
              <span>{s.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
