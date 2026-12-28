import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import RecruiterView from "./components/pages/RecruiterView.jsx";
import NotFound from "./components/pages/NotFound.jsx";
import { startPreferences } from "./motion/preferences.js";
import { routeFor } from "./lib/route.js";
import { shellStore, startShell, getShell, loadShell } from "./lib/shell.js";
import { chapterStore } from "./lib/chapter.js";
import { hashId } from "./lib/hash.js";

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

export default function App({ path, ssrShell = "desktop" }) {
  const view = routeFor(path);
  useEffect(() => {
    if (view !== "story") return;
    startShell();
    startPreferences();
  }, [view]);
  if (view === "recruiter") return <RecruiterView />;
  if (view === "notfound") return <NotFound />;
  return <Story ssrShell={ssrShell} />;
}

// The story has two cuts (lib/shell.js). Exactly one is mounted at a time: never two sets of
// chapter ids, overlays, listeners or animation loops. `ssrShell` is the cut whose markup was
// prerendered into the page, so hydration always matches it.
// When the viewport crosses over (a rotated tablet, a resized window) the other cut is loaded
// and swapped in at the same chapter. Sound, the chapter and the URL hash carry across; no
// opening overlay is shown again.
function Story({ ssrShell }) {
  const wanted = useSyncExternalStore(shellStore.subscribe, shellStore.get, () => ssrShell);
  const [shown, setShown] = useState(wanted);
  const keep = useRef(null); // chapter to return to after a swap

  useEffect(() => {
    if (wanted === shown) return undefined;
    let live = true;
    loadShell(wanted).then(
      () => {
        if (!live) return;
        keep.current = chapterStore.get().id;
        setShown(wanted);
      },
      () => {}, // the other cut could not be fetched: keep showing this one
    );
    return () => {
      live = false;
    };
  }, [wanted, shown]);

  useIso(() => {
    const chapter = keep.current;
    if (!chapter) return;
    keep.current = null;
    if (!location.hash && chapter !== "wanderer") history.replaceState(history.state, "", `#${chapter}`);
    const restore = () => {
      const hash = hashId();
      const target = (hash && document.getElementById(hash)) || document.getElementById(chapter);
      if (!target) return;
      target.scrollIntoView({ behavior: "instant", block: "start" });
      // let the new cut settle on the anchor the way it does for any chapter link
      window.dispatchEvent(new Event("hashchange"));
    };
    restore();
    // the new cut's layout (pinned film or plain flow) is applied with the next style pass:
    // restore again once it has, so the place is right in the layout that is actually shown
    let id = requestAnimationFrame(() => (id = requestAnimationFrame(restore)));
    return () => cancelAnimationFrame(id);
  }, [shown]);

  const Shell = getShell(shown) ?? getShell(ssrShell);
  return Shell ? <Shell /> : null;
}
