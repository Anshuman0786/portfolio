import { useCallback, useEffect, useRef, useState } from "react";
import { audioStore, playLeader, stopLeader } from "../../audio/audioEngine.js";

// The analog film leader as a small, voluntary 3–2–1. It never covers or gates the page: the
// caller shows `digit` wherever the countdown belongs (the hero, the projection screen).
// With sound on, the engine places the leader's real clicks on the same beats and brings the
// score in afterwards (one score, never two: audioEngine owns that).
// Timings match the wide film's leader: 3 until 1.3 s, 2 until 2.3 s, 1 until 3.3 s.
export function useLeader() {
  const [digit, setDigit] = useState(null);
  const timers = useRef([]);
  const live = useRef(false);

  const clear = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const end = useCallback(() => {
    clear();
    if (live.current) stopLeader();
    live.current = false;
    setDigit(null);
  }, [clear]);

  useEffect(() => end, [end]);

  const run = useCallback(() => {
    clear();
    if (audioStore.get().on) {
      live.current = true;
      playLeader(performance.now());
    }
    setDigit(3);
    timers.current = [
      setTimeout(() => setDigit(2), 1300),
      setTimeout(() => setDigit(1), 2300),
      setTimeout(end, 3550),
    ];
  }, [clear, end]);

  return { digit, run };
}
