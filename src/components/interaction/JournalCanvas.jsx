import { useCallback, useEffect, useRef, useState } from "react";
import { storage, KEYS } from "../../lib/store.js";
import { sfx } from "../../audio/audioEngine.js";

// Sketch page. Strokes are stored per journal page as normalised (0..1) points, so they
// survive resizes and DPR changes. Eraser strokes use destination-out on this canvas only:
// the printed biography is DOM text on the other page and can never be erased.
// Everything stays in localStorage; nothing is uploaded or measured.
const INK = "#39291c";
const PENCIL_W = 2.4;
const ERASER_W = 40; // radius 20 CSS px
const MAX_UNDO = 50;
const MAX_STROKES = 600;

function load() {
  try {
    const raw = JSON.parse(storage.get(KEYS.journal, "null"));
    if (raw && raw.v === 1 && raw.pages && typeof raw.pages === "object") {
      const notes = raw.notes && typeof raw.notes === "object" ? raw.notes : {};
      return { pages: raw.pages, notes };
    }
  } catch {
    /* ignore */
  }
  return { pages: {}, notes: {} };
}

export default function JournalCanvas({ page, pageTitle }) {
  const canvas = useRef(null);
  const ctx = useRef(null);
  const size = useRef({ w: 1, h: 1 });
  const pages = useRef(null); // { [page]: { strokes, redo, undoable, note } }
  const active = useRef(null);
  const [tool, setTool] = useState("pencil");
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState("");
  const [, force] = useState(0);

  if (pages.current === null) pages.current = {};
  const book = useCallback(() => {
    const p = pages.current;
    if (!p[page]) p[page] = { strokes: [], redo: [], undoable: 0, note: "" };
    return p[page];
  }, [page]);

  // hydrate saved sketches after mount (never during SSR)
  useEffect(() => {
    const { pages: saved, notes } = load();
    for (const k of new Set([...Object.keys(saved), ...Object.keys(notes)])) {
      pages.current[k] = {
        strokes: Array.isArray(saved[k]) ? saved[k] : [],
        redo: [],
        undoable: 0,
        note: typeof notes[k] === "string" ? notes[k].slice(0, 280) : "",
      };
    }
    force((n) => n + 1);
  }, []);

  const save = useCallback(() => {
    const out = {};
    const notes = {};
    for (const [k, v] of Object.entries(pages.current)) {
      if (v.strokes.length) out[k] = v.strokes;
      if (v.note) notes[k] = v.note;
    }
    const json = JSON.stringify({ v: 1, pages: out, notes });
    if (json.length < 400_000) storage.set(KEYS.journal, json);
  }, []);

  const paint = useCallback((c, s, from = 0) => {
    const { w, h } = size.current;
    c.globalCompositeOperation = s.tool === "eraser" ? "destination-out" : "source-over";
    c.lineWidth = s.tool === "eraser" ? ERASER_W : PENCIL_W;
    c.strokeStyle = INK;
    c.lineCap = "round";
    c.lineJoin = "round";
    const pts = s.pts;
    if (!pts.length) return;
    c.beginPath();
    const start = Math.max(0, from - 1);
    c.moveTo(pts[start][0] * w, pts[start][1] * h);
    if (pts.length === 1) c.lineTo(pts[0][0] * w + 0.1, pts[0][1] * h + 0.1);
    for (let i = start + 1; i < pts.length; i++) c.lineTo(pts[i][0] * w, pts[i][1] * h);
    c.stroke();
    c.globalCompositeOperation = "source-over";
  }, []);

  const redraw = useCallback(() => {
    const c = ctx.current;
    if (!c) return;
    c.clearRect(0, 0, size.current.w, size.current.h);
    for (const s of book().strokes) paint(c, s);
  }, [book, paint]);

  // size the backing store to the element, DPR ≤ 2
  useEffect(() => {
    const el = canvas.current;
    ctx.current = el.getContext("2d");
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const d = Math.min(devicePixelRatio || 1, 2);
      size.current = { w: r.width, h: r.height };
      el.width = Math.round(r.width * d);
      el.height = Math.round(r.height * d);
      ctx.current.setTransform(d, 0, 0, d, 0, 0);
      redraw();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [redraw]);

  useEffect(() => {
    redraw();
    setConfirming(false);
  }, [page, redraw]);

  const note = pages.current[page]?.note ?? "";
  const setNote = (text) => {
    book().note = text;
    save();
    force((n) => n + 1);
  };

  const point = (e) => {
    const r = canvas.current.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    return [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000];
  };

  const onDown = (e) => {
    if (active.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    canvas.current.setPointerCapture(e.pointerId);
    const b = book();
    if (b.strokes.length >= MAX_STROKES) {
      setStatus("This page is full. Clear it or turn the page.");
      return;
    }
    const stroke = { tool, pts: [point(e)] };
    active.current = { id: e.pointerId, stroke };
    b.strokes.push(stroke);
    b.redo = [];
    b.undoable = Math.min(MAX_UNDO, b.undoable + 1);
    paint(ctx.current, stroke);
    sfx(tool === "eraser" ? "erase" : "pencil");
  };

  const onMove = (e) => {
    const a = active.current;
    if (!a || a.id !== e.pointerId) return;
    const events = e.getCoalescedEvents?.() ?? [];
    const before = a.stroke.pts.length;
    for (const ev of events.length ? events : [e]) a.stroke.pts.push(point(ev));
    paint(ctx.current, a.stroke, before);
  };

  const onUp = (e) => {
    const a = active.current;
    if (!a || a.id !== e.pointerId) return;
    active.current = null;
    save();
    force((n) => n + 1);
  };

  const undo = () => {
    const b = book();
    if (!b.undoable || !b.strokes.length) return;
    b.redo.push(b.strokes.pop());
    b.undoable -= 1;
    redraw();
    save();
    setStatus("Last stroke undone.");
    force((n) => n + 1);
  };

  const redo = () => {
    const b = book();
    if (!b.redo.length) return;
    b.strokes.push(b.redo.pop());
    b.undoable = Math.min(MAX_UNDO, b.undoable + 1);
    redraw();
    save();
    setStatus("Stroke restored.");
    force((n) => n + 1);
  };

  const clear = (confirmed = false) => {
    const b = book();
    if (!confirmed && (b.strokes.length || note.trim())) return setConfirming(true);
    b.strokes = [];
    b.redo = [];
    b.undoable = 0;
    b.note = "";
    setConfirming(false);
    redraw();
    save();
    setStatus("Page cleared.");
    force((n) => n + 1);
  };

  const b = book();
  const empty = !b.strokes.length && !note.trim();

  return (
    <div className="sketch">
      <div className="sketch-tools" role="toolbar" aria-label="Sketch tools">
        <button type="button" className="tool" aria-pressed={tool === "pencil"} onClick={() => setTool("pencil")}>
          Pencil
        </button>
        <button type="button" className="tool" aria-pressed={tool === "eraser"} onClick={() => setTool("eraser")}>
          Eraser
        </button>
        <button type="button" className="tool" onClick={undo} disabled={!b.undoable || !b.strokes.length}>
          Undo
        </button>
        <button type="button" className="tool" onClick={redo} disabled={!b.redo.length}>
          Redo
        </button>
        <button type="button" className="tool" onClick={() => clear()} disabled={empty}>
          Clear
        </button>
      </div>
      {confirming && (
        <div className="sketch-confirm" role="group" aria-label="Confirm clearing this page">
          <p>Clear the sketch and note on this page?</p>
          <button type="button" className="tool tool-danger" onClick={() => clear(true)} autoFocus>
            Clear page
          </button>
          <button type="button" className="tool" onClick={() => setConfirming(false)}>
            Keep it
          </button>
        </div>
      )}
      <canvas
        ref={canvas}
        className={`sketch-canvas tool-${tool}`}
        role="img"
        aria-label={`Sketch area for the page "${pageTitle}". Draw with a mouse, pen or finger, or type a note below.`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onLostPointerCapture={onUp}
      />
      <label className="sketch-note">
        <span>Type a note instead</span>
        <textarea rows="2" value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} placeholder="Leave a thought…" />
      </label>
      <p className="sr-only" role="status">
        {status}
      </p>
    </div>
  );
}
