import { useEffect, useRef, useState } from "react";
import { media } from "../../lib/media.js";
import { discover } from "../../lib/discoveries.js";
import { isReduced } from "../../motion/preferences.js";
import { sfx } from "../../audio/audioEngine.js";

// Optional homage: a warm alternate desert light and an original caption. Not the film's
// costume, score or shots. The scarf loop is the kit's genuine 10-frame GIF, shown small.
export default function ScarfSecret() {
  const [open, setOpen] = useState(false);
  const [still, setStill] = useState(false);
  const button = useRef(null);

  useEffect(() => {
    const stage = button.current?.closest(".stage");
    stage?.classList.toggle("is-gaib", open);
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && close();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open]);

  const toggle = () => {
    if (open) return close();
    setStill(isReduced());
    discover("scarf");
    sfx("click");
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  };

  return (
    <div className="scarf-secret js-only" data-at="-0.2,0.7">
      <button
        ref={button}
        type="button"
        className="token scarf-token"
        aria-expanded={open}
        aria-controls="scarf-card"
        onClick={toggle}
      >
        <span className="token-dot" aria-hidden="true" />
        <span className="sr-only">Inspect the wanderer's scarf</span>
      </button>
      <div id="scarf-card" className="secret-note scarf-card" hidden={!open} role="status">
        {open && (
          <img
            src={media.character(still ? "wanderer-figure.webp" : "wanderer-scarf-wind.gif")}
            width={still ? 120 : 176}
            height={still ? 180 : 176}
            alt="The wanderer, scarf lifting in the wind"
          />
        )}
        <div>
          <p className="meta">Lisan al-Gaib?</p>
          <p>No prophecy here. Just someone who keeps walking toward the next build.</p>
          <button type="button" className="btn btn-quiet" onClick={close}>
            Let the wind settle
          </button>
        </div>
      </div>
    </div>
  );
}
