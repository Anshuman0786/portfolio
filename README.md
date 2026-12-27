# The Unfinished: Anshuman Nigam

A developer portfolio told as a short illustrated film in seven chapters, with a plain recruiter view
one click away. Built from the production kit in [`THE_UNFINISHED/`](THE_UNFINISHED/CLAUDE.md).

React 18 · Vite 7 · plain CSS · native scroll · Web Audio · Playwright. No animation libraries.

```bash
npm install
npx playwright install chromium   # once, for the tests
npm run dev       # http://localhost:5173
npm run build     # client + SSR build, prerenders dist/index.html, dist/recruiter/, dist/404.html
npm run preview   # serve the build on http://localhost:4173
npm test          # Playwright suite against the preview build (run `npm run build` first)
```

| Route | What it is |
| --- | --- |
| `/` | The film. Chapter deep links: `#wanderer` `#origins` `#workshop` `#archives` `#evolution` `#cinema` `#epilogue` |
| `/recruiter/` (or `/?view=recruiter`) | Static, printable one-page résumé view: no motion, sound or easter eggs. Project anchors `#project-<slug>` |
| `404.html` | "This reel isn't in the archive." |

The previous editorial/runner design is untouched on `main`.

## Editing content

**All text lives in [`src/content.js`](src/content.js).** The original exports (`person`, `about`, `skills`,
`projects`, `journey`, `contact`, `socials`, `site`) still drive both views. The film adds:

| Export | Used for |
| --- | --- |
| `film` | Chapter titles, lines and the start-panel copy. Marked *proposal* where it is not your own wording |
| `journal` | The three pages of the Origins notebook |
| `milestones` | Evolution wall notes. No date is shown unless it is filled in |
| `interests` | The four film canisters in Beyond the Code |
| `discoveries` | The four easter eggs (ids must match the components) |
| `credits` | Epilogue credits |

`projects[].featured: true` puts a project in the Archives as a full file; the rest go to "Also on file".
Every project, featured or not, is in the recruiter view. Search `content.js` for `TODO` for missing facts.

