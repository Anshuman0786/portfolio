# Portfolio — Anshuman Nigam

React 18 + Vite 5, plain CSS, hosted on Vercel.

```
npm install
npm run dev      # local dev server
npm run build    # production build -> dist/
```

## Where to edit what

Every component has its own `.css` file right next to it.

| Change…                              | File                                   |
| ------------------------------------ | -------------------------------------- |
| Colors, fonts, page scroll           | `src/styles/base.css`                  |
| First screen (big image, tagline)    | `src/sections/Hero.*`                  |
| Panel row behaviour (hover/expand)   | `src/components/Panel.*`               |
| About / Skills / Projects / Journey / Contact text + look | `src/sections/<Name>.jsx` / `.css` |
| Skill page layout (shared)           | `src/skills/SkillPage.*`               |
| One skill page's text / colors       | `src/skills/React.*`, `VSCode.*`, `GitHub.*`, `JS.*` |
| Running character bar                | `src/components/RunnerStrip.*`         |
| Custom mouse cursor                  | `src/components/Cursor.*`              |

## Images

All images are in `public/images/` as **WebP**. When you add a new one, convert it first, e.g.
`magick photo.png -quality 80 photo.webp`. Never commit multi‑MB PNGs, because they make the site slow.
Images are cached for 7 days, so give a changed image a **new file name** if it must update instantly.
