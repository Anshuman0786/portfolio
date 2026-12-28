// Atmosphere for the Pocket Cut's paintings: three small canvas effects, each confined to its
// own box inside a frame and drawn by the shared frame loop only while that frame is on screen
// (pocketMotion.js decides that; nothing here schedules anything).
//
//   dust   motes in a few depth layers: nearer ones are larger, brighter and faster, and shift
//          more as the frame scrolls
//   rain   short streaks falling down a window pane
//   warp   a part of the painting itself, redrawn in thin bands that slide a pixel or two on a
//          slow wave: heat over a horizon, light on water, cloth in wind. The canvas lies exactly
//          over what it redraws, so wherever it draws nothing the painting simply shows.
//
// <canvas data-fx="dust" data-fx-opts='{"n":30}'>; a warp reads the painting from the <img>
// inside the nearest [data-fx-host].
const TAU = Math.PI * 2;
// Backing-store density by kind. Motes are soft discs and lose nothing at one canvas pixel per
// CSS pixel; streaks and the redrawn painting keep a little more. A stage is a whole screen, so
// this is most of what the atmosphere costs.
const DENSITY = { dust: 1, rain: 1.5, warp: 1.5 };
const dpr = (kind) => Math.min(window.devicePixelRatio || 1, DENSITY[kind] ?? 1);

