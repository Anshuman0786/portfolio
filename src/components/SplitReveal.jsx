import { createElement, useEffect, useRef } from "react";
import { SplitText } from "gsap/SplitText";
import { gsap, reducedMotion } from "../lib/motion.js";

gsap.registerPlugin(SplitText);

// Heading whose lines slide up from behind a mask when scrolled into view.
// Text stays real, selectable text; screen readers get the original string (aria-label on the parent).
export default function SplitReveal({ as = "h2", className = "", children, delay = 0, start = "top 85%", ...rest }) {
  const ref = useRef(null);

  useEffect(() => {
    if (reducedMotion) return;
    let split;
    const ctx = gsap.context(() => {
      split = SplitText.create(ref.current, {
        type: "lines",
        mask: "lines",
        linesClass: "split-line",
        autoSplit: true,
        onSplit: (self) =>
          gsap.from(self.lines, {
            yPercent: 110,
            duration: 1.1,
            stagger: 0.09,
            delay,
            ease: "expo.out",
            scrollTrigger: { trigger: ref.current, start, once: true },
          }),
      });
    }, ref);
    return () => {
      ctx.revert();
      split?.revert();
    };
  }, [delay, start]);

  return createElement(as, { ref, className, ...rest }, children);
}
