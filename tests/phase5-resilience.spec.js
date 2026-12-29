// Phase 5: failure modes. The app bundle failing, art missing, fonts missing: the story stays readable.
import { test, expect } from "@playwright/test";
import { skipIntro } from "./helpers.js";

const CHAPTER_HEADINGS = ["Origins", "The Workshop", "The Archives", "Evolution", "Beyond the Code", "The story continues."];

test("app bundle fails to load: immediate fallback to the full no-JS layout", async ({ page }) => {
  await page.route(/\/assets\/index-.*\.js$/, (r) => r.fulfill({ status: 503, body: "" }));
  await page.goto("/");
  // no black cover, no half-built pinned film
  await expect(page.locator("html")).not.toHaveClass(/intro-pending|cine|(^|\s)js(\s|$)/, { timeout: 1500 });
  await expect(page.locator("h1")).toBeVisible();
  for (const name of CHAPTER_HEADINGS) await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
  await expect(page.locator(".nb-page")).toHaveCount(6);
  for (const p of await page.locator(".nb-page").all()) await expect(p).toBeVisible();
  await expect(page.locator(".js-only:visible")).toHaveCount(0);
  await expect(page.locator(".topbar").getByRole("link", { name: "Recruiter view" })).toBeVisible();
});

test("app never boots (hangs): the failsafe drops to the no-JS layout", async ({ page }) => {
  await page.route(/\/assets\/index-.*\.js$/, () => {}); // never answers
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.locator("html")).toHaveClass(/intro-pending/);
  await expect(page.locator("html")).not.toHaveClass(/intro-pending|cine/, { timeout: 6500 });
  await expect(page.getByRole("heading", { level: 2, name: "The Archives" })).toBeVisible();
});

test("missing paintings: the opening still starts and every chapter is readable", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await page.route(/\/desktop\/(wanderer|archives|workshop)(-small)?\.webp$/, (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto("/");
  // (a picture that fails counts as done: the loading screen does not wait for what cannot come)
  await expect(page.locator("html")).not.toHaveClass(/intro-pending/, { timeout: 8000 });
  await expect(page.locator("h1")).toBeInViewport();
  for (const id of ["workshop", "archives"]) {
    await page.goto(`/#${id}`);
    await expect(page.locator(`#${id} h2`)).toBeInViewport();
  }
  // the computer is still there to use, even without its painting
  await expect(page.locator(".crt-power")).toHaveCount(1);
  expect(pageErrors).toEqual([]);
});

test("fonts fail: text renders in fallbacks, no layout breakage", async ({ page }) => {
  await skipIntro(page);
  await page.route(/\.woff2$/, (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("recruiter view without JS bundle is identical in content", async ({ page }) => {
  await page.route(/\/assets\/index-.*\.js$/, (r) => r.fulfill({ status: 503, body: "" }));
  await page.goto("/recruiter/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Anshuman Nigam");
  await expect(page.locator("[id^=project-]")).toHaveCount(9);
});
