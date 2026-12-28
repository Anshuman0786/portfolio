// Phase 2: entrance/leader, scene timing, pins and match cuts, resize, reduced motion, audio off.
import { test, expect } from "@playwright/test";
import { skipIntro, watchErrors } from "./helpers.js";

const overlay = (page) => page.locator(".film-overlay");
const isOpen = (page) => overlay(page).evaluate((d) => d.open);

test.describe("entrance and film leader", () => {
  test("start panel reports real asset progress and offers every exit", async ({ page }) => {
    await page.goto("/");
    await expect(overlay(page)).toHaveJSProperty("open", true);
    await expect(page.locator(".start-status")).toHaveText(/Opening scene ready|Preparing opening scene · \d of 3/);
    for (const name of ["Begin film with sound", "Enter silently", "Skip intro"]) await expect(page.getByRole("button", { name })).toBeVisible();
    await expect(overlay(page).getByRole("link", { name: "Recruiter view" })).toBeVisible();
    await expect(page.locator(".start-status")).toHaveText("Opening scene ready.");
  });

  test("slow hero asset: status says so and the film can still start", async ({ page }) => {
    await page.route("**/desktop/wanderer.webp", async (route) => {
      await new Promise((r) => setTimeout(r, 7000));
      await route.continue();
    });
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.locator(".start-status")).toHaveText(/Preparing opening scene · [0-2] of 3/);
    await expect(page.getByRole("button", { name: "Enter silently" })).toBeDisabled();
    await expect(page.locator(".start-status")).toHaveText(/Taking longer than usual/, { timeout: 6000 });
    await expect(page.getByRole("button", { name: "Enter silently" })).toBeEnabled();
  });

  test("countdown follows the clock: 3, 2, 1, gate, story; no audio fetched when silent", async ({ page }) => {
    const errors = watchErrors(page);
    const audio = [];
    page.on("request", (r) => /\.mp3$/.test(r.url()) && audio.push(r.url()));
    await page.goto("/");
    await expect(page.locator(".start-status")).toHaveText("Opening scene ready.");
    await page.getByRole("button", { name: "Enter silently" }).click();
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
    expect(await page.evaluate(() => sessionStorage.getItem("unfinished:v1:intro"))).toBe("1");
    expect(audio).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("Escape finalises instantly; the same session skips the overlay; replay works", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Enter silently" }).click();
    await expect(page.locator(".leader")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect.poll(() => isOpen(page), { timeout: 300 }).toBe(false);
    await page.reload();
    await page.waitForTimeout(300);
    expect(await isOpen(page)).toBe(false);
    await page.getByRole("button", { name: /Chapters/ }).click();
    await page.getByRole("dialog", { name: "Chapters and settings" }).getByRole("button", { name: "Replay intro" }).click();
    await expect(page.locator(".start-panel")).toBeVisible();
    await page.getByRole("button", { name: "Skip intro" }).click();
    expect(await isOpen(page)).toBe(false);
  });

  test("Skip intro from the start panel goes straight to the story", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Skip intro" }).click();
    expect(await isOpen(page)).toBe(false);
    await expect(page.locator("h1")).toBeInViewport();
  });

  test("back/forward restores content, not the overlay", async ({ page }) => {
    await page.goto("/");
    await overlay(page).getByRole("link", { name: "Recruiter view" }).click();
    await expect(page).toHaveURL(/recruiter/);
    await page.goBack();
    await expect(page.locator("h1")).toBeVisible();
    await page.waitForTimeout(400);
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
