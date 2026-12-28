import { useEffect, useRef } from "react";
import { createStore } from "./store.js";

// The way back. Anything a visitor can be "inside" (a focused object, a program on the
// computer, a running game, the machine itself) offers one step back while it is open; the
// innermost offer is the one the header's Back button shows and runs. With nothing open, Back is
// simply the previous chapter. So there is always exactly one Back, it is always visible, and it
// always goes one level: game → arcade → desktop → room → previous chapter.
const offers = [];
export const backStore = createStore({ label: null, depth: 0 });
const sync = () => backStore.set({ label: offers.at(-1)?.label ?? null, depth: offers.length });

/** Offer a step back; returns the function that withdraws the offer. */
export function offerBack(label, run) {
  const offer = { label, run };
  offers.push(offer);
  sync();
  return () => {
    const i = offers.indexOf(offer);
    if (i < 0) return;
    offers.splice(i, 1);
    sync();
  };
}

/** Take the innermost step back. False when nothing is open (the caller goes to the previous chapter). */
export function goBack() {
  const offer = offers.at(-1);
  if (!offer) return false;
  offer.run();
  return true;
}

/** Offer `run` as the step back for as long as `active` is true. */
export function useBack(label, run, active = true) {
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => (active ? offerBack(label, () => latest.current()) : undefined), [label, active]);
}
