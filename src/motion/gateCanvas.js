// Draws a frame of the 01 → 02 journey (motion/gate.js) on a canvas: the approach, the door with
// its swinging leaf and the room behind it, the room. Used by both cuts; each owns its canvas.
import { media } from "../lib/media.js";
import { PLATE, GATE_FILES, APERTURE, LEAF, LEAF_MID, leafStrips } from "./gate.js";

// The three paintings, decoded ahead of the scroll that needs them. One request per page, shared.
let plates = null;
const waiting = new Set();
/** Call `fn` when the paintings have arrived (a stage showing its fallback repaints then). Returns the undo. */
export function onGateReady(fn) {
  waiting.add(fn);
  return () => waiting.delete(fn);
}
/** The three paintings ({ ready, approach, gate, room }). `fetch: false` only looks, never starts the request. */
export function gatePlates({ fetch = true } = {}) {
  if (plates || !fetch) return plates ?? { ready: false };
  plates = { ready: false };
  if (typeof Image === "undefined") return plates;
  const load = (name) => {
    const im = new Image();
    im.decoding = "async";
    im.src = media.transition(GATE_FILES[name]);
    const done = im.decode ? im.decode() : new Promise((res, rej) => ((im.onload = res), (im.onerror = rej)));
    // held as a bitmap where it can be: a decoded <img> that is not in the page is soon dropped
    // by the browser, and decoding it again would land in the middle of the scroll that needs it
    return done.then(() => (typeof createImageBitmap === "function" ? createImageBitmap(im).catch(() => im) : im));
  };
  const mine = plates;
  Promise.all(["approach", "gate", "room"].map(load)).then(
    ([approach, gate, room]) => {
      Object.assign(mine, { approach, gate, room, ready: true });
      wallOf(gate); // ahead of the frame that first needs it
      for (const fn of waiting) fn();
    },
    () => {
      if (plates === mine) plates = null; // a failed fetch is tried again the next time it is asked for
    },
  );
  return plates;
}

// The door's painting with the opening cut out of it: made once, laid over the room and the leaf.
let wall = null; // { of, canvas }
function wallOf(gate) {
  if (wall?.of === gate) return wall.canvas;
  const w = gate.naturalWidth ?? gate.width;
  const k = w / PLATE.W;
  const c = Object.assign(document.createElement("canvas"), { width: w, height: Math.round(PLATE.H * k) });
  const x = c.getContext("2d");
  if (!x) return null;
  x.drawImage(gate, 0, 0, c.width, c.height);
  x.globalCompositeOperation = "destination-out";
  x.beginPath();
  APERTURE.forEach(([px, py], i) => (i ? x.lineTo(px * k, py * k) : x.moveTo(px * k, py * k)));
  x.closePath();
  x.fill();
  wall = { of: gate, canvas: c };
  return c;
}

const put = (ctx, img, W, H, p) => ctx.drawImage(img, p.tx, p.ty, W * p.s, H * p.s);

/**
 * Paint `frame` (gateFrame's result) on canvas `c`, which shows a vw×vh stage. `art` supplies the
 * paintings: { approach, gate, room } and, where the canvas also plays the hero shot, { hero }.
 */
export function paintGate(c, frame, vw, vh, art, maxDpr = 2) {
  const d = Math.min(window.devicePixelRatio || 1, maxDpr);
  const cw = Math.round(vw * d);
  const ch = Math.round(vh * d);
  if (c.width !== cw || c.height !== ch) {
    c.width = cw;
    c.height = ch;
  }
  const ctx = c.getContext("2d");
  if (!ctx) return false;
  const { W, H } = PLATE;
  const { pose } = frame;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  // (the paintings are drawn larger than they are: the costlier resampling would buy nothing)
  ctx.imageSmoothingQuality = "low";
  if (frame.shot === "hero") {
    put(ctx, art.hero, art.heroW, art.heroH, pose);
    return true;
  }
  if (frame.shot === "approach" || frame.shot === "room") {
    put(ctx, art[frame.shot], W, H, pose);
    return true;
  }
  if (frame.through) {
    put(ctx, art.room, W, H, frame.room);
    return true;
  }
  // the wall and its door as painted; once the leaf moves, the room and the leaf turned on its
  // hinge, and over them the wall with the traced opening cut out of it. The stone is never
  // transparent, and nothing is clipped per frame.
  const inPlate = () => ctx.setTransform(d * pose.s, 0, 0, d * pose.s, d * pose.tx, d * pose.ty);
  const wall = frame.swing > 0.05 ? wallOf(art.gate) : null;
  if (!wall) {
    inPlate();
    ctx.drawImage(art.gate, 0, 0, W, H);
    return true;
  }
  put(ctx, art.room, W, H, frame.room);
  inPlate();
  const k = (art.gate.naturalWidth ?? art.gate.width) / W;
  const top = LEAF.top - 3;
  const h = LEAF.bottom - LEAF.top + 4;
  const strips = leafStrips(frame.swing);
  for (const s of strips) ctx.drawImage(art.gate, s.sx * k, top * k, (s.sw + 0.4) * k, h * k, s.dx, LEAF_MID + (top - LEAF_MID) * s.shrink, s.dw + 0.6, h * s.shrink);
  // turned from the lantern, the wood darkens; its edge throws a little shade into the room
  const a = (frame.swing * Math.PI) / 180;
  const edge = strips.at(-1).dx + strips.at(-1).dw;
  ctx.fillStyle = `rgba(16, 9, 4, ${(0.55 * Math.sin(a)).toFixed(3)})`;
  ctx.fillRect(LEAF.left, LEAF.top - 4, edge - LEAF.left, h + 8);
  const shade = ctx.createLinearGradient(edge, 0, edge + 46, 0);
  shade.addColorStop(0, `rgba(10, 6, 3, ${(0.5 * Math.sin(a)).toFixed(3)})`);
  shade.addColorStop(1, "rgba(10, 6, 3, 0)");
  ctx.fillStyle = shade;
  ctx.fillRect(edge, LEAF.top - 4, 46, h + 8);
  ctx.drawImage(wall, 0, 0, W, H);
  return true;
}