**Contact:** with `contact.formspreeId` empty, the letter opens the visitor's email app (status text says
exactly that; it never claims the message was sent). Paste a [Formspree](https://formspree.io) form ID
to send in-page.

## How it works

```
src/
  content.js                  all copy
  main.jsx / entry-server.jsx client hydrate / SSR entry for the prerender
  App.jsx                     routes: story | recruiter | notfound
  motion/timeline.js          the scene timeline (below)
  motion/preferences.js       reduced-motion + "cine" layout detection
  audio/audioEngine.js        opt-in Web Audio engine
  scenes/                     the seven chapters
  components/experience/      FilmLeader, ChapterNav, Plate (art frame), Particles, ExperienceShell
  components/interaction/     Journal(+Canvas), Terminal, ProjectDossier, SnakeGame, ContactLetter, *Secret
  components/pages/           RecruiterView, NotFound
  styles/                     base, nav, film (art frame + leader), scenes, interactions, recruiter
scripts/prerender.mjs         writes per-route HTML with titles, canonical, noindex for 404
tests/                        Playwright, one spec per build phase
```

**Scenes.** Each chapter is a tall `<section>` holding a sticky full-screen stage. Scenes overlap by 60svh so
one cross-fades into the next with no dead scroll. `useScene` turns scroll position into a scene time `t`
(0 = fully in, 1 = next scene starting) and writes named tracks as CSS variables (`--push`, `--book`, …);
CSS does the rest. `data-at="from,to"` windows make controls interactive only while they are on screen.
One `requestAnimationFrame` loop serves the whole page; React never re-renders on scroll.

**Art frame.** Paintings are 1672×941. Container-query math keeps them covering the stage around a focal
point, and `.on-art` overlays (the CRT terminal, the cinema screen, the soap) are positioned in painting
coordinates so they stay on the right pixel at any aspect ratio.

**Layouts.** The pinned "cine" layout needs JS, motion allowed and a viewport ≥ 761×601. Otherwise (phones,
short windows, reduced motion, no JS, or the app failing to load) the same HTML reads as a normal page.

## Assets

From the production kit, copied to `public/the-unfinished/`:

| Kit file | Served as | Where |
| --- | --- | --- |
| `art/desert*.webp` | `art/desert.webp`, `art/desert-mobile.webp` | 01 The Wanderer |
| `art/journal*.webp` | `art/journal*.webp` | 02 Origins |
| `art/workshop*.webp` | `art/workshop*.webp` | 03 The Workshop |
| `art/archive*.webp` | `art/archive*.webp` | 04 The Archives |
| `art/cinema*.webp` | `art/cinema*.webp` | 06 Beyond the Code |
| `art/lake*.webp` | `art/lake*.webp` | 07 Epilogue, 404 |
| `art/wanderer.webp` | `art/wanderer.webp` + `wanderer-480.webp` (resized) | Hero figure |
| `art/wanderer-wind.gif` | same | Scarf easter egg (still image under reduced motion) |
| `reference/approved-character.png` | `art/portrait.webp` (600×700 crop of the three-quarter view) | Hero portrait shot |
| `audio/film-leader.mp3` | same | Countdown cues; source of every SFX |
| `audio/unfinished-score.mp3` | same | Score and chapter ambience |

`public/og-image.jpg` (1200×630) is composed from the desert plate, the figure and the title type.
Evolution uses CSS paper, no painting.

## Timings

| Beat | Timing |
| --- | --- |
| Start panel | Waits on real progress: desert plate, figure, display font (4 s "taking longer" fallback). Never on sound |
| Leader | Fade 0–0.3 s; digits 3/2/1 turn at 0.3 / 1.3 / 2.3 s on `performance.now()`; gate 3.3–3.55 s; Escape/Skip end it at once |
| Leader audio | The kit file's cues drift up to 47 ms from those seconds (transients at 0.287 / 1.253 / 2.238 s), so each cue is sliced and scheduled with its transient on the beat; gate clack = cue 3 at 0.45×. Verified offline within 0.4 ms |
| Score | Starts after the gate (or at once when sound is turned on later); loops with a 3 s equal-power crossfade |
| Chapter ambience | 1.2 s lowpass + gain ramps per chapter (muffled in the archives, open air outdoors) |
| Scene lengths | Wanderer 400svh · Origins 450 · Workshop 450 · Archives 360 + 55 per file · Evolution 420 · Cinema 450 · Epilogue 330 |
| Chapter jumps | Land at each chapter's first fully composed beat: Origins 0.33 · Workshop 0.23 · Archives 0.24 · Cinema 0.5 · Epilogue 0.43 |

Mix: music 0.2, SFX 0.35, −6 dB duck under SFX, at most 3 overlapping SFX, limiter on the master.

## What is animated, honestly

- **One frame animation:** `wanderer-wind.gif` (10 frames, from the kit), shown only in the scarf easter egg.
- **Everything else is procedural motion over still paintings:** scroll-driven camera pushes and pans, cross-fades,
  the portrait "shot change", light glows, the journal fold, the evidence wall pan, the dossier cover, and
  canvas particles (dust, rain, motes). Nothing in the paintings itself moves.
- **Sound:** only the two kit files. SFX are pitched slices of the leader's real click; pencil, eraser and
  rumble are deliberately silent. Ambience is the score filtered per room. No generated or third-party audio.
- **Homages** (soap, scarf, film canisters) are original lines and drawings: no quotes, likenesses, posters or score.

## Accessibility and fallbacks

Audio is off by default and nothing audio-related loads before a click. Visible sound toggle, volume, `M` to mute.
Reduced motion (system or the drawer toggle, remembered) removes the opening, pinning and parallax. One `h1`,
skip link, labelled dialogs that return focus, keyboard and touch alternatives for drawing and the game.
Journal sketches and discoveries are stored only in this browser. If the app bundle fails or hangs, the page
drops to the complete no-JS layout.

## QA (Phase 5, production build)

| Check | Result |
| --- | --- |
| Playwright | 59 tests (recruiter, no-JS, chapters, leader, scene timeline, journal, terminal, dossiers, arcade, contact, discoveries, sound, failure modes); 5× repeat clean (295 runs) |
| Lighthouse mobile, story | Simulated: performance 95, accessibility 100, best practices 100, SEO 100. Real devtools throttling: perf 91, LCP 2.1 s, CLS 0.001, TBT ≈ 285 ms |
| Lighthouse mobile, recruiter | 99 / 100 / 100 / 100, LCP 2.0 s (simulated) |
| axe-core | No violations on any chapter, recruiter or 404, at 1440×900 and 390×844 |
| Bundle | JS 230 KB (74 KB gzip), CSS 59 KB (14 KB gzip); first-paint images on mobile ≈ 93 KB (desert plate 62 KB + figure 32 KB) |

Not yet measured: a real low-power phone (the brief asks for one), and a screen reader pass by a person.
TBT comes from hydration on a 4× slowed CPU.

## Deploying

**Do not deploy to production until the owner has signed off** (see the questions below).

Vercel (`vercel.json`) or Netlify (`netlify.toml`): import the repo; build `npm run build`, output `dist`.
Both serve `recruiter/index.html` and `404.html` as static files, no rewrites needed. Set `site.url` in
`content.js` (or a `SITE_URL` env var) once a domain exists, so canonical URLs, the OG image and the sitemap
use it; until then the build warns and skips them.

## Questions for the owner

1. Batch years for the B.Tech, and a date for the Preza engagement.
2. Repo links for the résumé projects (none are public on GitHub).
3. Keep the Mini Search Engine and Redis/Docker? Neither is on the current résumé PDF.
4. Approve the proposal copy: chapter lines, "Beyond the Code" interests, journal and easter-egg wording.
5. Permission to show preza.co.in screenshots in its file (client artwork needs permission/credit).
6. Formspree (in-page sending) or keep `mailto:`.
7. Production domain, and whether "The Unfinished" should lead the SEO title.

Housekeeping once the film ships: the old design's files (`src/sections`, `src/runner`, `src/components/*`
outside `experience/interaction/pages`) and its dependencies (GSAP, Lenis, Bricolage, JetBrains Mono) are no
longer imported and can be removed.
