// Pocket Cut camera in one browser with no CSS scroll-driven animations (see pocket-motion.spec.js
// for the full set). Its own file: choosing the browser is a per-file setting.
import { test, expect } from "@playwright/test";
import { watchErrors, rise, pocketCamera as ready, matrix, pmVars as vars } from "./helpers.js";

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

test("the camera, the ways in and the atmosphere all work without them", async ({ page }) => {
  const errors = watchErrors(page);
  await ready(page);
  expect(await page.evaluate(() => CSS.supports("animation-timeline: view()"))).toBe(false);
  await expect(page.locator(".pocket-shell")).toHaveCount(1);
  // scenes move, and scrub back
  for (const [moving, frame] of [[".pocket-hero-far", ".pocket-hero"], [".pocket-shot-origins .pm-cam", ".pocket-shot-origins"], [".pocket-shot-archives .pm-cam", ".pocket-shot-archives"], [".pocket-shot-epilogue .pm-cam", ".pocket-shot-epilogue"]]) {
    await rise(page, frame, 1);
    const first = await matrix(page, moving);
    await rise(page, frame, 1.5);
    expect((await matrix(page, moving)).a, moving).not.toBe(first.a);
    await rise(page, frame, 1);
    expect(await matrix(page, moving), moving).toEqual(first);
  }
  // the far door: approach, leaves on their hinges, through, and back
  const shot = ".pocket-shot-evolution";
  await rise(page, shot, 0.1);
  expect((await vars(page, shot))["--pm-pass"]).toBe(0);
  await rise(page, shot, 0.8);
  const turn = await page.locator(".pm-leaf-left").evaluate((l) => {
    const m = new DOMMatrix(getComputedStyle(l).transform);
    return Math.round((Math.atan2(-m.m13, m.m11) * 180) / Math.PI);
  });
  expect(turn).toBe(84);
  await rise(page, shot, 1);
  await expect(page.locator(shot)).toHaveClass(/pm-passed/);
  expect(await matrix(page, `${shot} .pm-portal`)).toEqual({ a: 1, d: 1, e: 0, f: 0 });
  await rise(page, shot, 0.1);
  await expect(page.locator(shot)).not.toHaveClass(/pm-passed/);
  // the desk, the cabinet, the photograph, the screen
  await rise(page, ".pocket-pan", 1);
  expect((await matrix(page, ".pocket-pan-strip")).e).toBeLessThan(-250);
  for (const id of ["origins", "archives", "cinema", "epilogue"]) {
    await rise(page, `.pocket-shot-${id}`, 0.55);
    const p = (await vars(page, `.pocket-shot-${id}`))["--pm-pass"];
    expect(p, id).toBeGreaterThan(0.1);
    expect(p, id).toBeLessThan(0.9);
    await rise(page, `.pocket-shot-${id}`, 1);
    await expect(page.locator(`.pocket-shot-${id}`)).toHaveClass(/pm-passed/);
  }
  // atmosphere is being drawn
  await rise(page, ".pocket-shot-origins", 1);
  await page.waitForTimeout(500);
  const rain = await page.locator(".pocket-rain").first().evaluate((c) => {
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
    return n;
  });
  expect(rain).toBeGreaterThan(50);
  // content is all there
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(6);
  expect(errors).toEqual([]);
});
