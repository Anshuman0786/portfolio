import { useStore } from "../../lib/store.js";
import { focusStore, focusTarget, closeFocus } from "../../motion/focus.js";

// Viewport-space HUD (never moved by the camera): while an object is focused, a small labelled
// way back sits under the header. Escape does the same.
export default function FocusHud() {
  const f = useStore(focusStore);
  if (f.state === "story") return null;
  const label = focusTarget()?.backLabel ?? "Back to journey";
  return (
    <div className="focus-hud">
      <button type="button" className="btn" onClick={() => closeFocus()} disabled={f.state === "leaving"}>
        <span aria-hidden="true">←</span> {label}
      </button>
      <span className="meta focus-hint" aria-hidden="true">
        Esc
      </span>
    </div>
  );
}
