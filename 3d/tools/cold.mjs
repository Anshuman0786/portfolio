// A cold start: empty cache, no stored state. What the loading screen does and how long it takes.
//   node 3d/tools/cold.mjs <outDir> [--url http://localhost:5173/] [--mobile]
import { chromium } from "@playwright/test";
import fs from "node:fs";
const a = process.argv.slice(2);
const out = a[0];
fs.mkdirSync(out, { recursive: true });
const url = a.includes("--url") ? a[a.indexOf("--url") + 1] : "http://localhost:5173/";
const mobile = a.includes("--mobile");
const browser = await chromium.launch({ args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => m.type() === "error" && errors.push("console: " + m.text().slice(0, 200)));
let bytes = 0;
page.on("response", async (r) => { try { bytes += (await r.body()).length; } catch {} });
const t0 = Date.now();
await page.goto(url, { waitUntil: "commit" });
const log = [];
let shot = false;
for (;;) {
  const s = await page.evaluate(() => ({ up: document.documentElement.classList.contains("intro-pending"), load: window.__unfinishedLoad ?? null, buttons: [...document.querySelectorAll("#loading button, dialog[open] button")].length })).catch(() => null);
  if (!s) continue;
  const t = Date.now() - t0;
  if (s.load && (!log.length || s.load.progress - log[log.length - 1][1] > 0.08)) log.push([t, +s.load.progress.toFixed(2)]);
  if (s.up && !shot && s.load && s.load.progress > 0.3) { await page.screenshot({ path: `${out}/loading.png` }); shot = true; }
  if (!s.up) { console.log(`loading screen lifted at ${t} ms; buttons on it: ${s.buttons}`); break; }
  if (t > 30000) { console.log("still up after 30 s"); break; }
  await page.waitForTimeout(40);
}
console.log("progress over time (ms, share):", JSON.stringify(log));
await page.waitForTimeout(900);
await page.screenshot({ path: `${out}/revealed.png` });
console.log("after reveal:", JSON.stringify(await page.evaluate(() => ({ world: !!document.querySelector(".has-world3d"), quality: window.__world3d?.stats.quality, pixels: window.__world3d?.stats.pixels, dialog: !!document.querySelector("dialog[open]"), soundOn: document.querySelector('[aria-label*="ound"]')?.textContent ?? null }))));
console.log(`downloaded ${(bytes / 1048576).toFixed(2)} MB; ` + (errors.length ? errors.join("\n") : "no console errors"));
await browser.close();
