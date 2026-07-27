export default function Contact() {
  return (
    <div className="panel contact">
      <div className="panel-overlay"></div>
      <div className="panel-title">CONTACT</div>
      <div className="panel-content">
        <p className="panel-desc">
          Let's build something cinematic, futuristic, and unforgettable
          together.
        </p>
        <div className="contact-links">
          <a className="clink" href="anshumannigam40@gmail.com">
            <div className="clink-icon">✉</div>
            anshumannigam40@gmail.com
          </a>
          <a
            className="clink"
            href="https://github.com/Anshuman0786"
            target="_blank"
          >
            <div className="clink-icon">⌥</div>
            GitHub
          </a>
          <a
            className="clink"
            href="https://www.linkedin.com/in/anshuman-nigam-a857562b4/"
            target="_blank"
          >
            <div className="clink-icon">in</div>
            LinkedIn
          </a>
          <a
            className="clink"
            href="https://twitter.com/yourusername"
            target="_blank"
          >
            <div className="clink-icon">𝕏</div>
            Twitter / X
          </a>
        </div>
      </div>
    </div>
  );
}
