import { createStore, useStore } from "../../lib/store.js";
import { discover } from "../../lib/discoveries.js";
import { sfx } from "../../audio/audioEngine.js";
import { at } from "../experience/World.jsx";

// An anonymous cardboard box in the archive aisle: an original, harmless detective-film clue.
// The painted box is the object; a quiet reading-view control opens the same note, so the
// discovery never depends on catching the corridor beat (V2 §5 ch. 04).
const boxStore = createStore(null); // null | "world" | "alt": which control opened the box
const toggle = (from) => {
  const opening = boxStore.get() !== from;
  if (opening) {
    discover("box");
    sfx("drawer");
  }
  boxStore.set(opening ? from : null);
};

function Note({ id }) {
  return (
    <div id={id} className="secret-note box-card" role="status">
      <p className="meta">Unlabelled box · no case number</p>
      <p>Inside: three half-finished side projects, a rubber duck, and a CSS file nobody dares to open. Case closed.</p>
      <button type="button" className="btn btn-quiet" onClick={() => boxStore.set(null)}>
        Close the box
      </button>
    </div>
  );
}

export default function BoxSecret() {
  const open = useStore(boxStore) === "world";
  // The painted box on the near-right stack. It is reachable in the corridor beat, before the
  // drawer of case files slides in over the lower frame (it arrives at t ≈ 0.2).
  return (
    <div className={`at box-secret js-only${open ? " is-open" : ""}`} style={at(1218, 650, 172, 102)} data-at="-0.2,0.19">
      <button type="button" className="hotspot box-token" aria-expanded={open} aria-controls="box-card" onClick={() => toggle("world")}>
        <span className="box-lid" aria-hidden="true" />
        <span className="hotspot-label">Open the anonymous box</span>
      </button>
      {open && <Note id="box-card" />}
    </div>
  );
}

/** Reading-view alternative: a plain button beside the project index. */
export function BoxInspect() {
  const open = useStore(boxStore) === "alt";
  return (
    <span className="box-inspect js-only">
      <button type="button" className="linklike" aria-expanded={open} aria-controls="box-card-alt" onClick={() => toggle("alt")}>
        Inspect the unlabelled box in the aisle
      </button>
      {open && <Note id="box-card-alt" />}
    </span>
  );
}
