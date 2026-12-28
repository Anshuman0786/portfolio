import { person, about, skills, projects, journey, socials, site } from "../../content.js";

// Recruiter view (brief §4): fast, static, semantic, printable. No pinning, animation, sound
// or easter eggs. Prerendered to /recruiter/ and works without JavaScript.
const ext = { target: "_blank", rel: "noopener noreferrer" };
const featured = projects.filter((p) => p.featured);
const onFile = projects.filter((p) => !p.featured);
const work = journey.filter((j) => j.kind === "work");
const education = journey.find((j) => j.kind === "education");

export default function RecruiterView() {
  return (
    <div className="recruiter on-paper">
      <a className="skip-link" href="#r-main">
        Skip to content
      </a>
      <header className="r-header">
        <div className="r-wrap r-header-inner">
          <p className="r-mark">
            <a href="/">The Unfinished</a>
          </p>
          <nav aria-label="Recruiter view">
            <ul className="r-nav">
              <li>
                <a href="#r-projects">Projects</a>
              </li>
              <li>
                <a href="#r-skills">Skills</a>
              </li>
              <li>
                <a href="#r-experience">Experience</a>
              </li>
              <li>
                <a href="#r-contact">Contact</a>
              </li>
              <li>
                <a href="/" className="r-film">
                  <span aria-hidden="true">←</span> Back to the film
                </a>
              </li>
            </ul>
          </nav>
        </div>
      </header>

      <main id="r-main" className="r-wrap" tabIndex={-1}>
        <section className="r-intro" aria-labelledby="r-name">
          <h1 id="r-name">{person.name}</h1>
          <p className="r-role">
            {person.role} · {person.location}
          </p>
          <p className="r-pitch">{person.pitch}</p>
          <p className="r-avail">{person.availability}.</p>
          <ul className="r-actions">
            <li>
              <a className="btn btn-solid" href={`mailto:${person.email}`}>
                {person.email}
              </a>
            </li>
            <li>
              <a className="btn" href={site.resume} download>
                Download résumé (PDF)
              </a>
            </li>
            {socials.map((s) => (
              <li key={s.label}>
                <a className="btn" href={s.href} {...ext}>
                  {s.label}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="r-about-title" className="r-section">
          <h2 id="r-about-title">Summary</h2>
          {about.body.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </section>

        <section aria-labelledby="r-projects-title" id="r-projects" className="r-section">
          <h2 id="r-projects-title">Selected projects</h2>
          {featured.map((p) => (
            <Project key={p.slug} p={p} />
          ))}
          {onFile.length > 0 && (
            <>
              <h3 className="r-subhead">More projects</h3>
              {onFile.map((p) => (
                <Project key={p.slug} p={p} compact />
              ))}
            </>
          )}
        </section>

        <section aria-labelledby="r-skills-title" id="r-skills" className="r-section">
          <h2 id="r-skills-title">Skills</h2>
          <dl className="r-skills">
            {skills.map((g) => (
              <div key={g.group}>
                <dt>{g.group}</dt>
                <dd>{g.items.join(", ")}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="r-exp-title" id="r-experience" className="r-section">
          <h2 id="r-exp-title">Experience</h2>
          {work.map((j) => (
            <article key={j.title} className="r-entry">
              <h3>{j.title}</h3>
              <p className="r-meta">
                {j.place}
                {j.when ? ` · ${j.when}` : ""}
              </p>
              <p>{j.text}</p>
            </article>
          ))}
          <h2 id="r-edu-title" className="r-h2-inline">
            Education
          </h2>
          {education && (
            <article className="r-entry" aria-labelledby="r-edu-title">
              <h3>{education.title}</h3>
              <p className="r-meta">{education.place}</p>
              {/* CGPA comes from the résumé PDF; shown here only, not in the film. */}
              <p>{education.text}</p>
            </article>
          )}
        </section>

        <section aria-labelledby="r-contact-title" id="r-contact" className="r-section r-contact">
          <h2 id="r-contact-title">Contact</h2>
          <p>
            Email <a href={`mailto:${person.email}`}>{person.email}</a>, or find me on{" "}
            {socials.map((s, i) => (
              <span key={s.label}>
                {i > 0 && (i === socials.length - 1 ? " and " : ", ")}
                <a href={s.href} {...ext}>
                  {s.label}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </span>
            ))}
            .
          </p>
          <p>
            <a href={site.resume} download>
              Download the résumé (PDF)
            </a>{" "}
            · <a href="/">Watch the film version of this portfolio</a>
          </p>
        </section>
      </main>
    </div>
  );
}

function Project({ p, compact = false }) {
  return (
    <article id={`project-${p.slug}`} className={`r-project${compact ? " is-compact" : ""}`} aria-labelledby={`rp-${p.slug}`}>
      <h3 id={`rp-${p.slug}`}>{p.title}</h3>
      <p className="r-meta">
        {p.kind} · {p.role}
        {p.status ? ` · ${p.status}` : ""}
        {p.year ? ` · ${p.year}` : ""}
      </p>
      <p>{p.summary}</p>
      {!compact && p.problem && (
        <p>
          <strong>Problem:</strong> {p.problem}
        </p>
      )}
      <ul>
        {p.points.map((pt) => (
          <li key={pt}>{pt}</li>
        ))}
      </ul>
      {p.outcome && (
        <p>
          <strong>Result:</strong> {p.outcome}
        </p>
      )}
      {p.lessons && (
        <p>
          <strong>What it taught:</strong> {p.lessons}
        </p>
      )}
      <p className="r-stack">
        <strong>Stack:</strong> {p.tech.join(", ")}
      </p>
      {(p.live || p.github) && (
        <p className="r-links">
          {p.live && (
            <a href={p.live} {...ext}>
              Live site: {p.live.replace(/^https?:\/\//, "").replace(/\/$/, "")}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
          {p.live && p.github && " · "}
          {p.github && (
            <a href={p.github} {...ext}>
              Source on GitHub<span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </p>
      )}
    </article>
  );
}
