# THE UNFINISHED: Phase 0 inventory

Audited 2026-12-27 on branch `feature/the-unfinished`. `main` keeps the previous editorial/runner design untouched,
so it stays available as a rollback.

## Existing repo

| Item | Finding |
| --- | --- |
| Stack | React 18 + Vite 7, plain JS + CSS, npm. Had GSAP, Lenis, Fontsource. No TypeScript, no lint, no tests. |
| Routes | One page (`/`), with sections Hero, About, Skills, Work, Journey, Contact. |
| Content model | `src/content.js`: all copy, also read by `vite.config.js` for meta, JSON-LD, sitemap, robots and llms.txt. |
| Forms | Contact form. `contact.formspreeId` is empty, so it falls back to `mailto:` with the message pre-filled (honest status message). |
| Analytics | None found. |
| Deploy | `vercel.json` and `netlify.toml` (cache and security headers). The canonical URL comes from the environment at build time. |
| Assets | Résumé PDF, favicons, OG image, an illustrated avatar (not a photo) and runner sprites. |
| Uncommitted | `src/components/Cursor.jsx` (owner WIP). Left untouched and never staged. |

## Verified content table

Sources: **R** = `public/Anshuman-Nigam-Resume.pdf`, **C** = existing `src/content.js` (owner's site),
**G** = public GitHub API/README (checked 2026-12-27), **L** = the link responded.

| Fact | Value | Source |
| --- | --- | --- |
| Name | Anshuman Nigam | R C |
| Role | Full Stack Web Developer | R C |
| Location | Kanpur, India | C |
| Education | B.Tech CSE, PSIT Kanpur, 3rd year, CGPA 7.5 | R C |
| Availability | Open to remote full-stack / software internships | R C |
| Email | anshumannigam40@gmail.com | R C |
| GitHub | https://github.com/Anshuman0786 | C G L(200) |
| LinkedIn | https://www.linkedin.com/in/anshuman-nigam-a857562b4/ | C (999 to bots, which is normal for LinkedIn) |
| LeetCode | https://leetcode.com/u/anshuman_2007/ | C (403 to bots, which is normal) |
| HackerRank | https://www.hackerrank.com/profile/anshumannigam40 | C L(200) |
| Preza store | https://preza.co.in/ (live, freelance, page-one Google ranking claim) | R C L(200) |
| Projects on résumé | Preza, Collaborative Code Editor, URL Shortener, Task Management App, Job Portal, Expense Tracker | R |
| Projects only on site | Mini Search Engine (C++). Redis + Docker on the URL shortener and Docker on the editor | C only |
| SentinelAI | Public repo `Sentinal-AI`. README describes it as an engineering scaffold: OTel + Kafka + FastAPI + React work; ML/RAG modules are placeholders | G |
| Snake Game | Public repo `Snake-Game`: C++ + raylib, release downloads | G |
| Future-Grades | Repo exists. Homepage `future-grades.vercel.app` returns **404**, and there is no README | G (not usable as evidence) |
| discipline-bot | Repo exists (Python). No README | G (not usable as evidence) |
| AI Powered Time Traveler | Not found on GitHub | none |
| Old portfolio | https://portfolio-delta-seven-50px1yjmqt.vercel.app/ (200). The repo homepage points to https://portfolio-anshuman-nigam.vercel.app (200) | L |

## Decisions taken (defaults; owner can change)

- **Featured dossiers (6):** Preza, SentinelAI, Code Editor, URL Shortener, Snake Game, Task Management App.
  **Also on file (3):** Job Portal, Expense Tracker, Mini Search Engine. Nothing was deleted from the content.
- SentinelAI is described with its honest status ("engineering scaffold"), with no metrics.
- **CGPA appears only in the recruiter view's education line**, because it is on the résumé. The brief says not to
  claim CGPA, so it is kept out of the film.
- The "7 projects built" stat is not shown, because there are now 9 projects on file.
- Batch years (2024–2028) are **not shown** because they are unconfirmed. The site says "3rd year".
- Phone number from the PDF is not repeated on the site.

## Unknowns for the owner (TODO in `content.js`)

1. Batch years for the B.Tech, and a date for the Preza engagement.
2. Repo links for the résumé projects (none of them are public on GitHub).
3. Whether the Mini Search Engine and Redis/Docker should stay, since they are not on the current résumé PDF.
4. Approval of the "Beyond the code" copy (cinema, story games), which is proposal copy and not a quote.
5. Permission to screenshot preza.co.in for its dossier (the brief requires permission/credit for client artifacts).
6. A real contact backend (Formspree ID) or keep `mailto:`.
7. Production domain, and whether "The Unfinished" is also the SEO title (it is used now, as the brief proposes).
