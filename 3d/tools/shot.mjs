// Screenshots of the journey at chosen progress values, in a real (GPU) Chromium.
//   node 3d/tools/shot.mjs <outDir> [--p 0,0.4,0.64] [--w 1440 --h 900] [--url http://localhost:5173/] [--mobile]
import { chromium } from "@playwright/test";
import fs from "node:fs";
const a = process.argv.slice(2);
const opt = (n, d) => (a.includes(n) ? a[a.indexOf(n) + 1] : d);
const out = a[0];
fs.mkdirSync(out, { recursive: true });
const ps = opt("--p", "0").split(",").map(Number);
const w = +opt("--w", 1440), h = +opt("--h", 900);
const mobile = a.includes("--mobile");
const browser = await chromium.launch({ args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && errors.push(m.type() + ": " + m.text().slice(0, 300)));
await page.addInitScript(() => { try { sessionStorage.setItem("unfinished:v1:intro", "1"); } catch {} });
await page.goto(opt("--url", "http://localhost:5173/"), { waitUntil: "load" });
if (!mobile) await page.waitForFunction(() => document.querySelector(".has-world3d") || window.__no3d, null, { timeout: 30000 }).catch(() => errors.push("world3d never became active"));
await page.waitForTimeout(1200);
const info = await page.evaluate(() => {
  const gl = document.createElement("canvas").getContext("webgl2");
  const ext = gl?.getExtension("WEBGL_debug_renderer_info");
  return { gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "?", stats: window.__world3d?.stats && { ...window.__world3d.stats, scale: window.__world3d.stats.scale }, h: document.documentElement.scrollHeight };
});
console.log(JSON.stringify(info));
for (const p of ps) {
  if (mobile) {
    // the Pocket Cut: p is the stage's travel (0…1) on the way in to Origins
    await page.evaluate((q) => {
      const el = document.querySelector(".pocket-shot-origins"), stage = el.querySelector(".pocket-shot-stage");
      const top = parseFloat(getComputedStyle(stage).top) || 0;
      scrollTo({ top: el.getBoundingClientRect().top + scrollY - top + q * (el.offsetHeight - stage.offsetHeight), behavior: "instant" });
    }, p);
    await page.waitForTimeout(p === ps[0] ? 5000 : 900);
    await page.screenshot({ path: `${out}/q${p.toFixed(3)}.png` });
    continue;
  }
  await page.evaluate((p) => {
    const A = document.getElementById("wanderer"), B = document.getElementById("origins");
    const top = (el) => el.getBoundingClientRect().top + scrollY;
    const xf = parseFloat(getComputedStyle(B).getPropertyValue("--xf")) / 100 * innerHeight;
    const J = 0.26; // world3d/state.js JOURNEY
    scrollTo({ top: p <= J ? top(A) + (p / J) * (top(B) - top(A)) : top(B) + ((p - J) / (1 - J)) * xf * 0.985, behavior: "instant" });
  }, p);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/p${p.toFixed(3)}.png` });
  if (a.includes("--fps")) {
    const fps = await page.evaluate(() => new Promise((res) => { const f0 = window.__world3d.stats.frames; const t0 = performance.now(); setTimeout(() => res(((window.__world3d.stats.frames - f0) * 1000) / (performance.now() - t0)), 2000); }));
    console.log(`P ${p}: ${fps.toFixed(1)} fps, resolution scale ${await page.evaluate(() => window.__world3d.stats.scale)}`);
  }
}
console.log(errors.length ? errors.join("\n") : "no console errors");
await browser.close();
