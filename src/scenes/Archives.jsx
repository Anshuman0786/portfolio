import { useEffect, useRef, useState } from "react";
import { projects, film } from "../content.js";
import World, { at } from "../components/experience/World.jsx";
import ProjectDossier from "../components/interaction/ProjectDossier.jsx";
import BoxSecret, { BoxInspect } from "../components/interaction/BoxSecret.jsx";
import { useScene, scrollToScene } from "../motion/timeline.js";
import { isCine, motionStore } from "../motion/preferences.js";
import { hashId } from "../lib/hash.js";
import { DOOR } from "../motion/transitions.js";
import { ART } from "../components/experience/World.jsx";
import { ART_W, ART_H } from "../motion/camera.js";
import { sfx } from "../audio/audioEngine.js";

// The far double door, as two real leaves: each is the painted door's own half (the painting,
// positioned so the leaf shows exactly its part of it), cut to its half of the arch and hung on
// its outer edge. Closed, they lie exactly on the painted door and are not shown; the seam into
// Evolution swings them inward (motion/transitions.js).
const DOOR_H = DOOR.floor - DOOR.top;
const LEAF = DOOR.seam - DOOR.left;
const archPts = (flip) => {
  // the leaf's outline in % of its box: up its hinge side to the springing, over the arch to the
  // top of the seam, down the seam
  const rise = ((DOOR.spring - DOOR.top) / DOOR_H) * 100;
  const pts = [[0, 100], [0, rise]];
  for (let i = 1; i <= 8; i++) {
    const a = Math.PI + (Math.PI / 2) * (i / 8);
    pts.push([100 + 100 * Math.cos(a), rise + rise * Math.sin(a)]);
  }
  pts.push([100, 100]);
  return `polygon(${pts.map(([x, y]) => `${(flip ? 100 - x : x).toFixed(2)}% ${y.toFixed(2)}%`).join(", ")})`;
};
const leafStyle = (x, flip) => ({
  ...at(x, DOOR.top, LEAF, DOOR_H),
  clipPath: archPts(flip),
  backgroundImage: `url(${ART}/archive.webp)`,
  backgroundSize: `${(ART_W / LEAF) * 100}% ${(ART_H / DOOR_H) * 100}%`,
  backgroundPosition: `${(x / (ART_W - LEAF)) * 100}% ${(DOOR.top / (ART_H - DOOR_H)) * 100}%`,
});
const voidStyle = {
  ...at(DOOR.left, DOOR.top, DOOR.right - DOOR.left, DOOR_H),
  clipPath: `ellipse(50% ${((DOOR.spring - DOOR.top) / DOOR_H) * 100}% at 50% ${((DOOR.spring - DOOR.top) / DOOR_H) * 100}%)`,
};

// Chapter 04: the most important chapter. Real projects only; each file is
// overview → what was built → result → stack → evidence links.
// The corridor's painted drawers are the index (each one opens its case file); then a drawer of
// folders slides in and the camera reads along it. One source of truth: the scroll position
// selects the file, and an opened file holds its index until it is closed.
const featured = projects.filter((p) => p.featured);
const onFile = projects.filter((p) => !p.featured);
const SLOTS = featured.length + (onFile.length ? 1 : 0);

const TRACK_FROM = 0.22;
const TRACK_TO = 0.8;
const TRACKS = {
  approach: [0, 0.14],
  // all three are fully in before the first file's own position (TRACK_FROM), so file 01 is
  // never read while the drawer is still rising under it
  drawer: [0.1, 0.2],
  index: [0.12, 0.2],
  rail: [0.14, 0.21],
};
// the corridor beat keeps the left drawer column (the index) fully in frame; then the camera
// settles down the corridor as the drawer of folders slides in
const SHOTS = [
  // arrive through the arch looking straight down the aisle, then the drawer column (the index)
  // x 0 clamps to the painting's left edge at any aspect; y centres the drawer column (66–740)
  { t: 0, x: 836, y: 470, zoom: 1.0 },
  { t: 0.05, x: 0, y: 403, zoom: 1.0 },
  { t: 0.12, x: 0, y: 403, zoom: 1.0 },
  { t: 0.26, x: 836, y: 520, zoom: 1.12 },
  { t: 1, x: 836, y: 540, zoom: 1.16 },
];
const SHOTS_PORTRAIT = [
  { t: 0, x: 836, y: 470, zoom: 1.0 },
  { t: 0.06, x: 250, y: 430, zoom: 1.0 },
  { t: 0.13, x: 250, y: 430, zoom: 1.0 },
  { t: 0.26, x: 836, y: 500, zoom: 1.06 },
  { t: 1, x: 836, y: 520, zoom: 1.12 },
];
// painted drawer fronts on the near-left cabinets (art px): one per featured file
const DRAWERS = [
  [92, 66, 154, 160],
  [92, 236, 154, 170],
  [92, 418, 154, 146],
  [92, 572, 154, 168],
  [262, 496, 104, 112],
  [368, 496, 96, 112],
];
const clamp = (v) => Math.min(1, Math.max(0, v));
const smooth = (x) => x * x * (3 - 2 * x);
// stepped travel: each file holds still for half of its segment so it can be read
function travel(u) {
  const x = u * (SLOTS - 1);
  const i = Math.floor(x);
  const f = x - i;
  return Math.min(SLOTS - 1, i + smooth(clamp((f - 0.25) / 0.5))) / (SLOTS - 1 || 1);
}
const slotT = (i) => TRACK_FROM + (TRACK_TO - TRACK_FROM) * (i / (SLOTS - 1 || 1));

