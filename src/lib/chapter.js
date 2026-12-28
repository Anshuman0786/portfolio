// The active chapter and how far through it the visitor is. Shared by both cuts of the film (the
// wide reel in motion/timeline and the Pocket Cut's scroll tracker), the header and the audio
// ambience, so a change of cut keeps its place.
import { createStore } from "./store.js";

export const chapterStore = createStore({ id: "wanderer", progress: 0 });
