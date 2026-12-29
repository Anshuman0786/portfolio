import { useEffect, useState } from "react";
import { useStore } from "../../lib/store.js";
import { qualityStore, setQualityChoice, canDraw3D } from "../../world3d/state.js";

// Graphics quality for the real-time world of chapters 01 → 02: Auto (adapts to the frame rate),
// or a fixed Low, Medium or High. Shown only where that world can run. `className` styles the
// buttons the way the menu it sits in styles its own.
const LEVELS = ["auto", "low", "medium", "high"];
const NAME = { auto: "Auto", low: "Low", medium: "Medium", high: "High" };
export default function GraphicsSetting({ className = "btn" }) {
  const { choice, current } = useStore(qualityStore);
  const [able, setAble] = useState(false);
  useEffect(() => setAble(canDraw3D()), []);
  if (!able) return null;
  return (
    <div className="setting setting-graphics" role="group" aria-label="Graphics quality">
      <span className="setting-label meta">Graphics</span>
      {LEVELS.map((l) => (
        <button key={l} type="button" className={className} aria-pressed={choice === l} onClick={() => setQualityChoice(l)}>
          {NAME[l]}
          {l === "auto" && choice === "auto" && current ? ` · ${NAME[current]}` : ""}
        </button>
      ))}
    </div>
  );
}
