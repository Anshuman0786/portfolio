import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import "@fontsource-variable/cormorant-garamond/wght.css";
import "@fontsource-variable/inter/wght.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./styles/base.css";
import "./styles/nav.css";
import "./styles/film.css";
import "./styles/scenes.css";
import "./styles/interactions.css";
import "./styles/portrait.css";
import "./styles/recruiter.css";
import App from "./App.jsx";
import { routeFor } from "./lib/route.js";
import { startPreferences } from "./motion/preferences.js";

const root = document.getElementById("root");
const app = (
  <StrictMode>
    <App path={location.pathname} />
  </StrictMode>
);
// Prerendered pages hydrate. Render from scratch when there's nothing to hydrate (dev server) or
// when the HTML served is for another view (e.g. a host serving index.html for an unknown path).
const served = document.documentElement.dataset.view;
// A slow bundle may arrive after the boot script's failsafe dropped to the no-JS layout: restore it.
document.documentElement.classList.add("js");
// Before the first render, so mount effects (e.g. the leader's "should I open?") see real values.
if (routeFor(location.pathname) === "story") startPreferences();
if (root.firstElementChild && served === routeFor(location.pathname)) hydrateRoot(root, app);
else {
  root.textContent = "";
  createRoot(root).render(app);
}
