import { useEffect, useRef } from "react";
import { gsap, finePointer, reducedMotion } from "../lib/motion.js";
import "./Cursor.css";

// Dot follows the mouse exactly; ring trails behind. Over links/buttons the ring
// grows; over anything with data-cursor-label="View" it becomes a labelled disc.
// Mouse devices only. Touch and keyboard users keep the native behaviour.
export default function Cursor() {
  const dot = useRef(null);
  const ring = useRef(null);
  const label = useRef(null);

  useEffect(() => {
    if (!finePointer) return;
    const root = document.documentElement;
    root.classList.add("has-cursor", "cursor-out"); // hidden until the first move
    const dur = reducedMotion ? 0 : 0.5;
    const dx = gsap.quickTo(dot.current, "x", { duration: 0.08, ease: "power3" });
    const dy = gsap.quickTo(dot.current, "y", { duration: 0.08, ease: "power3" });
    const rx = gsap.quickTo(ring.current, "x", { duration: dur, ease: "power3" });
    const ry = gsap.quickTo(ring.current, "y", { duration: dur, ease: "power3" });
    let state = "";

    const onMove = (e) => {
      root.classList.remove("cursor-out");
      dx(e.clientX);
      dy(e.clientY);
      rx(e.clientX);
      ry(e.clientY);
      const t = e.target instanceof Element ? e.target : null;
      const labelled = t?.closest("[data-cursor-label]");
      const hover = t?.closest("a, button, [data-cursor='hover'], label, summary, [role='button']");
      const next = labelled ? "label" : hover ? "hover" : t?.closest("input, textarea") ? "text" : "";
      if (labelled) label.current.textContent = labelled.dataset.cursorLabel;
      if (next !== state) {
        ring.current.dataset.state = state = next;
        dot.current.dataset.state = next;
      }
    };
    const onLeave = () => root.classList.add("cursor-out");
    const onEnter = () => root.classList.remove("cursor-out");
    const onDown = () => ring.current.classList.add("is-down");
    const onUp = () => ring.current.classList.remove("is-down");

    addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    document.addEventListener("pointerenter", onEnter);
    addEventListener("pointerdown", onDown);
    addEventListener("pointerup", onUp);
    return () => {
      root.classList.remove("has-cursor", "cursor-out");
      removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("pointerenter", onEnter);
      removeEventListener("pointerdown", onDown);
      removeEventListener("pointerup", onUp);
    };
  }, []);

  if (!finePointer) return null;
  return (
    <div className="cursor" aria-hidden="true">
      <div className="cursor-ring" ref={ring}>
        <span className="cursor-label" ref={label} />
      </div>
      <div className="cursor-dot" ref={dot} />
    </div>
  );
}
