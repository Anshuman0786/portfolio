// Optional discoveries (easter eggs). Local-only, versioned key, no personal data.
import { createStore, storage, KEYS } from "./store.js";
import { discoveries as LIST } from "../content.js";

export const discoveryStore = createStore([]);
const valid = new Set(LIST.map((d) => d.id));

export function loadDiscoveries() {
  try {
    const raw = JSON.parse(storage.get(KEYS.discoveries, "[]"));
    if (Array.isArray(raw)) discoveryStore.set(raw.filter((id) => valid.has(id)));
  } catch {
    /* ignore corrupt data */
  }
}

export function discover(id) {
  if (!valid.has(id)) return false;
  const cur = discoveryStore.get();
  if (cur.includes(id)) return false;
  const next = [...cur, id];
  discoveryStore.set(next);
  storage.set(KEYS.discoveries, JSON.stringify(next));
  return true;
}

export function resetDiscoveries() {
  discoveryStore.set([]);
  storage.remove(KEYS.discoveries);
}

export const TOTAL_DISCOVERIES = LIST.length;
