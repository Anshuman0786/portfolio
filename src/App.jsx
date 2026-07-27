import { useEffect } from "react";
import RunnerStrip from "./components/RunnerStrip.jsx";
import Cursor from "./components/Cursor.jsx";
import Hero from "./sections/Hero.jsx";
import About from "./sections/About.jsx";
import Skills from "./sections/Skills.jsx";
import Projects from "./sections/Projects.jsx";
import Journey from "./sections/Journey.jsx";
import Contact from "./sections/Contact.jsx";
import ReactSkillPage from "./components/ReactSkillPage.jsx";
import VSCodeSkillPage from "./components/VSCodeSkillPage.jsx";
import GitHubSkillPage from "./components/GitHubSkillPage.jsx";
import JSSkillPage from "./components/JSSkillPage.jsx";

export default function App() {
  useEffect(() => {
    const panels = document.querySelectorAll(".panel");
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("visible");
            observer.unobserve(e.target);
          }
        });
      },
      { threshold: 0.15 },
    );
    panels.forEach((p) => observer.observe(p));

    const sections = document.querySelectorAll(".panels-section, .skill-page");
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          const prev = e.target.previousElementSibling;
          if (prev) prev.classList.toggle("leaving", e.isIntersecting);
        });
      },
      { threshold: 0.15 },
    );
    sections.forEach((s) => sectionObserver.observe(s));

    const onScroll = () => {
      const hint = document.querySelector(".scroll-hint");
      if (hint) hint.style.opacity = window.scrollY > 50 ? "0" : "";
    };
    window.addEventListener("scroll", onScroll);

    return () => {
      observer.disconnect();
      sectionObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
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
      <ReactSkillPage />
      <VSCodeSkillPage />
      <GitHubSkillPage />
      <JSSkillPage />
    </>
  );
}
