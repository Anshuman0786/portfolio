import { useEffect, useRef } from "react";
import { gsap, finePointer, reducedMotion } from "../lib/motion.js";
import "./Cursor.css";

// Native <dialog>.showModal() renders in the browser's top layer, above every z-index.
// So the cursor is a manual popover (also top layer) and is re-raised whenever a dialog
// opens. Browsers without the Popover API get the native cursor back while a modal is open.
const canPopover = typeof HTMLElement !== "undefined" && "showPopover" in HTMLElement.prototype;

// Dot follows the mouse exactly; ring trails behind. Over links/buttons the ring
// grows; over anything with data-cursor-label="View" it becomes a labelled disc.
// Mouse devices only. Touch and keyboard users keep the native behaviour.
export default function Cursor() {
  const wrap = useRef(null);
  const dot = useRef(null);
  const ring = useRef(null);
  const label = useRef(null);

  useEffect(() => {
    if (!finePointer) return;
    const root = document.documentElement;
    const el = wrap.current;
    let armed = false; // the native cursor is only hidden once ours has actually rendered
    let modalFallback = false;

    const raise = () => {
      if (!canPopover) return;
      try {
        if (el.matches(":popover-open")) el.hidePopover();
        el.showPopover();
      } catch {
        fallBack();
      }
    };
    // anything goes wrong → native cursor
    const fallBack = () => {
      root.classList.remove("has-cursor");
      el.hidden = true;
    };
    const syncModal = () => {
      const modalOpen = !!document.querySelector("dialog[open]");
      if (canPopover) return modalOpen && raise();
      modalFallback = modalOpen;
      root.classList.toggle("has-cursor", armed && !modalOpen);
      el.hidden = modalOpen;
    };

    raise();
    const mo = new MutationObserver(syncModal);
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });

    const dur = reducedMotion ? 0 : 0.5;
    const dx = gsap.quickTo(dot.current, "x", { duration: 0.08, ease: "power3" });
    const dy = gsap.quickTo(dot.current, "y", { duration: 0.08, ease: "power3" });
    const rx = gsap.quickTo(ring.current, "x", { duration: dur, ease: "power3" });
    const ry = gsap.quickTo(ring.current, "y", { duration: dur, ease: "power3" });
    let state = "";

    const onMove = (e) => {
      try {
        dx(e.clientX);
        dy(e.clientY);
        rx(e.clientX);
        ry(e.clientY);
        if (!armed && el.isConnected) {
          armed = true;
          root.classList.toggle("has-cursor", !modalFallback);
        }
        root.classList.remove("cursor-out");
        const t = e.target instanceof Element ? e.target : null;
        if (t?.closest("iframe")) return root.classList.add("cursor-out"); // iframes draw their own cursor
        const labelled = t?.closest("[data-cursor-label]");
        const hover = t?.closest("a, button, [data-cursor='hover'], label, summary, [role='button']");
        const next = labelled ? "label" : hover ? "hover" : t?.closest("input, textarea") ? "text" : "";
        if (labelled) label.current.textContent = labelled.dataset.cursorLabel;
        if (next !== state) {
          ring.current.dataset.state = state = next;
          dot.current.dataset.state = next;
        }
      } catch {
        fallBack();
      }
    };
    const onLeave = () => root.classList.add("cursor-out");
    const onDown = () => ring.current.classList.add("is-down");
    const onUp = () => ring.current.classList.remove("is-down");

    addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    addEventListener("blur", onLeave);
    addEventListener("pointerdown", onDown);
    addEventListener("pointerup", onUp);
    return () => {
      mo.disconnect();
      root.classList.remove("has-cursor", "cursor-out");
      removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      removeEventListener("blur", onLeave);
      removeEventListener("pointerdown", onDown);
      removeEventListener("pointerup", onUp);
      if (canPopover && el.matches(":popover-open")) el.hidePopover();
    };
  }, []);

  if (!finePointer) return null;
  return (
    <div className="cursor" ref={wrap} popover="manual" aria-hidden="true">
      <div className="cursor-ring" ref={ring}>
        <span className="cursor-label" ref={label} />
      </div>
      <div className="cursor-dot" ref={dot} />
    </div>
  );
}
