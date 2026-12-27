import { useEffect, useRef, useState } from "react";
import { isReduced } from "../../motion/preferences.js";
import Terminal from "./Terminal.jsx";
import ArcadeScreen from "./ArcadeScreen.jsx";

// The workshop computer's screen, rendered inside the painted CRT glass (V2 §5 ch. 03).
// off → boot (≤ 800 ms, skippable) → desktop with two programs: Terminal and Arcade.
// The parent decides when the machine is on (the camera has travelled into the glass).
const BOOT = ["WORKSHOP/OS 1.0", "memory check . . . ok", "mounting /home/anshuman . . . ok", "ready."];

export default function Computer({ on, onPowerOff, focusKey = 0 }) {
  const [mode, setMode] = useState("off"); // off | boot | desktop | terminal | arcade
  const [shown, setShown] = useState(0);
  const firstIcon = useRef(null);

  useEffect(() => {
    if (!on) {
      setMode("off");
      return undefined;
    }
    if (isReduced()) {
      setShown(BOOT.length);
      setMode("desktop");
      return undefined;
    }
    setMode("boot");
    setShown(0);
    const timers = BOOT.map((_, i) => setTimeout(() => setShown(i + 1), 140 + i * 160));
    timers.push(setTimeout(() => setMode((m) => (m === "boot" ? "desktop" : m)), 800));
    return () => timers.forEach(clearTimeout);
  }, [on, focusKey]);

  useEffect(() => {
    if (mode === "desktop") firstIcon.current?.focus({ preventScroll: true });
  }, [mode]);

  // Escape inside a program returns to the desktop first; the room is one more Escape away
  const onKeyDown = (e) => {
    if (e.key === "Escape" && (mode === "terminal" || mode === "arcade") && !e.defaultPrevented) {
      e.preventDefault();
      e.stopPropagation();
      setMode("desktop");
    }
  };

  if (mode === "off") return null;
  return (
    <div className={`os os-${mode}`} onKeyDown={onKeyDown}>
      {mode === "boot" && (
        <button type="button" className="os-boot" onClick={() => setMode("desktop")} aria-label="Skip start-up">
          {BOOT.slice(0, shown).map((l) => (
            <span key={l}>{l}</span>
          ))}
          <span className="caret" aria-hidden="true" />
        </button>
      )}
      {mode === "desktop" && (
        <div className="os-desktop">
          <p className="os-bar">
            <span>WORKSHOP/OS</span>
            <span className="meta">tty1 · anshuman</span>
          </p>
          <div className="os-icons" role="group" aria-label="Programs">
            <button ref={firstIcon} type="button" className="os-icon" onClick={() => setMode("terminal")}>
              <span className="os-glyph" aria-hidden="true">
                &gt;_
              </span>
              <span>Terminal</span>
              <small>whoami, skills, projects…</small>
            </button>
            <button type="button" className="os-icon" onClick={() => setMode("arcade")}>
              <span className="os-glyph" aria-hidden="true">
                ▦
              </span>
              <span>Arcade</span>
              <small>four small original games</small>
            </button>
          </div>
          <p className="os-foot">
            <button type="button" className="crt-btn" onClick={onPowerOff}>
              Power off
            </button>
          </p>
        </div>
      )}
      {mode === "terminal" && <Terminal onExit={() => setMode("desktop")} onArcade={() => setMode("arcade")} autoFocus />}
      {mode === "arcade" && <ArcadeScreen hostId="crt" active={on} onBack={() => setMode("desktop")} backLabel="Desktop" />}
    </div>
  );
}