const sprites = new Map();
function mote(rgb) {
  let s = sprites.get(rgb);
  if (s) return s;
  s = document.createElement("canvas");
  s.width = s.height = 32;
  const g = s.getContext("2d");
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, `rgba(${rgb},1)`);
  grad.addColorStop(0.35, `rgba(${rgb},0.55)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  sprites.set(rgb, s);
  return s;
}

// a small deterministic generator: the same canvas always gets the same sky of motes
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEFAULTS = {
  dust: { n: 30, rgb: "255,228,178", size: [0.7, 2.2], speed: 9, angle: -12, alpha: 0.5, depth: 3, sway: 5, parallax: 36 },
  rain: { n: 60, rgb: "196,216,222", len: [9, 20], speed: [380, 600], slant: 0.05, alpha: 0.34 },
  warp: { src: [0, 0, 100, 100], axis: "x", amp: 1.2, bands: 24, speed: 1, wave: 0.55, grow: 0, flip: false, fps: 30 },
};

export function createFx(canvas) {
  const kind = canvas.dataset.fx;
  let opts = DEFAULTS[kind] ?? DEFAULTS.dust;
  try {
    opts = { ...opts, ...JSON.parse(canvas.dataset.fxOpts || "{}") };
  } catch {
    /* keep the defaults */
  }
  const ctx = canvas.getContext("2d");
  const rand = seeded(kind.length * 7919 + opts.n * 31 + (opts.src?.[0] ?? 0));
  let w = 0;
  let h = 0;
  let k = 1;
  let stale = true;
  let parts = null;
  let drawn = false;
  let last = 0;
  let img = null;

  const measure = () => {
    stale = false;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    k = dpr(kind);
    const cw = Math.max(1, Math.round(w * k));
    const ch = Math.max(1, Math.round(h * k));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
  };

  const seed = () => {
    parts = [];
    for (let i = 0; i < opts.n; i++) {
      const layer = kind === "dust" ? (i % opts.depth) + 1 : 1;
      parts.push({ x: rand(), y: rand(), z: layer / (opts.depth || 1), t: rand() * TAU, v: rand() });
    }
  };

  function dust(now, dt, pm) {
    // slow drift: every other frame is plenty
    if (now - last < 30) return;
    dt = Math.min(0.1, last ? (now - last) / 1000 : dt);
    last = now;
    const s = mote(opts.rgb);
    const a = (opts.angle * Math.PI) / 180;
    const vx = Math.cos(a) * opts.speed;
    const vy = Math.sin(a) * opts.speed;
    const t = now / 1000;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of parts) {
      const near = 0.35 + p.z;
      p.x += (vx * near * dt) / w;
      p.y += (vy * near * dt + Math.sin(t * 0.6 + p.t) * opts.sway * 0.08 * dt) / h;
      if (p.x < -0.05) p.x += 1.1;
      else if (p.x > 1.05) p.x -= 1.1;
      if (p.y < -0.05) p.y += 1.1;
      else if (p.y > 1.05) p.y -= 1.1;
      const r = (opts.size[0] + (opts.size[1] - opts.size[0]) * p.v) * (0.5 + 0.8 * p.z) * k * 2;
      let y = p.y * h + (pm - 0.5) * opts.parallax * p.z;
      y = (((y % h) + h) % h) * k;
      ctx.globalAlpha = opts.alpha * (0.3 + 0.7 * p.z) * (0.62 + 0.38 * Math.sin(t * (0.5 + p.v) + p.t));
      ctx.drawImage(s, p.x * w * k - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  function rain(now, dt) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = Math.max(1, k * 0.9);
    ctx.lineCap = "round";
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = `rgba(${opts.rgb},${opts.alpha * (pass ? 1 : 0.55)})`;
      ctx.beginPath();
      for (let i = pass; i < parts.length; i += 2) {
        const p = parts[i];
        const speed = opts.speed[0] + (opts.speed[1] - opts.speed[0]) * p.v;
        const len = (opts.len[0] + (opts.len[1] - opts.len[0]) * p.v) * (pass ? 1 : 0.7);
        p.y += (speed * dt) / h;
        if (p.y > 1.1) {
          p.y -= 1.2;
          p.x = rand();
        }
        const x = p.x * w * k;
        const y = p.y * h * k;
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * opts.slant * k, y - len * k);
      }
      ctx.stroke();
    }
  }

  function warp(now) {
    if (now - last < 1000 / opts.fps) return;
    last = now;
    img ??= canvas.closest("[data-fx-host]")?.querySelector("img") ?? null;
    if (!img || !img.complete || !img.naturalWidth) return;
    const [sx, sy, sw, sh] = opts.src;
    const q = img.naturalWidth / (opts.artW || img.naturalWidth); // the file may be a different size from the art's nominal one
    const t = (now / 1000) * opts.speed;
    const n = opts.bands;
    const cw = canvas.width;
    const ch = canvas.height;
    const amp = opts.amp * k;
    ctx.clearRect(0, 0, cw, ch);
    for (let i = 0; i < n; i++) {
      const along = n > 1 ? i / (n - 1) : 1;
      const g = 1 - opts.grow + opts.grow * (opts.flip ? 1 - along : along);
      const off = amp * g * (0.65 * Math.sin(t + i * opts.wave) + 0.35 * Math.sin(t * 1.7 + i * opts.wave * 2.3 + 1.3));
      if (opts.axis === "x") {
        const y0 = Math.floor((i * ch) / n);
        const y1 = Math.floor(((i + 1) * ch) / n);
        ctx.drawImage(img, sx * q, (sy + (sh * y0) / ch) * q, sw * q, ((sh * (y1 - y0)) / ch) * q, off, y0, cw, y1 - y0);
      } else {
        const x0 = Math.floor((i * cw) / n);
        const x1 = Math.floor(((i + 1) * cw) / n);
        ctx.drawImage(img, (sx + (sw * x0) / cw) * q, sy * q, ((sw * (x1 - x0)) / cw) * q, sh * q, x0, off, x1 - x0, ch);
      }
    }
  }

  return {
    step(now, dt, pm) {
      if (stale) measure();
      if (w < 2 || h < 2) return;
      if (!parts && kind !== "warp") seed();
      if (kind === "rain") rain(now, dt);
      else if (kind === "warp") warp(now);
      else dust(now, dt, pm);
      drawn = true;
    },
    resize() {
      stale = true;
    },
    // off screen, or motion switched off: nothing is left hanging in the air
    rest() {
      if (!drawn) return;
      drawn = false;
      last = 0;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
  };
}
