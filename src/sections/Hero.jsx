import { useEffect, useLayoutEffect, useRef } from "react";
import { person, site } from "../content.js";
import { gsap, reducedMotion, scrollTo } from "../lib/motion.js";
import { ArrowDown, Download } from "../components/Icons.jsx";
import Magnetic from "../components/Magnetic.jsx";
import "./Hero.css";

const chars = (word) =>
  [...word].map((c, i) => (
    <span className="hero-char" key={i}>
      {c}
    </span>
  ));

export default function Hero({ ready }) {
  const root = useRef(null);

  // hold everything hidden until the preloader is gone
  useLayoutEffect(() => {
    if (reducedMotion) return;
    const ctx = gsap.context(() => {
      gsap.set(".hero-char", { yPercent: 110 });
      gsap.set(".hero-fade", { autoAlpha: 0, y: 24 });
    }, root);
    return () => ctx.revert();
  }, []);

  useEffect(() => {
    if (!ready || reducedMotion) return;
    const ctx = gsap.context(() => {
      gsap
        .timeline({ defaults: { ease: "expo.out" } })
        .to(".hero-char", { yPercent: 0, duration: 1.3, stagger: 0.04 })
        .to(".hero-fade", { autoAlpha: 1, y: 0, duration: 1, stagger: 0.08 }, 0.35);

      // the name drifts and dims as you scroll away
      gsap.to(".hero-name", {
        yPercent: 18,
        opacity: 0.25,
        ease: "none",
        scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: true },
      });
    }, root);
    return () => ctx.revert();
  }, [ready]);

  return (
    <section id="top" className="hero" ref={root} aria-labelledby="hero-title">
      <div className="wrap hero-inner">
        <div className="hero-top hero-fade">
          <p className="eyebrow">
            <b>01</b> {person.role} · {person.location}
          </p>
          <p className="hero-status">
            <span className="hero-pulse" aria-hidden="true" />
            {person.availability}
          </p>
        </div>

        <h1 id="hero-title" className="hero-name display" aria-label={`${person.name}, ${person.role}`}>
          <span className="hero-line" aria-hidden="true">
            {chars(person.firstName)}
          </span>
          <span className="hero-line" aria-hidden="true">
            {chars(person.lastName)}
            <span className="hero-char accent">.</span>
          </span>
        </h1>

        <div className="hero-bottom">
          <p className="hero-pitch hero-fade">{person.pitch}</p>

          <div className="hero-ctas hero-fade">
            <Magnetic>
              <a
                className="btn btn-primary"
                href="#work"
                onClick={(e) => {
                  e.preventDefault();
                  scrollTo("#work");
                }}
              >
                View work <ArrowDown />
              </a>
            </Magnetic>
            <Magnetic>
              <a className="btn btn-ghost" href={site.resume} download>
                Download resume <Download />
              </a>
            </Magnetic>
          </div>

          <dl className="hero-meta hero-fade">
            <div>
              <dt>Builds with</dt>
              <dd>React · Node · Express · MongoDB</dd>
            </div>
            <div>
              <dt>Studying</dt>
              <dd>B.Tech CSE · PSIT Kanpur</dd>
            </div>
            <div>
              <dt>Shipped</dt>
              <dd>
                <a className="ulink" href="https://preza.co.in/" target="_blank" rel="noopener noreferrer">
                  preza.co.in<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
