import { useRef } from "react";
import { boxNote } from "../../content.js";
import { createStore, useStore } from "../../lib/store.js";
import { discover } from "../../lib/discoveries.js";
import { sfx } from "../../audio/audioEngine.js";
import { at } from "../experience/World.jsx";
import { media } from "../../lib/media.js";
import { ART_W, ART_H } from "../../motion/camera.js";
import { openFocus, closeFocus } from "../../motion/focus.js";
import { isCine } from "../../motion/preferences.js";
import { scrollToScene } from "../../motion/timeline.js";

// The unlabelled cardboard box on the near-right stack of the archive aisle: a small story
// object, optional, and not a card laid over the painting.
// The box is the painted box. Its lid is the painting's own lid (measured on desktop/archives.webp, the
// same pixels, cut to the lid's outline) hung on its rear edge; under it is the dark inside of the
// box; a slip of paper stands in the box and is hidden by the painted front wall until it is
// lifted. Clicking the box (or the plain link beside the project index) brings the camera to it,
// the lid swings up, the note rises to be read; leaving reverses it.
// In the reading layout (no camera) the same note opens as plain text beside the index.
const BOX_NOTE = boxNote;
const LID = [1218, 650, 160, 40]; // the lid's bounding box in the painting
// the lid's silhouette in % of that box: its thin top face, its front band and its left side band
const LID_SHAPE = "polygon(0% 12%, 51% 2%, 99.4% 17%, 99.4% 95%, 27.5% 97.5%, 0% 72%)";
const FOCUS = { x: 1150, y: 572, width: 300, height: 236 };
const NOTE = [1272, 606, 96, 83]; // the slot the note rises in: its foot is the front wall's top edge

const boxStore = createStore(null); // null | "world" (on the painted box) | "alt" (reading view)
const lidStyle = {
  ...at(...LID),
  clipPath: LID_SHAPE,
  backgroundImage: `url(${media.desktop("archives")})`,
  backgroundSize: `${(ART_W / LID[2]) * 100}% ${(ART_H / LID[3]) * 100}%`,
  backgroundPosition: `${(LID[0] / (ART_W - LID[2])) * 100}% ${(LID[1] / (ART_H - LID[3])) * 100}%`,
};

let hitRef = null; // the painted box's control, for the index link to hand over to
function openOnPainting(opener) {
  const hit = hitRef;
  if (!hit) return;
  discover("box");
  openFocus({
    id: "box",
    scene: "archives",
    stage: hit.closest(".stage"),
    surface: hit.closest(".box-secret"),
    rect: FOCUS,
    maxZoom: 3.2,
    padding: 28,
    opener: opener ?? hit,
    backLabel: "Back to the aisle",
    onEntered: () => {
      boxStore.set("world");
      sfx("drawer"); // cardboard: one low thud as the lid goes up
    },
    onLeave: () => boxStore.set(null),
    onExit: () => boxStore.set(null),
  });
}

export default function BoxSecret() {
  const open = useStore(boxStore) === "world";
  const hit = useRef(null);
  return (
    <div className={`box-secret js-only${open ? " is-open" : ""}`}>
      <span className="at box-inside" style={{ ...at(...LID), clipPath: LID_SHAPE }} aria-hidden="true" />
      <div className="at box-slot" style={at(...NOTE)}>
        <p id="box-card" className="box-note" role="status" aria-hidden={!open}>
          {open && BOX_NOTE}
        </p>
      </div>
      <span className="at box-flap" style={lidStyle} aria-hidden="true" />
      <button
        ref={(el) => {
          hit.current = el;
          hitRef = el;
        }}
        type="button"
        className="at hotspot box-token"
        style={at(1216, 646, 166, 122)}
        aria-expanded={open}
        aria-controls="box-card"
        data-at="-0.2,0.19"
        onClick={(e) => (open ? closeFocus() : openOnPainting(e.currentTarget))}
      >
        <span className="hotspot-label">{open ? "Close the box" : "Open the unlabelled box"}</span>
      </button>
    </div>
  );
}

/** Beside the project index: a plain, always-available way to the same box. */
export function BoxInspect() {
  const state = useStore(boxStore);
  const alt = state === "alt";
  const inspect = (e) => {
    const opener = e.currentTarget;
    if (!isCine()) {
      // reading layout: there is no camera to move, so the note opens here as text
      if (!alt) {
        discover("box");
        sfx("drawer");
      }
      return boxStore.set(alt ? null : "alt");
    }
    if (state === "world") return closeFocus();
    // walk back up the aisle to where the box stands, then go to it
    scrollToScene("archives", 0.08);
    setTimeout(() => openOnPainting(opener), 420);
  };
  return (
    <span className="box-inspect js-only">
      <button type="button" className="linklike" aria-expanded={alt || state === "world"} aria-controls={alt ? "box-card-alt" : "box-card"} onClick={inspect}>
        Inspect the unlabelled box in the aisle
      </button>
      {alt && (
        <span id="box-card-alt" className="secret-note box-card" role="status">
          <span className="meta">Unlabelled box · no case number</span>
          <span className="box-card-text">A slip of paper inside reads: “{BOX_NOTE}”</span>
          <button type="button" className="btn btn-quiet" onClick={() => boxStore.set(null)}>
            Close the box
          </button>
        </span>
      )}
    </span>
  );
}
