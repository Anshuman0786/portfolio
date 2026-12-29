// Experience state domain: "leader" (the film countdown, on request), "story", "recruiter".
// There is no entry page: the story opens by itself behind the loading screen (lib/loading.js).
import { createStore } from "./store.js";

export const experienceStore = createStore({ state: "story", reveal: 0 });

/** Replay opening: the original 3–2–1 film leader, with its sound if sound is on. */
export const replayOpening = () => experienceStore.set((s) => ({ ...s, state: "leader" }));
// `reveal` increments each time the film hands over to the story, re-triggering the title focus-in.
export const enterStory = (animate = true) =>
  experienceStore.set((s) => ({ state: "story", reveal: animate ? s.reveal + 1 : s.reveal }));
