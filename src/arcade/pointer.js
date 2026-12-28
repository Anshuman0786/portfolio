// Pointer geometry for the arcade canvases. Pure functions, no DOM.

/**
 * A point on screen → game coordinates, for a canvas drawn with `object-fit: contain` inside
 * `rect` (its CSS box). The picture is centred and letterboxed, so the offsets of the bars are
 * taken off before scaling. Points on the bars map outside 0..W / 0..H; engines clamp.
 */
export function toLogical(rect, W, H, clientX, clientY) {
  const scale = Math.min(rect.width / W, rect.height / H);
  if (!(scale > 0)) return { x: W / 2, y: H / 2 };
  const left = rect.left + (rect.width - W * scale) / 2;
  const top = rect.top + (rect.height - H * scale) / 2;
  return { x: (clientX - left) / scale, y: (clientY - top) / scale };
}

/** A flick of (dx, dy) screen pixels → one of four directions, or null if it is too short. */
export function swipeDir(dx, dy, min = 22) {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < min) return null;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
}

/**
 * Who is holding each control. A control stays held while at least one owner (a pointer id, or
 * "key" for the keyboard) is still down, so two fingers on one button, or a finger and a key,
 * never release it early. `held` and `pressed` are the Sets the engines read.
 */
export function createHolds(held, pressed) {
  const owners = new Map();
  return {
    press(name, owner) {
      let set = owners.get(name);
      if (!set) owners.set(name, (set = new Set()));
      if (set.has(owner)) return;
      set.add(owner);
      if (!held.has(name)) pressed.add(name);
      held.add(name);
    },
    release(name, owner) {
      const set = owners.get(name);
      if (!set || !set.delete(owner)) return;
      if (!set.size) held.delete(name);
    },
    /** Drop one owner from every control (a lifted finger, a key-up that landed elsewhere). */
    releaseOwner(owner) {
      for (const [name, set] of owners) if (set.delete(owner) && !set.size) held.delete(name);
    },
    clear() {
      owners.clear();
      held.clear();
      pressed.clear();
    },
  };
}
