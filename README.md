# The Unfinished: Anshuman Nigam

A developer portfolio told as a short illustrated film in seven chapters, with a plain recruiter view
one click away. Wide screens play the film (the Director's Cut); phones and upright tablets read the
**Pocket Cut**, a separate vertical edition of the same story with its own portrait artwork.

React 18 · Vite 7 · plain CSS · native scroll · three.js (Chapters 01 → 02 only, loaded on demand) · Web Audio · Playwright. No animation libraries.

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
  lib/media.js                every media path (public/media): the one place they are spelled
  lib/back.js                 the Back stack: whatever is open offers one step back
  world3d/                    the real-time 3D world of chapters 01 → 02 (below)
  motion/timeline.js          the scene timeline (below)
  motion/transitions.js       the wide film's six seams
  motion/bridges.js           the bridge shots' camera maths, shared by both cuts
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
tests/                        Playwright, one spec per build phase; pocket-*.spec.js for the Pocket Cut;
                              world3d.spec.js runs the 3D journey on the GPU and skips without one
3d/                           Blender production files and tools (not deployed)
```

**The real-time world (chapters 01 → 02).** The desert, the observatory, its door and the study
behind it are one 3D scene, exported from Blender (`3d/observatory`, never deployed) to
`public/media/3d` and drawn with three.js. One number drives all of it: the journey's progress `P`
(0 at the top of the page, 1 where Chapter 02's own stage takes over), read from the scroll position
every frame. Camera position, lens, door angle, hero text and the handoff are functions of `P`, so
scrolling back replays the same frames and stopping anywhere leaves a finished picture; only wind,
clouds, the lantern and the rain run on a clock.

| File | What it does |
| --- | --- |
| `world3d/path.js` | The camera's stations and the curve through them, the door's swing. Pure numbers |
| `world3d/world.js` | Loads the GLB, builds GPU instances for rocks and foliage cards, one static shadow map, then three passes: the scene (multisampled), the plate (contact shade, ink where depth breaks, paper grain) and anti-aliasing (FXAA). Graphics quality Low / Medium / High, adapting to the frame rate. Carries three.js, so it is a separate chunk fetched after first paint |
| `world3d/materials.js` | Every surface as a shader keyed by the Blender material's name, built on Poly Haven's CC0 materials (diffuse, normal, roughness) and coloured from the paintings' palette, lit in two cel bands; the painted sky; the plate and anti-aliasing passes |
| `world3d/study.js` | The room behind the door, built as real geometry at real sizes (desk 75 cm, chair seat 45 cm, a window with rain on its glass, lamp, shelf, the notebook), laid out from where Chapter 02's notebook painting was drawn. Over the last steps that painting is laid over the room through its own camera, so the last frame is Chapter 02's picture and the handoff is the same picture |
| `world3d/state.js` | Whether the world is on screen, whether this browser can draw it (WebGL 2 on real graphics hardware; `?gl=off` / `?gl=on` to force), and the visitor's graphics choice (Auto, Low, Medium, High in the settings menu; `?quality=` for a visit) |
| `lib/loading.js` | The loading screen (`#loading` in `index.html`): there is no entry page. Its bar is real work (fonts, pictures, the world's code, geometry, textures, compiled shaders, first frame and a short calibration that settles the quality level); it lifts by itself, after 15 s at the latest, onto whatever is ready |
| `components/experience/FigureCanvas.jsx` | The figure on a small WebGL mesh: the scarf's two tails wave independently from a fixed neck, a few locks of hair lean; face and body never move |
| `components/experience/World3D.jsx`, `components/pocket/PocketWorld3D.jsx` | The canvas in each cut: lazy load, the frame loop (paused when the tab is hidden or the stage is covered), sound cues at the door, fallback, and giving the GPU memory back after Chapter 02 |

Where the world cannot run (no WebGL 2, a software renderer, a lost context, reduced motion) the
painted journey (`motion/gate.js`) plays exactly as before. Phones get the same world in an upright
framing with a lighter file, 1K textures, fewer instances and a lower pixel ratio.

Surfaces are Poly Haven CC0 assets (no attribution required; credited here): `old_sandstone_02`,
`rocky_terrain`, `gravelly_sand`, `weathered_planks`, `metal_plate_02`, `boulder_01`,
`grass_medium_01`. Desktop 3D assets total 9.2 MB, the phone's 3.6 MB.

The look is dust and gold: sunlight through dust (a soft key, charcoal-brown shade), fog that
gathers near the ground and deepens to the far ranges, drifting motes, two shadow maps (the hilltop,
and one that follows the lens), near-field contact shade, and a filmic grade in the plate pass.
None of it is a CSS filter over the canvas; the figure, a 2D drawing, is the one thing lit in CSS
(a contact shadow and a shade/rim laid through his own silhouette, `styles/scenes.css`).

```bash
3d/observatory/scripts/export_web.sh        # Blender → public/media/3d (needs Blender 5.3 and npx)
python3 3d/tools/fetch_polyhaven.py         # the seven Poly Haven CC0 source assets → 3d/assets/polyhaven (git-ignored)
python3 3d/tools/world_textures.py          # → public/media/3d/tex: 2K and 1K surface maps, the sky, the foliage atlas
python3 3d/tools/study_textures.py          # the study's projection painting
node 3d/tools/shot.mjs /tmp/shots --p 0,0.5,0.9 --fps   # GPU screenshots and frame rate at chosen P
node 3d/tools/handoff.mjs /tmp/handoff      # last 3D frame vs the stage that replaces it
node 3d/tools/cold.mjs /tmp/cold            # a cold start: what the loading screen waits for, and for how long
node 3d/tools/scarf.mjs /tmp/scarf          # which parts of the figure move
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

A vertical illustrated story in ordinary document flow: no scroll snapping, no touch or wheel
interception, no overflow lock. The only things that hold still are the six bridge stages, each for less
than a screen of scrolling. Same chapters, anchors, `content.js`, game engines and audio engine as the
film; its own components (`src/components/pocket/`), styles (`.pocket-shell`, `src/styles/pocket.css`) and
seven portrait paintings (`public/media/mobile/`).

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

**The camera** (`pocketMotion.js`, `pocketBridges.js`, `geometry.js`, `pocketFx.js`; styles under "THE
CAMERA" in `pocket.css`). The page scrolls natively. The one scroll job (`usePocketScroll.js`, on the shared
`motion/frame.js` scheduler) hands the header's position to one controller, which reads how far each frame
(`[data-pm]`) has travelled and poses its pictures for exactly that position. Nothing is timed, so every
move runs both ways and stopping anywhere leaves a finished picture. No CSS scroll timelines are used.

- *Stages.* While the camera can run, each chapter's establishing shot is a stage one screen high inside a
  frame 72 % of a screen taller. The stage holds under the header (CSS `position: sticky`, local to that
  frame) while the frame scrolls past it, and that travel is the progress of the way in. When it is used up
  the stage is simply the chapter's picture and scrolls on. A chapter link lands where the way in is over.
- *The six ways in* (`pocketBridges.js`). Through the observatory's doorway; along one desk (its own stage,
  between two chapters); past the bench and under a stone arch, onto the corridor; through the far double
  door, whose two leaves swing on their hinges; into a photograph pinned to the evidence board; into the
  cinema's screen. The scene being left is a painting in its own pixels with the opening cut out; the next
  chapter's picture is held behind the opening (`heldTo` in `motion/bridges.js`) and is exactly the stage by
  the time the opening has swallowed it.
- *Scene cameras.* Once its way in is over, each shot zooms about one point of its painting (up to 1.2×),
  which cannot show an edge. The hero and the corridor have a nearer plane of the same painting, masked,
  that moves 1.4× as fast as the plane behind it.
- *Atmosphere* is three small canvas effects drawn by the shared frame loop, only while their frame is on
  screen: dust in depth layers, rain on the window panes, and a "warp" that redraws part of a painting in
  sliding bands (heat on the horizon, the scarf, light on the water). Lamps, the tube and the reels are CSS
  loops that exist only inside a live frame.
- *Off switch.* Stages need script and allowed motion, both known before first paint; the moves are behind
  `html.pm-on`. With reduced motion, a failed bundle or an error, every chapter is a still picture in the
  page and all content is there.

**Back and Next** (`PocketNav.jsx`, `ChapterNav.jsx`, `lib/back.js`). Both cuts have Back and Next in the
header. Back is always one step: out of whatever is open (a game → the arcade → the machine's desktop → the
room; a focused object on the wide film), otherwise the previous chapter. Chapter jumps are history entries
(the browser's Back returns from them) and land on the chapter itself, never part-way through a seam.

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

Everything is under `public/media/`, and `src/lib/media.js` is the only place a path is spelled.

| Folder | Files | Used for |
| --- | --- | --- |
| `desktop/` | `wanderer` `origins` `workshop` `archives` `cinema` `epilogue` `.webp` (1672×941) and a `-small` copy of each (900×507) | The wide film's six paintings; the small copies for small landscape screens and the 404 page |
| `mobile/` | `wanderer` `origins` `workshop` `archives` `evolution` `cinema` `epilogue` `.webp` (portrait, about 990×1590) | The Pocket Cut's seven paintings. Only the hero is fetched up front |
| `transitions/` | `01-observatory-doorway` (992×1586), `02-shared-desk`, `03-archive-threshold`, `04-archive-doors`, `06-cinema-screen` (1536×1024) | The bridge shots, numbered by the chapter they lead out of. Both cuts use all five; each loads as its chapter approaches |
| `characters/` | `wanderer-figure.webp` (+ `-480`), `wanderer-scarf-wind.gif`, `anshuman-portrait.webp` | The hero figure, the scarf easter egg (a still under reduced motion), the hero's portrait shot |
| `projects/` | `preza-storefront.webp` | Evidence screenshot in Evolution |
| `audio/` | `film-leader.mp3`, `score.mp3` | Countdown cues (the source of every SFX); score and chapter ambience |
| `documents/` | `anshuman-nigam-resume.pdf` | The résumé. Its old address `/Anshuman-Nigam-Resume.pdf` redirects here (`vercel.json`, `netlify.toml`) |

There is no `textures/` folder because the site has no texture files: film grain and paper are drawn in CSS.
`public/og-image.jpg` (1200×630) and the icons stay at the root, where browsers and crawlers look for them.
Evolution on the wide film uses CSS paper, no painting.

The production kits these came from (and the briefs) are not in the repository. They were moved, intact, to
`../portfolio-source-kits/` beside it.

## Timings

| Beat | Timing |
| --- | --- |
| Start panel | Waits on real progress: desert plate, figure, display font (4 s "taking longer" fallback). Never on sound |
| Leader | Fade 0–0.3 s; digits 3/2/1 turn at 0.3 / 1.3 / 2.3 s on `performance.now()`; gate 3.3–3.55 s; Escape/Skip end it at once |
| Leader audio | The kit file's cues drift up to 47 ms from those seconds (transients at 0.287 / 1.253 / 2.238 s), so each cue is sliced and scheduled with its transient on the beat; gate clack = cue 3 at 0.45×. Verified offline within 0.4 ms |
| Score | Starts after the gate (or at once when sound is turned on later); loops with a 3 s equal-power crossfade |
| Chapter ambience | 1.2 s lowpass + gain ramps per chapter (muffled in the archives, open air outdoors) |
| Scene lengths | Wanderer 375svh · Origins 530 · Workshop 500 · Archives 420 + 48 per file · Evolution 470 · Cinema 480 · Epilogue 390. Seams: 125 · 130 · 120 · 140 · 80 · 120svh |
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

**The Continuity Reel (bridge shots, both cuts).** Four new transition paintings and the existing doorway
join the chapters in both cuts, played by one set of camera maths (`motion/bridges.js`, a port of the kit's
reference). On the wide film each lies over the outgoing stage for its seam and is brought in over something
both paintings show (the arch behind the computer, the door at the end of the aisle, the screen across the
booth). On the Pocket Cut each plays on a stage that holds for 72 % of a
screen. Both cuts have Back and Next.

| Check (production build, headless) | Result |
| --- | --- |
| Unit (`node --test`) | 181 pass, including the kit's reference checks ported to `tests/unit/bridges.test.mjs` |
| Playwright, Chromium | 233 tests. 229 of 230 pass in the parallel run; the 3 timing tests (`@measured`) pass on one worker, where `npm run test:e2e` now runs them |
| Playwright, Firefox | the Pocket Cut's six ways in, cameras, atmosphere and Back/Next, with CSS scroll-driven animations switched off |
| Frame time, phone, 4× CPU throttle | median 16.7 ms, p95 16.8 ms, no frame over 50 ms across the whole story |
| Looked at, not only tested | every seam on the wide film at 1366×768 (eight to twelve stops each); every Pocket stage at 390×844 (seven stops each), spot checks at 320×568, 360×800, 412×915, 768×1024, 844×390 and in Firefox |

One desktop arcade test ("Press Start" after opening a game) fails about one run in sixteen. It does the
same on the commit before this work, so it was left alone.

Shortcomings worth knowing: 02 → 03 on the wide film ends in a registered dissolve between two different
paintings of the same computer (the bridge draws it from the side, the bench from the front), so for a
moment both are visible; 01 → 02 on the wide film dissolves from the distant observatory to its doorway,
because the wide desert has no door to register on; on a phone the far door is wider than the stage, so it
is past the frame by three quarters of the hold; the hero's hair still does not move (there is no cut-out
of the portrait figure). Nothing here has been seen on a real phone.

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
