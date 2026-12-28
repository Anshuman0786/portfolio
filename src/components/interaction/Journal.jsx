import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { journal, talk, person } from "../../content.js";
import { isCine, isPortrait, isReduced, motionStore } from "../../motion/preferences.js";
import { sfx } from "../../audio/audioEngine.js";
import { scrollToScene, getScene } from "../../motion/timeline.js";
import { quadMatrix3d } from "../../motion/camera.js";
import { openFocus, focusStore } from "../../motion/focus.js";
import { addLoop } from "../../motion/frame.js";
import { matchTopic, questionMail } from "../../lib/talk.js";
import { layoutBlocks, fontOf } from "../../lib/pageLayout.js";
import { PAGE_W, PAGE_H, leftPage, rightPage, frameAt, cssFrame, rowQuad, leafMesh, leafShadow } from "../../motion/notebook.js";
import { useStore } from "../../lib/store.js";
import { at } from "../experience/World.jsx";

// The journal is the painted notebook itself. In the film, nothing here is a flat panel laid
// over the book: the pages are two curved surfaces traced from the painting (motion/notebook.js).
//   · Left page: the journal entry, typeset word by word. Each word is real DOM text placed with
//     the paper's own local frame, so the lines rise over the page and sink into the gutter with it.
//   · Right page: "Talk to me". Native buttons, input and links; each row sits on its own strip of
//     the page. The visitor asks, the notebook answers in Anshuman's words (content.js `talk`);
//     what it cannot answer becomes an email to him. Nothing typed here leaves the browser.
//   · Turning a page: a leaf of the left stack, drawn as a strip mesh carrying the page's own
//     paper and ink, lifts from its outer edge, stands against the spine and slips into the
//     binding. It never crosses the right-hand page.
// In the reading layout (reduced motion, no JS, a failed film) the same elements are ordinary blocks.
const DISPLAY = '"Cormorant Garamond Variable", "Cormorant Garamond", Georgia, serif';
const BODY = '"Inter Variable", Inter, system-ui, sans-serif';
const INK = "#30271e";
const COLUMN = { x: 30, y: 44, width: 338 };
const HEAD = { kind: "h", weight: 600, family: DISPLAY, size: 27, lead: 31, gap: 9 };
const LINE = { kind: "p", weight: 400, family: BODY, size: 14.5, lead: 21.5, gap: 7 };
const blocksFor = (pg) => [{ ...HEAD, text: pg.title }, ...pg.lines.map((text) => ({ ...LINE, text }))];
const words = (text) => String(text).split(/\s+/).filter(Boolean);
// a word lies on the paper where its middle is: the frame is taken at the word's centre and the
// word's box is hung from it, so neighbouring words meet even where the page curves quickly
function wordFrame(surface, w) {
  const m = frameAt(surface, w.x + w.w / 2, w.y);
  return [m[0], m[1], m[2], m[3], m[4] - m[0] * (w.w / 2), m[5] - m[1] * (w.w / 2)];
}

// Draw `img` so that its points t0,t1,t2 (texture px) land on p0,p1,p2: one affine piece of a
// warped surface. The clip is grown by half a pixel so adjoining pieces leave no hairline.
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
    return [x + ((x - cx) / l) * 0.6, y + ((y - cy) / l) * 0.6];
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

// where the leaf is drawn (art px): the left page and the air above it
const LEAF_BOX = { x: 330, y: 240, w: 540, h: 580 };
const TURN_MS = 580;
const TEX = 2; // texture pixels per page unit

// rows of the right-hand page, in page units
const ROWS = {
  title: [32, 14, 336, 34],
  log: [32, 50, 336, 98],
  chips: [32, 152, 336, 88],
  form: [32, 246, 336, 38],
};
const rowStyle = ([x, y, w, h]) => ({ width: w, height: h, transform: quadMatrix3d(w, h, rowQuad(rightPage, x, y, w, h)) });
const TALK_RECT = { x: 800, y: 486, width: 560, height: 344 };
let msgId = 0;

