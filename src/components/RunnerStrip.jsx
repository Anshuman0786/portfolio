import { useEffect, useRef, useState } from "react";
import "./RunnerStrip.css";

const CHAR_WIDTH = 80;
const STEP_MS = 5000; // time between each "bored" pose after scrolling stops
const FADE_MS = 300;

const RUN_FRAMES = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `/images/frame${n}.webp`);
const IDLE_PHASES = ["standing", "idle", "sit", "sleep"]; // played in order once scrolling stops
const POSE = Object.fromEntries(IDLE_PHASES.map((p) => [p, `/images/runner-${p}.webp`]));

// preload all sprites (≈4 KB each) so running never flickers
[...RUN_FRAMES, ...Object.values(POSE)].forEach((src) => (new Image().src = src));

// character's x position follows how far down the page you are
const scrollX = () => {
  const max = document.documentElement.scrollHeight - innerHeight;
  return max > 0 ? (scrollY / max) * (innerWidth - CHAR_WIDTH) : 0;
};

export default function RunnerStrip() {
  const [phase, setPhase] = useState("standing"); // "running" or one of IDLE_PHASES
  const [frame, setFrame] = useState(0);
  const [x, setX] = useState(0);
  const [faded, setFaded] = useState(false);
  const [section, setSection] = useState("hero");
  const timer = useRef(null);

  // scrolling: run (frame forward/back with scroll direction), then after a pause walk through idle poses
  useEffect(() => {
    let lastY = scrollY;

    const playIdle = (i) => {
      timer.current = setTimeout(() => {
        setFaded(true);
        timer.current = setTimeout(() => {
          setPhase(IDLE_PHASES[i]);
          setFaded(false);
          if (i + 1 < IDLE_PHASES.length) playIdle(i + 1);
        }, FADE_MS);
      }, STEP_MS);
    };

    const onScroll = () => {
      const dir = scrollY > lastY ? 1 : -1;
      lastY = scrollY;
      clearTimeout(timer.current);
      setX(scrollX());
      setFaded(false);
      setPhase("running");
      setFrame((f) => (f + dir + RUN_FRAMES.length) % RUN_FRAMES.length);
      playIdle(0);
    };

    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      removeEventListener("scroll", onScroll);
      clearTimeout(timer.current);
    };
  }, []);

  // strip color matches whichever section is on screen (colors in RunnerStrip.css)
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setSection(e.target.dataset.section)),
      { threshold: 0.5 },
    );
    document.querySelectorAll("[data-section]").forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  return (
    <div className="runner-strip" data-active={section}>
      <img
        src={phase === "running" ? RUN_FRAMES[frame] : POSE[phase]}
        alt=""
        className="runner-character"
        style={{ opacity: faded ? 0 : 1, left: x }}
      />
      {phase === "sleep" && (
        <div className="zzz" style={{ left: x }}>
          <span>Z</span><span>Z</span><span>Z</span>
        </div>
      )}
    </div>
  );
}
