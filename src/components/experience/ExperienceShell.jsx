import { Component, useEffect, useState } from "react";
import { person, site } from "../../content.js";
import ChapterNav from "./ChapterNav.jsx";
import Cursor from "../Cursor.jsx";
import FilmLeader from "./FilmLeader.jsx";
import FocusHud from "./FocusHud.jsx";
import DebugOverlay from "./DebugOverlay.jsx";
import Wanderer from "../../scenes/Wanderer.jsx";
import Origins from "../../scenes/Origins.jsx";
import Workshop from "../../scenes/Workshop.jsx";
import Archives from "../../scenes/Archives.jsx";
import Evolution from "../../scenes/Evolution.jsx";
import CinemaRoom from "../../scenes/CinemaRoom.jsx";
import Epilogue from "../../scenes/Epilogue.jsx";
import { loadDiscoveries } from "../../lib/discoveries.js";
import { setScene } from "../../audio/audioEngine.js";
import { chapterStore } from "../../motion/timeline.js";

// If a scene throws, keep its section and text visible instead of blanking the page.
class SceneBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err) {
    console.error("[the-unfinished] scene failed, showing fallback", err);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section id={this.props.id} className="scene scene-fallback">
        <p>
          This chapter couldn't load. Everything it shows is also in the <a href="/recruiter/">recruiter view</a>.
        </p>
      </section>
    );
  }
}

const SCENES = [
  ["wanderer", Wanderer],
  ["origins", Origins],
  ["workshop", Workshop],
  ["archives", Archives],
  ["evolution", Evolution],
  ["cinema", CinemaRoom],
  ["epilogue", Epilogue],
];

export default function ExperienceShell() {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const onFail = () => setFailed(true);
    addEventListener("unfinished:film-failed", onFail);
    return () => removeEventListener("unfinished:film-failed", onFail);
  }, []);
  useEffect(() => {
    loadDiscoveries();
    // chapter ambience follows the active chapter (no-op until sound is on)
    return chapterStore.subscribe(() => setScene(chapterStore.get().id));
  }, []);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <ChapterNav />
      {failed && (
        <p className="film-notice" role="status">
          The film hit a problem, so this is the plain reading version: everything is still here.{" "}
          <button type="button" className="linklike" onClick={() => location.reload()}>
            Try the film again
          </button>{" "}
          or open the <a href="/recruiter/">recruiter view</a>.
        </p>
      )}
      <main id="main" className="film" tabIndex={-1}>
        {SCENES.map(([id, Scene]) => (
          <SceneBoundary key={id} id={id}>
            <Scene />
          </SceneBoundary>
        ))}
      </main>
      <footer className="site-footer">
        <p>
          © 2026 {person.name}. <a href="/recruiter/">Recruiter view</a> · <a href={site.resume}>Résumé</a> ·{" "}
          <a href="#wanderer">Back to the beginning</a>
        </p>
      </footer>
      <FocusHud />
      {import.meta.env.DEV && <DebugOverlay />}
      <FilmLeader />
      <Cursor />
      <div className="grain" aria-hidden="true" />
    </>
  );
}
