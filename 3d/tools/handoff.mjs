// How close is the world's last frame to the stage that takes over from it?
//   node 3d/tools/handoff.mjs <outDir> [--mobile] [--url http://localhost:5173/]
import { chromium } from "@playwright/test";
import fs from "node:fs";
const a = process.argv.slice(2);
const out = a[0];
fs.mkdirSync(out, { recursive: true });
const mobile = a.includes("--mobile");
const url = a.includes("--url") ? a[a.indexOf("--url") + 1] : "http://localhost:5173/";
const browser = await chromium.launch({ args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.addInitScript(() => { try { sessionStorage.setItem("unfinished:v1:intro", "1"); } catch {} });
await page.goto(url, { waitUntil: "load" });
const seam = (q) => page.evaluate(([q, mobile]) => {
  if (mobile) {
    const el = document.querySelector(".pocket-shot-origins"), stage = el.querySelector(".pocket-shot-stage");
    const top = parseFloat(getComputedStyle(stage).top) || 0;
    return scrollTo({ top: el.getBoundingClientRect().top + scrollY - top + q * (el.offsetHeight - stage.offsetHeight), behavior: "instant" });
  }
  const B = document.getElementById("origins");
  const xf = (parseFloat(getComputedStyle(B).getPropertyValue("--xf")) / 100) * innerHeight;
  scrollTo({ top: B.getBoundingClientRect().top + scrollY + q * xf, behavior: "instant" });
}, [q, mobile]);
await page.waitForSelector("#origins");
await page.waitForTimeout(800);
await seam(0.5);
await page.waitForFunction(() => window.__world3d, null, { timeout: 30000 });
await page.waitForTimeout(1500);
// what lies over both pictures alike (words, controls) is hidden for the comparison
await page.addStyleTag({ content: ".origins-copy, .pocket-shot-title, .pocket-book-bar, .nb, .pocket-book, header, .grain, .pocket-rain, .rain-window, .light, .pocket-glow { visibility: hidden !important; }" });
await seam(0.9845);
await page.waitForTimeout(1200);
await page.screenshot({ path: `${out}/last-3d.png` });
await seam(1);
await page.waitForTimeout(1200);
await page.screenshot({ path: `${out}/first-dom.png` });
await browser.close();
