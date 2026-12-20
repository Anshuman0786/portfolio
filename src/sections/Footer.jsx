import { useEffect, useState } from "react";
import { person, site } from "../content.js";
import { scrollTo } from "../lib/motion.js";
import { ArrowUpRight } from "../components/Icons.jsx";
import "./Footer.css";

function useLocalTime(tz) {
  const fmt = () => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date());
  const [time, setTime] = useState(fmt);
  useEffect(() => {
    const id = setInterval(() => setTime(fmt()), 30_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tz]);
  return time;
}

export default function Footer() {
  const time = useLocalTime(person.timezone);
  return (
    <footer className="footer">
      <div className="wrap">
        <p className="footer-big display" aria-hidden="true">
          {person.firstName}
          <span className="accent">.</span>
        </p>
        <div className="footer-row">
          <p>
            © {new Date().getFullYear()} {person.name}
          </p>
          <p>
            {person.location} · <time>{time}</time> IST
          </p>
          <p>Designed &amp; built from scratch with React, GSAP &amp; Lenis.</p>
          <div className="footer-links">
            <a className="ulink" href={site.resume} download>
              Resume
            </a>
            <a
              className="ulink"
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                scrollTo(0);
                document.getElementById("main")?.focus({ preventScroll: true });
              }}
            >
              Back to top <ArrowUpRight style={{ display: "inline", width: 14, height: 14, transform: "rotate(-45deg)" }} />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
