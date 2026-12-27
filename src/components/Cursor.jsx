import { useEffect, useRef, useState } from "react";
import { addLoop } from "../motion/frame.js";
import { isReduced } from "../motion/preferences.js";
import "./Cursor.css";

// "Heading arrow" cursor for the film (not the recruiter view):
//   default  notched chevron that turns toward where you're moving (like a racing-game marker),
//            stretches with speed, squashes on click, leaves a short footstep trail
//   label    a signpost flag (same shape as the track's section posts): VIEW / OPEN / GO / SAVE / DRAG
//   magnet   over buttons it becomes a puck pulled toward the button's centre
//   text     shrinks over body copy; form fields get the native I-beam back
// Mouse devices only. Reduced motion (system setting or the site's own toggle) = no lag, trail,
// turning or stretching. Canvases (the sketchbook, the game) keep their own native cursors.
//
// Native <dialog>.showModal() renders in the browser's top layer, above every z-index, so
// the cursor is a manual popover (also top layer) and is re-raised whenever a dialog opens.
// Without the Popover API the native cursor comes back while a modal is open.

const canPopover = typeof HTMLElement !== "undefined" && "showPopover" in HTMLElement.prototype;
const REST_ANGLE = -125; // degrees: points up-left like a normal pointer
const TRAIL = 5;
const REST_DELAY = 3; // seconds the arrow keeps its last heading before returning to rest
const FINE_POINTER = "(hover: hover) and (pointer: fine)";

// what is under the pointer → [state, flag text, magnet element]
function classify(t) {
  if (!(t instanceof Element)) return [""];
  if (t.closest("iframe")) return ["out"];
  const labelled = t.closest("[data-cursor-label]");
  if (labelled) return ["label", `${labelled.dataset.cursorLabel} ↗`];
  if (t.closest('input[type="range"], [data-cursor="drag"]')) return ["label", "Drag ↔"];
  if (t.closest('canvas, [data-cursor="native"]')) return ["native"];
  if (t.closest('input:not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable]'))
    return ["native"];
  const btn = t.closest('button, .btn, [role="button"], summary');
  if (btn) return ["magnet", "", btn];
  const link = t.closest("a[href]");
  if (link) {
    if (link.hasAttribute("download")) return ["label", "Save ↓"];
    if (link.getAttribute("href").startsWith("#")) return ["label", "Go →"];
    return ["label", "Open ↗"];
  }
  if (t.closest("p, h1, h2, h3, h4, li, dd, dt, figcaption, blockquote, label")) return ["text"];
  return [""];
}

