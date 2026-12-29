// Phase 2: entrance/leader, scene timing, pins and match cuts, resize, reduced motion, audio off.
import { test, expect } from "@playwright/test";
import { skipIntro, watchErrors } from "./helpers.js";

const overlay = (page) => page.locator(".film-overlay");
const isOpen = (page) => overlay(page).evaluate((d) => d.open);

// There is no entry page: the story opens by itself behind a loading screen whose bar is real
// progress; the film leader (3–2–1) plays only from "Replay opening".
const lifted = (page, timeout = 10000) => expect(page.locator("html")).not.toHaveClass(/intro-pending/, { timeout });

test.describe("loading screen and film leader", () => {
  test("the loading screen has no buttons, fills from real work and lifts by itself, muted", async ({ page }) => {
    const errors = watchErrors(page);
    const audio = [];
    page.on("request", (r) => /\.mp3$/.test(r.url()) && audio.push(r.url()));
    await page.goto("/", { waitUntil: "commit" });
    const loading = page.locator("#loading");
    await expect(loading).toBeVisible();
    await expect(loading.locator(".loading-title")).toHaveText("The Unfinished");
    await expect(loading.locator(".loading-note")).toHaveText("Preparing the journey…");
    await expect(loading.locator("button, a, input")).toHaveCount(0);
    await lifted(page);
    await expect(loading).toBeHidden();
    // every part it waited for reported done: the bar was not a timer
    const load = await page.evaluate(() => window.__unfinishedLoad);
    expect(load.progress).toBeCloseTo(1, 5);
    for (const [part, done] of Object.entries(load.parts)) expect(done, part).toBe(1);
    // straight into the story: no dialog, nothing to confirm, sound off and nothing fetched for it
    expect(await isOpen(page)).toBe(false);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(page.locator("h1")).toBeInViewport();
    await expect(page.locator("#wanderer .stage")).toHaveClass(/is-revealing/);
    await expect(page.locator(".topbar .sound-btn")).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".topbar").getByRole("link", { name: "Recruiter view" })).toBeVisible();
    for (const name of ["Begin film with sound", "Enter silently", "Skip intro"]) await expect(page.getByRole("button", { name })).toHaveCount(0);
    expect(audio).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("a picture that never arrives: the screen lifts on its timeout, onto a working page", async ({ page }) => {
    await page.route("**/desktop/wanderer.webp", () => {}); // never answers
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.locator("#loading")).toBeVisible();
    await page.waitForTimeout(4000);
    await expect(page.locator("html")).toHaveClass(/intro-pending/); // still honestly waiting
    expect((await page.evaluate(() => window.__unfinishedLoad)).progress).toBeLessThan(1);
    await lifted(page, 14000);
    await expect(page.locator("h1")).toBeInViewport();
    await page.getByRole("link", { name: /Begin the journey/ }).click();
    await expect(page.locator("#origins-title")).toBeVisible();
  });

  test("Replay opening: the countdown follows the clock (3, 2, 1, gate, story); silent when sound is off", async ({ page }) => {
    const errors = watchErrors(page);
    const audio = [];
    page.on("request", (r) => /\.mp3$/.test(r.url()) && audio.push(r.url()));
    await page.goto("/");
    await lifted(page);
    await page.getByRole("button", { name: "Replay opening" }).click();
    const t0 = Date.now();
    const at = async (ms) => page.waitForTimeout(Math.max(0, ms - (Date.now() - t0)));
    const digit = () => page.locator(".leader-digit").textContent();
    await at(800);
    expect(await digit()).toBe("3");
    await at(1800);
    expect(await digit()).toBe("2");
    await at(2800);
    expect(await digit()).toBe("1");
    await at(3420);
    await expect(overlay(page)).toHaveClass(/phase-gate/);
    await at(4000);
    expect(await isOpen(page)).toBe(false);
    await expect(page.locator("#wanderer .stage")).toHaveClass(/is-revealing/);
    expect(audio).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("Escape ends the countdown at once; a reload shows no countdown; the drawer's Replay intro plays it", async ({ page }) => {
    await page.goto("/");
    await lifted(page);
    await page.getByRole("button", { name: "Replay opening" }).click();
    await expect(page.locator(".leader")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect.poll(() => isOpen(page), { timeout: 300 }).toBe(false);
    await page.reload();
    await lifted(page);
    expect(await isOpen(page)).toBe(false);
    await page.getByRole("button", { name: /Chapters/ }).click();
    await page.getByRole("dialog", { name: "Chapters and settings" }).getByRole("button", { name: "Replay intro" }).click();
    await expect(page.locator(".leader")).toBeVisible();
    await page.getByRole("button", { name: "Skip", exact: true }).click();
    expect(await isOpen(page)).toBe(false);
    await expect(page.locator("h1")).toBeInViewport();
  });

  test("back/forward restores content, with no countdown and no loading screen left up", async ({ page }) => {
    await page.goto("/");
    await lifted(page);
    await page.locator(".topbar").getByRole("link", { name: "Recruiter view" }).click();
    await expect(page).toHaveURL(/recruiter/);
    await page.goBack();
    await expect(page.locator("h1")).toBeVisible();
    await lifted(page);
    expect(await isOpen(page)).toBe(false);
  });
});

test.describe("scene timeline", () => {
  test.beforeEach(async ({ page }) => skipIntro(page));

  test("scroll drives the hero camera, and scrubbing back restores the exact opening shot", async ({ page }) => {
    await page.goto("/");
    const matrix = () => page.locator("#wanderer .world").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform));
    const start = await matrix();
    await page.mouse.wheel(0, 900);
    // the camera pushes toward the observatory (scale up), driven by scroll alone
    await expect.poll(async () => (await matrix()).a).toBeGreaterThan(start.a * 1.02);
    // all the way down, then all the way back: the same shot, never a crossfaded stage
    await page.keyboard.press("End");
    await page.waitForTimeout(200);
    await page.keyboard.press("Home");
    await expect.poll(async () => Math.abs((await matrix()).a - start.a)).toBeLessThan(0.001);
    expect(Math.abs((await matrix()).e - start.e)).toBeLessThan(1);
    expect(await page.locator("#wanderer > .stage").evaluate((s) => getComputedStyle(s).opacity)).toBe("1");
  });

  test("pinned stages stay pinned while their scene plays", async ({ page }) => {
    await page.goto("/#workshop");
    const top = () => page.locator("#workshop > .stage").evaluate((s) => Math.round(s.getBoundingClientRect().top));
    expect(await top()).toBe(0);
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(150);
    expect(await top()).toBe(0);
  });

  test("resize across the breakpoint switches layout and clears scroll vars", async ({ page }) => {
    await page.goto("/#origins");
    await expect(page.locator("html")).toHaveClass(/cine/);
    await page.setViewportSize({ width: 1100, height: 500 }); // a short wide window: reading layout
    await expect(page.locator("html")).not.toHaveClass(/cine/);
    expect(await page.locator("#origins > .stage").evaluate((s) => getComputedStyle(s).position)).toBe("relative");
    expect(await page.locator("#origins").evaluate((el) => el.style.getPropertyValue("--t"))).toBe("");
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.locator("html")).toHaveClass(/cine/);
    await page.evaluate(() => document.getElementById("origins").scrollIntoView());
    await expect.poll(() => page.locator("#origins").evaluate((el) => el.style.getPropertyValue("--t"))).not.toBe("");
  });

  test("orientation change re-measures: wide cut ↔ portrait cut; phones and upright tablets get the Pocket Cut", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto("/");
    const html = page.locator("html");
    await expect(html).toHaveClass(/cine/);
    await expect(html).not.toHaveClass(/portrait/);
    // a tall window wider than a tablet plays the film's portrait cut (own framing, reel bar at the foot)
    await page.setViewportSize({ width: 1100, height: 1400 });
    await expect(html).toHaveClass(/cine/);
    await expect(html).toHaveClass(/portrait/);
    await expect(page.locator(".reel-bar")).toBeVisible();
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(html).not.toHaveClass(/portrait/);
    await expect(page.locator(".reel-bar")).toBeHidden();
    // a tablet held upright, a phone, and a phone on its side: the Pocket Cut (tests/pocket-*.spec.js),
    // never a pinned film stage
    for (const [width, height] of [[768, 1024], [390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await expect(html).toHaveClass(/pocket/);
      await expect(html).not.toHaveClass(/cine|portrait/);
      await expect(page.locator(".pocket-shell")).toBeVisible();
      await expect(page.locator(".film")).toHaveCount(0);
    }
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(html).toHaveClass(/cine/);
    await expect(html).not.toHaveClass(/pocket/);
    await expect(page.locator(".film")).toBeVisible();
    await expect(page.locator(".pocket-shell")).toHaveCount(0);
  });
});

test.describe("reduced motion", () => {
  test("system preference: no overlay, no pinning, everything readable", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/reduced/);
    await expect(page.locator("html")).not.toHaveClass(/cine/);
    expect(await isOpen(page)).toBe(false);
    expect(await page.locator("#archives > .stage").evaluate((s) => getComputedStyle(s).position)).toBe("relative");
    expect(await page.locator("#archives .dossier-track").evaluate((t) => getComputedStyle(t).transform)).toBe("none");
    expect(errors).toEqual([]);
    await ctx.close();
  });

  test("visitor override persists across reloads", async ({ page }) => {
    await skipIntro(page);
    await page.goto("/");
    await page.getByRole("button", { name: /Chapters/ }).click();
    await page.getByRole("button", { name: "Reduce motion" }).click();
    await expect(page.locator("html")).toHaveClass(/reduced/);
    await expect(page.getByRole("button", { name: "Reduce motion" })).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/reduced/);
    await expect(page.locator("html")).not.toHaveClass(/cine/);
  });
});
