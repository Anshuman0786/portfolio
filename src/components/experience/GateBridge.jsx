import { useEffect } from "react";
import { gatePlates, onGateReady } from "../../motion/gateCanvas.js";
import { canDraw3D } from "../../world3d/state.js";

// 01 → 02 in the wide film: the canvas the journey to the notebook is drawn on between the
// desert's own painting and the desk's (motion/gate.js). It lies over the outgoing stage and is
// shown and painted only by that seam (motion/transitions.js). Its three paintings are fetched
// and decoded while the visitor is still on the opening shot.
export default function GateBridge() {
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 600));
    const cancel = window.cancelIdleCallback ?? clearTimeout;
    // where the real-time world can run it films this seam, and these three paintings are only
    // fetched if it fails (the seam asks for them itself then)
    const id = idle(() => canDraw3D() || gatePlates());
    // a visitor already part-way through the seam when they arrive: play the frame they are on
    const off = onGateReady(() => window.dispatchEvent(new Event("scroll")));
    return () => {
      cancel(id);
      off();
    };
  }, []);
  return <canvas className="gate-reel" data-prop="gate" aria-hidden="true" />;
}