export default function Cursor() {
  const wrap = useRef(null);
  const arrow = useRef(null);
  const flag = useRef(null);
  const flagText = useRef(null);
  const puck = useRef(null);
  const trail = useRef([]);
  // decided after mount: the prerendered HTML has no cursor, so hydration always matches
  const [enabled, setEnabled] = useState(false);

  useEffect(() => setEnabled(matchMedia(FINE_POINTER).matches), []);

  useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    const el = wrap.current;
    let armed = false; // the native cursor is only hidden once ours has actually rendered
    let modalFallback = false;
    let broken = false;

    // anything goes wrong → native cursor
    const fallBack = () => {
      broken = true;
      root.classList.remove("has-cursor");
      el.hidden = true;
    };
    const raise = () => {
      if (!canPopover) return;
      try {
        if (el.matches(":popover-open")) el.hidePopover();
        el.showPopover();
      } catch {
        fallBack();
      }
    };
    const syncModal = () => {
      const modalOpen = !!document.querySelector("dialog[open]");
      if (canPopover) return modalOpen && raise();
      modalFallback = modalOpen;
      root.classList.toggle("has-cursor", armed && !modalOpen && !broken);
      el.hidden = modalOpen || broken;
    };
    raise();
    const mo = new MutationObserver(syncModal);
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });

    // ── state ──
    const ptr = { x: -200, y: -200 };
    const cur = { x: -200, y: -200 };
    const steps = Array.from({ length: TRAIL }, () => ({ x: -200, y: -200 }));
    let speed = 0;
    let angle = REST_ANGLE;
    let stillFor = 0; // seconds since the pointer last moved fast
    let arrowScale = 1; // eased: 1 default, 0.5 over text, 0 when another shape takes over
    let press = 1;
    let state = "";
    let magnetEl = null;
    let low = false; // near the top edge the flag hangs below the pointer instead

    const setState = (next, text = "") => {
      if (text && flagText.current.textContent !== text) flagText.current.textContent = text;
      if (next === state) return;
      state = next;
      el.dataset.state = next;
      root.classList.toggle("cursor-native", next === "native" || next === "out");
    };

    const onMove = (e) => {
      ptr.x = e.clientX;
      ptr.y = e.clientY;
      if (!armed) {
        armed = true;
        cur.x = ptr.x;
        cur.y = ptr.y;
        steps.forEach((s) => Object.assign(s, ptr));
        root.classList.toggle("has-cursor", !modalFallback && !broken);
      }
      root.classList.remove("cursor-out");
    };
    const onOver = (e) => {
      const [s, text, m] = classify(e.target);
      magnetEl = m ?? null;
      setState(s, text);
    };
    const onLeave = () => root.classList.add("cursor-out");
    const onDown = () => (press = 0.78);
    const onUp = () => (press = 1);

    const tick = (_, frameDt) => {
      if (!armed || broken) return;
      try {
        const dt = frameDt || 0.016;
        const reducedMotion = isReduced();
        const ease = (rate) => (reducedMotion ? 1 : 1 - Math.exp(-dt * rate));

        // magnetic pull toward the hovered button's centre
        let tx = ptr.x;
        let ty = ptr.y;
        if (state === "magnet" && magnetEl?.isConnected) {
          const r = magnetEl.getBoundingClientRect();
          tx += (r.left + r.width / 2 - tx) * 0.35;
          ty += (r.top + r.height / 2 - ty) * 0.35;
        }
        const px = cur.x;
        const py = cur.y;
        cur.x += (tx - cur.x) * ease(26);
        cur.y += (ty - cur.y) * ease(26);
        const vx = (cur.x - px) / dt;
        const vy = (cur.y - py) / dt;
        speed += (Math.hypot(vx, vy) - speed) * 0.25;

        // heading: face the direction of travel; after 3 s without moving, drift back to the resting angle
        if (!reducedMotion) {
          const moving = speed > 160;
          stillFor = moving ? 0 : stillFor + dt;
          const target = moving ? (Math.atan2(vy, vx) * 180) / Math.PI : stillFor > REST_DELAY ? REST_ANGLE : angle;
          const diff = ((target - angle + 540) % 360) - 180;
          angle += diff * ease(moving ? 16 : 5);
        }
        const stretch = reducedMotion ? 0 : Math.min(speed / 2600, 0.42);
        const targetScale = state === "" ? 1 : state === "text" ? 0.65 : 0;
        arrowScale += (targetScale - arrowScale) * ease(18);
        const ps = (press += (1 - press) * ease(10)); // spring back after a click

        if (ptr.y < 72 !== low) el.classList.toggle("is-low", (low = ptr.y < 72));
        const pos = `translate3d(${cur.x.toFixed(1)}px,${cur.y.toFixed(1)}px,0)`;
        const s = arrowScale * ps;
        arrow.current.style.transform = `${pos} rotate(${angle.toFixed(1)}deg) scale(${(s * (1 + stretch)).toFixed(3)},${(s * (1 - stretch * 0.45)).toFixed(3)})`;
        flag.current.style.transform = `${pos} scale(${ps.toFixed(3)})`;
        puck.current.style.transform = `${pos} scale(${(ps * (1 + stretch * 0.6)).toFixed(3)},${(ps * (1 - stretch * 0.3)).toFixed(3)})`;

        // footstep trail: each step chases the one in front
        const showTrail = !reducedMotion && state === "";
        const fade = showTrail ? Math.min(Math.max((speed - 120) / 900, 0), 1) : 0;
        steps.forEach((st, i) => {
          const lead = i === 0 ? cur : steps[i - 1];
          st.x += (lead.x - st.x) * ease(30 - i * 3);
          st.y += (lead.y - st.y) * ease(30 - i * 3);
          const node = trail.current[i];
          node.style.transform = `translate3d(${st.x.toFixed(1)}px,${st.y.toFixed(1)}px,0) scale(${1 - i * 0.14})`;
          node.style.opacity = (fade * (1 - i / TRAIL) * 0.85).toFixed(2);
        });
      } catch {
        fallBack();
      }
    };

    const stopLoop = addLoop(tick);
    addEventListener("pointermove", onMove, { passive: true });
    addEventListener("pointerover", onOver, { passive: true });
    root.addEventListener("pointerleave", onLeave);
    addEventListener("blur", onLeave);
    addEventListener("pointerdown", onDown);
    addEventListener("pointerup", onUp);
    return () => {
      stopLoop();
      mo.disconnect();
      root.classList.remove("has-cursor", "cursor-out", "cursor-native");
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerover", onOver);
      root.removeEventListener("pointerleave", onLeave);
      removeEventListener("blur", onLeave);
      removeEventListener("pointerdown", onDown);
      removeEventListener("pointerup", onUp);
      if (canPopover && el.matches(":popover-open")) el.hidePopover();
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <div className="cursor" ref={wrap} popover="manual" aria-hidden="true">
      {Array.from({ length: TRAIL }, (_, i) => (
        <i className="cur-step" key={i} ref={(n) => (trail.current[i] = n)} />
      ))}
      <div className="cur-arrow" ref={arrow}>
        <svg viewBox="0 0 28 24" width="28" height="24">
          <path d="M26 12 L3 2.5 Q1.2 1.8 2 3.6 L6.6 12 L2 20.4 Q1.2 22.2 3 21.5 Z" />
        </svg>
      </div>
      <div className="cur-flag" ref={flag}>
        <span className="cur-flag-inner">
          <span className="cur-flag-pole" />
          <span className="cur-flag-body" ref={flagText} />
        </span>
      </div>
      <div className="cur-puck" ref={puck} />
    </div>
  );
}
