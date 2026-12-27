// Seeded randomness + small numeric guards shared by the arcade games.

// One mulberry32 step: returns [nextState, float in [0,1)]. Pure, so game state can keep the
// RNG as a plain number and stay JSON-serialisable.
export function stepMulberry(a) {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [a, ((t ^ (t >>> 14)) >>> 0) / 4294967296];
}

export function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    const [next, v] = stepMulberry(a);
    a = next;
    return v;
  };
}

export const randInt = (rand, n) => Math.floor(rand() * n);

// Draw from a state object that stores its RNG as `state.rng` (a 32-bit int).
export function rand(state) {
  const [next, v] = stepMulberry(state.rng);
  state.rng = next;
  return v;
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// Sanitise a frame delta: non-finite or negative -> 0, capped at 50ms.
export const clampDt = (dt) => (Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0);

// Pointer is usable only when active and finite.
export const pointerOk = (p) => !!p && p.active && Number.isFinite(p.x) && Number.isFinite(p.y);

export const seedOf = (seed) => (Number.isFinite(seed) ? seed | 0 : 1);