export default function Journal() {
  const [page, setPage] = useState(0);
  const [thread, setThread] = useState([]); // [{ id, q, topic | null }]
  const [value, setValue] = useState("");
  const [ink, setInk] = useState(null); // per page: [{ x, y, w, … }] in page units (film only)
  const cine = useStore(motionStore, (m) => m.cine);
  const focus = useStore(focusStore);
  const talking = focus.id === "notebook" && focus.state !== "story";
  const root = useRef(null);
  const rightRef = useRef(null);
  const log = useRef(null);
  const firstTab = useRef(null);
  const canvas = useRef(null);
  const turn = useRef(null); // { stop, finish } while a leaf is turning
  const pageRef = useRef(0); // the page the book is on, kept in step synchronously (rapid clicks)

  // typeset every entry for the curved page (once the fonts that will draw it are in)
  useEffect(() => {
    if (!cine) return setInk(null);
    let live = true;
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return undefined;
    const measure = (text, font) => {
      ctx.font = font;
      return ctx.measureText(text).width;
    };
    const set = () => live && setInk(journal.map((pg) => layoutBlocks(blocksFor(pg), { ...COLUMN, measure }).words));
    set();
    document.fonts?.ready.then(set);
    return () => {
      live = false;
    };
  }, [cine]);

  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thread]);

  // ── the turning leaf ──
  const endTurn = useCallback(() => {
    const t = turn.current;
    if (!t) return;
    turn.current = null;
    t.stop();
    const c = canvas.current;
    if (c) {
      c.getContext("2d")?.clearRect(0, 0, c.width, c.height);
      c.style.visibility = "hidden";
    }
    root.current?.classList.remove("is-turning");
    pageRef.current = t.to;
    setPage(t.to); // whatever happened, the book ends on a valid page
  }, []);
  useEffect(() => {
    const onHide = () => document.hidden && endTurn();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      endTurn();
    };
  }, [endTurn]);
  useEffect(() => {
    if (!cine) endTurn();
  }, [cine, endTurn]);

  // the leaf's two faces: the page's own paper sampled from the painting, with (front) or
  // without (back) the entry's ink, laid out flat in page units
  const leafFaces = (index) => {
    const make = () => {
      const c = document.createElement("canvas");
      c.width = PAGE_W * TEX;
      c.height = PAGE_H * TEX;
      return c;
    };
    const back = make();
    const b = back.getContext("2d");
    b.fillStyle = "#e3d0a2";
    b.fillRect(0, 0, back.width, back.height);
    const img = root.current?.closest(".world")?.querySelector(".plate-img");
    if (img?.complete && img.naturalWidth) {
      // unwrap the painted page into the flat texture, cell by cell
      const k = img.naturalWidth / 1672;
      const nx = 20;
      const ny = 10;
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++) {
          const x0 = (i / nx) * PAGE_W;
          const x1 = ((i + 1) / nx) * PAGE_W;
          const y0 = (j / ny) * PAGE_H;
          const y1 = ((j + 1) / ny) * PAGE_H;
          const p = leftPage(x0, y0);
          const q = leftPage(x1, y1);
          const r = leftPage(x0, y1);
          const sx = Math.min(p[0], r[0]);
          const sw = Math.max(1, q[0] - sx);
          const sy = Math.min(p[1], leftPage(x1, y0)[1]);
          const sh = Math.max(1, Math.max(q[1], r[1]) - sy);
          try {
            b.drawImage(img, sx * k, sy * k, sw * k, sh * k, x0 * TEX, y0 * TEX, (x1 - x0) * TEX + 1, (y1 - y0) * TEX + 1);
          } catch {
            /* a painting that failed to decode: the flat paper colour stays */
          }
        }
    }
    const front = make();
    const f = front.getContext("2d");
    f.drawImage(back, 0, 0);
    f.fillStyle = INK;
    f.textBaseline = "alphabetic";
    for (const w of ink?.[index] ?? []) {
      f.font = fontOf(w, TEX);
      const m = f.measureText(w.text);
      const asc = m.fontBoundingBoxAscent ?? w.size * TEX * 0.8;
      const desc = m.fontBoundingBoxDescent ?? w.size * TEX * 0.2;
      f.fillText(w.text, w.x * TEX, w.y * TEX + (w.lead * TEX - (asc + desc)) / 2 + asc);
    }
    // the back of a leaf is the other side of the paper: a little darker, no writing
    b.fillStyle = "rgba(96, 66, 30, 0.16)";
    b.fillRect(0, 0, back.width, back.height);
    return { front, back };
  };

  const drawLeaf = (ctx, scale, faces, p) => {
    const c = ctx.canvas;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.setTransform(scale, 0, 0, scale, -LEAF_BOX.x * scale, -LEAF_BOX.y * scale);
    // shadow on the page beneath, falling away from the leaf's foot
    const sh = leafShadow(p);
    if (sh.strength > 0.01) {
      const x1 = PAGE_W - Math.min(PAGE_W, sh.reach);
      const x0 = Math.max(0, x1 - 150);
      const a = leftPage(x0, 0);
      const b = leftPage(x1, 0);
      const d = leftPage(x1, PAGE_H);
      const e = leftPage(x0, PAGE_H);
      const g = ctx.createLinearGradient(a[0], 0, b[0], 0);
      g.addColorStop(0, "rgba(40, 24, 8, 0)");
      g.addColorStop(1, `rgba(40, 24, 8, ${(0.42 * sh.strength).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.lineTo(...d);
      ctx.lineTo(...e);
      ctx.fill();
    }
    const mesh = leafMesh(p);
    // far strips first, so the part nearest the viewer (the free edge, as it comes over) is on top
    for (let i = 0; i < mesh.length; i++) {
      const s = mesh[i];
      const [A, B, C, D] = s.quad; // spine-top, outer-top, outer-bottom, spine-bottom
      const face = s.a > Math.PI / 2 ? faces.back : faces.front; // curled past upright: the underside
      // two textured triangles per strip: along every shared edge both neighbours map the texture
      // identically, so the paper and the ink run across the strips without a seam or a gap
      const tA = [s.x1 * TEX, 0];
      const tB = [s.x0 * TEX, 0];
      const tC = [s.x0 * TEX, PAGE_H * TEX];
      const tD = [s.x1 * TEX, PAGE_H * TEX];
      texturedTriangle(ctx, face, [A, B, C], [tA, tB, tC]);
      texturedTriangle(ctx, face, [A, C, D], [tA, tC, tD]);
    }
    // light from the lamp (upper right): the paper darkens as it turns away from it. One smooth
    // wash over the whole leaf, from the spine to the free edge, so the strips never show.
    const first = mesh[0].quad;
    const last = mesh[mesh.length - 1].quad;
    const from = [(first[0][0] + first[3][0]) / 2, (first[0][1] + first[3][1]) / 2];
    const to = [(last[1][0] + last[2][0]) / 2, (last[1][1] + last[2][1]) / 2];
    const ax = to[0] - from[0];
    const ay = to[1] - from[1];
    const len2 = ax * ax + ay * ay;
    if (len2 > 4) {
      const wash = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
      let prev = 0;
      mesh.forEach((s, i) => {
        const cx = (s.quad[0][0] + s.quad[1][0] + s.quad[2][0] + s.quad[3][0]) / 4;
        const cy = (s.quad[0][1] + s.quad[1][1] + s.quad[2][1] + s.quad[3][1]) / 4;
        const stop = Math.min(1, Math.max(prev, ((cx - from[0]) * ax + (cy - from[1]) * ay) / len2, i / mesh.length / 50));
        prev = stop;
        const under = s.a > Math.PI / 2;
        const shade = under ? 0.22 + 0.25 * Math.sin(s.a - Math.PI / 2) : 0.5 * Math.pow(Math.sin(Math.min(s.a, Math.PI / 2)), 1.6);
        wash.addColorStop(stop, `rgba(58, 36, 14, ${shade.toFixed(3)})`);
      });
      ctx.fillStyle = wash;
      ctx.beginPath();
      ctx.moveTo(...first[0]);
      for (const s of mesh) ctx.lineTo(...s.quad[1]);
      for (let i = mesh.length - 1; i >= 0; i--) ctx.lineTo(...mesh[i].quad[2]);
      ctx.lineTo(...first[3]);
      ctx.closePath();
      ctx.fill();
    }
    // the paper's edge: a warm line along the free side and the near (bottom) side
    const tip = mesh[mesh.length - 1].quad;
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = "rgba(92, 62, 28, 0.9)";
    ctx.beginPath();
    ctx.moveTo(...tip[1]);
    ctx.lineTo(...tip[2]);
    for (let i = mesh.length - 1; i >= 0; i--) ctx.lineTo(...mesh[i].quad[3]);
    ctx.stroke();
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = "rgba(255, 244, 214, 0.55)";
    ctx.beginPath();
    ctx.moveTo(tip[1][0] + 1, tip[1][1]);
    ctx.lineTo(tip[2][0] + 1, tip[2][1]);
    ctx.stroke();
  };

  const goTo = (next) => {
    // a second request mid-turn: finish the current turn on its page at once, then start from there
    if (turn.current) endTurn();
    const from = pageRef.current;
    if (next === from) return;
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (isReduced() || !isCine() || !ctx || !ink) {
      pageRef.current = next;
      return setPage(next);
    }
    sfx("page"); // once, as the paper moves
    const forward = next > from;
    // forward: the old page is the leaf and the new one lies beneath it from the first frame.
    // backward: the earlier page comes out of the binding as the leaf and lies down on this one.
    const faces = leafFaces(forward ? from : next);
    const k = getScene("origins")?.cam?.k ?? 1;
    const scale = Math.min(3, Math.max(1, k * Math.min(devicePixelRatio || 1, 2)));
    c.width = Math.round(LEAF_BOX.w * scale);
    c.height = Math.round(LEAF_BOX.h * scale);
    drawLeaf(ctx, scale, faces, forward ? 0 : 1);
    c.style.visibility = "visible";
    root.current?.classList.add("is-turning");
    if (forward) {
      pageRef.current = next;
      setPage(next);
    }
    let t0 = null; // the frame clock's own time, from the first frame the leaf is drawn
    const stop = addLoop((now) => {
      if (t0 === null) t0 = now;
      // automation can hold the leaf at an exact point of the turn to photograph it
      const held = navigator.webdriver && typeof window.__journalHold === "number" ? window.__journalHold : null;
      if (held !== null) t0 = now - held * TURN_MS;
      const u = held ?? Math.min(1, (now - t0) / TURN_MS);
      drawLeaf(ctx, scale, faces, forward ? u : 1 - u);
      if (u >= 1) endTurn();
    });
    turn.current = { stop, to: next };
  };
  const step = (dir) => goTo((pageRef.current + dir + journal.length) % journal.length);

  // talking brings the page up to the lens (a camera move layered on the scroll position)
  const lean = (opener) => {
    if (!isCine() || isPortrait() || talking) return;
    openFocus({
      id: "notebook",
      scene: "origins",
      stage: root.current?.closest(".stage"),
      surface: rightRef.current,
      rect: TALK_RECT,
      maxZoom: 2.5,
      top: 30,
      opener,
      backLabel: "Back to the desk",
    });
  };

  const ask = (q, topic) => {
    const text = q.trim().slice(0, 200);
    if (!text) return;
    setThread((t) => [...t, { id: ++msgId, q: text, topic: topic ?? matchTopic(talk.topics, text) }].slice(-12));
  };

  // each word of the current layout, in reading order, with the paper's frame under it
  const frames = useMemo(() => ink?.map((ws) => ws.map((w) => ({ transform: cssFrame(wordFrame(leftPage, w)) }))), [ink]);
  const inked = (text, pageIndex, counter) =>
    words(text).map((w, i) => {
      const n = counter.n++;
      return (
        <span key={i}>
          <span className="ink" style={frames?.[pageIndex]?.[n]}>
            {w}
          </span>{" "}
        </span>
      );
    });

  const laid = cine && !!ink;
  const tab = (i) => (laid ? { transform: cssFrame(frameAt(leftPage, 34 + i * 112, -23)) } : undefined);
  const foot = laid ? { transform: cssFrame(frameAt(leftPage, 30, 268)) } : undefined;

  return (
    <div className={`journal${laid ? " is-laid" : ""}`} ref={root}>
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

      {/* bookmarks: paper tabs standing out of the top of the left-hand page */}
      <nav className="journal-tabs js-only" aria-label="Journal pages">
        {journal.map((pg, i) => (
          <button
            key={pg.id}
            ref={i === 0 ? firstTab : undefined}
            type="button"
            className="jtab"
            style={tab(i)}
            aria-current={i === page ? "page" : undefined}
            onClick={() => goTo(i)}
          >
            {pg.title}
          </button>
        ))}
      </nav>

      <div className="journal-page journal-left on-paper">
        <p className="meta page-meta">The journal</p>
        {journal.map((pg, i) => {
          const counter = { n: 0 };
          return (
            <section key={pg.id} className={`journal-entry${i === page ? " is-current" : ""}`} aria-labelledby={`journal-${pg.id}`}>
              <h3 id={`journal-${pg.id}`}>{inked(pg.title, i, counter)}</h3>
              {pg.lines.map((line) => (
                <p key={line}>{inked(line, i, counter)}</p>
              ))}
            </section>
          );
        })}
        <p className="page-turns js-only" style={foot}>
          <button type="button" className="page-turn" onClick={() => step(-1)}>
            <span aria-hidden="true">‹</span> Previous page
          </button>
          <span className="page-count" aria-live="polite">
            Page {page + 1} of {journal.length}
          </span>
          <button type="button" className="page-turn" onClick={() => step(1)}>
            Next page <span aria-hidden="true">›</span>
          </button>
        </p>
      </div>

      <section ref={rightRef} className={`journal-page journal-right on-paper js-only talk${talking ? " is-talking" : ""}`} aria-labelledby="talk-title">
        <div className="talk-row talk-row-title" style={laid ? rowStyle(ROWS.title) : undefined}>
          <h3 id="talk-title" className="talk-title">
            {talk.heading}
          </h3>
          <p className="talk-note">Written answers, not a live chat.</p>
        </div>
        <div className="talk-row" style={laid ? rowStyle(ROWS.log) : undefined}>
          <div ref={log} className="talk-log" role="log" aria-live="polite" aria-label="Conversation" tabIndex={thread.length ? 0 : -1}>
            {thread.length === 0 && <p className="talk-prompt">{talk.prompt}</p>}
            {thread.map((m) => (
              <div key={m.id} className="talk-turn">
                <p className="talk-q">{m.q}</p>
                {m.topic ? (
                  <div className="talk-a">
                    {m.topic.a.map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                    {m.topic.link && (
                      <a href={m.topic.link.href} {...(/^https?:/.test(m.topic.link.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                        {m.topic.link.label}
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="talk-a">
                    <p>{talk.fallback}</p>
                    <a href={questionMail(person.email, m.q)}>Send this question by email</a>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
        <ul className="talk-row talk-chips" aria-label="Questions to ask" style={laid ? rowStyle(ROWS.chips) : undefined}>
          {talk.topics.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                className="talk-chip"
                onClick={(e) => {
                  lean(e.currentTarget);
                  ask(t.q, t);
                }}
              >
                {t.q}
              </button>
            </li>
          ))}
        </ul>
        <form
          className="talk-row talk-form"
          style={laid ? rowStyle(ROWS.form) : undefined}
          onSubmit={(e) => {
            e.preventDefault();
            ask(value);
            setValue("");
          }}
        >
          <label htmlFor="talk-input" className="sr-only">
            Ask in your own words
          </label>
          <input
            id="talk-input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onFocus={(e) => lean(e.currentTarget)}
            maxLength={200}
            autoComplete="off"
            placeholder="Or ask in your own words…"
          />
          <button type="submit" className="talk-send" disabled={!value.trim()}>
            Ask
          </button>
        </form>
      </section>

      <canvas ref={canvas} className="at journal-leaf js-only" style={at(LEAF_BOX.x, LEAF_BOX.y, LEAF_BOX.w, LEAF_BOX.h)} aria-hidden="true" />
    </div>
  );
}
