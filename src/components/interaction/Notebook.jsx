import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { notebook } from "../../content.js";
import { isReduced, motionStore } from "../../motion/preferences.js";
import { sfx } from "../../audio/audioEngine.js";
import { addLoop } from "../../motion/frame.js";
import { layoutPage, layoutControl, fontOf, INK } from "../../lib/notebookLayout.js";
import { BOOKS, SPREADS, frameAt, cssFrame, pagesOf, leafFaces, turnsFor, leafMesh, leafTip } from "../../motion/notebook.js";
import { useStore } from "../../lib/store.js";

// The notebook is the painted book itself: six handwritten pages read as three spreads, in both
// cuts of the film (the wide painting and the Pocket Cut's each have their own traced pages).
//   · At rest every word is real DOM text, placed with the paper's own local frame so the lines
//     follow the page; the links on the last page are ordinary anchors lying on it.
//   · Turning: the whole right-hand page is a leaf hinged on the spine. It is drawn on a canvas as
//     a strip mesh carrying the page's own paper and writing (the same typesetting as the DOM),
//     lifts from its free edge, stands edge-on over the binding and lands on the left. The left
//     page stays where it is, the next right-hand page already lies beneath, and both new pages
//     are committed together when the leaf lands. Backwards is the same leaf, run the other way.
//   · Without the laid-out book (no script, a reading layout) the six pages are ordinary blocks.
const TEX = 2; // texture pixels per page unit
const NY = 5; // rows of the leaf's mesh
const external = (href) => /^https?:/.test(href);
const linkProps = (href) => (external(href) ? { target: "_blank", rel: "noopener noreferrer" } : {});

// a word lies on the paper where its middle is: the frame is taken at the box's centre and the
// box is hung from it, so neighbours meet even where the page curves quickly
function boxFrame(surface, b) {
  const m = frameAt(surface, b.x + b.w / 2, b.y);
  return cssFrame([m[0], m[1], m[2], m[3], m[4] - m[0] * (b.w / 2), m[5] - m[1] * (b.w / 2)]);
}
const inkStyle = (surface, b) => ({ transform: boxFrame(surface, b), font: `${b.weight} ${b.size}px/${b.lead}px ${b.family}` });

// Draw `img` so that its points t0,t1,t2 land on p0,p1,p2: one affine piece of a warped surface.
// The clip is grown a little so adjoining pieces leave no hairline.
function texturedTriangle(ctx, img, [p0, p1, p2], [t0, t1, t2]) {
  const den = (t1[0] - t0[0]) * (t2[1] - t0[1]) - (t2[0] - t0[0]) * (t1[1] - t0[1]);
  if (Math.abs(den) < 1e-9) return;
  const a = ((p1[0] - p0[0]) * (t2[1] - t0[1]) - (p2[0] - p0[0]) * (t1[1] - t0[1])) / den;
  const b = ((p1[1] - p0[1]) * (t2[1] - t0[1]) - (p2[1] - p0[1]) * (t1[1] - t0[1])) / den;
  const c = ((p2[0] - p0[0]) * (t1[0] - t0[0]) - (p1[0] - p0[0]) * (t2[0] - t0[0])) / den;
  const d = ((p2[1] - p0[1]) * (t1[0] - t0[0]) - (p1[1] - p0[1]) * (t2[0] - t0[0])) / den;
  const cx = (p0[0] + p1[0] + p2[0]) / 3;
  const cy = (p0[1] + p1[1] + p2[1]) / 3;
  const grow = ([x, y]) => {
    const l = Math.hypot(x - cx, y - cy) || 1;
    return [x + ((x - cx) / l) * 0.65, y + ((y - cy) / l) * 0.65];
  };
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(...grow(p0));
  ctx.lineTo(...grow(p1));
  ctx.lineTo(...grow(p2));
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, p0[0] - a * t0[0] - c * t0[1], p0[1] - b * t0[0] - d * t0[1]);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}
const blank = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.round(w), height: Math.round(h) });

/**
 * The book's state and its turning leaf.
 *   mode     "desktop" | "mobile": which painting it lies on
 *   plate    () => the painting's <img> (its paper is sampled for the leaf)
 *   scale    () => canvas pixels per art pixel worth drawing (the camera's zoom × the screen's)
 *   lay      false keeps the reading layout (plain blocks, no leaf)
 */
