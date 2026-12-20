import { useCallback, useEffect, useState } from "react";
import { startSmoothScroll, ScrollTrigger, stopScroll, resumeScroll } from "./lib/motion.js";
import Preloader, { shouldShowPreloader } from "./components/Preloader.jsx";
import Cursor from "./components/Cursor.jsx";
import Nav from "./components/Nav.jsx";
import Track from "./runner/Track.jsx";
import Hero from "./sections/Hero.jsx";
import About from "./sections/About.jsx";
import Skills from "./sections/Skills.jsx";
import Projects from "./sections/Projects.jsx";
import Journey from "./sections/Journey.jsx";
import Contact from "./sections/Contact.jsx";
import Footer from "./sections/Footer.jsx";

// fade/slide [data-reveal] elements in the first time they scroll into view
function useReveal() {
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        }),
      { rootMargin: "0px 0px -8% 0px" },
    );
    document.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

export default function App() {
  const [intro] = useState(shouldShowPreloader);
  const [ready, setReady] = useState(!intro);
  const done = useCallback(() => setReady(true), []);

  useEffect(() => {
    startSmoothScroll();
    if (intro) stopScroll();
    // layout changes once web fonts land
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
  }, [intro]);

  useEffect(() => {
    if (ready) resumeScroll();
  }, [ready]);

  useReveal();

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {intro && !ready && <Preloader onDone={done} />}
      <Cursor />
      <Nav />
      <main id="main" tabIndex={-1}>
        <Hero ready={ready} />
        <About />
        <Skills />
        <Projects />
        <Journey />
        <Contact />
      </main>
      <Footer />
      <Track />
      <div className="grain" aria-hidden="true" />
    </>
  );
}
