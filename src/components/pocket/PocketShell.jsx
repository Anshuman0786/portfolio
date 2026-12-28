import { Component, useEffect, useRef } from "react";
import { session, KEYS } from "../../lib/store.js";
import { chapterStore } from "../../lib/chapter.js";
import { setScene } from "../../audio/audioEngine.js";
import PocketNav from "./PocketNav.jsx";
import PocketHero from "./PocketHero.jsx";
import PocketOrigins from "./PocketOrigins.jsx";
import PocketWorkshop from "./PocketWorkshop.jsx";
import PocketArchives from "./PocketArchives.jsx";
import PocketEvolution from "./PocketEvolution.jsx";
import PocketCinema from "./PocketCinema.jsx";
import PocketEpilogue, { PocketCredits } from "./PocketEpilogue.jsx";
import { PocketArt } from "./PocketArt.jsx";
import { usePocketScroll } from "./usePocketScroll.js";
import PocketFallback from "./PocketFallback.jsx";

// THE UNFINISHED · POCKET CUT
// The phone edition: a vertical illustrated story in ordinary document flow. It is a separate
// presentation from the wide film (ExperienceShell), not a scaled-down copy of it; only one of
// the two is ever mounted (App.jsx). Same chapters, same anchors, same content.js, same game
// engines and audio engine. Nothing here pins the page, snaps the scroll or intercepts touch.
// Everything is scoped to .pocket-shell (styles/pocket.css).

// If a scene throws, the chapter is not lost: its anchor stays, and everything it says is shown as
// plain text from content.js (PocketFallback), with a way to try the scene again.
class SceneBoundary extends Component {
  state = { failed: false, attempt: 0 };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err) {
    console.error("[the-unfinished] pocket scene failed, showing its plain version", err);
  }
  render() {
    if (!this.state.failed) return <div key={this.state.attempt} className="pocket-scene-slot">{this.props.children}</div>;
    return <PocketFallback id={this.props.id} onRetry={() => this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }))} />;
  }
}

const SCENES = [
  ["wanderer", PocketHero],
  ["origins", PocketOrigins],
  ["workshop", PocketWorkshop],
  ["archives", PocketArchives],
  ["evolution", PocketEvolution],
  ["cinema", PocketCinema],
  ["epilogue", PocketEpilogue],
];

export default function PocketShell() {
  const root = useRef(null);

  useEffect(() => {
    window.__unfinishedBooted = true;
    document.documentElement.classList.remove("intro-pending");
    // this visitor is already in the story: if the window later becomes wide enough for the
    // film, it opens on the chapter they were reading, not on the opening overlay
    session.set(KEYS.intro, "1");
    setScene(chapterStore.get().id);
    // chapter ambience follows the active chapter (no-op until sound is on)
    return chapterStore.subscribe(() => setScene(chapterStore.get().id));
  }, []);

  usePocketScroll(root);

  return (
    <div className="pocket-shell" ref={root}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <PocketNav />
      <main id="main" className="pocket-main" tabIndex={-1}>
        {SCENES.map(([id, Scene]) => (
          <SceneBoundary key={id} id={id}>
            <Scene />
            {/* the walk into the observatory: a connecting shot, not a chapter of its own */}
            {id === "wanderer" && (
              <div className="pocket-doorway" aria-hidden="true">
                <PocketArt name="observatory-door" width={992} height={1586} alt="" />
              </div>
            )}
          </SceneBoundary>
        ))}
      </main>
      <PocketCredits />
      <div className="pocket-grain" aria-hidden="true" />
    </div>
  );
}
