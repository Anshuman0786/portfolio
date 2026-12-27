// Experience state domain (brief §5): "idle" (start panel), "leader" (countdown), "story", "recruiter".
import { createStore } from "./store.js";

export const experienceStore = createStore({ state: "story", reveal: 0 });

export const showStartPanel = () => experienceStore.set((s) => ({ ...s, state: "idle" }));
export const startLeader = () => experienceStore.set((s) => ({ ...s, state: "leader" }));
// `reveal` increments each time the film hands over to the story, re-triggering the title focus-in.
export const enterStory = (animate = true) =>
  experienceStore.set((s) => ({ state: "story", reveal: animate ? s.reveal + 1 : s.reveal }));
