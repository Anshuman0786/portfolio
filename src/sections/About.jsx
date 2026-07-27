export default function About() {
  return (
    <div className="panel about">
      <div className="panel-overlay"></div>
      <div className="panel-title">ABOUT</div>
      <div className="panel-content">
        <p className="panel-desc">
          A creative developer obsessed with anime aesthetics, cinematic interfaces, and pixel-perfect experiences. I turn ideas into immersive digital worlds.
        </p>
        <div className="stat-grid">
          <div className="stat-card">
            <div className="stat-num">3+</div>
            <div className="stat-label">Years coding</div>
          </div>
          <div className="stat-card">
            <div className="stat-num">847</div>
            <div className="stat-label">Coffees</div>
          </div>
          <div className="stat-card">
            <div className="stat-num">∞</div>
            <div className="stat-label">Anime watched</div>
          </div>
          <div className="stat-card">
            <div className="stat-num">S</div>
            <div className="stat-label">Tier dev</div>
          </div>
        </div>
      </div>
    </div>
  );
}
