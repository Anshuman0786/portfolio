# THE UNFINISHED — production kit
For Anshuman Nigam's cinematic anime-hybrid developer portfolio.

## Use with Claude Code
1. Extract the zip in a separate directory or paste the kit into the existing portfolio repo (do not replace files blindly).
2. Read `CLAUDE.md` as the authoritative implementation brief. If the repo already contains CLAUDE.md, merge instead of overwriting; retain repo-specific instructions.
3. Open `motion/index.html` in a modern browser via a local server (e.g. from this directory run `python3 -m http.server 8080`, then visit http://localhost:8080/motion/). It is a runnable **motion laboratory**, not the completed portfolio. 
4. Inspect `assets/manifest.json`. Use provided WebP/PNG artwork and optional audio only where listed as present. `reference/approved-character.png` is the approved studio reference, not a page background. The original personal photos are not included.
5. In Claude Code, say: "Read this kit's CLAUDE.md and asset manifest. Audit my existing portfolio first, preserve my actual content and links. Implement in phases and show me working previews. Use the motion laboratory as a behavioral reference. Do not invent project data."
6. Build each phase and get owner approval before production. The exact repository, current résumé, links and content need to come from the actual source or owner.

The HTML lab demonstrates real browser-programmed animations and interactions. The scene plates are static original illustrated art; most motion is procedural, not a pre-rendered anime film. An original 10-frame scarf-flutter GIF is included as a small optional character detail. It contains demo text and a sample project layout, not invented claims. 

Optional browser smoke test (requires Node and Playwright/Chromium available): from the kit directory, install Playwright in a temporary test project or use an existing installation, then run `node motion/smoke-test.cjs`. Set `CHROMIUM_PATH` if using a known local browser executable. The script starts its own local Python HTTP server on port 8767. This test is provided but has not been successfully executed in this workspace because the browser executable was missing. See QA.md.
