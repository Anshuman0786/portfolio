import { useState } from "react";
import { film, pocket, projects, boxNote as BOX_NOTE } from "../../content.js";
import { sfx } from "../../audio/audioEngine.js";
import { discover } from "../../lib/discoveries.js";
import { hashId } from "../../lib/hash.js";
import { PocketShot, PocketLink, POCKET_ART, closeShot, Piece, SHOT } from "./PocketArt.jsx";
import { ART, SHOTS } from "./geometry.js";

// 04 · The Archives: the most important chapter. After the corridor, every featured project is
// laid out in the page as a readable dossier: title, what it is, role, a short summary, the
// result, the stack and its real links, all visible without opening anything. The longer detail
// (problem, what was built, what it taught) is an optional disclosure. The remaining projects
// follow as a compact list, each fully readable when opened. Every file has the anchor the wide
// film and shared links use (#file-<slug>). Counts and order come from content.js.
// Then one optional, physical thing from the same corridor: the unlabelled box, which really
// opens. The far door at the end of the aisle is the way into the next chapter (PocketEvolution).
//
// The corridor is reached by walking on past the workshop's bench: the room slides away to the
// left and the near side of a filing cabinet crosses the frame in front of it, hiding where one
// painting ends and the next begins (Wipe). In the corridor the camera travels down the aisle
// toward the far door; the cabinets beside the lens (a nearer plane of the same painting, masked
// to everything away from the vanishing point) come past 1.4 times as fast as the shelves at the
// far end, and the hanging lamps waver.
const featured = projects.filter((p) => p.featured);
const onFile = projects.filter((p) => !p.featured);

function Detail({ p }) {
  return (
    <>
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
      {p.lessons && (
        <>
          <h4>What it taught</h4>
          <p>{p.lessons}</p>
        </>
      )}
    </>
  );
}

const Stack = ({ p }) => (
  <ul className="pocket-stack" aria-label="Stack">
    {p.tech.map((t) => (
      <li key={t}>{t}</li>
    ))}
  </ul>
);

const Links = ({ p }) =>
  (p.live || p.github) && (
    <p className="pocket-file-links">
      {p.live && <PocketLink href={p.live}>Visit the live site</PocketLink>}
      {p.github && <PocketLink href={p.github}>Source on GitHub</PocketLink>}
    </p>
  );

// remember the opened file in the address bar, so the page can be shared at that file
const onToggle = (e) => {
  if (!e.currentTarget.open) return;
  sfx("drawer");
  const id = e.currentTarget.closest("[id^=file-]")?.id;
  if (id && hashId() !== id) history.replaceState(history.state, "", `#${id}`);
};

function Dossier({ p, no }) {
  return (
    <article id={`file-${p.slug}`} className="pocket-file" aria-labelledby={`pocket-file-${p.slug}`}>
      <p className="pocket-file-tab" aria-hidden="true">
        File {no}
      </p>
      <p className="pocket-file-meta">
        {p.kind}
        {p.status ? ` · ${p.status}` : ""}
      </p>
      <h3 id={`pocket-file-${p.slug}`} className="pocket-file-title">
        {p.title}
      </h3>
      <p className="pocket-file-role">
        {p.role}
        {p.year ? ` · ${p.year}` : ""}
      </p>
      <p>{p.summary}</p>
      {p.outcome && (
        <p className="pocket-file-result">
          <span>Result</span> {p.outcome}
        </p>
      )}
      <Stack p={p} />
      <Links p={p} />
      <details className="pocket-file-more" onToggle={onToggle}>
        <summary>
          <span className="pocket-file-mark" aria-hidden="true" />
          The full file<span className="sr-only">: {p.title}</span>
        </summary>
        <div className="pocket-file-body">
          <Detail p={p} />
        </div>
      </details>
    </article>
  );
}

function Listed({ p, no }) {
  return (
    <details id={`file-${p.slug}`} className="pocket-file pocket-file-listed" onToggle={onToggle}>
      <summary>
        <span className="pocket-file-no" aria-hidden="true">
          {no}
        </span>
        <span className="pocket-file-title">{p.title}</span>
        <span className="pocket-file-meta">
          {p.kind}
          {p.status ? ` · ${p.status}` : ""}
        </span>
        <span className="pocket-file-sum">{p.summary}</span>
        <span className="pocket-file-mark" aria-hidden="true" />
      </summary>
      <div className="pocket-file-body">
        <p className="pocket-file-role">{p.role}</p>
        {p.outcome && (
          <p className="pocket-file-result">
            <span>Result</span> {p.outcome}
          </p>
        )}
        <Detail p={p} />
        <h4>Stack</h4>
        <Stack p={p} />
        <Links p={p} />
      </div>
    </details>
  );
}

// ── the unlabelled box: the painted box, close up, and it opens ──
// A close shot cut from the corridor painting (the box on the near right). The lid is the
// painting's own lid, hung on its rear edge; a slip of paper stands in the box behind its
// painted front wall. Optional: nothing a visitor needs is in here.
const BOX = closeShot({ W: 992, H: 1586, zoom: 2.9, cx: 922, cy: 1118, fx: 54, fy: 56, ratio: 0.8 });
const LID = [853, 1031, 139, 61];
const LID_SHAPE = "polygon(0% 3%, 62.5% 0%, 100% 43.7%, 100% 95.6%, 32.5% 98.4%, 0% 54.6%)";

