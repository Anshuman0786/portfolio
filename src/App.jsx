import { useEffect } from "react";
import ExperienceShell from "./components/experience/ExperienceShell.jsx";
import RecruiterView from "./components/pages/RecruiterView.jsx";
import NotFound from "./components/pages/NotFound.jsx";
import { startPreferences } from "./motion/preferences.js";
import { routeFor } from "./lib/route.js";

// The previous editorial/runner design is preserved on `main` (and in src/sections, src/runner).
export default function App({ path }) {
  const view = routeFor(path);
  useEffect(() => {
    if (view === "story") startPreferences();
  }, [view]);
  if (view === "recruiter") return <RecruiterView />;
  if (view === "notfound") return <NotFound />;
  return <ExperienceShell />;
}
