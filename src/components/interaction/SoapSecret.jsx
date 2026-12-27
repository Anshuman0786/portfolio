import { useState } from "react";
import { discover } from "../../lib/discoveries.js";
import { sfx } from "../../audio/audioEngine.js";
import { at } from "../experience/World.jsx";

// A small red bar of soap left on the workbench: an original nod to a 1999 psychological drama.
// No characters, likeness or dialogue from the film.
export default function SoapSecret() {
  const [open, setOpen] = useState(false);
  return (
    // on the open desk between the mug and the keyboard (in frame at every aspect)
    <div className={`at soap-secret js-only${open ? " is-open" : ""}`} style={at(418, 682, 74, 42)} data-at="0,1.1" data-focus-dim>
      <button
        type="button"
        className="soap"
        aria-expanded={open}
        aria-controls="soap-card"
        onClick={() => {
          if (!open) {
            discover("soap");
            sfx("click");
          }
          setOpen(!open);
        }}
      >
        <span className="sr-only">Pick up the red bar of soap</span>
      </button>
      <div id="soap-card" className="secret-note soap-card" hidden={!open} role="status">
        <p className="meta">Workshop rule №1</p>
        <p>Don't talk about unfinished work. Ship it, then talk about it.</p>
        <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>
          Put it back
        </button>
      </div>
    </div>
  );
}
