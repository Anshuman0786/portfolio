import { useEffect, useRef, useState } from "react";
import "./RunnerStrip.css";

const STANDING_MS = 5000;
const IDLE_MS = 5000;
const SIT_MS = 5000;
const SLEEP_MS = 5000;
const FADE_MS = 300;
const CHAR_WIDTH = 80;

const FRAMES = [
  "/images/frame1.png",
  "/images/frame2.png",
  "/images/frame3.png",
  "/images/frame4.png",
  "/images/frame5.png",
  "/images/frame6.png",
  "/images/frame7.png",
  "/images/frame8.png",
];

const PHASE_IMAGES = [
  "/images/RUNNER-Standing.png",
  "/images/RUNNER-IDLE.png",
  "/images/RUNNER-SIT.png",
  "/images/RUNNER-SLEEP.png",
];

const ALL_IMAGES = [...FRAMES, ...PHASE_IMAGES];

const computeX = () => {
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  const pct = scrollable > 0 ? window.scrollY / scrollable : 0;
  return pct * (window.innerWidth - CHAR_WIDTH);
};

const SECTION_BG = {
  hero: "#fefae0",
  panels: "#fefae0",
  react: "#1a0505",
  vscode: "#020d1f",
  github: "#0a0a0a",
  javascript: "#0d0b00",
};

const SECTION_BORDER = {
  hero: "rgba(0,0,0,0.06)",
  panels: "rgba(0,0,0,0.06)",
  react: "rgba(255,100,50,0.2)",
  vscode: "rgba(30,120,255,0.2)",
  github: "rgba(150,100,255,0.2)",
  javascript: "rgba(255,220,0,0.2)",
};

export default function RunnerStrip() {
  const [frameIdx, setFrameIdx] = useState(0);
  const [phase, setPhase] = useState("standing"); // standing | running | idle | sit | sleep
  const [visible, setVisible] = useState(true);
  const [xPos, setXPos] = useState(0);
  const [activeSection, setActiveSection] = useState("hero");
  const [isLoaded, setIsLoaded] = useState(false);

  const lastScrollY = useRef(0);
  const standingTimerRef = useRef(null);
  const idleTimerRef = useRef(null);
  const sitTimerRef = useRef(null);
  const sleepTimerRef = useRef(null);
  const fadeTimeoutRef = useRef(null);

  const clearAllTimers = () => {
    clearTimeout(standingTimerRef.current);
    clearTimeout(idleTimerRef.current);
    clearTimeout(sitTimerRef.current);
    clearTimeout(sleepTimerRef.current);
  };

  const fadeTo = (next) => {
    setVisible(false);
    clearTimeout(fadeTimeoutRef.current);
    fadeTimeoutRef.current = setTimeout(() => {
      setPhase(next);
      setVisible(true);
    }, FADE_MS);
  };

  const scheduleInactivityChain = () => {
    standingTimerRef.current = setTimeout(() => {
      fadeTo("standing");

      idleTimerRef.current = setTimeout(() => {
        fadeTo("idle");

        sitTimerRef.current = setTimeout(() => {
          fadeTo("sit");

          sleepTimerRef.current = setTimeout(() => {
            fadeTo("sleep");
          }, SLEEP_MS);
        }, SIT_MS);
      }, IDLE_MS);
    }, STANDING_MS);
  };

  // preload every frame once so the strip never animates on a half-downloaded image
  useEffect(() => {
    let loadedCount = 0;
    const markLoaded = () => {
      loadedCount++;
      if (loadedCount === ALL_IMAGES.length) setIsLoaded(true);
    };
    ALL_IMAGES.forEach((url) => {
      const img = new Image();
      img.onload = markLoaded;
      img.onerror = markLoaded; // don't block forever on a missing/broken file
      img.src = url;
    });
  }, []);

  useEffect(() => {
    if (!isLoaded) return undefined;

    const onScroll = () => {
      const currentScroll = window.scrollY;

      setXPos(computeX());
      clearAllTimers();
      clearTimeout(fadeTimeoutRef.current);
      setVisible(true);
      setPhase("running");

      if (currentScroll > lastScrollY.current) {
        setFrameIdx((prev) => (prev + 1) % FRAMES.length);
      } else {
        setFrameIdx((prev) => (prev - 1 + FRAMES.length) % FRAMES.length);
      }
      lastScrollY.current = currentScroll;

      scheduleInactivityChain();
    };

    window.addEventListener("scroll", onScroll);

    return () => {
      window.removeEventListener("scroll", onScroll);
      clearAllTimers();
      clearTimeout(fadeTimeoutRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded]);

  useEffect(() => {
    const sections = document.querySelectorAll("[data-section]");
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.dataset.section);
          }
        });
      },
      { threshold: 0.5 },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, []);

  const src = !isLoaded
    ? "/images/RUNNER-Standing.png"
    : phase === "running"
      ? FRAMES[frameIdx]
      : phase === "standing"
        ? "/images/RUNNER-Standing.png"
        : phase === "idle"
          ? "/images/RUNNER-IDLE.png"
          : phase === "sit"
            ? "/images/RUNNER-SIT.png"
            : "/images/RUNNER-SLEEP.png";

  return (
    <div
      className="runner-strip"
      style={{
        backgroundColor: SECTION_BG[activeSection] || SECTION_BG.hero,
        borderBottomColor: SECTION_BORDER[activeSection] || SECTION_BORDER.hero,
      }}
    >
      <img
        src={src}
        alt=""
        height={48}
        className="runner-character"
        style={{ opacity: visible ? 1 : 0, left: `${xPos}px` }}
      />
      {phase === "sleep" && (
        <div className="zzz" style={{ left: `${xPos}px` }}>
          <span>Z</span>
          <span>Z</span>
          <span>Z</span>
        </div>
      )}
    </div>
  );
}
