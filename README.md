# Portfolio: Anshuman Nigam

Dark, editorial one-page portfolio with a scroll-driven running avatar.
React 18 · Vite 7 · GSAP (ScrollTrigger, SplitText) · Lenis · plain CSS.

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # production build -> dist/
npm run preview   # serve the build locally
```

## Editing content

**All text lives in [`src/content.js`](src/content.js).** Name, pitch, about, skills, projects,
timeline, contact settings and links. You should never need to touch a component to change copy.

Search the file for `TODO`. Those are facts that weren't in the resume:

| TODO | What to add |
| --- | --- |
| `site.url` | Your custom domain (not needed on a plain `*.vercel.app` / `*.netlify.app` URL, which is detected at build time) |
| `projects[].github` | Repo links. The "Source on GitHub" button appears automatically |
| `projects[].year` | Year shipped (shown in the case study) |
| `journey[].when` | Dates for the freelance work and your B.Tech years |
| `about.personal` | One personal line (hobbies, life away from the keyboard) |
| `contact.formspreeId` | See *Contact form* below |

Other things you can change:

- **Project screenshots:** each project shows a vector illustration. To use a real screenshot instead, put a
  WebP in `public/images/projects/` and add `image: "/images/projects/name.webp"` to that project.
- **Resume:** replace `public/Anshuman-Nigam-Resume.pdf` (keep the file name, or update `site.resume`).
- **Runner style:** `site.runner: "vector"` (rigged SVG character) or `"sprite"` (the original image runner).
- **Colours and fonts:** tokens at the top of `src/styles/global.css` (`--accent`, `--bg`, …).

### Contact form

With `contact.formspreeId` empty, the form opens the visitor's email app with the message filled in.
For in-page sending: create a free form at [formspree.io](https://formspree.io), copy the ID from
`https://formspree.io/f/XXXXXXX`, and paste `XXXXXXX` into `contact.formspreeId`.

## How the runner works

`src/runner/`. The character is an SVG rig (`Character.jsx`). Each limb is a joint the engine rotates
every frame. `poses.js` defines poses as plain numbers so any two can be blended.

- The **run cycle is driven by scroll distance**, not time: scroll down to run forward, scroll up to turn
  and run back, stop and the runner idles.
- Per section: **waves** in About, **sits on a crate with a laptop** in Skills, **hops each project card**
  in Work (the hurdles are numbered like the projects), **presses SEND** at the bottom of Contact, and
  **cheers** after the form is sent. Leave the runner alone for 12 s and it dozes off.
- Three parallax layers (skyline, code glyphs, perspective grid floor) plus section signposts.
- Visitors can hide the runner (remembered per browser). With `prefers-reduced-motion` there's no smooth
  scrolling, parallax, running or preloader. The runner just shows the pose for the current section.

## Project structure

```
src/
  content.js            ← all copy
  App.jsx               page composition
  lib/motion.js         GSAP + ScrollTrigger + Lenis setup, reduced-motion flag
  runner/               Track (HUD band + parallax), Character (SVG rig), poses, engine
  sections/             Hero, About, Skills, Projects, Journey, Contact, Footer (+ CSS each)
  components/           Nav, Preloader, Cursor, Magnetic, SplitReveal, ProjectArt, Icons
  styles/global.css     design tokens, reset, buttons, utilities
public/                 resume PDF, favicons, OG image, avatar + sprite images
vite.config.js          fills <head> meta from content.js; emits sitemap.xml, robots.txt, llms.txt
```

## Deploying

**Vercel** (recommended; `vercel.json` is included):
1. Push to GitHub, then on vercel.com choose **Add New → Project** and import the repo.
2. Framework preset **Vite** (auto-detected). Build `npm run build`, output `dist`. Deploy.
3. Custom domain: *Settings → Domains*. Then set `site.url` in `content.js` (or a `SITE_URL`
   environment variable) so the canonical URL, OG image and sitemap use it.

**Netlify** (`netlify.toml` is included): *Add new site → Import from Git*, pick the repo, deploy.
The build settings are read from `netlify.toml`.

After the first deploy, paste the URL into [opengraph.xyz](https://www.opengraph.xyz) to check the share
card, and submit `https://your-domain/sitemap.xml` in Google Search Console.

## Images

Keep images as **WebP** (`magick photo.png -quality 80 photo.webp`) and never commit multi-MB PNGs.
Images are cached for 7 days, so give a changed image a new file name if it must update instantly.
