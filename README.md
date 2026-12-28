# The Unfinished: Anshuman Nigam

A developer portfolio told as a short illustrated film in seven chapters, with a plain recruiter view
one click away. Wide screens play the film (the Director's Cut); phones and upright tablets read the
**Pocket Cut**, a separate vertical edition of the same story with its own portrait artwork.

React 18 · Vite 7 · plain CSS · native scroll · Web Audio · Playwright. No animation libraries.

```bash
npm install
npx playwright install chromium   # once, for the tests
npm run dev       # http://localhost:5173
npm run build     # client + SSR build, prerenders dist/index.html, dist/recruiter/, dist/404.html
npm run preview   # serve the build on http://localhost:4173
npm test          # unit tests, then the Playwright suite against the preview build (run `npm run build` first)
```

| Route | What it is |
| --- | --- |
| `/` | The film, or the Pocket Cut on a phone. Same chapter deep links in both: `#wanderer` `#origins` `#workshop` `#archives` `#evolution` `#cinema` `#epilogue`, and project files `#file-<slug>` |
| `/recruiter/` (or `/?view=recruiter`) | Static, printable one-page résumé view: no motion, sound or easter eggs. Project anchors `#project-<slug>` |
| `404.html` | "This reel isn't in the archive." |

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
| `pocket` | Pocket Cut display lines only (chapter taglines, a few labels, the "prepared answers" note). *Proposal* copy; every fact still comes from the exports above |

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
  App.jsx                     routes: story | recruiter | notfound; mounts one cut of the story
  lib/shell.js                which cut (wide film or Pocket Cut), by viewport only; lazy-loads it
  lib/chapter.js              active chapter, shared by both cuts
  motion/timeline.js          the scene timeline (below)
  motion/preferences.js       reduced-motion + "cine" layout detection
  audio/audioEngine.js        opt-in Web Audio engine
  scenes/                     the seven chapters
  components/experience/      FilmLeader, ChapterNav, Plate (art frame), Particles, ExperienceShell
  components/interaction/     Journal(+Canvas), Terminal, ProjectDossier, SnakeGame, ContactLetter, *Secret
  components/pocket/          the Pocket Cut: PocketShell, PocketNav, seven scenes, PocketCRT
  components/pages/           RecruiterView, NotFound
  arcade/                     the four game engines (pure, tested), best scores, pointer geometry
  components/Cursor.jsx       custom cursor (film only, mouse devices only)
  styles/                     base, nav, film (art frame + leader), scenes, interactions, recruiter, pocket
scripts/prerender.mjs         writes per-route HTML with titles, canonical, noindex for 404
tests/                        Playwright, one spec per build phase; pocket-*.spec.js for the Pocket Cut
```

**Scenes.** Each chapter is a tall `<section>` holding a sticky full-screen stage. Scenes overlap by 60svh so
one cross-fades into the next with no dead scroll. `useScene` turns scroll position into a scene time `t`
(0 = fully in, 1 = next scene starting) and writes named tracks as CSS variables (`--push`, `--book`, …);
CSS does the rest. `data-at="from,to"` windows make controls interactive only while they are on screen.
One `requestAnimationFrame` loop serves the whole page; React never re-renders on scroll.

**Art frame.** Paintings are 1672×941. Container-query math keeps them covering the stage around a focal
point, and `.on-art` overlays (the CRT terminal, the cinema screen, the soap) are positioned in painting
coordinates so they stay on the right pixel at any aspect ratio.

**Layouts.** The pinned "cine" layout needs JS, motion allowed and a viewport ≥ 761×601. Otherwise (short
windows, reduced motion, no JS, or the app failing to load) the same HTML reads as a normal page. Phones
and upright tablets do not get either of these: they mount the Pocket Cut.

## The Pocket Cut (phones and upright tablets)

A vertical illustrated story in ordinary document flow: no pinning, no scroll snapping, no touch or wheel
interception, no overflow lock. Same chapters, anchors, `content.js`, game engines and audio engine as the
film; its own components (`src/components/pocket/`), styles (`.pocket-shell`, `src/styles/pocket.css`) and
eight portrait paintings (`public/the-unfinished/pocket/`).

**Which cut.** `POCKET_QUERY` in `src/lib/shell.js`: width ≤ 767px in either orientation, upright tablets up
to 1024px, and phones on their side (≤ 1024px wide and ≤ 500px tall). It looks at the viewport only, never
at the motion preference: reduced motion keeps the phone layout and stills its motion. The same query runs
in `index.html` before first paint (a unit test keeps the two strings identical).

**One cut at a time.** The page ships both prerendered: the film in `#root` (also the no-JS page) and the
Pocket Cut in an inert `<template>` that `index.html` swaps in on a phone before anything is painted, so
hydration matches and no id exists twice. Each cut is its own JS chunk; a phone never downloads the film's
camera and reel. If the viewport crosses over while reading (rotating a tablet), `App.jsx` loads the other
cut and swaps it in at the same chapter: the sound, the chapter and the URL hash carry across, and no
opening overlay is shown again.

**Scenes.** Hero → journal on real paper with "Talk to me"
(prepared answers, matched locally, nothing sent) → the computer → the project dossiers (featured ones open, the rest a list) as native
`<details>` that open in place (`#file-<slug>` opens one) → a red-thread timeline → the projection room →
a letter that opens the visitor's own mail app → a last wide shot of the lake with the title, then credits.

**The camera** (`pocketMotion.js`, `geometry.js`, `pocketFx.js`; styles under "THE CAMERA" in `pocket.css`).
The page scrolls natively and is never pinned or snapped. The one scroll job (`usePocketScroll.js`, on the
shared `motion/frame.js` scheduler) hands the header's position to one controller, which writes how far each
frame (`[data-pm]`) has travelled up the screen as CSS custom properties (`--pm`, `--pm-in`, `--pm-out`,
`--pm-read`, `--pm-pass`); the stylesheet turns those into transforms. Nothing is timed, so every move runs
both ways and stopping anywhere leaves a finished picture. No CSS scroll timelines are used.

- *Scene cameras.* Each establishing shot zooms about one point of its painting (1× to 1.1–1.22×), which
  cannot show an edge. The hero and the corridor have a nearer plane of the same painting, masked, that
  moves 1.4× as fast as the plane behind it.
- *The six ways in* play inside the next chapter's own frame as it rises to the header. Four are a walk
  through an opening painted in the scene being left (observatory doorway, the archive's far door with its
  two hinged leaves, a photograph on the evidence board, the cinema screen): the old painting lies over the
  new frame with the opening cut out, and the new picture is held to the opening until it is the frame
  (`PORTALS` and `portalAt` in `geometry.js`). Origins → Workshop is one pan along the desk across two
  paintings; Workshop → Archives is the room sliding off behind a cabinet that crosses faster than it.
- *Atmosphere* is three small canvas effects drawn by the shared frame loop, only while their frame is on
  screen: dust in depth layers, rain on the window panes, and a "warp" that redraws part of a painting in
  sliding bands (heat on the horizon, the scarf, light on the water). Lamps, the tube and the reels are CSS
  loops that exist only inside a live frame.
- *Off switch.* Everything is behind `html.pm-on`, set only while the controller runs and motion is
  allowed. With reduced motion, a failed bundle or an error, every chapter shows its own picture, whole and
  still, and all content is in the page.

**The computer** (`PocketCRT.jsx`). One painted machine and one live screen, not a modal. The painting is
laid out at its close-up size and a single wrapper's transform moves the camera (680 ms), so the page never
re-flows, the stage keeps its height and taps land exactly. One tap, click or Enter powers it on. Terminal
commands are tapped (no text field, so no phone keyboard). The arcade runs the same four engines on the
same glass with hold-able controls on the bench under the monitor: per-finger ownership, multi-touch
(steer and brake together), drag and flick on the glass, release on up/cancel/lost capture/blur/hidden tab.
The animation loop exists only while a game is actually running. Best scores use the film's keys
(`unfinished.arcade.v1.<game>`), so both cuts agree. On a phone held sideways the glass and the controls
sit side by side.

Glass and screen positions (`17.3%, 28.05%, 63.5% × 27%` on `workshop.webp`; `23%, 24.6%, 55% × 17.5%` on
`cinema.webp`) are measured on those two paintings and belong to them only.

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

From the Pocket Cut kit, copied unchanged to `public/the-unfinished/pocket/` (about 1.8 MB in all; only the
hero is fetched up front, the rest load as the reader approaches them):

| File | Native px | Where |
| --- | --- | --- |
| `wanderer.webp` | 992×1586 | 01 hero (195 KB, preloaded on phones) |
| `observatory-door.webp` | 992×1586 | the doorway between 01 and 02 |
| `origins.webp` | 1080×1440 | 02 Origins |
| `workshop.webp` | 941×1672 | 03 The Workshop (the computer) |
| `archives.webp` | 992×1586 | 04 The Archives |
| `evolution.webp` | 992×1586 | 05 Evolution |
| `cinema.webp` | 941×1672 | 06 Beyond the Code |
| `epilogue.webp` | 992×1586 | 07 Epilogue |

The Pocket Cut reuses the film's two audio files and the Preza evidence screenshot; nothing is duplicated.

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
Discoveries and arcade best scores are stored only in this browser; nothing typed into "Talk to me" is sent anywhere. If the app bundle fails or hangs, the page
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

## QA (Pocket Cut, production build)

Run with `npm run build && npm test`. Sizes covered: 320×568, 360×800, 390×844, 412×915, 430×932,
768×1024 and landscape 844×390, with touch emulation.

| Check | Result |
| --- | --- |
| Unit (`node --test`) | 104 tests: the 82 existing plus pointer mapping with letterbox offsets, per-finger holds, best-score keys and failure-safe storage, and the cut-selection query |
| Playwright | 177 tests: the 73 existing (4 updated for the new phone behaviour), 5 for the wide film's CRT (mouse and keyboard paths), 99 in `pocket-*.spec.js`. The new specs repeated 3× clean (312 runs) |
| Pocket Cut coverage | every size: shell, overflow, paintings, touch targets ≥ 44px, anchors; menu, hash/history, deep links; every journal page, question, typed and unknown question; all 9 dossiers and their links; 6 milestones and evidence; reels and the leader; the letter (mail hand-off mocked, never sent); sound (off by default, one score, hidden tab); reduced motion (system and visitor, at runtime); the computer at every size with all four games (launch, hold, multi-touch, cancel paths, pause, restart, back, power off, one loop at most, score persistence across both cuts); switching cuts; no-JS, failed bundle, slow, missing and offline assets |
| Desktop regression | 18 screenshots (1366×768 and 1920×1080: hero, workshop, CRT, projects, evolution, transition, cinema, epilogue, recruiter) before and after: at most 0.02% of pixels differ (the CRT clock and the animated cursor) |
| First load on a phone (390×844, Chromium) | critical path about 437 KB transferred: HTML 21, CSS 28, JS 81, fonts 116, hero painting 191. No film art, film code or audio. The next shots then load lazily at low priority |
| Web vitals, emulated (150 ms RTT, 4 Mbit/s, CPU 4× slower) | LCP about 1.1 s (the hero painting), CLS 0.00 on load and across a full tour, slowest tap 110–170 ms |
| Scrolling, CPU 4× slower | steady 16.7 ms frames through the whole story, no long frames; no animation loop runs while reading |

These are emulated measurements in headless Chromium. **Not yet verified:** a real Android phone (the owner's
Samsung), Safari on iOS (safe areas, the dynamic toolbar, CSS scroll timelines fall back to still shots
where unsupported), a real mail app hand-off, and a screen reader pass by a person.

## The continuity repair (V3)

What changed on `feature/continuity-repair`, in the order it was done:

- **Stability.** The freeze during transitions was `overscroll-behavior: contain` on boxes under
  the pointer swallowing wheel and touch scroll; it is gone. The single frame loop (`motion/frame.js`)
  isolates every callback, never runs two loops, and recovers after a hidden tab. If the film's
  render ever throws, the page drops to its plain readable layout with a notice instead of sticking.
- **Painted geometry.** The CRT glass and the cabinet screen are traced from the paintings
  (`motion/glass.js`, `scenes/CinemaRoom.jsx`); live content is clipped to those shapes. The notebook
  is a measured curved surface (`motion/notebook.js`): words are set per word on the page's curve
  and the page turn is a canvas mesh of the painted leaf.
- **Seams.** Origins to Workshop is one camera move along the desk; the archive doors are the
  painting's own door, opening onto Evolution; the unlabelled box opens and holds a note
  (`boxNote` in `content.js`).
- **Arcade.** One controller (`arcade/useArcade.js`) drives all four games in both cuts; engines emit
  events and `audio/arcadeAudio.js` plays original synthesized sounds for them, only when sound is on.
  Retro Grand Prix has three circuits, gears, opponents, laps and best-lap records.
- **Pocket Cut.** Name, role, pitch and View projects / Résumé / Contact are on the first screen;
  skills come before the computer; featured projects are open dossiers and the rest a list; the box
  and the far door are close shots cut from the corridor painting; each scene has a plain-text
  fallback with retry. Notebook entries and reel notes collapse only under `html.enhanced`, which
  the boot script sets before first paint and removes if the app never starts.

| Check (production build, headless Chromium) | Result |
| --- | --- |
| Unit (`node --test`) | 162 pass |
| Playwright | 205 pass, twice in a row. One desktop arcade test failed once in an earlier full run and passed 6/6 alone; not reproduced since |
| Freeze | wheel sweep through every seam at 1366×768 and 1536×864; 60 s idle on each seam at 1366×768; hidden tab, blur, resize, history, forced render failure |
| Looked at, not only tested | every desktop chapter and seam at 1366×768 and 1536×864, chapters at 1920×1080; the Pocket Cut full length at 320×568, 360×800, 390×844, 412×915, 430×932, 768×1024, 844×390 |

**Pocket Cut motion overhaul.** Unit 187 pass. Focused Playwright: 119 in `pocket-*.spec.js` (the camera
at 360×800, 390×844 and 412×915: all scenes move and scrub back, no painting edge at any quarter-screen
stop, the six ways in forwards, held mid-way and backwards, fast and reversed scrolling; atmosphere on and
off screen; failed bundle; and the same in Firefox with CSS scroll-driven animations switched off). The
desktop film's files are untouched; its full suite was not re-run for this round. Not seen on a real phone:
the judgement of how the moves feel under a thumb, and frame rate on a low-end device, are still open.
No artwork was added. The scarf moves by warping the painting; the hair does not move, because there is
no separate figure cut-out for the portrait hero (the wide film's `wanderer-wind.gif` is a different pose
and scale).

**Not verified:** WebKit (not installed here), any real phone or tablet, real speakers
(game sound levels were set from the graph, not by ear), a screen reader pass by a person.

**Known rough edges:** the cabinet close-up is soft at about 5× zoom (a higher-resolution cabinet
painting would fix it); the door jambs blur as the camera passes through; Evolution on the wide film
has no painted plate behind the door; racer difficulty was balanced with a scripted driver only.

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
8. Pocket Cut: approve the chapter taglines and labels in `content.js` → `pocket` (proposal copy from the brief).
9. The transcript line still reads "CGPA 7.5" (`milestones[0]`, `journey`): confirm against the latest résumé.
10. Four further easter eggs were requested for a later stage; none are built yet.
