import { useState } from "react";
import { discover } from "../../lib/discoveries.js";
import { sfx } from "../../audio/audioEngine.js";

// A small red bar of soap left on the workbench: an original nod to a 1999 psychological drama.
// No characters, likeness or dialogue from the film.
export default function SoapSecret() {
  const [open, setOpen] = useState(false);
  return (
    <div className="on-art soap-secret js-only" style={{ "--ax": 0.155, "--ay": 0.835, "--aw": 0.05, "--ah": 0.06 }} data-at="0.1,0.9">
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
      <div id="soap-card" className="secret-card soap-card" hidden={!open} role="status">
        <p className="meta">Workshop rule №1</p>
        <p>Don't talk about unfinished work. Ship it, then talk about it.</p>
        <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>
          Put it back
        </button>
      </div>
    </div>
  );
}
