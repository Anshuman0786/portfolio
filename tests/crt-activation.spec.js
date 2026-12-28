// The wide film's CRT: the pointer path and the keyboard path must behave the same.
// (A preview review reported: first click zoomed but left the machine in standby, a second click
// did nothing, Enter worked. It did not reproduce; this keeps both paths under test.)
import { test, expect } from "@playwright/test";
import { skipIntro, sceneAt } from "./helpers.js";

test.use({ viewport: { width: 1363, height: 936 } });

const state = (page) =>
  page.evaluate(() => ({
    focus: document.documentElement.dataset.focus || "story",
    on: document.querySelector("#workshop").classList.contains("is-on"),
    desktop: !!document.querySelector(".os-icons"),
  }));

for (const at of [0.06, 0.3, 0.62]) {
  test(`one mouse click on the glass zooms in and boots (scene time ${at})`, async ({ page }) => {
    await skipIntro(page);
    await page.goto("/#workshop");
    await sceneAt(page, "workshop", at);
    const box = await page.locator(".crt-hit").boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x - 60, y - 40, { steps: 5 });
    await page.mouse.move(x, y, { steps: 5 });
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(async () => (await state(page)).focus).not.toBe("story"); // the camera is moving at once
    await expect(page.locator(".os-icons")).toBeVisible({ timeout: 4000 }); // …and the machine boots, with no second click
    expect(await state(page)).toEqual({ focus: "focused", on: true, desktop: true });
    // a second click in the same place lands on the running desktop and changes nothing
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(300);
    expect(await state(page)).toMatchObject({ focus: "focused", on: true });
  });
}

test("Enter on the glass does exactly what the click does", async ({ page }) => {
  await skipIntro(page);
  await page.goto("/#workshop");
  await sceneAt(page, "workshop", 0.3);
  await page.getByRole("button", { name: "Use the computer" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".os-icons")).toBeVisible({ timeout: 4000 });
  expect(await state(page)).toEqual({ focus: "focused", on: true, desktop: true });
});

test("the physical power button: one click on, one click off", async ({ page }) => {
  await skipIntro(page);
  await page.goto("/#workshop");
  await sceneAt(page, "workshop", 0.3);
  await page.locator(".crt-power").click();
  await expect(page.locator(".os-icons")).toBeVisible({ timeout: 4000 });
  await page.locator(".os-power").click();
  await expect.poll(async () => (await state(page)).focus, { timeout: 4000 }).toBe("story");
  expect((await state(page)).on).toBe(false);
});
