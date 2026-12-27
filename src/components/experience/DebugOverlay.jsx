import { useEffect, useState } from "react";
import { getScene, viewport } from "../../motion/timeline.js";
import { chapterStore } from "../../motion/timeline.js";
import { focusStore } from "../../motion/focus.js";
import { addLoop } from "../../motion/frame.js";
import { useStore } from "../../lib/store.js";

// Development-only source-coordinate overlay (V2 §8). Imported behind import.meta.env.DEV, so
// production builds never contain it; enable with ?debug. It outlines every art-anchored element
// (hit targets, surfaces) through the same camera, and shows shot / progress / focus.
export default function DebugOverlay() {
  const [on] = useState(() => typeof location !== "undefined" && /[?&]debug\b/.test(location.search));
  const chapter = useStore(chapterStore);
  const focus = useStore(focusStore);
  const [info, setInfo] = useState("");
  useEffect(() => {
    if (!on) return undefined;
    document.documentElement.classList.add("debug");
    const stop = addLoop(() => {
      const s = getScene(chapterStore.get().id);
      if (!s) return;
      const c = s.cam;
      const { vw, vh } = viewport();
      setInfo(
        `${s.id} t=${(s.t ?? 0).toFixed(3)} q=${(s.q ?? 0).toFixed(3)} ${vw}×${vh}` +
          (c ? ` k=${c.k.toFixed(3)} tx=${c.tx.toFixed(0)} ty=${c.ty.toFixed(0)}` : ""),
      );
    });
    return () => {
      stop();
      document.documentElement.classList.remove("debug");
    };
  }, [on]);
  if (!on) return null;
  return (
    <div className="debug-hud" aria-hidden="true">
      {info} · active={chapter.id} · focus={focus.state}:{focus.id ?? "-"}
    </div>
  );
}
