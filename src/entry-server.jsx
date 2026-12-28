import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import App from "./App.jsx";
import ExperienceShell from "./components/experience/ExperienceShell.jsx";
import PocketShell from "./components/pocket/PocketShell.jsx";
import { routeFor } from "./lib/route.js";
import { provideShells } from "./lib/shell.js";

provideShells({ desktop: ExperienceShell, pocket: PocketShell });

// Used only at build time by scripts/prerender.mjs. `shell` picks which cut of the story to
// render: the page ships both (the wide film in the document, the Pocket Cut in a <template>).
export function render(path, shell = "desktop") {
  return {
    view: routeFor(path),
    html: renderToString(
      <StrictMode>
        <App path={path} ssrShell={shell} />
      </StrictMode>,
    ),
  };
}
