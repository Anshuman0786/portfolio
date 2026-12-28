import { about, film, interests, notebook, milestones, person, projects, site, skills, socials } from "../../content.js";

// What a chapter says, as plain text from content.js, with nothing interactive in it. Shown in
// place of a scene whose component failed, so the chapter is never missing: the projects, the
// skills, the notes, the timeline, the interests and the contact details are all still on the page.
const BODY = {
  wanderer: () => (
    <>
      <p>
        {person.name}. {person.role}, {person.location}.
      </p>
      <p>{person.pitch}</p>
      <p>{person.availability}.</p>
    </>
  ),
  origins: () => (
    <>
      <p>{about.body[0]}</p>
      {notebook.map((pg) => (
        <div key={pg.id}>
          <h3>{pg.title}</h3>
          {pg.lines.map((l) => (
            <p key={l}>{l}</p>
          ))}
          {pg.links?.map((l) => (
            <p key={l.href}>
              <a href={l.href}>{l.label}</a>
            </p>
          ))}
        </div>
      ))}
    </>
  ),
  workshop: () => (
    <dl>
      {skills.map((g) => (
        <div key={g.group}>
          <dt>{g.group}</dt>
          <dd>{g.items.join(" · ")}</dd>
        </div>
      ))}
    </dl>
  ),
  archives: () => (
    <ul>
      {projects.map((p) => (
        <li key={p.slug} id={`file-${p.slug}`}>
          <strong>{p.title}</strong> ({p.kind}
          {p.status ? `, ${p.status}` : ""}). {p.summary} {p.outcome ? `Result: ${p.outcome}.` : ""} Stack: {p.tech.join(", ")}.{" "}
          {p.live && <a href={p.live}>Live site</a>} {p.github && <a href={p.github}>Source</a>}
        </li>
      ))}
    </ul>
  ),
  evolution: () => (
    <ol>
      {milestones.map((m) => (
        <li key={m.id}>
          {m.when && <strong>{m.when}: </strong>}
          {m.title}. {m.text} {m.href && <a href={m.href}>{m.hrefLabel}</a>}
        </li>
      ))}
    </ol>
  ),
  cinema: () => (
    <dl>
      {interests.map((i) => (
        <div key={i.id}>
          <dt>{i.label}</dt>
          <dd>{i.text}</dd>
        </div>
      ))}
    </dl>
  ),
  epilogue: () => (
    <ul>
      <li>
        <a href={`mailto:${person.email}`}>Email {person.email}</a>
      </li>
      <li>
        <a href={site.resume}>Résumé (PDF)</a>
      </li>
      {socials.map((s) => (
        <li key={s.label}>
          <a href={s.href}>{s.label}</a>
        </li>
      ))}
    </ul>
  ),
};

export default function PocketFallback({ id, onRetry }) {
  const chapter = film.chapters.find((c) => c.id === id);
  const Body = BODY[id];
  return (
    <section id={id} className="pocket-scene pocket-fallback" aria-labelledby={`${id}-fallback-title`}>
      <h2 id={`${id}-fallback-title`} className="pocket-h2">
        <span className="pocket-eyebrow">
          {chapter?.no} · {chapter?.label}
        </span>
      </h2>
      <p className="pocket-fine">This chapter's illustrated version could not be shown, so here is everything it says.</p>
      {Body && <Body />}
      <p className="pocket-row">
        {onRetry && (
          <button type="button" className="pocket-ghost" onClick={onRetry}>
            Try this chapter again
          </button>
        )}
        <a className="pocket-ghost" href="/recruiter/">
          Recruiter view
        </a>
      </p>
    </section>
  );
}
