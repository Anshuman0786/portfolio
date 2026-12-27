import { useEffect, useRef } from "react";
import { addLoop } from "../../motion/frame.js";
import { isReduced, motionStore } from "../../motion/preferences.js";

// Ambient particles on one canvas per scene: desert dust, window rain, projector motes.
// Runs on the shared frame loop only while visible; DPR ≤ 1.5; ≤ 100 desktop / 50 mobile.
const KINDS = {
  dust: { desk: 70, mob: 34, color: "rgba(239, 209, 150, 0.32)" },
  // a few grains close to the lens: larger, faster, softer
  dustNear: { desk: 14, mob: 7, color: "rgba(244, 214, 160, 0.2)", size: 3.4, speed: 3.2, base: "dust" },
  rain: { desk: 90, mob: 46, color: "rgba(205, 220, 211, 0.26)" },
  motes: { desk: 46, mob: 24, color: "rgba(255, 224, 170, 0.4)" },
};

export default function Particles({ kind = "dust", className = "" }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return undefined;
    const cfg = KINDS[kind];
    const kind0 = cfg.base ?? kind;
    const size = cfg.size ?? 1;
    const speed = cfg.speed ?? 1;
    let w = 0;
    let h = 0;
    let items = [];
    let stop = null;
    let visible = false;

    const seed = () => {
      const n = innerWidth < 760 ? cfg.mob : cfg.desk;
      items = Array.from({ length: n }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        s: Math.random() * 1.6 + 0.6,
        v: Math.random() * 18 + 8,
        p: Math.random() * Math.PI * 2,
      }));
    };
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      w = r.width;
      h = r.height;
      const d = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      seed();
    };

    const draw = (now, dt) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = cfg.color;
      ctx.strokeStyle = cfg.color;
      if (kind0 === "rain") ctx.beginPath();
      for (const p of items) {
        if (kind0 === "dust") {
          p.x += p.v * speed * dt;
          p.y += Math.sin(now / 1800 + p.p) * 4 * dt;
          if (p.x > w + 4) p.x = -4;
          ctx.globalAlpha = 0.55 + 0.45 * Math.sin(now / 2400 + p.p);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.s * 0.55 * size, 0, Math.PI * 2);
          ctx.fill();
        } else if (kind0 === "rain") {
          p.y += p.v * 22 * dt;
          p.x -= 6 * dt;
          if (p.y > h) {
            p.y = -12;
            p.x = Math.random() * w;
          }
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 1, p.y + 7 + p.s * 3);
        } else {
          p.x += Math.cos(now / 3000 + p.p) * 6 * dt;
          p.y -= p.v * 0.25 * dt;
          if (p.y < -4) p.y = h + 4;
          ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(now / 2600 + p.p));
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.s * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (kind0 === "rain") {
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const sync = () => {
      const run = visible && !isReduced();
      if (run && !stop) stop = addLoop(draw);
      if (!run && stop) {
        stop();
        stop = null;
        ctx.clearRect(0, 0, w, h);
      }
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      sync();
    });
    io.observe(canvas);
    const unsub = motionStore.subscribe(sync);
    resize();
    return () => {
      ro.disconnect();
      io.disconnect();
      unsub();
      stop?.();
    };
  }, [kind]);

  return <canvas ref={ref} className={`particles ${className}`} aria-hidden="true" />;
}
