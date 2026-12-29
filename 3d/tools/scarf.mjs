// Is the scarf moving, and is everything else of the figure still?
//   node 3d/tools/scarf.mjs <outDir> [--url http://localhost:5173/]
import { chromium } from "@playwright/test";
import fs from "node:fs";
const a = process.argv.slice(2);
const out = a[0];
fs.mkdirSync(out, { recursive: true });
const url = a.includes("--url") ? a[a.indexOf("--url") + 1] : "http://localhost:5173/";
const browser = await chromium.launch({ args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 200)));
await page.goto(url);
await page.waitForFunction(() => !document.documentElement.classList.contains("intro-pending") && document.querySelector(".wanderer-figure.is-live"), null, { timeout: 40000 });
await page.waitForTimeout(2200);
// read the mesh's own pixels at several moments: per region of the drawing, how much changes
const res = await page.evaluate(async () => {
  const c = document.querySelector(".figure-canvas");
  const grab = () => new Promise((r) => requestAnimationFrame(() => { const t = document.createElement("canvas"); t.width = 360; t.height = 540; const x = t.getContext("2d"); x.drawImage(c, 0, 0, 360, 540); r(x.getImageData(0, 0, 360, 540).data); }));
  const frames = [];
  for (let i = 0; i < 6; i++) { frames.push(await grab()); await new Promise((r) => setTimeout(r, 260)); }
  const region = (x0, y0, x1, y1) => { let n = 0, d = 0; for (let f = 1; f < frames.length; f++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * 360 + x) * 4; d += Math.abs(frames[f][i] - frames[f - 1][i]) + Math.abs(frames[f][i + 3] - frames[f - 1][i + 3]); n++; } return +(d / n).toFixed(2); };
  // (half-size coordinates of the 720 × 1080 drawing)
  return { upperTailEnd: region(280, 75, 345, 110), lowerTailEnd: region(260, 115, 315, 150), scarfAtNeck: region(105, 85, 180, 115), face: region(128, 30, 165, 75), jacket: region(70, 130, 185, 250), legs: region(90, 300, 190, 520), hairTop: region(95, 10, 160, 30) };
});
console.log("mean change between moments, per region (0 = still):", JSON.stringify(res));
const box = await page.locator(".wanderer-figure").boundingBox();
for (const i of [0, 1, 2]) { await page.screenshot({ path: `${out}/scarf${i}.png`, clip: { x: box.x, y: box.y, width: box.width, height: box.height * 0.45 } }); await page.waitForTimeout(450); }
console.log(errors.length ? errors.join("\n") : "no console errors");
await browser.close();
