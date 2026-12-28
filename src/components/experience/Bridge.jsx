import { media } from "../../lib/media.js";
import { PLATES, DOOR, DOOR_PATH, DOOR_LEAVES, percentPoints } from "../../motion/bridges.js";

// A bridge shot: a painting that exists to join this chapter to the next. It lies over the
// outgoing stage, in its own pixels, and is shown and moved only by that chapter's seam
// (motion/transitions.js); the rest of the time it is not there.
const SOURCES = {
  ...Object.fromEntries(Object.entries(PLATES).map(([id, p]) => [id, { ...p, src: media.transition(p.file) }])),
};
const whole = (p) => [0, 0, p.W, p.H];

export default function Bridge({ id }) {
  const p = SOURCES[id];
  const img = { src: p.src, width: p.W, height: p.H, loading: "lazy", decoding: "async", alt: "", draggable: "false" };
  return (
    <div className={`bridge bridge-${id}`} data-prop="bridge" aria-hidden="true">
      <div className="bridge-plate" data-prop="bridgePlate" style={{ width: p.W, height: p.H }}>
        <img {...img} />
        {id === "door" && (
          <>
            {/* behind the leaves, the doorway's own dark; then the two leaves, each the painted
                door's own half, hung on its outer edge */}
            <span className="bridge-void" data-prop="bridgeVoid" style={{ clipPath: `polygon(${percentPoints(DOOR_PATH, whole(p))})` }} />
            {DOOR_LEAVES.map((pts, i) => (
              <img
                key={i}
                {...img}
                className="bridge-leaf"
                data-prop={i ? "leafR" : "leafL"}
                style={{ clipPath: `polygon(${percentPoints(pts, whole(p))})`, transformOrigin: `${(((i ? DOOR.right : DOOR.left) / p.W) * 100).toFixed(3)}% 50%` }}
              />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
