import { useEffect, useRef, useState } from "react";
import { film, pocket, projects, boxNote as BOX_NOTE } from "../../content.js";
import { sfx } from "../../audio/audioEngine.js";
import { discover } from "../../lib/discoveries.js";
import { hashId } from "../../lib/hash.js";
import { isReduced } from "../../motion/preferences.js";
import { PocketShot, PocketLink, POCKET_ART, closeShot, Piece } from "./PocketArt.jsx";

// 04 · The Archives: the most important chapter. After the corridor, every featured project is
// laid out in the page as a readable dossier: title, what it is, role, a short summary, the
// result, the stack and its real links, all visible without opening anything. The longer detail
// (problem, what was built, what it taught) is an optional disclosure. The remaining projects
// follow as a compact list, each fully readable when opened. Every file has the anchor the wide
// film and shared links use (#file-<slug>). Counts and order come from content.js.
// Then two optional, physical things from the same corridor: the unlabelled box, which really
// opens, and the far door, which swings open as the page reaches it and shows the next room.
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

// ── the far door: the way into Evolution ──
// A close shot down the aisle at the double door (measured on archives.webp: opening x 585.5 to
// 660.5, floor y 849.5, arch springs at y 761, top y 725). The two leaves are the painting's own
// door, cut at the seam and hung on their outer edges; behind them is the evidence room of the
// next chapter. As the page scrolls the frame across the screen the camera pushes in and the
// leaves swing open (a scroll timeline where the browser has them; otherwise they open once the
// frame is on screen). Nobody has to tap anything to go on: the next chapter follows in the page.
const DOOR = { left: 585.5, right: 660.5, seam: 623, top: 725, spring: 761, floor: 849.5 };
const DSHOT = closeShot({ W: 992, H: 1586, zoom: 4.4, cx: DOOR.seam, cy: 790, fx: 50, fy: 55, ratio: 1.1 });
const DOOR_H = DOOR.floor - DOOR.top;
const RISE = ((DOOR.spring - DOOR.top) / DOOR_H) * 100;
const halfArch = (flip) => {
  const pts = [[0, 100], [0, RISE]];
  for (let i = 1; i <= 8; i++) {
    const a = Math.PI + (Math.PI / 2) * (i / 8);
    pts.push([100 + 100 * Math.cos(a), RISE + RISE * Math.sin(a)]);
  }
  pts.push([100, 100]);
  return `polygon(${pts.map(([x, y]) => `${(flip ? 100 - x : x).toFixed(2)}% ${y.toFixed(2)}%`).join(", ")})`;
};
const ARCH = `polygon(${[...Array(17)].map((_, i) => `${(50 - 50 * Math.cos((Math.PI * i) / 16)).toFixed(2)}% ${(RISE - RISE * Math.sin((Math.PI * i) / 16)).toFixed(2)}%`).join(", ")}, 100% 100%, 0% 100%)`;

function PocketDoor() {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) return setOpen(true);
    if (isReduced()) return setOpen(true); // shown open, nothing moves
    const io = new IntersectionObserver(([e]) => setOpen(e.intersectionRatio >= 0.6 ? true : e.intersectionRatio <= 0.15 ? false : (v) => v), { threshold: [0, 0.15, 0.6, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`pocket-door${open ? " is-open" : ""}`} aria-hidden="true">
      <div className="pocket-closeshot" style={{ "--ratio": "1 / 1.1" }}>
        <div className="pocket-door-cam">
          <img className="pocket-art" src={`${POCKET_ART}/archives.webp`} width="992" height="1586" loading="lazy" decoding="async" alt="" style={DSHOT.whole} />
          <span className="pocket-door-room" style={{ ...DSHOT.at(DOOR.left, DOOR.top, DOOR.right - DOOR.left, DOOR_H), clipPath: ARCH }}>
            <img src={`${POCKET_ART}/evolution.webp`} width="992" height="1586" loading="lazy" decoding="async" alt="" />
          </span>
          <Piece name="archives" W={992} H={1586} cut={DSHOT.piece(DOOR.left, DOOR.top, DOOR.seam - DOOR.left, DOOR_H)} className="pocket-door-leaf pocket-door-left" clipPath={halfArch(false)} />
          <Piece name="archives" W={992} H={1586} cut={DSHOT.piece(DOOR.seam, DOOR.top, DOOR.right - DOOR.seam, DOOR_H)} className="pocket-door-leaf pocket-door-right" clipPath={halfArch(true)} />
        </div>
      </div>
    </div>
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
      <PocketDoor />
    </section>
  );
}
