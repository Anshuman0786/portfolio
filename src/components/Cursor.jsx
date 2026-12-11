import { useEffect, useRef } from "react";
import "./Cursor.css";

// dot follows the mouse exactly, ring trails behind and grows over panels
export default function Cursor() {
  const dotRef = useRef(null);
  const ringRef = useRef(null);

  useEffect(() => {
    if (!matchMedia("(pointer: fine)").matches) return; // touch screens: no custom cursor
    const dot = dotRef.current;
    const ring = ringRef.current;
    let mx = 0, my = 0, rx = 0, ry = 0, raf;

    const onMove = (e) => {
      mx = e.clientX;
      my = e.clientY;
      dot.style.transform = `translate(${mx - 6}px, ${my - 6}px)`;
      ring.classList.toggle("big", !!e.target.closest?.(".panel"));
    };
    const follow = () => {
      const r = ring.offsetWidth / 2;
      rx += (mx - rx) * 0.14;
      ry += (my - ry) * 0.14;
      ring.style.transform = `translate(${rx - r}px, ${ry - r}px)`;
      raf = requestAnimationFrame(follow);
    };

    document.addEventListener("mousemove", onMove);
    follow();
    return () => {
      document.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <>
      <div id="cursor" ref={dotRef} />
      <div id="cursor-ring" ref={ringRef} />
    </>
  );
}
