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

// ── lap records (Retro Grand Prix): seconds, lower is better, one per circuit ──
export const lapKey = (game, circuit) => `${bestKey(game)}.lap.${circuit}`;

export function readLap(game, circuit) {
  const n = Number(storage.get(lapKey(game, circuit), "0"));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Store `seconds` if it beats the saved lap (or there is none). Returns { best, isNew }. */
export function commitLap(game, circuit, seconds) {
  const prev = readLap(game, circuit);
  if (!Number.isFinite(seconds) || seconds <= 0 || (prev && seconds >= prev)) return { best: prev, isNew: false };
  storage.set(lapKey(game, circuit), seconds.toFixed(3));
  return { best: seconds, isNew: true };
}

export const lapText = (seconds) => {
  const m = Math.floor(seconds / 60);
  return `${m}:${(seconds - m * 60).toFixed(2).padStart(5, "0")}`;
};
