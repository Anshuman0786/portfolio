import { useState } from "react";
import { discover } from "../../lib/discoveries.js";
import { sfx } from "../../audio/audioEngine.js";
import { at } from "../experience/World.jsx";

// An anonymous cardboard box in the archive aisle: an original, harmless detective-film clue.
export default function BoxSecret() {
  const [open, setOpen] = useState(false);
  // The painted box on the near-right stack. It is reachable in the corridor beat, before the
  // drawer of case files slides in over the lower frame (it arrives at t ≈ 0.2).
  return (
    <div className={`at box-secret js-only${open ? " is-open" : ""}`} style={at(1218, 650, 172, 102)} data-at="-0.2,0.19">
      <button
        type="button"
        className="hotspot box-token"
        aria-expanded={open}
        aria-controls="box-card"
        onClick={() => {
          if (!open) {
            discover("box");
            sfx("drawer");
          }
          setOpen(!open);
        }}
      >
        <span className="box-lid" aria-hidden="true" />
        <span className="hotspot-label">Open the anonymous box</span>
      </button>
      <div id="box-card" className="secret-note box-card" hidden={!open} role="status">
        <p className="meta">Unlabelled box · no case number</p>
        <p>Inside: three half-finished side projects, a rubber duck, and a CSS file nobody dares to open. Case closed.</p>
        <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>
          Close the box
        </button>
      </div>
    </div>
  );
}
