// The wide film must never get stuck. The owner's report: stop midway through a transition,
// wait, and the page cannot be continued.
//
// Root cause found and fixed in V3: the notebook's conversation log (and the CRT's terminal log)
// had `overscroll-behavior: contain`. Browsers now apply that even when the box has nothing to
// scroll, so every wheel or touch scroll made with the pointer over it was swallowed: the page
// stood still in both directions for as long as the pointer rested there (the notebook's right
// page sits in the middle of the screen through Origins and into the 02→03 seam).
// These tests pin that down, and the rest of the stability work (scheduler isolation, reel
// lifecycle, failure recovery) with it.
import { test, expect } from "@playwright/test";
import { CHAPTERS, SEAMS, skipIntro, watchErrors, scrollCalm, sceneAt, seamAt, seamY, reel, framesIn, openTerminal } from "./helpers.js";

for (const [width, height] of [
  [1366, 768],
  [1536, 864],
]) {
  test.describe(`${width}×${height}`, () => {
    test.use({ viewport: { width, height } });

    test("the wheel scrolls the film wherever the pointer rests, in every chapter and every seam", async ({ page }) => {
      test.setTimeout(180_000);
      const errors = watchErrors(page);
      await skipIntro(page);
      await page.goto("/");
      const stops = [];
      for (const id of CHAPTERS) for (const t of [0.3, 0.7]) stops.push(["scene", id, t]);
      for (const [, b] of SEAMS) stops.push(["seam", b, 0.5]);
      const points = [
        [0.5, 0.5],
        [0.3, 0.62],
        [0.7, 0.62],
        [0.62, 0.4],
      ];
      const stuck = [];
      for (const [kind, id, v] of stops) {
        if (kind === "scene") await sceneAt(page, id, v);
        else await seamAt(page, id, v);
        const y0 = await page.evaluate(() => scrollY);
        for (const [fx, fy] of points) {
          await page.mouse.move(width * fx, height * fy);
          // a panel with its own overflow may take the first notch for itself; the page must follow
          let y1 = y0;
          for (let n = 0; n < 3 && y1 === y0; n++) {
            await page.mouse.wheel(0, 120);
            await expect.poll(() => page.evaluate(() => scrollY), { timeout: 700 }).not.toBe(y0).catch(() => {});
            y1 = await page.evaluate(() => scrollY);
          }
          if (!(y1 > y0)) {
            const under = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className?.toString().slice(0, 40), [width * fx, height * fy]);
            stuck.push(`${kind} ${id} ${v} at ${fx},${fy} (over "${under}")`);
          }
          await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y0);
          await scrollCalm(page);
        }
      }
      expect(stuck).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test.describe("the exact report", () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test("pointer resting on the notebook's writing: wheel down and up still move the story", async ({ page }) => {
    await skipIntro(page);
    await page.goto("/#origins");
    await sceneAt(page, "origins", 0.5);
    const log = page.locator(".nb-page:not([hidden]) .ink").first();
    const box = await log.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".nb .ink"), [box.x + box.width / 2, box.y + box.height / 2])).toBe(true);
    const y0 = await page.evaluate(() => scrollY);
    await page.mouse.wheel(0, 200);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y0);
    await scrollCalm(page);
    const y1 = await page.evaluate(() => scrollY);
    await page.mouse.wheel(0, -400);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(y1);
    // no inline scroller in the film traps scroll chaining
    const traps = await page.evaluate(() => [...document.querySelectorAll(".film *")].filter((el) => getComputedStyle(el).overscrollBehaviorY !== "auto").map((el) => el.className));
    expect(traps).toEqual([]);
  });

  test("pointer on the CRT's terminal: the wheel still scrolls the page (and leaving closes the machine)", async ({ page }) => {
    await skipIntro(page);
    await openTerminal(page);
    const log = page.locator(".terminal-log");
    const box = await log.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const y0 = await page.evaluate(() => scrollY);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 150);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y0 + 300);
    await expect.poll(async () => (await reel(page)).focus).toBe("story"); // scrolling away is an exit, never a trap
  });

  for (const [a, b] of SEAMS) {
    test(`stop halfway through ${a} → ${b}, wait a minute, then carry on, go back, use the menu and Escape`, async ({ page }) => {
      test.setTimeout(150_000);
      const errors = watchErrors(page);
      await skipIntro(page);
      await page.goto("/");
      await page.mouse.move(683, 400);
      // a real wheel, as a visitor would arrive there
      const target = await seamY(page, b, 0.5);
      await page.evaluate((y) => scrollTo({ top: y - 600, behavior: "instant" }), target);
      for (let i = 0; i < 40; i++) {
        const y = await page.evaluate(() => scrollY);
        if (target - y < 2) break;
        await page.mouse.wheel(0, Math.min(100, target - y));
        await page.waitForTimeout(16);
      }
      await scrollCalm(page);
      const before = await reel(page);
      expect(before.reel.q[b]).toBeGreaterThan(0.35);
      expect(before.reel.q[b]).toBeLessThan(0.7);
      expect(before.shown.length).toBeGreaterThanOrEqual(1); // real material on screen, not a blank

      await page.waitForTimeout(60_000); // the owner's minute

      const idle = await reel(page);
      expect(idle.y).toBe(before.y);
      expect(idle.play).toBe(before.y);
      expect(idle.shown).toEqual(before.shown);
      expect(idle).toMatchObject({ focus: "story", dialogs: 0, bodyLocked: false, cine: true });
      expect(await framesIn(page)).toBeGreaterThan(2); // the page is alive (other test workers share the CPU)

      // carry on
      await page.mouse.wheel(0, 300);
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(idle.y + 200);
      await scrollCalm(page);
      const down = await reel(page);
      expect(down.play).toBe(down.y);
      expect(down.reel.q[b]).toBeGreaterThan(idle.reel.q[b]);
      // go back the way we came: the same frames in reverse
      await page.mouse.wheel(0, -600);
      await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(idle.y - 200);
      await scrollCalm(page);
      const up = await reel(page);
      expect(up.play).toBe(up.y);
      expect(up.reel.q[b]).toBeLessThan(idle.reel.q[b]);
      expect(up.shown.length).toBeGreaterThanOrEqual(1);
      // Escape does nothing harmful; the chapter menu opens, navigates, and the film follows
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: /Chapters/ }).first().click();
      await expect(page.locator("#chapter-drawer")).toHaveAttribute("open", "");
      await page.locator("#chapter-drawer").getByRole("link", { name: /Epilogue/ }).click();
      await expect(page).toHaveURL(/#epilogue$/);
      await scrollCalm(page);
      expect((await reel(page)).reel.active).toBe("epilogue");
      expect(errors).toEqual([]);
    });
  }

  test("mid-seam: tab hidden and shown, window blurred, resized, back/forward: the film follows the scroll afterwards", async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntro(page);
    await page.goto("/");
    await page.mouse.move(683, 400);
    const setHidden = (hidden) =>
      page.evaluate((h) => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    const alive = async (label) => {
      const y0 = await page.evaluate(() => scrollY);
      await page.mouse.wheel(0, 240);
      await expect.poll(() => page.evaluate(() => scrollY), { message: label }).toBeGreaterThan(y0 + 100);
      await scrollCalm(page);
      const r = await reel(page);
      expect(r.play, label).toBe(r.y);
      expect(r.shown.length, label).toBeGreaterThanOrEqual(1);
      expect(r, label).toMatchObject({ focus: "story", dialogs: 0, bodyLocked: false });
    };
    for (const [, b] of [SEAMS[1], SEAMS[3]]) {
      await seamAt(page, b, 0.5);
      await setHidden(true);
      await page.waitForTimeout(400);
      await setHidden(false);
      await alive(`${b}: after hidden tab`);
      await seamAt(page, b, 0.5);
      await page.evaluate(() => window.dispatchEvent(new Event("blur")));
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await alive(`${b}: after blur`);
      await seamAt(page, b, 0.5);
      await page.setViewportSize({ width: 1180, height: 700 });
      await page.setViewportSize({ width: 1366, height: 768 });
      await scrollCalm(page);
      // after a resize the seam is recomputed from the real scroll position
      const r = await reel(page);
      expect(r.reel.q[b]).toBeGreaterThanOrEqual(0);
      expect(r.reel.q[b]).toBeLessThanOrEqual(1);
      await alive(`${b}: after resize`);
    }
    // history: a chapter link, then Back and Forward
    await seamAt(page, "workshop", 0.5);
    await page.getByRole("button", { name: /Chapters/ }).first().click();
    await page.locator("#chapter-drawer").getByRole("link", { name: /Evolution/ }).click();
    await expect(page).toHaveURL(/#evolution$/);
    await page.goBack();
    await scrollCalm(page);
    await alive("after Back");
    await page.goForward();
    await scrollCalm(page);
    await alive("after Forward");
    expect(errors).toEqual([]);
  });

  test("if the film's renderer fails, the page drops to the complete reading layout and says so", async ({ page }) => {
    const pageErrors = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await skipIntro(page);
    await page.goto("/");
    await seamAt(page, "archives", 0.5); // mid-seam: a stage is cut to a portal right now
    await expect(page.locator("html")).toHaveClass(/cine/);
    await page.evaluate(() => window.__unfinishedBreakFilm());
    await expect(page.locator(".film-notice")).toBeVisible();
    await expect(page.locator("html")).not.toHaveClass(/cine/);
    // nothing is left clipped, masked, transparent or transformed
    const leftovers = await page.evaluate(() =>
      [...document.querySelectorAll(".scene > .stage")].filter((st) => st.style.clipPath || st.style.maskImage || st.style.opacity || st.dataset.vis).map((st) => st.parentElement.id),
    );
    expect(leftovers).toEqual([]);
    expect(await page.evaluate(() => [...document.querySelectorAll(".world")].filter((w) => w.style.transform).length)).toBe(0);
    for (const name of ["Origins", "The Workshop", "The Archives", "Evolution", "Beyond the Code", "The story continues."])
      await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
    // native scroll works, the recruiter view is one click away, a retry is offered
    const y0 = await page.evaluate(() => scrollY);
    await page.mouse.wheel(0, 400);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y0);
    await expect(page.locator(".film-notice").getByRole("link", { name: "recruiter view" })).toHaveAttribute("href", "/recruiter/");
    await expect(page.locator(".film-notice").getByRole("button", { name: "Try the film again" })).toBeVisible();
    expect(pageErrors).toEqual([]); // the failure was handled, not left uncaught
  });

  test("a mangled link (#%E0%A4%A) loads the film instead of throwing", async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntro(page);
    await page.goto("/#%E0%A4%A");
    await expect(page.locator("h1")).toBeVisible();
    await page.mouse.move(683, 400);
    await page.mouse.wheel(0, 1500);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(1000);
    await scrollCalm(page);
    expect((await reel(page)).play).toBeGreaterThan(1000);
    expect(errors).toEqual([]);
  });

  test("the reel belongs to the mounted film: it stops under the Pocket Cut and starts clean when the film returns", async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntro(page);
    await page.goto("/#archives");
    // the film's chunk is loaded lazily: wait for it to mount rather than racing it
    await expect.poll(() => page.evaluate(() => window.__unfinishedReel?.())).toMatchObject({ started: true, scenes: 7 });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator(".pocket-shell")).toBeVisible();
    expect(await page.evaluate(() => window.__unfinishedReel())).toMatchObject({ started: false, scenes: 0, active: null });
    expect(await page.evaluate(() => document.documentElement.dataset.focus ?? null)).toBeNull();
    await page.setViewportSize({ width: 1366, height: 768 });
    await expect(page.locator(".film")).toBeVisible();
    await scrollCalm(page);
    const r = await reel(page);
    expect(r.reel).toMatchObject({ started: true, scenes: 7, active: "archives" });
    expect(r.play).toBe(r.y);
    await page.mouse.move(683, 400);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(r.y);
    expect(errors).toEqual([]);
  });
});