export function useNotebook({ mode, plate, scale, lay = true, linkLead }) {
  const book = BOOKS[mode];
  const [spread, setSpread] = useState(0);
  const [turn, setTurn] = useState(null); // the leaf in the air: { low, to, … }
  const [pages, setPages] = useState(null); // the typeset pages (only once the book is laid)
  const canvas = useRef(null);
  const live = useRef({ spread: 0, turn: null, queue: [], stop: null, tex: {}, paper: null });

  // typeset every page for the curved paper, in the face that will draw it
  useEffect(() => {
    if (!lay) return setPages(null);
    let on = true;
    const ctx = blank(1, 1).getContext("2d");
    if (!ctx) return undefined;
    const measure = (text, font) => {
      ctx.font = font;
      return ctx.measureText(text).width;
    };
    const set = () => {
      if (!on) return;
      live.current.tex = {};
      setPages({
        list: notebook.map((pg, i) => layoutPage(pg, i, book, measure, { linkLead })),
        prev: layoutControl("Previous page", 0, book, measure),
        next: layoutControl("Next page", 1, book, measure),
        rewind: layoutControl("Back to beginning", 1, book, measure),
      });
    };
    const fonts = document.fonts;
    if (!fonts?.load) set();
    else Promise.all([fonts.load("400 24px Caveat"), fonts.load("700 34px Caveat")]).then(set, set);
    return () => {
      on = false;
    };
  }, [lay, book, linkLead]);

  // ── the leaf's faces: the painted page's own paper, with a page's writing on it ──
  // The paper is unwrapped from the painting a column at a time, so it can be made ahead of the
  // first turn in the browser's idle moments (below) rather than inside the tap that asks for it.
  const PAPER_NX = 24;
  const PAPER_NY = 14;
  /** Work on the paper while `more()` allows. Returns the canvas to draw from (flat-coloured until done). */
  const paperOf = (more = () => true) => {
    const L = live.current;
    if (L.paper) return L.paper;
    const { pw, ph } = book;
    const img = plate?.();
    const usable = img?.complete && img.naturalWidth;
    let job = L.paperJob;
    if (!job || (usable && job.img !== img)) {
      const c = blank(pw * TEX, ph * TEX);
      const x = c.getContext("2d");
      x.fillStyle = "#dcc391";
      x.fillRect(0, 0, c.width, c.height);
      job = { c, x, i: 0, img: usable ? img : null };
      if (usable) L.paperJob = job;
    }
    if (!job.img) return job.c; // no painting (yet): the flat paper colour, and nothing is kept
    const { c, x } = job;
    // unwrap the painted right-hand page into the flat texture, cell by cell
    const from = job.img;
    const k = from.naturalWidth / book.W;
    const src = (u, v) => book.right(u * pw, v * ph).map((n) => n * k);
    const dst = (u, v) => [u * c.width, v * c.height];
    try {
      for (; job.i < PAPER_NX && more(); job.i++) {
        const i = job.i;
        for (let j = 0; j < PAPER_NY; j++) {
          const q = [[i / PAPER_NX, j / PAPER_NY], [(i + 1) / PAPER_NX, j / PAPER_NY], [(i + 1) / PAPER_NX, (j + 1) / PAPER_NY], [i / PAPER_NX, (j + 1) / PAPER_NY]];
          texturedTriangle(x, from, [dst(...q[0]), dst(...q[1]), dst(...q[2])], [src(...q[0]), src(...q[1]), src(...q[2])]);
          texturedTriangle(x, from, [dst(...q[0]), dst(...q[2]), dst(...q[3])], [src(...q[0]), src(...q[2]), src(...q[3])]);
        }
      }
      if (job.i >= PAPER_NX) {
        L.paper = c; // only a paper that was really sampled is kept
        L.paperJob = null;
      }
    } catch {
      L.paperJob = null; // a painting that failed to decode: the flat paper colour stays
    }
    return c;
  };
  const faceOf = (index) => {
    const L = live.current;
    if (L.tex[index]) return L.tex[index];
    const paper = paperOf();
    const c = blank(paper.width, paper.height);
    const f = c.getContext("2d");
    f.drawImage(paper, 0, 0);
    f.fillStyle = INK;
    f.textBaseline = "alphabetic";
    const pg = pages.list[index];
    const write = (w) => {
      f.font = fontOf(w, TEX);
      const m = f.measureText(w.text);
      const asc = m.fontBoundingBoxAscent ?? w.size * TEX * 0.8;
      const desc = m.fontBoundingBoxDescent ?? w.size * TEX * 0.2;
      f.fillText(w.text, w.x * TEX, w.y * TEX + (w.lead * TEX - (asc + desc)) / 2 + asc);
    };
    pg.words.forEach(write);
    write(pg.number);
    for (const l of pg.links) {
      write(l);
      f.fillRect(l.x * TEX, (l.y + l.lead / 2 + l.size * 0.42) * TEX, l.w * TEX, 1.6);
    }
    if (L.paper) L.tex[index] = c;
    return c;
  };

  // ahead of the first turn: the paper, then each page's face, a little in every idle moment
  useEffect(() => {
    if (!pages || typeof window.requestIdleCallback !== "function") return undefined;
    const L = live.current;
    let id = 0;
    let img = null;
    const again = () => (id = window.requestIdleCallback(step, { timeout: 2000 }));
    const step = (deadline) => {
      id = 0;
      if (!L.paper) {
        img = plate?.();
        if (!img?.complete) return img?.addEventListener("load", again, { once: true }); // it is on its way
        if (!img.naturalWidth) return undefined;
        let free = 1; // always one column, so the work ends even if no moment is ever long
        paperOf(() => free-- > 0 || deadline.timeRemaining() > 4);
        return again();
      }
      const next = notebook.findIndex((_, i) => !L.tex[i]);
      if (next < 0) return undefined;
      faceOf(next);
      return L.tex[next] ? again() : undefined;
    };
    again();
    return () => {
      if (id) window.cancelIdleCallback(id);
      img?.removeEventListener("load", again);
    };
  }, [pages]);

  const draw = (t, p) => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!ctx) return;
    const { box, pw, ph } = book;
    const k = c.width / box.w;
    const faces = leafFaces(t.low);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
    // the leaf's shadow on the page it is over: from the spine to under its free edge
    const tip = leafTip(p);
    const reach = Math.abs(tip.c) * pw;
    if (tip.z > 0.02 && reach > 2) {
      const under = tip.c >= 0 ? (x, y) => book.right(x, y) : (x, y) => book.left(pw - x, y);
      const far = Math.min(pw, reach + 26);
      const a = under(0, 0);
      const b = under(far, 0);
      const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
      const dark = 0.3 * Math.min(1, tip.z * 1.6);
      g.addColorStop(0, `rgba(45, 27, 12, ${dark.toFixed(3)})`);
      g.addColorStop(Math.min(0.97, reach / far), `rgba(45, 27, 12, ${(dark * 0.7).toFixed(3)})`);
      g.addColorStop(1, "rgba(45, 27, 12, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(...a);
      for (let i = 1; i <= 8; i++) ctx.lineTo(...under((far * i) / 8, 0));
      for (let i = 8; i >= 0; i--) ctx.lineTo(...under((far * i) / 8, ph));
      ctx.closePath();
      ctx.fill();
    }
    const mesh = leafMesh(p, book);
    const air = Math.sin(Math.PI * p);
    for (const s of mesh) {
      const face = faceOf(s.back ? faces.back : faces.front);
      // the back of the leaf is the next left-hand page: it is read once the leaf has come over,
      // so its texture runs the other way along the leaf
      const tx = (u) => (s.back ? 1 - (s.d0 + (s.d1 - s.d0) * u) : s.d0 + (s.d1 - s.d0) * u) * pw * TEX;
      for (let j = 0; j < NY; j++) {
        const y0 = (j / NY) * ph;
        const y1 = ((j + 1) / NY) * ph;
        const P = [s.at(0, y0), s.at(1, y0), s.at(1, y1), s.at(0, y1)];
        const T = [[tx(0), y0 * TEX], [tx(1), y0 * TEX], [tx(1), y1 * TEX], [tx(0), y1 * TEX]];
        texturedTriangle(ctx, face, [P[0], P[1], P[2]], [T[0], T[1], T[2]]);
        texturedTriangle(ctx, face, [P[0], P[2], P[3]], [T[0], T[2], T[3]]);
      }
      // the lamp is above: the paper darkens as it stands up, most when edge-on
      const shade = air * (0.055 + 0.13 * (1 - Math.abs(Math.cos(s.angle)))) + (s.back ? 0.04 * air : 0);
      ctx.fillStyle = `rgba(50, 31, 18, ${shade.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(...s.at(0, 0));
      ctx.lineTo(...s.at(1, 0));
      ctx.lineTo(...s.at(1, ph));
      ctx.lineTo(...s.at(0, ph));
      ctx.closePath();
      ctx.fill();
    }
    // the paper's free edge
    const edge = mesh.find((s) => s.d1 === 1);
    if (edge && air > 0.02) {
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = `rgba(92, 62, 28, ${(0.75 * Math.min(1, air * 3)).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(...edge.at(1, 0));
      for (let j = 1; j <= NY; j++) ctx.lineTo(...edge.at(1, (j / NY) * ph));
      ctx.stroke();
    }
  };

  // ── turning ──
  const clear = () => {
    const c = canvas.current;
    if (!c) return;
    c.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    c.style.visibility = "hidden";
  };
  const commit = useCallback((to) => {
    const L = live.current;
    L.stop?.();
    L.stop = null;
    L.queue = [];
    L.turn = null;
    L.spread = to;
    clear();
    setSpread(to);
    setTurn(null);
  }, []);
  /** Whatever is in the air lands at once on the page it was going to. */
  const settle = useCallback(() => {
    const L = live.current;
    if (L.turn) commit(L.queue.at(-1)?.to ?? L.turn.to);
  }, [commit]);

  const begin = () => {
    const L = live.current;
    const t = L.queue.shift();
    const c = canvas.current;
    if (!t || !c) return;
    L.turn = t;
    sfx("page"); // once per leaf, as the paper moves
    const k = Math.min(2.4, Math.max(0.5, scale?.() ?? 1));
    const w = Math.round(book.box.w * k);
    if (c.width !== w) {
      c.width = w;
      c.height = Math.round(book.box.h * k);
    }
    draw(t, t.reverse ? 1 : 0);
    c.style.visibility = "visible";
    // the pages beneath change in the same frame the leaf first covers them
    flushSync(() => {
      setSpread(t.from);
      setTurn(t);
    });
    let t0 = null;
    L.stop = addLoop((now) => {
      if (t0 === null) t0 = now;
      // automation can hold the leaf at an exact point of the turn to photograph it
      const held = navigator.webdriver && typeof window.__bookHold === "number" ? window.__bookHold : null;
      if (held !== null) t0 = now - held * t.ms;
      const u = held ?? Math.min(1, (now - t0) / t.ms);
      draw(t, t.reverse ? 1 - u : u);
      if (u < 1) return;
      L.stop?.();
      L.stop = null;
      L.spread = t.to;
      if (L.queue.length) return begin(); // the next leaf starts on the frame this one lands
      flushSync(() => commit(t.to));
    });
  };

  /** "next" | "prev" | "rewind". Ignored while a leaf is in the air. */
  const act = (action) => {
    const L = live.current;
    if (L.turn) return;
    const queue = turnsFor(L.spread, action);
    if (!queue.length) return;
    if (!pages || isReduced() || !canvas.current?.getContext("2d")) return commit(queue.at(-1).to);
    L.queue = queue;
    begin();
  };

  useEffect(() => {
    const onHide = () => document.hidden && settle();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("blur", settle);
    window.addEventListener("resize", settle);
    const off = motionStore.subscribe(settle);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("blur", settle);
      window.removeEventListener("resize", settle);
      off();
      const L = live.current;
      L.stop?.();
      L.stop = L.turn = null;
      L.queue = [];
    };
  }, [settle]);
  useEffect(() => {
    if (!pages) settle();
  }, [pages, settle]);

  return { book, mode, spread, turn, pages, canvas, act, settle, laid: !!pages, last: spread === SPREADS - 1 && !turn };
}

