import { useRef, useState } from "react";
import { skills, film } from "../content.js";
import World, { at } from "../components/experience/World.jsx";
import Computer from "../components/interaction/Computer.jsx";
import Particles from "../components/experience/Particles.jsx";
import SoapSecret from "../components/interaction/SoapSecret.jsx";
import { useScene } from "../motion/timeline.js";
import Bridge from "../components/experience/Bridge.jsx";
import { openFocus, closeFocus, focusStore } from "../motion/focus.js";
import { isCine, motionStore } from "../motion/preferences.js";
import { useStore } from "../lib/store.js";
import { sfx } from "../audio/audioEngine.js";
import { CRT_GLASS, CRT_GLASS_CLIP } from "../motion/glass.js";

// Chapter 03: the CRT is centre stage. Clicking the monitor (or its power button) moves the
// camera into the real glass; the screen boots and stays attached to the painting throughout.
// The exit leaves the computer behind and passes through the dark arch at the back.
const TRACKS = {
  wake: [0.04, 0.2],
};
const SHOTS = [
  { t: 0, x: 836, y: 430, zoom: 1.0 },
  { t: 0.35, x: 836, y: 390, zoom: 1.05 },
  { t: 1, x: 900, y: 380, zoom: 1.08 },
];
// upright: from the bench lamp across to the machine, then on toward the arch
const SHOTS_PORTRAIT = [
  { t: 0, x: 330, y: 470, zoom: 1.0 },
  { t: 0.22, x: 832, y: 380, zoom: 1.0 },
  { t: 0.7, x: 832, y: 380, zoom: 1.0 },
  { t: 1, x: 1150, y: 380, zoom: 1.04 },
];
export const CRT_BEZEL = { x: 480, y: 75, width: 700, height: 555 };
// the tube face as painted: its true bounding box and curved outline (motion/glass.js). Everything
// the machine shows is laid out in this box and cut to this outline, in the painting's own
// coordinates, so it moves with the camera and never crosses onto the bezel.
const GLASS = CRT_GLASS;
const CLIP = { clipPath: CRT_GLASS_CLIP };
// upright, the camera goes on into the glass until the tube is the whole frame, and the machine's
// screen is laid out for the phone on top of it
const GLASS_CORE = { x: 731, y: 135, width: 200, height: 400 };

export default function Workshop() {
  const ref = useRef(null);
  const glassBtn = useRef(null);
  const [on, setOn] = useState(false);
  const [boot, setBoot] = useState(0);
  const focus = useStore(focusStore);
  const portrait = useStore(motionStore, (m) => m.portrait);
  useScene(ref, "workshop", TRACKS, { shots: SHOTS, shotsPortrait: SHOTS_PORTRAIT, land: 0.3 });
  const focused = focus.id === "crt" && focus.state !== "story";

  const powerOn = (opener) => {
    sfx("power");
    if (!isCine()) {
      setOn(true);
      setBoot((n) => n + 1);
      return;
    }
    openFocus({
      id: "crt",
      scene: "workshop",
      stage: ref.current.querySelector(".stage"),
      surface: ref.current.querySelector(portrait ? ".crt-sheet" : ".crt-screen"),
      rect: portrait ? GLASS_CORE : CRT_BEZEL,
      maxZoom: portrait ? 3.2 : 2,
      padding: portrait ? 0 : 24,
      top: portrait ? 0 : 44,
      opener: opener ?? glassBtn.current,
      backLabel: "Back to room",
      onEntered: () => {
        setOn(true);
        setBoot((n) => n + 1);
      },
      onLeave: () => setOn(false),
      onExit: () => setOn(false),
    });
  };
  const powerOff = () => {
    sfx("power");
    setOn(false);
    if (focused) closeFocus();
    else requestAnimationFrame(() => glassBtn.current?.focus({ preventScroll: true }));
  };

  return (
    <section id="workshop" ref={ref} className={`scene scene-workshop${on ? " is-on" : ""}`} aria-labelledby="workshop-title">
      <div className="stage">
        <World
          plate="workshop"
          layers={[{ name: "bench", depth: 0.06 }]}
          art={
            <>
              <span className="light desk-lamp" style={at(200, 180, 330, 330)} aria-hidden="true" />
              {/* dust in the lamp's light, and only there */}
              <span className="at lamp-motes" style={at(150, 250, 430, 400)} aria-hidden="true">
                <Particles kind="motes" />
              </span>
              {/* phosphor glow lives inside the glass only */}
              <span className="at crt-glow" style={at(...GLASS, CLIP)} aria-hidden="true" />
              <span className="at crt-led" style={at(1040, 591, 18, 9)} aria-hidden="true" />
              {/* the CRT is the hit target: the glass while off, the power button always */}
              <button
                ref={glassBtn}
                type="button"
                className="at hotspot crt-hit js-only"
                style={at(...GLASS)}
                onClick={(e) => powerOn(e.currentTarget)}
                hidden={on || focused}
                data-focus-dim
              >
                <span className="hotspot-label">Use the computer</span>
              </button>
              <button
                type="button"
                className="at hotspot crt-power js-only"
                style={at(1068, 568, 50, 48)}
                aria-pressed={on}
                onClick={(e) => (on || focused ? powerOff() : powerOn(e.currentTarget))}
              >
                <span className="hotspot-label">{on ? "Power off" : "Power on"}</span>
              </button>
              {/* the floppy drive: a shortcut to the case files */}
              <a className="at hotspot floppy js-only" style={at(908, 664, 194, 44)} href="#archives" data-focus-dim>
                <span className="hotspot-label">Case files: to the archives</span>
              </a>
            </>
          }
        >
          <div className="surface crt-screen js-only" style={at(...GLASS, CLIP)}>
            {!portrait && <Computer on={on} onPowerOff={powerOff} focusKey={boot} />}
            {!on && <p className="crt-standby" aria-hidden="true">{focused ? "" : "▮ standby"}</p>}
          </div>
          <SoapSecret />
        </World>
        {portrait && (
          <div className="crt-sheet js-only" hidden={!on}>
            <Computer on={on} onPowerOff={powerOff} focusKey={boot} />
          </div>
        )}
        <div className="scene-copy workshop-copy" data-focus-dim>
          <p className="meta">Chapter 03</p>
          <h2 id="workshop-title">{film.workshop.heading}</h2>
          <p className="lead">{film.workshop.lead}</p>
          <div className="bench-note on-paper">
            <p className="meta">Bench note · what the workshop runs on</p>
            <dl className="skill-groups">
              {skills.map((g) => (
                <div key={g.group}>
                  <dt>{g.group}</dt>
                  <dd>{g.items.join(" · ")}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <Bridge id="arch" />
      </div>
    </section>
  );
}
