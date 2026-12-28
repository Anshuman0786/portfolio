// Prerender the story, recruiter view and 404 into static HTML (runs after `vite build` and the
// SSR build). Every page is complete, readable HTML before any JavaScript runs.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const dist = path.join(root, "dist");
const ssrDir = path.join(root, "dist-ssr");
const { render } = await import(pathToFileURL(path.join(ssrDir, "entry-server.js")).href);
const { site, person } = await import(pathToFileURL(path.join(root, "src/content.js")).href);
const template = fs.readFileSync(path.join(dist, "index.html"), "utf8");

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const pages = [
  { url: "/", out: "index.html" },
  {
    url: "/recruiter/",
    out: "recruiter/index.html",
    title: site.recruiterTitle,
    description: `${person.name}: ${person.role}. Projects, skills, experience, education and résumé on one printable page.`,
  },
  { url: "/404", out: "404.html", title: `Page not found | ${person.name}`, noindex: true },
];

for (const page of pages) {
  const { html, view } = render(page.url);
  // the story ships both cuts: the wide film in the document (also the no-JS page) and the Pocket
  // Cut in an inert <template> that index.html swaps in on phones before first paint
  const pocket = view === "story" ? `\n    <template id="pocket-ssr">${render(page.url, "pocket").html}</template>` : "";
  let out = template
    .replace('<html lang="en">', `<html lang="en" data-view="${view}">`)
    .replace('<div id="root"></div>', () => `<div id="root">${html}</div>${pocket}`);
  if (view !== "story")
    out = out
      .replace(/\s*<link rel="preload" as="image"[^>]*data-story[^>]*>/g, "")
      .replace(/\s*<!-- On a phone, put[\s\S]*?<script data-pocket-swap>[\s\S]*?<\/script>/, "");
  if (page.title) {
    out = out
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(page.title)}</title>`)
      .replace(/(property="og:title" content=")[^"]*/, `$1${esc(page.title)}`)
      .replace(/(name="twitter:title" content=")[^"]*/, `$1${esc(page.title)}`);
  }
  if (page.description) {
    out = out
      .replace(/(name="description" content=")[^"]*/, `$1${esc(page.description)}`)
      .replace(/(property="og:description" content=")[^"]*/, `$1${esc(page.description)}`)
      .replace(/(name="twitter:description" content=")[^"]*/, `$1${esc(page.description)}`);
  }
  if (page.url === "/recruiter/") {
    out = out.replace(/(rel="canonical" href="[^"]*?)\/"/, '$1/recruiter/"').replace(/(property="og:url" content="[^"]*?)\/"/, '$1/recruiter/"');
  }
  if (page.noindex) {
    out = out
      .replace(/\s*<link rel="canonical"[^>]*>/, "")
      .replace("</title>", '</title>\n    <meta name="robots" content="noindex" />');
  }
  const file = path.join(dist, page.out);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, out);
  console.log(`prerendered ${page.url.padEnd(12)} → dist/${page.out} (${(out.length / 1024).toFixed(1)} KB)`);
}

fs.rmSync(ssrDir, { recursive: true, force: true });
