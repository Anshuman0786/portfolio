import { useState } from "react";
import { discover } from "../../lib/discoveries.js";
import { sfx } from "../../audio/audioEngine.js";

// An anonymous cardboard box in the archive aisle: an original, harmless detective-film clue.
export default function BoxSecret() {
  const [open, setOpen] = useState(false);
  // live only until the file cards slide over it (they arrive at t≈0.16)
  return (
    <div className="on-art box-secret js-only" style={{ "--ax": 0.7, "--ay": 0.66, "--aw": 0.07, "--ah": 0.12 }} data-at="0,0.15">
      <button
        type="button"
        className="token box-token"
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
        <span className="token-dot" aria-hidden="true" />
        <span className="sr-only">Open the anonymous box</span>
      </button>
      <div id="box-card" className="secret-card box-card" hidden={!open} role="status">
        <p className="meta">Unlabelled box · no case number</p>
        <p>Inside: three half-finished side projects, a rubber duck, and a CSS file nobody dares to open. Case closed.</p>
        <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>
          Close the box
        </button>
      </div>
    </div>
  );
}
