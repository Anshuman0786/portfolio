import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { site, person, socials, projects, skills } from "./src/content.js";

// Public URL: SITE_URL env > Vercel/Netlify build env > content.js site.url
function siteUrl() {
  const env = process.env;
  const url =
    env.SITE_URL ||
    (env.VERCEL_PROJECT_PRODUCTION_URL && `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
    (env.NETLIFY && env.URL) ||
    site.url ||
    "";
  return url.replace(/\/$/, "");
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// Fills index.html placeholders from content.js, preloads critical fonts,
// and writes sitemap.xml + robots.txt.
function seo() {
  const url = siteUrl();
  return {
    name: "portfolio-seo",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const jsonLd = {
          "@context": "https://schema.org",
          "@type": "Person",
          name: person.name,
          jobTitle: person.role,
          email: `mailto:${person.email}`,
          address: { "@type": "PostalAddress", addressLocality: "Kanpur", addressCountry: "IN" },
          alumniOf: { "@type": "CollegeOrUniversity", name: "Pranveer Singh Institute of Technology (PSIT)" },
          sameAs: socials.map((s) => s.href),
          ...(url && { url }),
        };
        let out = html
          .replaceAll("%TITLE%", esc(site.title))
          .replaceAll("%DESCRIPTION%", esc(site.description))
          .replaceAll("%NAME%", esc(person.name))
          .replace("%JSON_LD%", JSON.stringify(jsonLd).replace(/</g, "\\u003c"));
        out = url
          ? out.replaceAll("%SITE_URL%", url)
          : out.replace(/\s*<link rel="canonical"[^>]*>/, "").replace(/\s*<meta property="og:url"[^>]*>/, "").replaceAll("%SITE_URL%", "");

        // the boot script preloads the code of whichever cut it picked (wide film or Pocket Cut):
        // that chunk plus the chunks it imports, minus what the entry script already brings
        const shellMods = (file) => {
          if (!ctx.bundle) return "[]";
          const chunks = Object.values(ctx.bundle).filter((c) => c.type === "chunk");
          const start = chunks.find((c) => c.facadeModuleId?.endsWith(file));
          const entry = chunks.find((c) => c.isEntry);
          const skip = new Set();
          const walk = (c, into) => {
            if (!c || into.has(c.fileName)) return;
            into.add(c.fileName);
            for (const f of c.imports) walk(ctx.bundle[f], into);
          };
          walk(entry, skip);
          const need = new Set();
          const collect = (c) => {
            if (!c || need.has(c.fileName) || skip.has(c.fileName)) return;
            need.add(c.fileName);
            for (const f of c.imports) collect(ctx.bundle[f]);
          };
          collect(start);
          return JSON.stringify([...need].map((f) => `/${f}`));
        };
        out = out
          .replace("%SHELL_DESKTOP%", shellMods("components/experience/ExperienceShell.jsx"))
          .replace("%SHELL_POCKET%", shellMods("components/pocket/PocketShell.jsx"));

        // preload the display font of the above-the-fold title (build only)
        if (ctx.bundle) {
          const fonts = Object.keys(ctx.bundle).filter((f) =>
            /cormorant-garamond-latin-wght-normal-.*\.woff2$/.test(f), // the title face; body text can swap
          );
          const links = fonts.map((f) => `<link rel="preload" href="/${f}" as="font" type="font/woff2" crossorigin>`).join("\n    ");
          out = out.replace("</title>", `</title>\n    ${links}`);
        }
        return out;
      },
    },
    generateBundle() {
      // plain-text summary for AI assistants / agents (llmstxt.org)
      this.emitFile({
        type: "asset",
        fileName: "llms.txt",
        source: [
          `# ${person.name}`,
          "",
          `> ${person.role} based in ${person.location}. ${person.availability}.`,
          "",
          person.pitch,
          "",
          "## Projects",
          ...projects.map((p) => `- ${p.title} (${p.kind}): ${p.summary} Stack: ${p.tech.join(", ")}.${p.live ? ` Live: ${p.live}` : ""}`),
          "",
          "## Skills",
          ...skills.map((g) => `- ${g.group}: ${g.items.join(", ")}`),
          "",
          "## Links",
          `- Recruiter view (all of the above on one page): ${url}/recruiter/`,
          `- Resume (PDF): ${url}${site.resume}`,
          `- Email: ${person.email}`,
          ...socials.map((s) => `- ${s.label}: ${s.href}`),
          "",
        ].join("\n"),
      });
      if (!url) {
        this.warn("No site URL set (content.js site.url or SITE_URL): skipping sitemap and absolute OG URLs.");
        this.emitFile({ type: "asset", fileName: "robots.txt", source: "User-agent: *\nAllow: /\n" });
        return;
      }
      const today = new Date().toISOString().slice(0, 10);
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${url}/</loc><lastmod>${today}</lastmod><priority>1.0</priority></url>\n  <url><loc>${url}/recruiter/</loc><lastmod>${today}</lastmod><priority>0.9</priority></url>\n</urlset>\n`,
      });
      this.emitFile({ type: "asset", fileName: "robots.txt", source: `User-agent: *\nAllow: /\n\nSitemap: ${url}/sitemap.xml\n` });
    },
  };
}

export default defineConfig({
  plugins: [react(), seo()],
  build: {
    target: "es2020",
    cssCodeSplit: false,
  },
});
