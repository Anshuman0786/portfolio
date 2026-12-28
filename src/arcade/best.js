// Best scores, stored only in this browser. One set of keys for every arcade host (the workshop
// CRT, the booth cabinet and the Pocket Cut's CRT), so a score set on one shows on the others.
import { storage } from "../lib/store.js";

export const bestKey = (id) => `unfinished.arcade.v1.${id}`;

export function readBest(id) {
  const n = Number(storage.get(bestKey(id), "0"));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Store `score` if it beats the saved best. Returns the best after the call. */
export function commitBest(id, score) {
  const prev = readBest(id);
  if (!Number.isFinite(score) || score <= prev) return prev;
  storage.set(bestKey(id), String(score));
  return score;
}

export const clearBest = (id) => storage.remove(bestKey(id));
