import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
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

// Tools (pencil/eraser) are chosen by the journal (the painted pencil and eraser on the desk are
// the handles); undo/redo/clear are exposed through the ref and reported with onState, so the
// physical controls can live on the desk instead of a floating toolbar.
// `mapPoint(e, canvas)` maps a pointer to normalised canvas coordinates when the page is drawn in
// perspective on the painting (inverse camera + homography); without it the canvas is axis-aligned.
const JournalCanvas = forwardRef(function JournalCanvas({ page, pageTitle, tool = "pencil", mapPoint, onState }, ref) {
  const canvas = useRef(null);
  const ctx = useRef(null);
  const size = useRef({ w: 1, h: 1 });
  const pages = useRef(null); // { [page]: { strokes, redo, undoable, note } }
  const active = useRef(null);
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
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!w || !h) return;
      // the page is magnified by the camera in the reading beat: oversample so ink stays crisp
      const d = Math.min((devicePixelRatio || 1) * 1.5, 3);
      size.current = { w, h };
      el.width = Math.round(w * d);
      el.height = Math.round(h * d);
      ctx.current.setTransform(d, 0, 0, d, 0, 0);
      redraw();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [redraw]);

  useEffect(() => {
    redraw();
  }, [page, redraw]);

  const note = pages.current[page]?.note ?? "";
  const setNote = (text) => {
    book().note = text;
    save();
    force((n) => n + 1);
  };

  const point = (e) => {
    let p = mapPoint?.(e, canvas.current);
    if (!p) {
      const r = canvas.current.getBoundingClientRect();
      p = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    }
    const x = Math.min(1, Math.max(0, p[0]));
    const y = Math.min(1, Math.max(0, p[1]));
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

  // returns false when there is something to lose: the caller asks for confirmation first
  const clear = (confirmed = false) => {
    const b = book();
    if (!confirmed && (b.strokes.length || note.trim())) return false;
    b.strokes = [];
    b.redo = [];
    b.undoable = 0;
    b.note = "";
    redraw();
    save();
    setStatus("Page cleared.");
    force((n) => n + 1);
    return true;
  };

  const b = book();
  const empty = !b.strokes.length && !note.trim();
  const canUndo = !!(b.undoable && b.strokes.length);
  const canRedo = !!b.redo.length;
  useImperativeHandle(ref, () => ({ undo, redo, clear }));
  // report only when a value actually changes (an object per render would re-render the parent
  // forever: it stores the report in state, which re-renders this canvas)
  useEffect(() => {
    onState?.({ canUndo, canRedo, empty });
  }, [canUndo, canRedo, empty, onState]);

  return (
    <div className="sketch">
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
});

export default JournalCanvas;
