import { useEffect, useRef, useState } from "react";
import { person, site, track } from "../content.js";
import { scrollTo, getScroll, stopScroll, resumeScroll, gsap } from "../lib/motion.js";
import { Download, Close } from "./Icons.jsx";
import Magnetic from "./Magnetic.jsx";
import "./Nav.css";

const LINKS = track.slice(1); // About … Contact

export default function Nav() {
  const [active, setActive] = useState("top");
  const [hidden, setHidden] = useState(false);
  const [solid, setSolid] = useState(false);
  const menu = useRef(null);

  // active link comes from the running track (it already knows which section you're in)
  useEffect(() => {
    const onZone = (e) => setActive(e.detail);
    addEventListener("track:zone", onZone);
    return () => removeEventListener("track:zone", onZone);
  }, []);

  // hide on scroll down, show on scroll up
  useEffect(() => {
    let last = 0;
    const tick = () => {
      const y = getScroll();
      if (Math.abs(y - last) < 4) return;
      setHidden(y > last && y > 240);
      setSolid(y > 40);
      last = y;
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);

  const go = (e, id) => {
    e.preventDefault();
    if (menu.current?.open) {
      closeMenu();
      resumeScroll();
    }
    scrollTo(id === "top" ? 0 : `#${id}`);
    if (id === "top") document.getElementById("main")?.focus({ preventScroll: true });
  };

  const openMenu = () => {
    menu.current.showModal();
    stopScroll();
  };
  const closeMenu = () => {
    menu.current.close();
  };

  return (
    <header className={`nav ${hidden ? "is-hidden" : ""} ${solid ? "is-solid" : ""}`}>
      <div className="nav-inner">
        <a href="#top" className="nav-logo" onClick={(e) => go(e, "top")}>
          <span className="nav-logo-mark" aria-hidden="true">
            {person.initials}
          </span>
          <span className="nav-logo-text">
            {person.name}
            <small>{person.role}</small>
          </span>
          <span className="sr-only">, back to top</span>
        </a>

        <nav aria-label="Primary" className="nav-links">
          <ul>
            {LINKS.map((l, i) => (
              <li key={l.id}>
                <a href={`#${l.id}`} onClick={(e) => go(e, l.id)} aria-current={active === l.id ? "true" : undefined}>
                  <span className="nav-num">0{i + 2}</span>
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <Magnetic strength={0.25}>
          <a className="btn btn-primary nav-cta" href={site.resume} download>
            Resume <Download />
          </a>
        </Magnetic>

        <button type="button" className="nav-burger" onClick={openMenu} aria-haspopup="dialog">
          <span aria-hidden="true" />
          <span aria-hidden="true" />
          <span className="sr-only">Open menu</span>
        </button>
      </div>

      <dialog ref={menu} className="nav-menu" aria-label="Menu" onClose={resumeScroll}>
        <button type="button" className="nav-menu-close" onClick={closeMenu} aria-label="Close menu">
          <Close />
        </button>
        <ul>
          {LINKS.map((l, i) => (
            <li key={l.id}>
              <a href={`#${l.id}`} onClick={(e) => go(e, l.id)}>
                <span className="nav-num">0{i + 2}</span>
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <a className="btn btn-primary" href={site.resume} download>
          Download resume <Download />
        </a>
      </dialog>
    </header>
  );
}
