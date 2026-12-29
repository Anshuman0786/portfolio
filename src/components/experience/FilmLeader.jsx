import { useEffect, useRef, useState } from "react";
import { useStore, session, KEYS } from "../../lib/store.js";
import { experienceStore, enterStory } from "../../lib/experience.js";
import { startLoading, watchPage } from "../../lib/loading.js";
import { isReduced, motionStore } from "../../motion/preferences.js";
import { audioStore, playLeader, stopLeader } from "../../audio/audioEngine.js";
import { canDraw3D } from "../../world3d/state.js";

// The film leader: the original mechanical 3–2–1, kept as "Replay opening". It is no longer an
// entry page: nobody has to click anything to enter. The story opens by itself behind the loading
// screen (lib/loading.js), muted; the countdown plays only when asked for, with its sound if the
// visitor has sound on. Timings follow the brief:
//   0–300 fade to leader · 300–1300 "3" · 1300–2300 "2" · 2300–3300 "1" · 3300–3550 gate · fade
const GATE = 3300;
const END = 3550;

export default function FilmLeader() {
  const state = useStore(experienceStore, (s) => s.state);
  const cine = useStore(motionStore, (m) => m.cine);
  const dialog = useRef(null);
  const [digit, setDigit] = useState(3);
  const [phase, setPhase] = useState("fade"); // fade | count | gate
  const raf = useRef(0);
  const visible = state === "leader";

  // boot: say the app is running (index.html's failsafe stops waiting) and start the loading
  // screen's watch on what this cut shows first. Where the 3D world will be the opening shot it
  // reports its own parts (World3D.jsx); otherwise the painting is what is waited for.
  useEffect(() => {
    window.__unfinishedBooted = true;
    session.set(KEYS.intro, "1");
    const world = motionStore.get().cine && canDraw3D();
    if (startLoading(world ? { fonts: 0.06, pictures: 0.06, code: 0.1, geometry: 0.26, textures: 0.3, shaders: 0.14, frame: 0.08 } : { fonts: 0.35, pictures: 0.65 })) {
      watchPage(world ? [".wanderer-figure img"] : [".world-wanderer .plate-img", ".wanderer-figure img"]);
    } else {
      enterStory(false);
      document.documentElement.classList.remove("intro-pending");
    }
    const onShow = (e) => e.persisted && finish(false);
    addEventListener("pageshow", onShow);
    return () => removeEventListener("pageshow", onShow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // modal open/close follows the experience state
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (visible && !d.open) d.showModal();
    if (!visible && d.open) d.close();
  }, [visible]);

  // countdown on the monotonic clock; the CSS sweep turns once per second
  useEffect(() => {
    if (state !== "leader") return undefined;
    if (isReduced()) return finish(false);
    const t0 = performance.now(); // the same clock the audio cues are scheduled on
    if (audioStore.get().on) playLeader(t0);
    setPhase("fade");
    setDigit(3);
    const loop = (now) => {
      const t = now - t0;
      if (t >= END) return finish(true);
      setPhase(t < 300 ? "fade" : t < GATE ? "count" : "gate");
      setDigit(t < 1300 ? 3 : t < 2300 ? 2 : 1);
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  function finish(animate) {
    cancelAnimationFrame(raf.current);
    stopLeader();
    enterStory(animate && !isReduced());
  }
  const skip = () => finish(false);
  void cine;

  return (
    <dialog
      ref={dialog}
      className={`film-overlay state-${state} phase-${phase}`}
      aria-label="Film countdown"
      onCancel={(e) => {
        e.preventDefault();
        skip();
      }}
    >
      {state === "leader" && (
        <div className="leader">
          <div className="leader-ring" aria-hidden="true">
            <span className="leader-sweep" />
            <span className="leader-cross" />
            <span className="leader-digit">{phase === "gate" ? "" : digit}</span>
          </div>
          <p className="sr-only" aria-live="off">
            Countdown
          </p>
          <button type="button" className="btn leader-skip" onClick={skip}>
            Skip
          </button>
        </div>
      )}
    </dialog>
  );
}
