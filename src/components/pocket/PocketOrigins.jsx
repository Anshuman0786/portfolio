import { useEffect, useRef, useState } from "react";
import { film, pocket } from "../../content.js";
import { useStore } from "../../lib/store.js";
import { useBack } from "../../lib/back.js";
import { motionStore } from "../../motion/preferences.js";
import { BOOKS, SPREADS } from "../../motion/notebook.js";
import { useNotebook, NotebookPages } from "../interaction/Notebook.jsx";
import { PocketShot, Fx, SHOT } from "./PocketArt.jsx";
import { ART, clipOf } from "./geometry.js";
import { bookRest, bookFocus, fromRest, warmGate } from "./pocketBridges.js";

// 02 · Origins. The open notebook on the desk under the lamp, and it is the notebook: six
// handwritten pages, three spreads, written on the painted paper (interaction/Notebook.jsx, the
// same book as the wide film's).
//
// The stage is reached by the journey from the desert (pocketBridges.js, playGate) and comes to
// rest with the whole spread across the screen. From there:
//   · Previous / Next turn a leaf (so does a sideways swipe); the last spread offers the way back
//     to the beginning instead of a Next.
//   · A tap on a page, or the Read button, brings the camera down to that page until it fills
//     the screen's width; View spread (or Back, or Escape) returns. Nothing opens over the page.
//   · The last page carries the real links.
// Rain runs down the two panes of the window and nowhere else, and the lamp's light wavers.
// Without the moving stage (no script, reduced motion, no container units) the six pages are
// plain paper under the picture, links and all.
const at = SHOT.origins.at;
const PANE_L = [258, 0, 326, 488];
const PANE_R = [618, 0, 356, 488];
// the right pane, less the lamp that hangs in front of it
const PANE_R_GLASS = [[618, 0], [918, 0], [920, 72], [880, 100], [806, 138], [752, 208], [733, 290], [746, 322], [800, 350], [900, 364], [974, 356], [974, 488], [618, 488]];
const BOOK = BOOKS.mobile;
// each page as a box of the painting: where a tap means "read this page"
const TAP = [
  { left: 40, top: 700, width: 500, height: 490 },
  { left: 540, top: 700, width: 500, height: 490 },
];
const FOCUS_LABEL = ["Read left page", "Read right page", "View spread"];
const matrix = (p) => `matrix(${p.s.toFixed(5)},0,0,${p.s.toFixed(5)},${p.tx.toFixed(2)},${p.ty.toFixed(2)})`;

