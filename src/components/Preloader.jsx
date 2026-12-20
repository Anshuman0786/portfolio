import { useEffect, useRef } from "react";
import { person } from "../content.js";
import { gsap, reducedMotion } from "../lib/motion.js";
import "./Preloader.css";

const SEEN = "intro-seen";

// Name reveal + counter. Plays once per browser session, never with reduced motion.
export function shouldShowPreloader() {
  if (reducedMotion) return false;
  try {
    return !sessionStorage.getItem(SEEN);
  } catch {
    return true;
  }
}

export default function Preloader({ onDone }) {
  const root = useRef(null);
  const count = useRef(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(SEEN, "1");
    } catch {
      /* ignore */
    }
    const n = { v: 0 };
    const ctx = gsap.context(() => {}, root);
    let cancelled = false;
    // start once the display font is in (max 1.2 s) so the swap happens while hidden
    const fontsReady = Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1200))]);
    fontsReady.then(() => !cancelled && ctx.add(() => {
      root.current.classList.add("is-ready");
      gsap
        .timeline({ onComplete: onDone })
        .from(".pl-char", { yPercent: 115, duration: 0.9, stagger: 0.035, ease: "expo.out" }, 0.1)
        .from(".pl-role", { autoAlpha: 0, y: 10, duration: 0.6 }, 0.5)
        .to(n, {
          v: 100,
          duration: 1.1,
          ease: "power2.inOut",
          onUpdate: () => count.current && (count.current.textContent = String(Math.round(n.v)).padStart(3, "0")),
        }, 0)
        .to(".pl-bar-fill", { scaleX: 1, duration: 1.1, ease: "power2.inOut" }, 0)
        .to(".pl-char", { yPercent: -115, duration: 0.6, stagger: 0.02, ease: "expo.in" }, 1.35)
        .to(".pl-meta", { autoAlpha: 0, duration: 0.3 }, 1.4)
        .to(root.current, { yPercent: -100, duration: 0.85, ease: "expo.inOut" }, 1.75);
    }));
    return () => {
      cancelled = true;
      ctx.revert();
    };
  }, [onDone]);

  const word = (w) =>
    [...w].map((c, i) => (
      <span className="pl-char" key={i}>
        {c}
      </span>
    ));

  return (
    <div className="preloader" ref={root} aria-hidden="true">
      <div className="pl-name">
        <span className="pl-word">{word(person.firstName)}</span>
        <span className="pl-word accent">{word(person.lastName)}</span>
      </div>
      <div className="pl-meta">
        <span className="pl-role">{person.role}</span>
        <span className="pl-bar">
          <span className="pl-bar-fill" />
        </span>
        <span className="pl-count" ref={count}>
          000
        </span>
      </div>
    </div>
  );
}
