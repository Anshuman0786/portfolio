import { useEffect, useRef } from "react";

export default function Cursor() {
  const cursorRef = useRef(null);
  const ringRef = useRef(null);

  useEffect(() => {
    const cursor = cursorRef.current;
    const ring = ringRef.current;
    let mx = 0,
      my = 0,
      rx = 0,
      ry = 0;
    let raf;

    const onMouseMove = (e) => {
      mx = e.clientX;
      my = e.clientY;
      cursor.style.transform = `translate(${mx - 6}px, ${my - 6}px)`;
    };
    document.addEventListener("mousemove", onMouseMove);

    function animateRing() {
      rx += (mx - rx - 18) * 0.14;
      ry += (my - ry - 18) * 0.14;
      ring.style.transform = `translate(${rx}px, ${ry}px)`;
      raf = requestAnimationFrame(animateRing);
    }
    animateRing();

    const panels = document.querySelectorAll(".panel");
    const onEnter = () => {
      ring.style.width = "56px";
      ring.style.height = "56px";
      ring.style.opacity = "0.3";
      ring.style.transform = `translate(${rx - 10}px, ${ry - 10}px)`;
    };
    const onLeave = () => {
      ring.style.width = "36px";
      ring.style.height = "36px";
      ring.style.opacity = "0.6";
    };
    panels.forEach((p) => {
      p.addEventListener("mouseenter", onEnter);
      p.addEventListener("mouseleave", onLeave);
    });

    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      cancelAnimationFrame(raf);
      panels.forEach((p) => {
        p.removeEventListener("mouseenter", onEnter);
        p.removeEventListener("mouseleave", onLeave);
      });
    };
  }, []);

  return (
    <>
      <div id="cursor" ref={cursorRef}></div>
      <div id="cursor-ring" ref={ringRef}></div>
    </>
  );
}
