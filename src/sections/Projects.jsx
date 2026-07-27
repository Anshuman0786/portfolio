export default function Projects() {
  return (
    <div className="panel projects">
      <div className="panel-overlay"></div>
      <div className="panel-title">PROJECTS</div>
      <div className="panel-content">
        <p className="panel-desc">Futuristic web experiences, anime-inspired concepts and premium interfaces.</p>
        <div className="project-cards">
          <div className="pcard">
            <h3>Project One</h3>
            <p>A cinematic anime-style landing page with particle effects.</p>
            <div className="pcard-tags">
              <span className="tag">React</span>
              <span className="tag">GSAP</span>
            </div>
          </div>
          <div className="pcard">
            <h3>Project Two</h3>
            <p>AI-powered dashboard with futuristic UI design.</p>
            <div className="pcard-tags">
              <span className="tag">JS</span>
              <span className="tag">API</span>
            </div>
          </div>
          <div className="pcard">
            <h3>Project Three</h3>
            <p>Immersive 3D portfolio scene with WebGL.</p>
            <div className="pcard-tags">
              <span className="tag">Three.js</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
