import { useEffect, useRef, useState } from "react";
import { journal } from "../../content.js";
import { isCine, isReduced } from "../../motion/preferences.js";
import { sfx } from "../../audio/audioEngine.js";
import { getScene, scrollToScene } from "../../motion/timeline.js";
import { quadMatrix3d, screenToQuadLocal, lerp, smooth } from "../../motion/camera.js";
import { at } from "../experience/World.jsx";
import JournalCanvas from "./JournalCanvas.jsx";

// The journal is the painted notebook itself (V2 §5 ch. 02). Its two DOM pages are mapped onto
// the painted page quads with a projective transform, so the printed biography and the visitor's
// sketch sit *on* the paper; page turns pivot on the painted spine. The painted pencil and eraser
// are the tool handles; undo / redo / clear and page navigation are paper tabs on the desk.
// In the flow layout (mobile, reduced motion, no JS) the same pages are ordinary blocks.
export const PAGE_W = 420;
export const PAGE_H = 300;
export const LEFT = [
  [458, 522],
  [836, 512],
  [842, 800],
  [402, 782],
];
export const RIGHT = [
  [842, 512],
  [1212, 522],
  [1305, 790],
  [848, 800],
];
const SPINE_T = [839, 506];
const SPINE_B = [845, 804];
const L = quadMatrix3d(PAGE_W, PAGE_H, LEFT);
const R = quadMatrix3d(PAGE_W, PAGE_H, RIGHT);
const lerpPt = (a, b, t, lift = 0) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - lift];

// the turning leaf as a quad at progress u (0 lying on the right page → 1 lying on the left)
function leafQuad(u) {
  const lift = Math.sin(u * Math.PI) * 26;
  if (u < 0.5) {
    const e = Math.min(0.985, smooth(u * 2));
    return [SPINE_T, lerpPt(RIGHT[1], SPINE_T, e, lift), lerpPt(RIGHT[2], SPINE_B, e, lift * 0.6), SPINE_B];
  }
  const e = Math.max(0.015, smooth((u - 0.5) * 2));
  return [lerpPt(SPINE_T, LEFT[0], e, lift), SPINE_T, SPINE_B, lerpPt(SPINE_B, LEFT[3], e, lift * 0.6)];
}