export default function Archives() {
  const ref = useRef(null);
  const track = useRef(null);
  const max = useRef(0);
  const [current, setCurrent] = useState(0);
  const currentRef = useRef(0);
  currentRef.current = current;
  const [open, setOpenState] = useState(null);
  const openRef = useRef(null);
  const setOpen = (p) => {
    openRef.current = p;
    setOpenState(p);
  };

  useScene(ref, "archives", TRACKS, {
    shots: SHOTS,
    shotsPortrait: SHOTS_PORTRAIT,
    land: 0.24, // index and rail fully in; file 1 still at rest (travel holds until ≈0.244)
    onCue: (name) => name === "door" && sfx("drawer"), // the door's one low creak (sound on only)
    onMeasure() {
      const el = track.current;
      if (el) max.current = Math.max(0, el.scrollWidth - el.parentElement.clientWidth);
    },
    onUpdate(t, s) {
      // screen x of the drawer column's right edge (art x 470), so the heading never covers it
      if (s?.cam) s.el.style.setProperty("--colR", `${Math.max(0, s.cam.tx + 470 * s.cam.k).toFixed(0)}px`);
      const u = clamp((t - TRACK_FROM) / (TRACK_TO - TRACK_FROM));
      const pos = travel(u);
      if (track.current) track.current.style.transform = `translate3d(${(-max.current * pos).toFixed(1)}px,0,0)`;
      const idx = Math.round(pos * (SLOTS - 1));
      // an opened file holds its index: scrolling underneath never swaps the file being read
      if (openRef.current) return;
      setCurrent((c) => (c === idx ? c : idx));
    },
    onReset() {
      if (track.current) track.current.style.transform = "";
    },
    onFocus(target) {
      const slot = target.closest?.(".dossier-slot");
      if (!slot) return false;
      // only move when the focused file is not already fully in frame: focus never secretly
      // selects a neighbour, and clicking a button inside the current file never shifts the track
      const r = slot.getBoundingClientRect();
      const inFrame = r.left >= -2 && r.right <= innerWidth + 2;
      const i = Number(slot.dataset.slot);
      if (!inFrame || i !== currentRef.current) scrollToScene("archives", slotT(i));
      return true;
    },
  });

  // deep links (#file-preza, back/forward) reveal the intended file in the drawer. The browser's
  // own fragment scroll and late layout (fonts, images, a slow device) can land after the first
  // attempt, so it is re-checked a few times in the first moments: only while the hash still
  // names that file and the visitor hasn't touched the wheel, keys, pointer or screen.
  useEffect(() => {
    let touched = true;
    const timers = [];
    const target = () => {
      const id = hashId();
      if (!id.startsWith("file-") || !isCine()) return -1;
      return id === "file-on-file" ? SLOTS - 1 : featured.findIndex((p) => `file-${p.slug}` === id);
    };
    const place = () => {
      const i = target();
      if (i < 0 || touched) return;
      if (currentRef.current !== i) setCurrent(i);
      // scrollToScene re-measures first (sections can settle late), and scrolling to the same
      // position is a no-op, so this is safe to repeat
      scrollToScene("archives", slotT(i));
    };
    const reveal = () => {
      if (target() < 0) return;
      touched = false;
      timers.splice(0).forEach(clearTimeout);
      requestAnimationFrame(() => requestAnimationFrame(place));
      for (const ms of [250, 600, 1200, 2000]) timers.push(setTimeout(place, ms));
      document.fonts?.ready.then(place);
    };
    const touch = () => (touched = true);
    const opts = { passive: true };
    reveal();
    // the film layout may switch on after this effect (motion preference start-up): reveal then
    let wasCine = isCine();
    const unsubMotion = motionStore.subscribe(() => {
      const cine = isCine();
      if (cine && !wasCine) reveal();
      wasCine = cine;
    });
    addEventListener("hashchange", reveal);
    addEventListener("load", place);
    for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(ev, touch, opts);
    return () => {
      unsubMotion();
      timers.forEach(clearTimeout);
      removeEventListener("hashchange", reveal);
      removeEventListener("load", place);
      for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) removeEventListener(ev, touch, opts);
    };
  }, []);

  const goTo = (i, e) => {
    const target = document.getElementById(i < featured.length ? `file-${featured[i].slug}` : "file-on-file");
    if (!isCine()) return; // native anchor jump
    e?.preventDefault();
    history.replaceState(null, "", `#${target?.id ?? "archives"}`);
    setCurrent(i);
    scrollToScene("archives", slotT(i));
  };
  // a painted drawer: go to its file and open it in place
  const openDrawer = (i, e) => {
    goTo(i, e);
    if (!isCine()) return;
    requestAnimationFrame(() => requestAnimationFrame(() => setOpen(featured[i])));
  };

  // touch: a sideways flick on the folders goes to the next or previous file (vertical movement
  // stays the page's own scroll)
  const touch = useRef(null);
  const swipe = {
    start: (e) => {
      const t = e.touches[0];
      touch.current = { x: t.clientX, y: t.clientY };
    },
    end: (e) => {
      const from = touch.current;
      touch.current = null;
      const t = e.changedTouches[0];
      if (!from || !t || !isCine()) return;
      const dx = t.clientX - from.x;
      const dy = t.clientY - from.y;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      goTo(Math.min(SLOTS - 1, Math.max(0, currentRef.current + (dx < 0 ? 1 : -1))));
    },
  };

  return (
    <section
      id="archives"
      ref={ref}
      className="scene scene-archives"
      aria-labelledby="archives-title"
      style={{ "--n": SLOTS, "--fx": 0.5, "--fy": 0.5, "--ox": 0.5, "--oy": 0.52 }}
    >
      <div className="stage">
        <World
          plate="archive"
          layers={[
            { name: "cab-left", depth: 0.09 },
            { name: "cab-right", depth: 0.09 },
          ]}
          art={
            <>
              <span className="light hall-lamp" style={at(740, 40, 200, 160)} aria-hidden="true" />
              <span className="light floor-pool" style={at(600, 760, 480, 150)} aria-hidden="true" />
              {/* the far doors: the next room's lamp shows through them as the camera comes near */}
              <span className="light door-glow" style={at(759, 482, 160, 180)} aria-hidden="true" />
              {/* the doorway: its own dark, and the two leaves that swing (shown only while moving) */}
              <span className="at door-void door-void-arch" data-prop="doorVoid" style={voidStyle} aria-hidden="true" />
              <span className="at door-void door-void-sill" data-prop="doorVoid2" style={at(DOOR.left, DOOR.spring, DOOR.right - DOOR.left, DOOR.floor - DOOR.spring)} aria-hidden="true" />
              <span className="at door-leaf door-leaf-left" data-prop="doorL" style={leafStyle(DOOR.left, false)} aria-hidden="true" />
              <span className="at door-leaf door-leaf-right" data-prop="doorR" style={leafStyle(DOOR.seam, true)} aria-hidden="true" />
              {featured.map((p, i) => (
                <a
                  key={p.slug}
                  className="at hotspot wall-drawer js-only"
                  style={at(...DRAWERS[i])}
                  href={`#file-${p.slug}`}
                  onClick={(e) => openDrawer(i, e)}
                  data-at="-0.05,0.15"
                >
                  <span className="drawer-plate" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="hotspot-label">
                    Drawer {String(i + 1).padStart(2, "0")}: {p.title}
                  </span>
                </a>
              ))}
              <BoxSecret />
            </>
          }
        />
        <div className="drawer-tray" aria-hidden="true" data-focus-dim>
          <span className="tray-handle" />
        </div>
        <header className="archives-head" data-focus-dim>
          <p className="meta">Chapter 04</p>
          <h2 id="archives-title">{film.archives.heading}</h2>
          <p className="lead">{film.archives.lead}</p>
        </header>
        <nav className="archive-index" aria-label="Project index" data-at="0.1,1.1" data-focus-dim>
          <p className="meta index-count">
            {featured.length} featured files{onFile.length ? ` · ${onFile.length} more on file` : ""}
          </p>
          <ol>
            {featured.map((p, i) => (
              <li key={p.slug}>
                <a href={`#file-${p.slug}`} aria-current={i === current ? "true" : undefined} onClick={(e) => goTo(i, e)}>
                  <span className="idx-no">{String(i + 1).padStart(2, "0")}</span>
                  <span className="idx-title">{p.title}</span>
                </a>
              </li>
            ))}
            {onFile.length > 0 && (
              <li>
                <a href="#file-on-file" aria-current={current === SLOTS - 1 ? "true" : undefined} onClick={(e) => goTo(SLOTS - 1, e)}>
                  <span className="idx-no">+{onFile.length}</span>
                  <span className="idx-title">Also on file</span>
                </a>
              </li>
            )}
          </ol>
          <BoxInspect />
        </nav>
        <div className="track-window" data-at="0.16,1.1" onTouchStart={swipe.start} onTouchEnd={swipe.end} data-focus-dim>
          <ol className="dossier-track" ref={track}>
            {featured.map((p, i) => (
              <li key={p.slug} id={`file-${p.slug}`} className={`dossier-slot${i === current ? " is-current" : ""}`} data-slot={i}>
                <article className="dossier-card on-paper" aria-labelledby={`card-${p.slug}`}>
                  <div className="card-tab meta" aria-hidden="true">
                    File {String(i + 1).padStart(2, "0")}
                  </div>
                  <p className="meta card-meta">
                    {p.kind}
                    {p.status ? ` · ${p.status}` : ""}
                  </p>
                  <h3 id={`card-${p.slug}`}>{p.title}</h3>
                  <p className="card-role">{p.role}</p>
                  <p className="card-summary">{p.summary}</p>
                  {p.outcome && (
                    <p className="card-outcome">
                      <span className="meta">Result</span> {p.outcome}
                    </p>
                  )}
                  <ul className="stack" aria-label="Stack">
                    {p.tech.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                  <div className="card-actions">
                    <button type="button" className="btn btn-solid js-only" onClick={() => setOpen(p)} aria-label={`Open the file: ${p.title}`}>
                      Open the file
                    </button>
                    <a className="btn no-js-only" href={`/recruiter/#project-${p.slug}`} aria-label={`Read the case: ${p.title}`}>
                      Read the case
                    </a>
                    {p.live && (
                      <a className="btn" href={p.live} target="_blank" rel="noopener noreferrer">
                        Live site<span className="sr-only"> for {p.title} (opens in a new tab)</span>
                      </a>
                    )}
                    {p.github && (
                      <a className="btn" href={p.github} target="_blank" rel="noopener noreferrer">
                        Source<span className="sr-only"> code of {p.title} on GitHub (opens in a new tab)</span>
                      </a>
                    )}
                  </div>
                </article>
              </li>
            ))}
            {onFile.length > 0 && (
              <li id="file-on-file" className={`dossier-slot${current === SLOTS - 1 ? " is-current" : ""}`} data-slot={SLOTS - 1}>
                <article className="dossier-card on-paper card-onfile" aria-labelledby="card-onfile">
                  <div className="card-tab meta" aria-hidden="true">
                    Index
                  </div>
                  <h3 id="card-onfile">Also on file</h3>
                  <ul className="onfile-list">
                    {onFile.map((p) => (
                      <li key={p.slug}>
                        <h4>{p.title}</h4>
                        <p className="meta">{p.kind}</p>
                        <p>{p.summary}</p>
                        <button type="button" className="btn js-only" onClick={() => setOpen(p)} aria-label={`Open the file: ${p.title}`}>
                      Open the file
                        </button>
                      </li>
                    ))}
                  </ul>
                </article>
              </li>
            )}
          </ol>
        </div>
        <div className="track-controls js-only" data-at="0.16,1.1" data-focus-dim>
          <button
            type="button"
            className="btn"
            onClick={() => goTo(Math.max(0, current - 1))}
            disabled={current === 0}
          >
            <span aria-hidden="true">←</span> Previous file
          </button>
          <p className="track-status" aria-live="polite">
            File {current + 1} of {SLOTS}
          </p>
          <span className="track-progress" aria-hidden="true">
            <span style={{ transform: `scaleX(${(current + 1) / SLOTS})` }} />
          </span>
          <button
            type="button"
            className="btn"
            onClick={() => goTo(Math.min(SLOTS - 1, current + 1))}
            disabled={current === SLOTS - 1}
          >
            Next file <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
      <ProjectDossier project={open} onClose={() => setOpen(null)} />
    </section>
  );
}