export default function PocketOrigins() {
  const reduced = useStore(motionStore, (m) => m.reduced);
  const [mounted, setMounted] = useState(false);
  const [focus, setFocus] = useState(0); // 0 the spread, 1 the left page, 2 the right
  const [fit, setFit] = useState(null); // { k, cam } the book's scale on the stage, and the camera's transform
  const scene = useRef(null);
  const frame = useRef(null);
  useEffect(() => setMounted(true), []);
  const laid = mounted && !reduced && typeof CSS !== "undefined" && CSS.supports("width: 1cqw");

  const nb = useNotebook({
    mode: "mobile",
    lay: laid,
    linkLead: 44,
    plate: () => scene.current?.querySelector(".pm-world > .pocket-art"),
    // (the leaf is only ever in the air over the whole spread, and for two thirds of a second:
    // one and a half canvas pixels per CSS pixel keeps each of its frames cheap on a slow phone)
    scale: () => ((frame.current?.clientWidth ?? 390) / BOOK.W) * Math.min(window.devicePixelRatio || 1, 1.5),
  });

  // the journey's paintings, fetched once the opening shot has had the network to itself
  useEffect(() => {
    if (!laid) return undefined;
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 800));
    const cancel = window.cancelIdleCallback ?? clearTimeout;
    const id = idle(warmGate);
    return () => cancel(id);
  }, [laid]);

  // the stage's size decides the book's scale and where a close reading sits
  useEffect(() => {
    const el = frame.current;
    if (!laid || !el) return undefined;
    const measure = () => {
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      if (!vw || !vh) return;
      const rest = bookRest(vw, vh);
      setFit({ k: rest.s, cam: [null, fromRest(bookFocus(1, vw, vh), rest), fromRest(bookFocus(2, vw, vh), rest)] });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [laid]);
  useEffect(() => {
    if (!laid) setFocus(0);
  }, [laid]);

  const read = (page) => {
    if (nb.turn) return;
    setFocus(page);
  };
  const turn = (action) => {
    if (nb.turn) return;
    setFocus(0); // a leaf is turned with the whole spread in view
    nb.act(action);
  };
  useBack("View spread", () => setFocus(0), laid && focus !== 0);

  // a sideways swipe turns the leaf; up and down stay the page's own scroll
  const swipe = useRef(null);
  const frameProps = {
    ref: frame,
    onPointerDown: (e) => (swipe.current = { x: e.clientX, y: e.clientY }),
    onPointerUp: (e) => {
      const s = swipe.current;
      swipe.current = null;
      if (!s || !laid) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      if (dx > 0) turn("prev");
      else if (nb.spread < SPREADS - 1) turn("next");
    },
    onKeyDown: (e) => {
      if (e.key === "Escape" && focus) setFocus(0);
    },
  };

  const bar = laid && (
    <div className="pocket-book-bar" role="group" aria-label="Notebook">
      <button type="button" onClick={() => turn("prev")} hidden={nb.spread === 0 && !nb.turn} aria-disabled={!!nb.turn || undefined}>
        Previous page
      </button>
      <span className="pocket-book-count" aria-hidden="true">
        {nb.spread + 1} / {SPREADS}
      </span>
      <button type="button" onClick={() => turn(nb.spread === SPREADS - 1 ? "rewind" : "next")} aria-disabled={!!nb.turn || undefined}>
        {nb.last ? "Back to beginning" : "Next page"}
      </button>
      <button type="button" className="pocket-book-read" onClick={() => read((focus + 1) % 3)} aria-disabled={!!nb.turn || undefined}>
        {FOCUS_LABEL[focus]}
      </button>
    </div>
  );

  return (
    <section
      id="origins"
      ref={scene}
      className={`pocket-scene pocket-origins${laid ? " has-book" : ""}${focus ? " is-reading" : ""}`}
      style={fit?.cam[focus] ? { "--read": matrix(fit.cam[focus]) } : undefined}
      aria-labelledby="origins-title"
    >
      <PocketShot
          id="origins"
          alt="An open notebook on a wooden desk under a brass lamp, beside a window streaked with rain"
          tagline={pocket.taglines.origins}
          lead={film.origins.lead}
          bridge="reel"
          below={bar}
          frameProps={frameProps}
        >
          <Fx kind="rain" className="pocket-rain" box={at(...PANE_L)} opts={{ n: 34 }} />
          <Fx kind="rain" className="pocket-rain" box={at(...PANE_R)} style={{ clipPath: `polygon(${clipOf(PANE_R_GLASS, ART.origins, PANE_R)})` }} opts={{ n: 30 }} />
          <span className="pocket-glow pocket-glow-lamp" style={at(520, 20, 740, 740)} aria-hidden="true" />
          <span className="pocket-glow pocket-glow-pool" style={at(240, 620, 860, 600)} aria-hidden="true" />
          {laid && (
            <div className="pocket-book" style={{ width: BOOK.W, height: BOOK.H, transform: `scale(${fit?.k ?? 0})` }}>
              <NotebookPages nb={nb} />
              {focus === 0 &&
                !nb.turn &&
                TAP.map((box, i) => (
                  <button key={i} type="button" className="pocket-book-tap" style={box} onClick={() => read(i + 1)}>
                    <span className="sr-only">Read the {i ? "right" : "left"} page</span>
                  </button>
                ))}
            </div>
          )}
      </PocketShot>

      {!laid && (
        <div className="pocket-paper pocket-inner pocket-notebook">
          <NotebookPages nb={nb} />
        </div>
      )}
    </section>
  );
}
