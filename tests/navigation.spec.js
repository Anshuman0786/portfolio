// Back and Next, in both cuts: always visible, always one step. Out of whatever is open (a game,
// a program, the computer, a focused object), otherwise to the previous chapter; a chapter jump is
// a real history entry and lands on the chapter itself, past its way in.
import { test, expect } from "@playwright/test";
import { phone, watchErrors, skipIntro, scrollCalm, pocketCamera, stageAt, arcade } from "./helpers.js";
import { film } from "../src/content.js";

const reel = (page) => page.evaluate(() => window.__unfinishedReel());

test.describe("the wide film", () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test("Back and Next step through the chapters, land on each one's reading beat, and are real history", async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntro(page);
    await page.goto("/");
    const bar = page.locator(".topbar");
    const back = bar.locator(".back-btn");
    const next = bar.locator(".next-btn");
    await expect(back).toBeVisible();
    await expect(next).toBeVisible();
    await expect(back).toHaveText(/← Back/);
    await expect(next).toHaveText(/Next →/);
    // on the first chapter there is nowhere back to go
    await expect(back).toHaveAttribute("aria-disabled", "true");
    // Next, all the way: each chapter arrives whole (its seam finished), never part-way through one
    for (const c of film.chapters.slice(1)) {
      await expect(next).toHaveAttribute("aria-label", `Next: ${c.label}`);
      await next.click();
      await scrollCalm(page);
      await expect(page).toHaveURL(new RegExp(`#${c.id}$`));
      const r = await reel(page);
      expect(r.active, c.id).toBe(c.id);
      expect(r.q[c.id], c.id).toBe(1);
      expect(r.t[c.id], c.id).toBeGreaterThanOrEqual(0);
      expect(r.t[c.id], c.id).toBeLessThan(0.5);
      await expect(page.locator(`#${c.id} > .stage`)).toHaveAttribute("data-vis", "full");
      await expect(page.locator(`#${c.id}`).getByRole("heading", { level: 2 })).toBeVisible();
    }
    await expect(next).toHaveAttribute("aria-disabled", "true");
    // Back, one chapter
    await expect(back).toHaveAttribute("aria-label", "Back: Beyond the Code");
    await back.click();
    await scrollCalm(page);
    expect((await reel(page)).active).toBe("cinema");
    // the browser's own Back undoes that jump, and its Forward redoes it
    await page.goBack();
    await scrollCalm(page);
    await expect(page).toHaveURL(/#epilogue$/);
    expect((await reel(page)).active).toBe("epilogue");
    // no bridge is left lying over a chapter after jumping around
    expect(await page.evaluate(() => [...document.querySelectorAll(".bridge")].filter((b) => getComputedStyle(b).visibility === "visible" && b.closest(".stage").dataset.vis === "full").length)).toBe(0);
    expect(errors).toEqual([]);
  });

  test("inside the computer, Back goes one level at a time: game, arcade, desktop, room", async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntro(page);
    await page.goto("/#workshop");
    await scrollCalm(page);
    const back = page.locator(".topbar .back-btn");
    await expect(back).toHaveText(/← Back$/);
    await page.getByRole("button", { name: "Use the computer" }).click();
    await page.locator(".os-icons").waitFor({ timeout: 8000 });
    await expect(back).toHaveText(/Back to room/); // the same way out as the label under the header
    await page.locator(".os-icon", { hasText: "Arcade" }).click();
    await expect(back).toHaveText(/Back to the desktop/);
    await page.locator(".arcade-pick").first().click();
    await expect(back).toHaveText(/Back to arcade/);
    // one step each
    await back.click();
    await expect(page.locator(".arcade-pick").first()).toBeVisible();
    await expect(back).toHaveText(/Back to the desktop/);
    await back.click();
    await expect(page.locator(".os-icons")).toBeVisible();
    await expect(back).toHaveText(/Back to room/);
    await back.click();
    await expect(page.locator("html")).not.toHaveAttribute("data-focus", /.+/, { timeout: 4000 });
    await expect(back).toHaveText(/← Back$/); // …and now it is the previous chapter again
    await expect(back).toHaveAttribute("href", "#origins");
    // never trapped: the page still scrolls, and no game loop is left running
    expect((await arcade(page))?.loops ?? 0).toBe(0);
    expect(errors).toEqual([]);
  });

  test("the recruiter view says how to get back to the film", async ({ page }) => {
    await page.goto("/recruiter/");
    const link = page.getByRole("link", { name: "Back to the film", exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", "/");
  });
});

