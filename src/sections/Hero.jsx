export default function Hero() {
  return (
    <section className="hero-section" data-section="hero">
      <img src="/images/main.png" alt="Anshuman Nigam" className="hero-image" />

      <div className="hero-overlay">
        <p className="hero-tagline">Frontend Dev · UI/UX Designer · Shopify Developer</p>
        <p className="hero-role">Building futuristic digital worlds</p>
      </div>

      <div className="scroll-hint">
        <span>Explore</span>
        <div className="scroll-arrow"></div>
      </div>
    </section>
  );
}