function PocketBox() {
  const [open, setOpen] = useState(false);
  const toggle = () => {
    if (!open) {
      discover("box");
      sfx("drawer");
    }
    setOpen(!open);
  };
  return (
    <div className={`pocket-box${open ? " is-open" : ""}`}>
      <div className="pocket-closeshot" style={{ "--ratio": "1 / 0.8" }}>
        <img className="pocket-art" src={`${POCKET_ART}/archives.webp`} width="992" height="1586" loading="lazy" decoding="async" alt="" style={BOX.whole} />
        <span className="pocket-box-inside" style={{ ...BOX.at(...LID), clipPath: LID_SHAPE }} aria-hidden="true" />
        <span className="pocket-box-slot" style={BOX.at(900, 1004, 88, 87)}>
          <span className="pocket-box-note" aria-hidden="true">
            {open && BOX_NOTE}
          </span>
        </span>
        <Piece name="archives" W={992} H={1586} cut={BOX.piece(...LID)} className="pocket-box-flap" clipPath={LID_SHAPE} />
        <button type="button" className="pocket-box-hit js-only" aria-expanded={open} aria-controls="pocket-box-note" onClick={toggle}>
          <span>{open ? "Close the box" : "Open the unlabelled box"}</span>
        </button>
      </div>
      <p id="pocket-box-note" className="pocket-box-caption" role="status">
        {open ? `A slip of paper inside reads: “${BOX_NOTE}”` : "One box in the aisle has no label. It is not a case file; open it if you are curious."}
      </p>
    </div>
  );
}

// ── the way in from the workshop ──
const at = SHOT.archives.at;
const { art: CORRIDOR, ratio: RATIO } = SHOTS.archives;
// the workshop as it is left: the right of the room, a little closer than the frame is wide
const ROOM = closeShot({ ...ART.workshop, zoom: 1.3, cx: 0, cy: 150, fx: -30, fy: 0, ratio: RATIO });
// the cabinet that crosses the lens: the near drawers of the corridor painting (30 % of the frame)
const POST_W = 215;
const POST = [0, 400, POST_W, (POST_W / 0.3) * RATIO];
const postImg = { left: "0%", top: `${(-POST[1] / POST[3]) * 100}%`, width: `${(CORRIDOR.W / POST[2]) * 100}%`, height: `${(CORRIDOR.H / POST[3]) * 100}%` };

function Wipe() {
  return (
    <div className="pm-from pm-wipe" aria-hidden="true">
      <div className="pm-wipe-room">
        <img className="pocket-art" src={`${POCKET_ART}/workshop.webp`} width={ART.workshop.W} height={ART.workshop.H} loading="lazy" decoding="async" alt="" draggable="false" style={ROOM.whole} />
      </div>
      <span className="pm-wipe-post">
        <img src={`${POCKET_ART}/archives.webp`} width={CORRIDOR.W} height={CORRIDOR.H} loading="lazy" decoding="async" alt="" draggable="false" style={postImg} />
      </span>
    </div>
  );
}

const lamp = (x, y, r) => at(x - r, y - r * 0.55, r * 2, r * 2);

export default function PocketArchives() {
  return (
    <section id="archives" className="pocket-scene pocket-archives" aria-labelledby="archives-title">
      <PocketShot
        id="archives"
        alt="A long vaulted corridor of olive filing cabinets under a row of hanging lamps, one drawer pulled open"
        tagline={pocket.taglines.archives}
        lead={film.archives.lead}
        from={<Wipe />}
        pass={[0.2, 0.96]}
        layers={
          <div className="pm-near" aria-hidden="true">
            <img className="pocket-art" src={`${POCKET_ART}/archives.webp`} width={CORRIDOR.W} height={CORRIDOR.H} loading="lazy" decoding="async" alt="" draggable="false" style={SHOT.archives.whole} />
            <span className="pocket-glow pocket-glow-hang is-1" style={lamp(632, 222, 250)} />
          </div>
        }
      >
        <span className="pocket-glow pocket-glow-hang is-2" style={lamp(624, 458, 130)} aria-hidden="true" />
        <span className="pocket-glow pocket-glow-hang is-3" style={lamp(621, 572, 80)} aria-hidden="true" />
      </PocketShot>
      <div className="pocket-inner pocket-files">
        <p className="pocket-cue">
          {featured.length} featured {featured.length === 1 ? "file" : "files"}
          {onFile.length ? `, ${onFile.length} more on file` : ""}. Each one is something real.
        </p>
        {featured.map((p, i) => (
          <Dossier key={p.slug} p={p} no={String(i + 1).padStart(2, "0")} />
        ))}
        {onFile.length > 0 && (
          <>
            <h3 id="file-on-file" className="pocket-files-more">
              Also on file
            </h3>
            {onFile.map((p, i) => (
              <Listed key={p.slug} p={p} no={String(featured.length + i + 1).padStart(2, "0")} />
            ))}
          </>
        )}
        <p className="pocket-onward">
          <a href="/recruiter/#r-projects">All projects on one page (recruiter view)</a>
        </p>
      </div>
      <PocketBox />
    </section>
  );
}
