// Pocket Cut camera in one browser with no CSS scroll-driven animations (see pocket-motion.spec.js
// for the full set). Its own file: choosing the browser is a per-file setting.
import { test, expect } from "@playwright/test";
import { watchErrors, rise, stageAt, pocketCamera as ready, matrix, pmVars as vars } from "./helpers.js";

// Firefox, with the feature switched off outright: the camera is script-led, so it behaves
// exactly the same there.
test.use({
  browserName: "firefox",
  viewport: { width: 390, height: 844 },
  screen: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: false, // (not a Firefox option)
  deviceScaleFactor: 2,
  launchOptions: { firefoxUserPrefs: { "layout.css.scroll-driven-animations.enabled": false } },
});

test("the camera, the six ways in and the atmosphere all work without them", async ({ page }) => {
  const errors = watchErrors(page);
  // this file is about the painted camera: where the browser has graphics hardware the real-time
  // world would film 01 → 02 instead (tests/world3d.spec.js), so it is asked to stand aside
  await page.addInitScript(() => (window.__unfinishedNo3D = true));
  await ready(page);
  expect(await page.evaluate(() => CSS.supports("animation-timeline: view()"))).toBe(false);
  await expect(page.locator(".pocket-shell")).toHaveCount(1);
  const bar = await page.evaluate(() => document.querySelector(".pocket-top").getBoundingClientRect().bottom);
  // every way in: held under the header, the camera moving with the scroll, through, and back
  for (const id of ["archives", "evolution", "cinema", "epilogue"]) {
    const shot = `.pocket-shot-${id}`;
    await stageAt(page, shot, 0);
    const start = await matrix(page, `${shot} .pm-plate`);
    await expect(page.locator(`${shot} .pm-from`)).toBeVisible();
    await stageAt(page, shot, 0.5);
    expect(Math.abs((await page.evaluate((s) => document.querySelector(`${s} .pocket-shot-stage`).getBoundingClientRect().top, shot)) - bar), id).toBeLessThanOrEqual(1);
    const mid = await matrix(page, `${shot} .pm-plate`);
    expect(mid.a, id).toBeGreaterThan(start.a * 1.05);
    expect((await vars(page, shot))["--pm-pass"]).toBeCloseTo(0.5, 2);
    await stageAt(page, shot, 1);
    await expect(page.locator(shot)).toHaveClass(/pm-passed/);
    await expect(page.locator(`${shot} .pm-from`)).toBeHidden();
    await stageAt(page, shot, 0.5);
    expect(await matrix(page, `${shot} .pm-plate`)).toEqual(mid);
    await expect(page.locator(shot)).not.toHaveClass(/pm-passed/);
  }
  // 01 → 02 is drawn on a canvas: it plays here too, and ends on the notebook at rest
  await stageAt(page, ".pocket-shot-origins", 0.5);
  const reelCanvas = page.locator(".pocket-shot-origins .pm-reel");
  await expect(reelCanvas).toBeVisible({ timeout: 15000 });
  expect(await reelCanvas.evaluate((c) => c.getContext("2d").getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3])).toBe(255);
  expect((await vars(page, ".pocket-shot-origins"))["--pm-pass"]).toBeCloseTo(0.5, 2);
  await stageAt(page, ".pocket-shot-origins", 1);
  await expect(reelCanvas).toBeHidden();
  await expect(page.locator(".pocket-shot-origins")).toHaveClass(/pm-passed/);
  // the far door's leaves
  await stageAt(page, ".pocket-shot-evolution", 0.55);
  expect(await page.locator(".pocket-shot-evolution .pm-leaf").evaluateAll((l) => l.map((e) => Number(/rotateY\(([-\d.]+)deg\)/.exec(e.style.transform)?.[1] ?? 0)))).toEqual([89, -89]);
  // the desk
  await stageAt(page, ".pocket-desk", 0);
  const d0 = (await matrix(page, ".pocket-desk .pm-plate")).e;
  await stageAt(page, ".pocket-desk", 1);
  expect((await matrix(page, ".pocket-desk .pm-plate")).e).toBeLessThan(d0 - 300);
  // each shot's own camera, and the hero's
  for (const [moving, place] of [
    [".pocket-hero-far", (b) => rise(page, ".pocket-hero", b ? 1.5 : 1)],
    [".pocket-shot-archives .pm-cam", (b) => stageAt(page, ".pocket-shot-archives", b ? 1.7 : 1)],
    [".pocket-shot-epilogue .pm-cam", (b) => stageAt(page, ".pocket-shot-epilogue", b ? 1.7 : 1)],
  ]) {
    await place(0);
    const first = await matrix(page, moving);
    await place(1);
    expect((await matrix(page, moving)).a, moving).not.toBe(first.a);
    await place(0);
    expect(await matrix(page, moving), moving).toEqual(first);
  }
  // the notebook's painting is the stage's width in this engine too (container units), and what is drawn on it sits on it
  await stageAt(page, ".pocket-shot-origins", 1);
  const fit = await page.evaluate(() => {
    const f = document.querySelector(".pocket-shot-origins .pocket-shot-frame").getBoundingClientRect();
    const a = document.querySelector(".pocket-shot-origins .pm-cam .pocket-art").getBoundingClientRect();
    const r = document.querySelector(".pocket-rain").getBoundingClientRect();
    return { gap: Math.max(Math.abs(a.left - f.left), Math.abs(f.right - a.right)), ratio: a.width / a.height, rainLeft: (r.left - a.left) / a.width };
  });
  expect(fit.gap).toBeLessThanOrEqual(0.6);
  expect(fit.ratio).toBeCloseTo(1080 / 1440, 2);
  expect(fit.rainLeft).toBeCloseTo(258 / 1080, 2);
  // atmosphere is being drawn
  await page.waitForTimeout(500);
  const rain = await page.locator(".pocket-rain").first().evaluate((c) => {
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
    return n;
  });
  expect(rain).toBeGreaterThan(50);
  // Back and Next
  await page.locator(".pocket-next").click();
  await expect(page.locator(".pocket-count")).toContainText("03 / 07");
  await page.locator(".pocket-back").click();
  await expect(page.locator(".pocket-count")).toContainText("02 / 07");
  await expect(page.locator(".pocket-shot-origins")).toHaveClass(/pm-passed/);
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(6);
  expect(errors).toEqual([]);
});
