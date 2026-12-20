// The running-track engine. One gsap.ticker callback per frame:
//   scroll distance → world offset → parallax layers + run-cycle phase
//   scroll stopped  → section-specific idle pose (wave / laptop / press / sleep)
//   project cards   → hop arcs, timed to the moment each card crosses mid-screen
// Everything is written straight to the DOM (no React re-renders).

import { gsap } from "gsap";
import { RIG, POSES, JUMP, run, lerpPose, newPose } from "./poses.js";
import { getScroll } from "../lib/motion.js";

const VIEW_W = 120; // character viewBox width
const STRIDE = 140; // world px (in character units) per full run cycle
const SLEEP_AFTER = 12; // seconds idle before dozing off
const SPRITE_FRAMES = 8;

const rot = (deg, [x, y]) => `rotate(${deg.toFixed(2)} ${x} ${y})`;

export function createTrack(el, { sprite = false, reduced = false, sections, onZone }) {
  const $ = (sel) => el.querySelector(sel);
  const $$ = (sel) => [...el.querySelectorAll(sel)];
  const j = (name) => el.querySelector(`[data-j="${name}"]`);

  const layers = { far: $(".tk-far"), mid: $(".tk-mid"), floor: $(".tk-floor-move"), world: $(".tk-world") };
  const charEl = $(".tk-char");
  const zzz = $(".tk-zzz");
  const hudLap = $(".tk-hud-lap");
  const hudLabel = $(".tk-hud-label");
  const hudBar = $(".tk-hud-bar");
  const sendBtn = $(".tk-send");
  const posts = $$(".tk-post");
  const hurdles = $$(".tk-hurdle");
  const joints = sprite
    ? null
    : Object.fromEntries(
        ["root", "leanA", "leanB", "leanC", "head", "thF", "shF", "thB", "shB", "arF", "foF", "arB", "foB", "laptop", "crate", "eyes", "eyesShut"].map((n) => [n, j(n)]),
      );
  const spriteImg = sprite ? $(".tk-sprite") : null;

  // ── layout, measured on refresh ──
  let m = {};
  function measure() {
    const w = el.clientWidth;
    const mobile = w < 700;
    const charH = charEl.clientHeight;
    const s = charH / 160; // px per viewBox unit
    const C = Math.round(w * (mobile ? 0.2 : 0.16)); // character's screen x (centre)
    const k = mobile ? 0.32 : 0.5; // world px per scrolled px
    const vh = innerHeight;
    const max = Math.max(1, document.documentElement.scrollHeight - vh);
    const top = (node) => node.getBoundingClientRect().top + getScroll();

    const zones = sections
      .map((sec) => ({ ...sec, node: document.getElementById(sec.id) }))
      .filter((z) => z.node)
      .map((z) => ({ ...z, start: z.id === sections[0].id ? 0 : top(z.node) - vh * 0.5 }));

    // project rows: hop when the row's centre crosses the middle of the screen
    const rows = [...document.querySelectorAll("[data-hurdle]")];
    const hops = rows.map((r) => {
      const b = r.getBoundingClientRect();
      const at = top(r) + b.height / 2 - vh / 2;
      return k * at + C;
    });

    m = { w, mobile, s, C, k, max, zones, hops, hopLen: 150 * s, hopH: (mobile ? 30 : 44) / s };

    charEl.style.left = `${C - (VIEW_W * s) / 2}px`;
    zones.forEach((z, i) => posts[i - 1] && (posts[i - 1].style.left = `${k * z.start + C + 60 * s}px`));
    hurdles.forEach((h, i) => (h.style.left = hops[i] != null ? `${hops[i]}px` : "-9999px"));
    if (sendBtn) sendBtn.style.left = `${k * max + C + 46 * s}px`;
  }

  // ── state ──
  const pose = newPose(); // base (idle) pose, eased toward the target pose
  const out = newPose(); // what gets drawn
  let phase = 0;
  let lastScroll = getScroll();
  let dir = 1;
  let runW = 0;
  let still = 0; // seconds since scroll last moved
  let t = 0;
  let zone = null;
  let celebrateUntil = -1;
  let flip = 1;

  const setZone = (z, i) => {
    if (zone === z.id) return;
    zone = z.id;
    hudLap.textContent = `${String(i + 1).padStart(2, "0")}/${String(m.zones.length).padStart(2, "0")}`;
    hudLabel.textContent = z.label;
    onZone?.(z.id);
  };

  function idleName(progress) {
    if (t < celebrateUntil) return "celebrate";
    if (zone === "contact" && progress > 0.97) return "press";
    if (zone === "skills") return "laptop";
    if (still > SLEEP_AFTER) return "sleep";
    if (zone === "about") return "wave";
    return "idle";
  }

  function tick(_, deltaMs) {
    const dt = Math.min(deltaMs / 1000, 0.05);
    if (!reduced) t += dt;
    const y = getScroll();
    const dy = y - lastScroll;
    lastScroll = y;
    const progress = Math.min(1, Math.max(0, y / m.max));

    // zone = last section whose start we've passed
    let zi = 0;
    m.zones.forEach((z, i) => y >= z.start && (zi = i));
    if (m.zones[zi]) setZone(m.zones[zi], zi);

    const moving = Math.abs(dy) > 0.15 && !reduced;
    if (moving) {
      still = 0;
      if (Math.abs(dy) > 0.6) dir = Math.sign(dy);
      phase += ((Math.abs(dy) * m.k) / (STRIDE * m.s)) * Math.PI * 2;
    } else still += dt;

    // run weight eases in fast, out a touch slower (so tiny pauses don't twitch)
    const runTarget = still < 0.12 ? 1 : 0;
    runW += (runTarget - runW) * (1 - Math.exp(-dt * (runTarget ? 14 : 9)));

    // world & parallax
    const off = reduced ? 0 : y * m.k;
    layers.far.style.transform = `translate3d(${-(off * 0.12) % 600}px,0,0)`;
    layers.mid.style.transform = `translate3d(${-(off * 0.4) % 480}px,0,0)`;
    layers.floor.style.transform = `translate3d(${-off % 48}px,0,0)`;
    layers.world.style.transform = `translate3d(${-off}px,0,0)`;
    hudBar.style.transform = `scaleX(${progress})`;

    // hop over project cards: parabola centred on each card
    let hop = 0;
    if (!reduced) {
      for (const h of m.hops) {
        const d = (off + m.C - h) / (m.hopLen / 2);
        if (Math.abs(d) < 1) hop = Math.max(hop, 1 - d * d);
      }
    }

    const name = idleName(progress);
    if (sprite) return drawSprite(name, hop);

    lerpPose(pose, pose, POSES[name](t), 1 - Math.exp(-dt * 9));
    lerpPose(out, pose, run(phase), runW);
    if (hop > 0) {
      lerpPose(out, out, JUMP, Math.min(1, hop * 2.2));
      out.y -= hop * m.hopH;
      out.crate = 0;
    }
    draw(out);
    faceAndPress(name === "press" && runW < 0.3);
  }

  function draw(p) {
    const J = joints;
    J.root.setAttribute("transform", `translate(0 ${p.y.toFixed(2)})`);
    const lean = rot(p.lean, RIG.hip);
    J.leanA.setAttribute("transform", lean);
    J.leanB.setAttribute("transform", lean);
    J.leanC.setAttribute("transform", lean);
    J.head.setAttribute("transform", rot(p.head, RIG.neck));
    J.thF.setAttribute("transform", rot(-p.thF, RIG.hip));
    J.thB.setAttribute("transform", rot(-p.thB, RIG.hip));
    J.shF.setAttribute("transform", rot(p.shF, RIG.knee));
    J.shB.setAttribute("transform", rot(p.shB, RIG.knee));
    J.arF.setAttribute("transform", rot(-p.arF, RIG.shoulder));
    J.arB.setAttribute("transform", rot(-p.arB, RIG.shoulder));
    J.foF.setAttribute("transform", rot(-p.foF, RIG.elbow));
    J.foB.setAttribute("transform", rot(-p.foB, RIG.elbow));
    J.laptop.setAttribute("opacity", p.laptop.toFixed(2));
    J.crate.setAttribute("opacity", p.crate.toFixed(2));
    J.eyes.setAttribute("opacity", p.eyes > 0.5 ? 1 : 0);
    J.eyesShut.setAttribute("opacity", p.eyes > 0.5 ? 0 : 1);
    zzz.style.opacity = p.zzz > 0.6 ? 1 : 0;
  }

  function faceAndPress(pressing) {
    // turn around when scrolling back up (but face the SEND button while pressing)
    const f = pressing ? 1 : dir;
    if (f !== flip) {
      flip = f;
      charEl.classList.toggle("is-back", f < 0);
    }
    sendBtn?.classList.toggle("is-pressed", pressing && Math.sin(t * 4.5) > 0.55);
  }

  // original image runner (fallback mode), now scroll-scrubbed too
  const SPRITE_POSE = { idle: "standing", wave: "idle", laptop: "sit", sleep: "sleep", press: "standing", celebrate: "idle" };
  let lastSrc = "";
  function drawSprite(name, hop) {
    const src =
      runW > 0.5 || hop > 0
        ? `/images/frame${(Math.floor((phase / (Math.PI * 2)) * SPRITE_FRAMES) % SPRITE_FRAMES) + 1}.webp`
        : `/images/runner-${SPRITE_POSE[name]}.webp`;
    if (src !== lastSrc) spriteImg.src = lastSrc = src;
    spriteImg.style.transform = `translate3d(0,${(-hop * m.hopH * m.s).toFixed(1)}px,0)`;
    zzz.style.opacity = name === "sleep" && runW < 0.5 ? 1 : 0;
    faceAndPress(false);
  }

  measure();
  const ro = new ResizeObserver(() => measure());
  ro.observe(document.body);
  ro.observe(el);
  gsap.ticker.add(tick);

  const celebrate = () => (celebrateUntil = t + 3.2);
  addEventListener("runner:celebrate", celebrate);

  return {
    refresh: measure,
    destroy() {
      gsap.ticker.remove(tick);
      ro.disconnect();
      removeEventListener("runner:celebrate", celebrate);
    },
  };
}