/** The six pages, the leaf's canvas and (optionally) the two controls written on the paper. */
export function NotebookPages({ nb, controls = false, className = "" }) {
  const { book, spread, turn, pages, laid } = nb;
  const root = useRef(null);
  // what lies on the desk right now: mid-turn, the left page that stays and the right one beneath
  const [left, right] = turn ? [leafFaces(turn.low).left, leafFaces(turn.low).right] : pagesOf(spread);
  const frames = useMemo(
    () =>
      pages?.list.map((pg, i) => {
        const surface = i % 2 ? book.right : book.left;
        return { words: pg.words.map((w) => inkStyle(surface, w)), links: pg.links.map((l) => inkStyle(surface, l)), number: inkStyle(surface, pg.number) };
      }),
    [pages, book],
  );
  const control = (b, surface) => (laid ? { ...inkStyle(surface, b), width: b.w, height: b.h } : undefined);
  const busy = !!turn;

  // a control that has just gone (no Previous on the first spread) hands the focus to the other
  const wasFocused = useRef(false);
  useEffect(() => {
    const el = root.current;
    if (!el || !wasFocused.current || el.contains(document.activeElement)) return;
    el.querySelector(".nb-turn:not([hidden])")?.focus({ preventScroll: true });
  }, [spread]);

  const { box } = book;
  return (
    <div
      ref={root}
      className={`nb ${laid ? "is-laid" : ""} ${busy ? "is-turning" : ""} ${className}`}
      style={laid ? { width: book.W, height: book.H } : undefined}
      onFocus={() => (wasFocused.current = true)}
      onBlur={(e) => {
        if (e.relatedTarget) wasFocused.current = false;
      }}
    >
      {notebook.map((pg, i) => {
        const f = frames?.[i];
        const shown = !laid || i === left || i === right;
        let n = 0;
        const inked = (text) =>
          String(text)
            .split(/\s+/)
            .filter(Boolean)
            .map((w, j) => (
              <span key={j}>
                <span className="ink" style={f?.words[n++]}>
                  {w}
                </span>{" "}
              </span>
            ));
        return (
          <section key={pg.id} className="nb-page on-paper" data-side={i % 2 ? "right" : "left"} data-page={i + 1} hidden={!shown} aria-labelledby={`nb-${pg.id}`}>
            <h3 id={`nb-${pg.id}`}>{inked(pg.title)}</h3>
            {pg.lines.map((line) => (
              <p key={line}>{inked(line)}</p>
            ))}
            {pg.links && (
              <ul className="nb-links">
                {pg.links.map((l, j) => (
                  <li key={l.href}>
                    <a className="ink nb-link" href={l.href} {...linkProps(l.href)} style={f ? { ...f.links[j], width: pages.list[i].links[j].w, height: pages.list[i].links[j].h } : undefined}>
                      {l.label}
                      {external(l.href) && <span className="sr-only"> (opens in a new tab)</span>}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {laid && (
              <span className="ink nb-number" style={f.number} aria-hidden="true">
                {i + 1}
              </span>
            )}
          </section>
        );
      })}
      {controls && laid && (
        <>
          <button type="button" className="ink nb-turn nb-prev" style={control(pages.prev, book.left)} hidden={spread === 0 && !turn} aria-disabled={busy || undefined} onClick={() => nb.act("prev")}>
            Previous page
          </button>
          <button
            type="button"
            className="ink nb-turn nb-next"
            style={control(nb.last ? pages.rewind : pages.next, book.right)}
            aria-disabled={busy || undefined}
            onClick={() => nb.act(spread === SPREADS - 1 ? "rewind" : "next")}
          >
            {nb.last ? "Back to beginning" : "Next page"}
          </button>
        </>
      )}
      <p className="sr-only" role="status">
        {laid && !turn ? `Pages ${2 * spread + 1} and ${2 * spread + 2} of ${notebook.length}` : ""}
      </p>
      <canvas ref={nb.canvas} className="nb-leaf" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} aria-hidden="true" />
    </div>
  );
}
