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
import "./styles/pocket.css";
import "./styles/recruiter.css";
import App from "./App.jsx";
import { routeFor } from "./lib/route.js";
import { startPreferences } from "./motion/preferences.js";
import { startShell, shellStore, loadShell, setShellLoaders } from "./lib/shell.js";

// each cut of the story is its own chunk, fetched only on the screens that show it
setShellLoaders({
  desktop: () => import("./components/experience/ExperienceShell.jsx"),
  pocket: () => import("./components/pocket/PocketShell.jsx"),
});

const root = document.getElementById("root");
const view = routeFor(location.pathname);
const story = view === "story";
// Prerendered pages hydrate. Render from scratch when there's nothing to hydrate (dev server) or
// when the HTML served is for another view (e.g. a host serving index.html for an unknown path).
const served = document.documentElement.dataset.view;
// A slow bundle may arrive after the boot script's failsafe dropped to the no-JS layout: restore it.
document.documentElement.classList.add("js", "enhanced");
// Before the first render, so mount effects (e.g. the leader's "should I open?") see real values.
if (story) {
  startShell();
  startPreferences();
}
// The story has two cuts; index.html put the right one's prerendered markup in #root before first
// paint (data-shell="pocket" when it swapped the Pocket Cut in).
const shell = story ? shellStore.get() : "desktop";
const inPage = root.dataset.shell === "pocket" ? "pocket" : "desktop";

function mount() {
  const hydrate = root.firstElementChild && served === view && (!story || inPage === shell);
  const app = (
    <StrictMode>
      <App path={location.pathname} ssrShell={hydrate ? inPage : shell} />
    </StrictMode>
  );
  if (hydrate) hydrateRoot(root, app);
  else {
    root.textContent = "";
    root.removeAttribute("data-shell");
    createRoot(root).render(app);
  }
}

if (!story) mount();
else
  loadShell(shell).then(mount, () => {
    // the cut's chunk could not be fetched: leave the prerendered page as plain readable HTML.
    // Every flag that hides or pins content for an interactive page comes off, for both cuts, so
    // all the prerendered text (every journal page, every note) is laid out and reachable.
    document.documentElement.classList.remove("js", "enhanced", "cine", "portrait", "intro-pending");
  });
