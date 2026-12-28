import { film, pocket, projects } from "../../content.js";
import { sfx } from "../../audio/audioEngine.js";
import { hashId } from "../../lib/hash.js";
import { PocketShot, PocketLink } from "./PocketArt.jsx";

// 04 · The Archives. The corridor, then every real project as a dossier that opens where it
// lies (native <details>: no modal, works before JavaScript). Featured work first. Each file has
// the same anchor the wide film and shared links use (#file-<slug>); a link to one opens it
// (usePocketScroll). Only what content.js records is shown: no link, no button.
const featured = projects.filter((p) => p.featured);
const onFile = projects.filter((p) => !p.featured);

function File({ p, no }) {
  // remember the opened file in the address bar, so the page can be shared at that file
  const onToggle = (e) => {
    if (!e.currentTarget.open) return;
    sfx("drawer");
    if (hashId() !== e.currentTarget.id) history.replaceState(history.state, "", `#${e.currentTarget.id}`);
  };
  return (
    <details id={`file-${p.slug}`} className="pocket-file" onToggle={onToggle}>
      <summary>
        <span className="pocket-file-no" aria-hidden="true">
          {no}
        </span>
        <span className="pocket-file-title">{p.title}</span>
        <span className="pocket-file-meta">
          {p.kind}
          {p.status ? ` · ${p.status}` : ""}
        </span>
        <span className="pocket-file-mark" aria-hidden="true" />
      </summary>
      <div className="pocket-file-body">
        <p className="pocket-file-role">
          {p.role}
          {p.year ? ` · ${p.year}` : ""}
        </p>
        <p>{p.summary}</p>
        {p.problem && (
          <>
            <h4>Problem</h4>
            <p>{p.problem}</p>
          </>
        )}
        <h4>What was built</h4>
        <ul>
          {p.points.map((pt) => (
            <li key={pt}>{pt}</li>
          ))}
        </ul>
        {p.outcome && (
          <>
            <h4>Result</h4>
            <p>{p.outcome}</p>
          </>
        )}
        {p.lessons && (
          <>
            <h4>What it taught</h4>
            <p>{p.lessons}</p>
          </>
        )}
        <h4>Stack</h4>
        <ul className="pocket-stack">
          {p.tech.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        {(p.live || p.github) && (
          <p className="pocket-file-links">
            {p.live && <PocketLink href={p.live}>Visit the live site</PocketLink>}
            {p.github && <PocketLink href={p.github}>Source on GitHub</PocketLink>}
          </p>
        )}
      </div>
    </details>
  );
}

export default function PocketArchives() {
  return (
    <section id="archives" className="pocket-scene pocket-archives" aria-labelledby="archives-title">
      <PocketShot
        id="archives"
        name="archives"
        width={992}
        height={1586}
        alt="A long vaulted corridor of olive filing cabinets under a row of hanging lamps, one drawer pulled open"
        tagline={pocket.taglines.archives}
        lead={film.archives.lead}
      />
      <div className="pocket-inner pocket-files">
        <p className="pocket-cue">
          {pocket.filesCue} {featured.length} featured{onFile.length ? `, ${onFile.length} more on file` : ""}.
        </p>
        {featured.map((p, i) => (
          <File key={p.slug} p={p} no={String(i + 1).padStart(2, "0")} />
        ))}
        {onFile.length > 0 && (
          <>
            <h3 id="file-on-file" className="pocket-files-more">
              Also on file
            </h3>
            {onFile.map((p, i) => (
              <File key={p.slug} p={p} no={String(featured.length + i + 1).padStart(2, "0")} />
            ))}
          </>
        )}
      </div>
    </section>
  );
}
