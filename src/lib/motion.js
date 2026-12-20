// Shared motion setup: GSAP + ScrollTrigger + Lenis smooth scroll, all on one clock.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

export const reducedMotion =
  typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export const finePointer = typeof matchMedia !== "undefined" && matchMedia("(hover: hover) and (pointer: fine)").matches;

let lenis = null;

export function startSmoothScroll() {
  if (reducedMotion || lenis) return lenis;
  lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 1, anchors: false });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  return lenis;
}

export const getScroll = () => (lenis ? lenis.animatedScroll : window.scrollY);

// Smooth-scroll to a selector / element / number; falls back to native.
export function scrollTo(target, opts = {}) {
  const el = typeof target === "string" ? document.querySelector(target) : target;
  if (lenis) {
    lenis.scrollTo(el ?? target, { duration: 1.4, ...opts });
  } else if (typeof target === "number") {
    window.scrollTo({ top: target, behavior: reducedMotion ? "auto" : "smooth" });
  } else {
    el?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
  }
  // move keyboard focus to the section for screen reader / keyboard users
  if (el instanceof HTMLElement) {
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
  }
}

export const stopScroll = () => lenis?.stop();
export const resumeScroll = () => lenis?.start();

export { gsap, ScrollTrigger };
