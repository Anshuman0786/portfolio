import { useEffect, useRef, useState } from "react";

// true while the element is on screen; with once=true it stays true after the first time
export default function useInView({ threshold = 0.15, once = false } = {}) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => {
        setInView(e.isIntersecting);
        if (once && e.isIntersecting) io.disconnect();
      },
      { threshold },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [threshold, once]);

  return [ref, inView];
}
