import { useEffect, useRef, useState } from "react";
import Character from "./Character.jsx";
import { createTrack } from "./engine.js";
import { reducedMotion } from "../lib/motion.js";
import { projects, track as sections, site } from "../content.js";
import "./Track.css";

const STORE_KEY = "runner-hidden";
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const svgUrl = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

// deterministic pseudo-random so the skyline is the same on every visit
function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

// far layer: 600px skyline tile with lit windows
const SKYLINE = (() => {
  const r = rng(7);
  let x = 0;
  let out = "";
  while (x < 600) {
    const w = 26 + Math.floor(r() * 46);
    const h = 18 + Math.floor(r() * 52);
    out += `<rect x="${x}" y="${80 - h}" width="${w - 4}" height="${h}" fill="#17171b"/>`;
    for (let wy = 80 - h + 6; wy < 74; wy += 8)
      for (let wx = x + 5; wx < x + w - 9; wx += 7)
        if (r() > 0.78) out += `<rect x="${wx}" y="${wy}" width="2.5" height="3" fill="${r() > 0.7 ? "#ff6a1f" : "#3a3a42"}" opacity=".7"/>`;
    x += w;
  }
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="80">${out}</svg>`);
})();

// mid layer: 480px tile of code glyphs
const CODE = (() => {
  const glyphs = ["</>", "{ }", "=>", "( )", ";", "[ ]", "&&", "npm", "git", "</>", "===", "//"];
  const r = rng(42);
  let out = "";
  glyphs.forEach((g, i) => {
    out += `<text x="${i * 40 + r() * 10}" y="${16 + r() * 40}" font-family="monospace" font-size="${10 + r() * 6}" fill="#ff6a1f" opacity="${0.12 + r() * 0.16}">${esc(g)}</text>`;
  });
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="60">${out}</svg>`);
})();

export default function Track() {
  const ref = useRef(null);
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(STORE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const sprite = site.runner === "sprite";

  useEffect(() => {
    document.documentElement.classList.toggle("track-hidden", hidden);
    try {
      localStorage.setItem(STORE_KEY, hidden ? "1" : "0");
    } catch {
      /* private mode */
    }
    if (hidden) return;
    const engine = createTrack(ref.current, {
      sprite,
      reduced: reducedMotion,
      sections,
      onZone: (id) => dispatchEvent(new CustomEvent("track:zone", { detail: id })),
    });
    // re-measure once fonts/images settle
    const late = setTimeout(engine.refresh, 1200);
    document.fonts?.ready.then(engine.refresh);
    return () => {
      clearTimeout(late);
      engine.destroy();
    };
  }, [hidden, sprite]);

  return (
    <div className={`track ${hidden ? "is-hidden" : ""}`} ref={ref}>
      {!hidden && (
        <>
          <div className="tk-scene" aria-hidden="true">
            <div className="tk-far" style={{ backgroundImage: SKYLINE }} />
            <div className="tk-mid" style={{ backgroundImage: CODE }} />
            <div className="tk-floor">
              <div className="tk-floor-plane">
                <div className="tk-floor-move" />
              </div>
            </div>

            <div className="tk-world">
              {sections.slice(1).map((s, i) => (
                <div className="tk-post" key={s.id}>
                  <span>
                    {String(i + 2).padStart(2, "0")} {s.label}
                  </span>
                </div>
              ))}
              {projects.map((p, i) => (
                <div className="tk-hurdle" key={p.slug}>
                  {String(i + 1).padStart(2, "0")}
                </div>
              ))}
              <div className="tk-send">
                <span className="tk-send-cap" />
                <span className="tk-send-label">SEND</span>
              </div>
            </div>
          </div>

          <div className="tk-char" aria-hidden="true">
            <span className="tk-spot" />
            {sprite ? <img className="tk-sprite" src="/images/runner-standing.webp" alt="" width="128" height="128" /> : <Character />}
            <span className="tk-zzz">
              <i>z</i>
              <i>z</i>
              <i>Z</i>
            </span>
          </div>

          <div className="tk-hud" aria-hidden="true">
            <span className="tk-hud-lap">01/{String(sections.length).padStart(2, "0")}</span>
            <span className="tk-hud-label">{sections[0].label}</span>
            <span className="tk-hud-track">
              <span className="tk-hud-bar" />
            </span>
          </div>
        </>
      )}

      <button
        type="button"
        className="tk-toggle"
        aria-pressed={!hidden}
        onClick={() => setHidden((h) => !h)}
        data-cursor="hover"
      >
        <span className="tk-toggle-dot" aria-hidden="true" />
        {hidden ? "Show runner" : "Hide runner"}
      </button>
    </div>
  );
}