for (const [width, height] of [[320, 568], [390, 844]]) {
  test.describe(`the Pocket Cut at ${width}×${height}`, () => {
    test.use(phone(width, height));

    test("Back and Next are in the bar, thumb-sized, and step through the chapters", async ({ page }) => {
      const errors = watchErrors(page);
      await pocketCamera(page);
      const back = page.locator(".pocket-back");
      const next = page.locator(".pocket-next");
      for (const b of [back, next]) {
        const box = await b.boundingBox();
        expect(box.width).toBeGreaterThanOrEqual(43.5);
        expect(box.height).toBeGreaterThanOrEqual(43.5);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      // nothing in the bar overlaps anything else in it
      const boxes = await page.locator(".pocket-top > :is(a, button, p)").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left, r.right]));
      for (let i = 1; i < boxes.length; i++) expect(boxes[i][0]).toBeGreaterThanOrEqual(boxes[i - 1][1] - 0.5);
      await expect(back).toBeDisabled();
      await expect(back).toHaveAttribute("aria-label", "Back (this is the first chapter)");
      // Next: each chapter arrives with its way in over and its stage under the header
      for (const c of film.chapters.slice(1)) {
        await expect(next).toHaveAttribute("aria-label", `Next: ${c.label}`);
        await next.tap();
        await expect(page).toHaveURL(new RegExp(`#${c.id}$`));
        await expect(page.locator(".pocket-count .sr-only")).toHaveText(new RegExp(`: ${c.label}$`));
        const landing = c.id === "workshop" ? ".pocket-workshop .pocket-heading" : `#${c.id} .pocket-shot-stage`;
        const [top, bar] = await page.evaluate((sel) => [document.querySelector(sel).getBoundingClientRect().top, document.querySelector(".pocket-top").getBoundingClientRect().bottom], landing);
        expect(Math.abs(top - bar), c.id).toBeLessThanOrEqual(2);
        if (c.id !== "workshop") await expect(page.locator(`#${c.id} .pocket-shot`)).toHaveClass(/pm-passed/);
      }
      await expect(next).toBeDisabled();
      await expect(back).toHaveAttribute("aria-label", "Back: Beyond the Code");
      await back.tap();
      await expect(page).toHaveURL(/#cinema$/);
      await expect(page.locator("#cinema .pocket-shot")).toHaveClass(/pm-passed/);
      // the browser's own Back returns from that jump
      await page.goBack();
      await expect(page).toHaveURL(/#epilogue$/);
      await expect(page.locator(".pocket-count .sr-only")).toHaveText(/: Epilogue$/);
      expect(errors).toEqual([]);
    });

    test("from the cinema to the arcade and all the way back, one step at a time", async ({ page }) => {
      const errors = watchErrors(page);
      await pocketCamera(page);
      await stageAt(page, ".pocket-shot-cinema", 1);
      const back = page.locator(".pocket-back");
      const state = () => page.evaluate(() => ({ view: document.querySelector(".pocket-crt").dataset.view ?? "off", power: document.querySelector(".pocket-crt").dataset.power }));
      await page.getByRole("link", { name: "Play the arcade in the workshop" }).tap();
      await expect(page.locator(".pocket-crt")).toHaveAttribute("data-view", "arcade");
      await expect(page.locator(".pocket-crt-glass")).toBeInViewport();
      await page.locator(".pocket-os-grid button").first().tap();
      await expect(page.locator(".pocket-crt")).toHaveAttribute("data-view", "game");
      // the bar says where Back goes, in words, in place of the title
      await expect(back).toHaveAttribute("aria-label", "Back to arcade");
      await expect(page.locator(".pocket-back-label")).toBeVisible();
      await expect(page.locator(".pocket-back-label")).toHaveText("Back to arcade");
      await back.tap();
      expect(await state()).toMatchObject({ view: "arcade" });
      expect((await arcade(page)).loops).toBe(0); // the game is not left running behind the menu
      await expect(back).toHaveAttribute("aria-label", "Back to desktop");
      await back.tap();
      expect(await state()).toMatchObject({ view: "home" });
      await expect(back).toHaveAttribute("aria-label", "Power off");
      await back.tap();
      await expect(page.locator(".pocket-crt")).toHaveAttribute("data-power", "off");
      // out of the machine: Back now returns to the chapter that sent the visitor here
      await expect(back).toHaveAttribute("aria-label", "Back to Beyond the Code");
      await back.tap();
      await expect(page).toHaveURL(/#cinema$/);
      await expect(page.locator(".pocket-count .sr-only")).toHaveText(/: Beyond the Code$/);
      await expect(page.locator("#cinema .pocket-shot")).toHaveClass(/pm-passed/);
      // and then it is simply the previous chapter again
      await expect(back).toHaveAttribute("aria-label", "Back: Evolution");
      await expect(page.locator(".pocket-brand")).toBeVisible();
      expect(errors).toEqual([]);
    });
  });
}
