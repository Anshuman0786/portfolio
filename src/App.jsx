import { useEffect } from "react";
import Cursor from "./components/Cursor.jsx";
import RunnerStrip from "./components/RunnerStrip.jsx";
import Hero from "./sections/Hero.jsx";
import About from "./sections/About.jsx";
import Skills from "./sections/Skills.jsx";
import Projects from "./sections/Projects.jsx";
import Journey from "./sections/Journey.jsx";
import Contact from "./sections/Contact.jsx";
import ReactPage from "./skills/React.jsx";
import VSCodePage from "./skills/VSCode.jsx";
import GitHubPage from "./skills/GitHub.jsx";
import JSPage from "./skills/JS.jsx";
import "./components/Panel.css";

export default function App() {
  // when a page scrolls in, the page before it fades + zooms out (".leaving")
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) =>
          e.target.previousElementSibling?.classList.toggle("leaving", e.isIntersecting),
        ),
      { threshold: 0.15 },
    );
    document.querySelectorAll(".panels-section, .skill-page").forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  return (
    <>
      <Cursor />
      <RunnerStrip />
      <Hero />
      <section className="panels-section" data-section="panels">
        <About />
        <Skills />
        <Projects />
        <Journey />
        <Contact />
      </section>
      <ReactPage />
      <VSCodePage />
      <GitHubPage />
      <JSPage />
    </>
  );
}