export default function Journal() {
  const [page, setPage] = useState(0);
  const [tool, setTool] = useState("pencil");
  const [ink, setInk] = useState({ canUndo: false, canRedo: false, empty: true });
  const [confirming, setConfirming] = useState(false);
  const [turning, setTurning] = useState(false);
  const canvas = useRef(null);
  const leaf = useRef(null);
  const raf = useRef(0);
  const firstTab = useRef(null);
  const target = useRef(0); // the page being turned to (equals `page` at rest)

  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => setConfirming(false), [page]);

  const goTo = (next) => {
    target.current = next;
    const el = leaf.current;
    if (turning) {
      // a second click mid-turn is never dropped: finish instantly on the requested page
      cancelAnimationFrame(raf.current);
      if (el) el.style.visibility = "hidden";
      setTurning(false);
      setPage(next);
      return;
    }
    if (next === page) return;
    sfx("page");
    if (isReduced() || !isCine() || !el) return setPage(next);
    const dir = next > page ? 1 : -1;
    setTurning(true);
    const t0 = performance.now();
    const DUR = 520;
    let swapped = false;
    cancelAnimationFrame(raf.current);
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / DUR);
      const u = dir > 0 ? p : 1 - p;
      el.style.transform = quadMatrix3d(PAGE_W, PAGE_H, leafQuad(u));
      el.style.setProperty("--fold", Math.sin(p * Math.PI).toFixed(3));
      el.style.visibility = "visible";
      if (!swapped && p >= 0.5) {
        swapped = true;
        setPage(next);
      }
      if (p < 1) raf.current = requestAnimationFrame(tick);
      else {
        el.style.visibility = "hidden";
        setTurning(false);
      }
    };
    raf.current = requestAnimationFrame(tick);
  };
  const turn = (dir) => goTo((target.current + dir + journal.length) % journal.length);

  // pointer → page-local coordinates through the scene camera and the page homography
  const mapPoint = (e, el) => {
    if (!isCine()) return null;
    const cam = getScene("origins")?.cam;
    if (!cam || !el) return null;
    const [lx, ly] = screenToQuadLocal(cam, RIGHT, PAGE_W, PAGE_H, e.clientX, e.clientY);
    return [(lx - el.offsetLeft) / el.offsetWidth, (ly - el.offsetTop) / el.offsetHeight];
  };

  const clear = () => {
    if (canvas.current?.clear(false) === false) setConfirming(true);
  };

  const pick = (name) => {
    setTool(name);
    sfx("click");
  };

  return (
    <div className="journal">
      {/* the painted notebook: in the film, arriving (or this button) brings it into reading view */}
      <button
        type="button"
        className="at hotspot journal-open js-only"
        style={at(400, 505, 905, 300)}
        data-at="-0.2,0.24"
        onClick={() => {
          scrollToScene("origins", 0.3);
          requestAnimationFrame(() => firstTab.current?.focus({ preventScroll: true }));
        }}
      >
        <span className="hotspot-label">Open notebook</span>
      </button>

      <nav className="surface journal-tabs js-only" style={at(476, 478, 340, 36)} aria-label="Journal pages">
        {journal.map((pg, i) => (
          <button
            key={pg.id}
            ref={i === 0 ? firstTab : undefined}
            type="button"
            className="jtab"
            aria-current={i === page ? "page" : undefined}
            onClick={() => goTo(i)}
          >
            {pg.title}
          </button>
        ))}
      </nav>

      <div className="surface journal-page journal-left on-paper" style={{ transform: L }}>
        <p className="meta page-meta">The journal</p>
        {journal.map((pg, i) => (
          <section key={pg.id} className={`journal-entry${i === page ? " is-current" : ""}`} aria-labelledby={`journal-${pg.id}`}>
            <h3 id={`journal-${pg.id}`}>{pg.title}</h3>
            {pg.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </section>
        ))}
      </div>

      <div className="surface journal-page journal-right on-paper js-only" style={{ transform: R }}>
        <JournalCanvas ref={canvas} page={page} pageTitle={journal[page].title} tool={tool} mapPoint={mapPoint} onState={setInk} />
      </div>

      <div ref={leaf} className="surface journal-leaf js-only" aria-hidden="true" />

      {/* the painted pencil and eraser on the desk are the tool handles */}
      <button
        type="button"
        className="at hotspot tool-handle handle-pencil js-only"
        style={at(238, 566, 150, 214)}
        aria-pressed={tool === "pencil"}
        onClick={() => pick("pencil")}
      >
        <span className="hotspot-label">Pick up the pencil</span>
      </button>
      <button
        type="button"
        className="at hotspot tool-handle handle-eraser js-only"
        style={at(1338, 650, 124, 100)}
        aria-pressed={tool === "eraser"}
        onClick={() => pick("eraser")}
      >
        <span className="hotspot-label">Pick up the eraser</span>
      </button>

      <div className="surface journal-desk js-only" style={at(470, 826, 760, 50)} role="toolbar" aria-label="Journal controls">
        <button type="button" className="tool" onClick={() => turn(-1)}>
          <span aria-hidden="true">‹</span> Previous page
        </button>
        <span className="page-count" aria-live="polite">
          Page {page + 1} of {journal.length}
        </span>
        <button type="button" className="tool" onClick={() => turn(1)}>
          Next page <span aria-hidden="true">›</span>
        </button>
        <span className="desk-gap" aria-hidden="true" />
        <button type="button" className="tool tool-flow" aria-pressed={tool === "pencil"} onClick={() => pick("pencil")}>
          Pencil
        </button>
        <button type="button" className="tool tool-flow" aria-pressed={tool === "eraser"} onClick={() => pick("eraser")}>
          Eraser
        </button>
        <button type="button" className="tool" onClick={() => canvas.current?.undo()} disabled={!ink.canUndo}>
          Undo
        </button>
        <button type="button" className="tool" onClick={() => canvas.current?.redo()} disabled={!ink.canRedo}>
          Redo
        </button>
        <button type="button" className="tool" onClick={clear} disabled={ink.empty}>
          Clear
        </button>
        {confirming && (
          <span className="sketch-confirm" role="group" aria-label="Confirm clearing this page">
            <span>Clear this page?</span>
            <button
              type="button"
              className="tool tool-danger"
              onClick={() => {
                canvas.current?.clear(true);
                setConfirming(false);
              }}
              autoFocus
            >
              Clear page
            </button>
            <button type="button" className="tool" onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </span>
        )}
      </div>
    </div>
  );
}
