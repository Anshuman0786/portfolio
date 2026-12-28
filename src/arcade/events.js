// Semantic event queue shared by the arcade engines. Events are plain `{ type, strength? }`
// objects kept on the game state (so state stays JSON-serialisable); the active host drains
// them once per step and hands them to the sound layer. Engines never touch audio.
export const MAX_EVENTS = 16;

export function emit(state, type, strength) {
  if (!Array.isArray(state.events)) state.events = [];
  const e = { type };
  if (Number.isFinite(strength)) e.strength = strength < 0 ? 0 : strength > 1 ? 1 : strength;
  state.events.push(e);
  // A host that never drains must not grow the state: keep the newest events.
  if (state.events.length > MAX_EVENTS) state.events.splice(0, state.events.length - MAX_EVENTS);
}

// Return the pending events and empty the queue.
export function drain(state) {
  if (!state || !Array.isArray(state.events) || !state.events.length) return [];
  const out = state.events;
  state.events = [];
  return out;
}
