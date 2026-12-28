import { person, site } from "../../content.js";
import { media } from "../../lib/media.js";

// 404: a wrong turn in the desert, with every useful way out.
export default function NotFound() {
  return (
    <main className="notfound" id="main">
      <img className="notfound-art" src={media.desktop("wanderer", true)} width="900" height="506" alt="" />
      <div className="notfound-copy">
        <p className="meta">Scene missing · 404</p>
        <h1>This reel isn't in the archive.</h1>
        <p>The page you asked for doesn't exist, or it moved.</p>
        <ul className="notfound-links">
          <li>
            <a className="btn btn-solid" href="/">
              Start the film
            </a>
          </li>
          <li>
            <a className="btn" href="/recruiter/">
              Recruiter view
            </a>
          </li>
          <li>
            <a className="btn" href={site.resume}>
              Résumé (PDF)
            </a>
          </li>
          <li>
            <a className="btn" href={`mailto:${person.email}`}>
              Email {person.firstName}
            </a>
          </li>
        </ul>
      </div>
    </main>
  );
}
