// Phase 1: recruiter mode, accessible nav, native chapter flow, no-JS fallback, links.
import { test, expect } from "@playwright/test";
import { VERIFIED_EXTERNAL, EMAIL, CHAPTERS, skipIntro, watchErrors, scrollThrough } from "./helpers.js";

test.describe("recruiter view", () => {
  test("direct route is static, complete and has evidence links", async ({ page }) => {
    const errors = watchErrors(page);
    const audio = [];
    page.on("request", (r) => /\.(mp3|ogg|wav)$/.test(r.url()) && audio.push(r.url()));
    await page.goto("/recruiter/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Anshuman Nigam");
    for (const name of ["Summary", "Selected projects", "Skills", "Experience", "Education", "Contact"])
      await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
    for (const slug of ["preza", "sentinel-ai", "code-editor", "url-shortener", "snake-game", "task-board", "job-portal", "expense-tracker", "search-engine"])
      await expect(page.locator(`#project-${slug}`)).toHaveCount(1);
    await expect(page.locator(`a[href="mailto:${EMAIL}"]`).first()).toBeVisible();
    await expect(page.locator('a[href="/media/documents/anshuman-nigam-resume.pdf"]').first()).toBeVisible();
    // no cinematic machinery
    await expect(page.locator(".stage, .film-overlay, canvas")).toHaveCount(0);
    expect(audio).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("?view=recruiter deep link lands on the recruiter view", async ({ page }) => {
    await page.goto("/?view=recruiter");
    await expect(page).toHaveURL(/\/recruiter\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Anshuman Nigam");
  });

  test("project anchors jump to the case", async ({ page }) => {
    await page.goto("/recruiter/#project-sentinel-ai");
    await expect(page.locator("#project-sentinel-ai h3")).toBeInViewport();
  });

  test("360px wide: no horizontal overflow, keyboard reachable", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/recruiter/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toHaveText("Skip to content");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    // the next focusable after the skip target is real content, not chrome
    expect(await page.evaluate(() => document.activeElement.closest("main") !== null)).toBe(true);
  });

  test("recruiter view is one click away on a first visit: no entry page stands in front of it", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).not.toHaveClass(/intro-pending/, { timeout: 10000 }); // the loading screen lifts by itself
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await page.locator(".topbar").getByRole("link", { name: "Recruiter view" }).click();
    await expect(page).toHaveURL(/\/recruiter\/$/);
  });

  test("recruiter link sits in the top bar above the fold", async ({ page }) => {
    await skipIntro(page);
    await page.goto("/");
    const link = page.locator(".topbar").getByRole("link", { name: "Recruiter view" });
    await expect(link).toBeInViewport();
    await link.click();
    await expect(page).toHaveURL(/\/recruiter\/$/);
  });
});

test.describe("story: navigation and flow", () => {
  test.beforeEach(async ({ page }) => skipIntro(page));

  test("one h1, landmarks, skip link", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("main#main")).toHaveCount(1);
    await expect(page.locator("header.topbar")).toHaveCount(1);
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toHaveText("Skip to content");
  });

  test("every chapter in the drawer jumps to a visible heading and updates the hash", async ({ page }) => {
    await page.goto("/");
    for (const id of CHAPTERS) {
      await page.getByRole("button", { name: /Chapters/ }).click();
      const drawer = page.getByRole("dialog", { name: "Chapters and settings" });
      await expect(drawer).toBeVisible();
      await drawer.locator(`a[href="#${id}"]`).click();
      await expect(drawer).toBeHidden();
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      const heading = page.locator(`#${id} :is(h1, h2)`).first();
      await expect(heading).toBeInViewport();
      // the scene must have finished cross-fading in, not be hidden under the previous one
      await expect.poll(() => page.locator(`#${id} > .stage`).evaluate((s) => Number(getComputedStyle(s).opacity))).toBeGreaterThan(0.95);
      await expect(heading).toBeFocused();
    }
  });

  test("deep link to a chapter shows no overlay and the right chapter", async ({ page }) => {
    await page.addInitScript(() => sessionStorage.clear());
    await page.goto("/#archives");
    await expect(page.locator(".film-overlay[open]")).toHaveCount(0);
    await expect(page.locator("#archives h2")).toBeInViewport();
    await expect(page.locator(".chapters-current")).toContainText("The Archives");
  });

  test("keyboard: End and Home move through the native scroll", async ({ page }) => {
    await page.goto("/");
    await page.locator("body").click({ position: { x: 5, y: 300 } });
    await page.keyboard.press("End");
    await expect.poll(() => page.evaluate(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 2)).toBe(true);
    await page.keyboard.press("Home");
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  });

  for (const width of [320, 360, 390, 768, 1024, 1440, 1920]) {
    test(`no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 800 ? 780 : 900 });
      const errors = watchErrors(page);
      await page.goto("/");
      await scrollThrough(page, 0.7);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
  }
});

test.describe("no JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("story page is complete readable HTML", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("Anshuman Nigam");
    for (const name of ["Origins", "The Workshop", "The Archives", "Evolution", "Beyond the Code", "The story continues."])
      await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
    for (const title of ["Preza.co.in", "SentinelAI", "Snake Game", "Mini Search Engine"]) await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
    // every page of the notebook is shown, interactive-only controls (sketch page, arcade) are not
    await expect(page.locator(".nb-page")).toHaveCount(6);
    for (const p of await page.locator(".nb-page").all()) await expect(p).toBeVisible();
    await expect(page.locator(".js-only:visible")).toHaveCount(0);
    await expect(page.locator(".film-overlay[open]")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.classList.contains("intro-pending"))).toBe(false);
  });

  test("recruiter view works", async ({ page }) => {
    await page.goto("/recruiter/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Anshuman Nigam");
  });
});

test.describe("links and assets", () => {
  test("same-origin links and assets resolve; external links are only verified ones", async ({ page, request }) => {
    await skipIntro(page);
    const internal = new Set();
    const external = new Set();
    for (const path of ["/", "/recruiter/", "/404.html"]) {
      await page.goto(path);
      await scrollThrough(page, 1);
      const urls = await page.evaluate(() => [
        ...[...document.querySelectorAll("a[href]")].map((a) => a.href),
        ...[...document.querySelectorAll("img[src], source[srcset], link[href]")].map((e) => e.src || e.srcset || e.href),
      ]);
      for (const u of urls) {
        if (u.startsWith("data:")) continue; // inline placeholder pixel, not a link
        if (u.startsWith("mailto:")) {
          expect(u).toContain(EMAIL);
          continue;
        }
        const url = new URL(u, page.url());
        if (url.origin === new URL(page.url()).origin) internal.add(url.pathname);
        else external.add(url.href);
      }
    }
    for (const path of internal) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
    }
    for (const href of external) expect(VERIFIED_EXTERNAL.has(href), href).toBe(true);
  });

  test("outbound links that open a new tab are rel=noopener noreferrer", async ({ page }) => {
    await skipIntro(page);
    for (const path of ["/", "/recruiter/"]) {
      await page.goto(path);
      const bad = await page.$$eval('a[target="_blank"]', (as) => as.filter((a) => !/noopener/.test(a.rel) || !/noreferrer/.test(a.rel)).map((a) => a.href));
      expect(bad).toEqual([]);
    }
  });
});
