// Opt-in audio. Phase 1 stub: the store and API exist so UI can bind to them; nothing loads.
import { createStore } from "../lib/store.js";

export const audioStore = createStore({ on: false, volume: 0.8, blocked: false });

export async function enableSound() {}
export function disableSound() {}
export function toggleSound() {}
export function setVolume() {}
export function playLeader() {}
export function stopLeader() {}
export function sfx() {}
export function setScene() {}
