import { useEffect, useState } from "react";
import "./Hero.css";

export default function Hero() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <section className="hero-section" data-section="hero">
      <img src="/images/main.webp" alt="Anshuman Nigam" className="hero-image" fetchPriority="high" />

      <div className="hero-overlay">
        <p className="hero-tagline">Frontend Dev · UI/UX Designer · Shopify Developer</p>
        <p className="hero-role">Building futuristic digital worlds</p>
      </div>

      <div className={`scroll-hint ${scrolled ? "hidden" : ""}`}>
        <span>Explore</span>
        <div className="scroll-arrow" />
      </div>
    </section>
  );
}
