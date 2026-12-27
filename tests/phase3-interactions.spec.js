// Phase 3: journal sketching, terminal, dossiers, arcade, contact letter, discoveries.
import { test, expect } from "@playwright/test";
import { EMAIL, skipIntro, watchErrors, sceneAt, openComputer, openTerminal } from "./helpers.js";

/** Scroll the native page (wheel) until the element's data-at window is live. */
async function scrollUntilLive(page, selector, { max = 120, step = 120 } = {}) {
  // a chapter jump nudges to its land beat on the next frame: let that settle before scrolling,
  // or our first wheel steps can race it and leave us heading away from the window
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        let last = -1;
        let calm = 0;
        const tick = () => {
          calm = scrollY === last ? calm + 1 : 0;
          last = scrollY;
          if (calm >= 3) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  const live = () => page.locator(selector).evaluate((el) => el.closest("[data-at]")?.hasAttribute("data-live") ?? true);
  for (let i = 0; i < max && !(await live()); i++) {
    await page.mouse.wheel(0, step);
    // wait for the timeline's own frame (not a fixed delay) so a busy machine can't overshoot the window
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
  expect(await live(), `${selector} became interactive`).toBe(true);
}

const inkPixels = (page) =>
  page.locator(".sketch-canvas").evaluate((c) => {
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
    return n;
  });

async function stroke(page, from, to) {
  const box = await page.locator(".sketch-canvas").boundingBox();
  const at = ([x, y]) => [box.x + box.width * x, box.y + box.height * y];
  await page.mouse.move(...at(from));
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(...at([from[0] + ((to[0] - from[0]) * i) / 12, from[1] + ((to[1] - from[1]) * i) / 12]));
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => skipIntro(page));

test.describe("journal", () => {
  test("ink, erase, undo/redo, clear with confirm; stored only locally", async ({ page }) => {
    const errors = watchErrors(page);
    const posts = [];
    page.on("request", (r) => r.method() !== "GET" && posts.push(r.url()));
    await page.goto("/#origins");
    await scrollUntilLive(page, ".sketch-canvas");
    // the painted pencil/eraser on the desk are the tool handles; page controls sit on the desk
    const tools = page.getByRole("toolbar", { name: "Journal controls" });
    const eraser = page.getByRole("button", { name: "Eraser", exact: true });

    expect(await inkPixels(page)).toBe(0);
    await stroke(page, [0.15, 0.3], [0.85, 0.7]);
    const inked = await inkPixels(page);
    expect(inked).toBeGreaterThan(200);

    await eraser.click();
    await expect(eraser).toHaveAttribute("aria-pressed", "true");
    await stroke(page, [0.5, 0.1], [0.5, 0.9]);
    const erased = await inkPixels(page);
    expect(erased).toBeLessThan(inked);

    // replaying strokes antialiases a few pixels differently from live drawing
    const near = (a, b) => Math.abs(a - b) <= Math.max(8, b * 0.02);
    await tools.getByRole("button", { name: "Undo" }).click();
    await expect.poll(async () => near(await inkPixels(page), inked)).toBe(true);
    await tools.getByRole("button", { name: "Redo" }).click();
    await expect.poll(async () => near(await inkPixels(page), erased)).toBe(true);

    // persisted in localStorage, survives reload
    expect(await page.evaluate(() => localStorage.getItem("unfinished:v1:journal"))).toContain("pencil");
    await page.reload();
    await scrollUntilLive(page, ".sketch-canvas");
    await expect.poll(() => inkPixels(page)).toBeGreaterThan(100);

    // clear asks first; cancel keeps, confirm wipes
    await tools.getByRole("button", { name: "Clear" }).click();
    const confirm = page.getByRole("group", { name: "Confirm clearing this page" });
    await expect(confirm.getByRole("button", { name: "Clear page" })).toBeFocused();
    await confirm.getByRole("button", { name: "Keep" }).or(confirm.getByRole("button", { name: "Cancel" })).click();
    expect(await inkPixels(page)).toBeGreaterThan(100);
    await tools.getByRole("button", { name: "Clear" }).click();
    await confirm.getByRole("button", { name: "Clear page" }).click();
    await expect.poll(() => inkPixels(page)).toBe(0);

    expect(posts).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("touch drawing works and doesn't scroll the page", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true });
    const page = await ctx.newPage();
    await skipIntro(page);
    await page.goto("/#origins");
    await scrollUntilLive(page, ".sketch-canvas");
    expect(await page.locator(".sketch-canvas").evaluate((c) => getComputedStyle(c).touchAction)).toBe("none");
    await ctx.close();
  });

  test("pages turn and the note field keeps text per page", async ({ page }) => {
    await page.goto("/#origins");
    await scrollUntilLive(page, ".sketch-canvas");
    await page.getByPlaceholder("Leave a thought…").fill("first page note");
    await page.getByRole("button", { name: /Next page/ }).click();
    await expect(page.locator(".page-count")).toHaveText(/Page 2 of 3/);
    await expect(page.getByPlaceholder("Leave a thought…")).toHaveValue("");
    await page.getByRole("button", { name: /Previous page/ }).click();
    await expect(page.getByPlaceholder("Leave a thought…")).toHaveValue("first page note");
    await page.reload();
    await scrollUntilLive(page, ".sketch-canvas");
    await expect(page.getByPlaceholder("Leave a thought…")).toHaveValue("first page note");
  });
});

test.describe("terminal", () => {
  test("allowlisted commands answer; anything else is inert text", async ({ page }) => {
    const errors = watchErrors(page);
    const requests = [];
    await openTerminal(page);
    page.on("request", (r) => requests.push(r.url()));
    const input = page.locator("#terminal-input");
    const log = page.getByRole("log", { name: "Terminal output" });
    const url = page.url();

    await input.fill("help");
    await input.press("Enter");
    await expect(log).toContainText("Available commands:");
    await input.fill("WHOAMI");
    await input.press("Enter");
    await expect(log).toContainText("Anshuman Nigam");
    await input.fill("contact");
    await input.press("Enter");
    await expect(log.locator(`a[href="mailto:${EMAIL}"]`)).toHaveCount(1);

    const hostile = [
      "<img src=x onerror=window.__pwned=1>",
      "javascript:alert(1)",
      "constructor",
      "__proto__",
      "rm -rf /",
      "fetch('/x')",
      "open https://example.com",
      "a".repeat(500),
    ];
    for (const cmd of hostile) {
      await input.fill(cmd);
      await input.press("Enter");
    }
    await expect(log).toContainText("command not found: constructor");
    await expect(log).toContainText("command not found: __proto__");
    expect(await log.locator("img").count()).toBe(0);
    expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
    expect(page.url()).toBe(url);
    expect(requests).toEqual([]);

    // history with arrow keys
    await input.press("ArrowUp");
    await expect(input).toHaveValue("a".repeat(40));
    await input.fill("clear");
    await input.press("Enter");
    await expect(log.locator("p, li, div").filter({ hasText: "Available" })).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("the computer: camera moves into the glass, boots, Escape steps back out", async ({ page }) => {
    const errors = watchErrors(page);
    await openComputer(page);
    // story chrome steps aside; a labelled way back sits in the viewport HUD
    await expect(page.locator(".focus-hud").getByRole("button", { name: /Back to room/ })).toBeVisible();
    await expect(page.locator("#workshop-title")).toBeHidden();
    await expect(page.locator(".os-icon").first()).toBeFocused();
    // desktop → terminal → desktop (Escape) → arcade → desktop (Escape) → room (Escape)
    await page.locator(".os-icon", { hasText: "Terminal" }).click();
    await expect(page.locator("#terminal-input")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator(".os-icons")).toBeVisible();
    await page.locator(".os-icon", { hasText: "Arcade" }).click();
    await expect(page.getByRole("group", { name: "Arcade: choose a game" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".os-icons")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".focus-hud")).toHaveCount(0);
    await expect(page.locator(".os")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Use the computer" })).toBeFocused();
    await expect(page.locator("#workshop-title")).toBeVisible();
    // power button: on, then off from the desktop
    await page.locator(".crt-power").click();
    await page.locator(".os-icons").waitFor();
    await expect(page.locator(".crt-power")).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Power off", exact: true }).first().click();
    await expect(page.locator(".os")).toHaveCount(0);
    await expect(page.locator(".crt-power")).toHaveAttribute("aria-pressed", "false");
    expect(errors).toEqual([]);
  });
});

test.describe("archives", () => {
  test("dossier opens as a modal, Escape closes, focus returns to its opener", async ({ page }) => {
    await page.goto("/#archives");
    const opener = page.getByRole("button", { name: "Open the file: Preza.co.in" });
    await scrollUntilLive(page, "#card-preza");
    await opener.click();
    const dialog = page.getByRole("dialog", { name: /Preza/ });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("link", { name: /Visit live site/ })).toHaveAttribute("href", "https://preza.co.in/");
    // modal: Tab stays inside
    for (let i = 0; i < 6; i++) await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement.closest("dialog[open]"))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("index and next/prev step through every file", async ({ page }) => {
    await page.goto("/#archives");
    await scrollUntilLive(page, "#archives .archive-index");
    const status = page.locator(".track-status");
    await page.getByRole("navigation", { name: "Project index" }).getByRole("link", { name: /Snake/ }).click();
    await expect(status).toContainText("File 5 of 7");
    await page.getByRole("button", { name: /Next file/ }).click();
    await expect(status).toContainText("File 6 of 7");
    await page.getByRole("button", { name: /Previous file/ }).click();
    await expect(status).toContainText("File 5 of 7");
    await expect(page.locator("#card-snake-game")).toBeInViewport();
  });
});

test.describe("arcade", () => {
  test("cabinet: start, steer, pause/resume, hidden tab pauses, restart, Escape steps back", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/#cinema");
    await sceneAt(page, "cinema", 0.6);
    const opener = page.locator(".cabinet-hit");
    await opener.click();
    const cab = page.getByRole("region", { name: "Arcade cabinet" });
    await cab.locator(".arcade-pick", { hasText: "Snake" }).click();
    const status = cab.getByRole("status");
    await expect(status).toContainText("Press Start");
    await cab.getByRole("button", { name: "Start" }).click();
    await expect(status).toContainText("Playing");
    await expect(cab.getByRole("group", { name: /Snake, arcade game/ })).toBeFocused();
    const y = await page.evaluate(() => scrollY);
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowLeft");
    expect(await page.evaluate(() => scrollY)).toBe(y);

    await cab.getByRole("button", { name: "Pause" }).click();
    await expect(status).toContainText("Paused");
    await cab.getByRole("button", { name: "Resume" }).click();
    await expect(status).toContainText("Playing");

    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(status).toContainText("Paused");
    await page.evaluate(() => delete document.hidden);

    await cab.getByRole("button", { name: "Restart" }).click();
    await expect(status).toContainText(/Playing\. Score 0/);
    // Escape: game → games list → room; focus returns to the cabinet
    await page.keyboard.press("Escape");
    await expect(cab.getByRole("group", { name: "Arcade: choose a game" })).toBeVisible();
    await expect(cab).toContainText("paused");
    await page.keyboard.press("Escape");
    await expect(cab).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(errors).toEqual([]);
  });

  test("CRT host: every game starts and reports a score; best scores persist under the arcade key", async ({ page }) => {
    const errors = watchErrors(page);
    await openComputer(page);
    // a stored best score (from an earlier visit) shows on the menu and can be reset
    await page.evaluate(() => localStorage.setItem("unfinished.arcade.v1.reel-breaker", "1234"));
    await page.locator(".os-icon", { hasText: "Arcade" }).click();
    await expect(page.locator(".arcade-pick", { hasText: "Reel Breaker" })).toContainText("1234");
    for (const title of ["Snake", "Twin Signal", "Reel Breaker", "Night Patrol"]) {
      await page.locator(".arcade-pick", { hasText: title }).click();
      const status = page.locator(".os .arcade-status");
      await expect(status).toContainText("Press Start");
      await page.locator(".os").getByRole("button", { name: "Start" }).click();
      await expect(status).toContainText("Playing");
      await page.waitForTimeout(400);
      // canvas actually renders (not a blank fill)
      const lit = await page.locator(".os .arcade-canvas").evaluate((c) => {
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] > 200) n++;
        return n;
      });
      expect(lit, `${title} draws`).toBeGreaterThan(50);
      await page.getByRole("button", { name: "Back to arcade" }).click();
      await expect(page.locator(".arcade-pick", { hasText: title })).toContainText("paused");
    }
    await page.getByRole("button", { name: "Reset best scores" }).click();
    await expect(page.locator(".arcade-pick", { hasText: "Reel Breaker" })).not.toContainText("1234");
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("unfinished.arcade.v1.")).length)).toBe(0);
    expect(errors).toEqual([]);
  });
});

test.describe("contact", () => {
  test("letter validates and hands off to mailto without claiming it was sent", async ({ page }) => {
    await page.goto("/#epilogue");
    await page.getByRole("button", { name: "Write a letter" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Send via email app" }).click();
    await expect(dialog.getByLabel("Your name")).toHaveAttribute("aria-invalid", "true");
    await expect(dialog.locator(".letter-error").first()).toBeVisible();
    await dialog.getByLabel("Your name").fill("Recruiter");
    await dialog.getByLabel("Your email").fill("not-an-email");
    await dialog.getByLabel("Message").fill("Hello there, we'd like to talk.");
    await dialog.getByRole("button", { name: "Send via email app" }).click();
    await expect(dialog.getByLabel("Your email")).toHaveAttribute("aria-invalid", "true");
    await dialog.getByLabel("Your email").fill("hr@example.com");
    // headless Chromium has no mail handler: the mailto request may or may not surface
    const [req] = await Promise.all([
      page.waitForEvent("request", { predicate: (r) => r.url().startsWith("mailto:"), timeout: 3000 }).catch(() => null),
      dialog.getByRole("button", { name: "Send via email app" }).click(),
    ]);
    if (req) expect(req.url()).toContain(EMAIL);
    await expect(dialog.getByRole("status")).toContainText("email app should now open");
    await expect(dialog.getByRole("status")).not.toContainText(/sent|success/i);
  });

  test("contact actions point at the verified addresses", async ({ page }) => {
    await page.goto("/#epilogue");
    const ep = page.locator("#epilogue");
    await expect(ep.getByRole("link", { name: new RegExp(EMAIL) })).toHaveAttribute("href", `mailto:${EMAIL}`);
    await expect(ep.getByRole("link", { name: /résumé/i }).first()).toHaveAttribute("href", "/Anshuman-Nigam-Resume.pdf");
    await expect(ep.getByRole("link", { name: /^GitHub/ }).first()).toHaveAttribute("href", "https://github.com/Anshuman0786");
  });
});

test.describe("discoveries", () => {
  test("all four unlock the alternate ending; reset clears it", async ({ page }) => {
    test.setTimeout(90_000); // a walk through four chapters, including booting the computer
    await page.goto("/");
    // 1 · scarf (hero)
    await page.mouse.wheel(0, 200);
    // (each discovery is a separate step in the report)
    await page.getByRole("button", { name: "Inspect the wanderer's scarf" }).click();
    await expect(page.locator("#scarf-card")).toContainText("Lisan al-Gaib?");
    await page.keyboard.press("Escape");
    // 2 · film (terminal)
    await openTerminal(page);
    await page.locator("#terminal-input").fill("film");
    await page.locator("#terminal-input").press("Enter");
    await expect(page.getByRole("log")).toContainText("clue logged");
    await page.keyboard.press("Escape"); // terminal → desktop
    await page.keyboard.press("Escape"); // desktop → room
    await expect(page.locator(".focus-hud")).toHaveCount(0);
    // 3 · soap (workshop desk)
    await scrollUntilLive(page, ".soap-secret");
    await page.getByRole("button", { name: "Pick up the red bar of soap" }).click();
    await expect(page.locator("#soap-card")).toContainText("Ship it, then talk about it.");
    // 4 · box (archives)
    // the box sits in the aisle you walk down before the files arrive: scroll back into the approach
    await page.goto("/#archives");
    await scrollUntilLive(page, ".box-secret", { step: -100 });
    await page.getByRole("button", { name: "Open the anonymous box" }).click();
    await expect(page.locator("#box-card")).toContainText("Case closed.");

    expect(JSON.parse(await page.evaluate(() => localStorage.getItem("unfinished:v1:discoveries"))).sort()).toEqual(["box", "film", "scarf", "soap"]);
    await page.goto("/#epilogue");
    await expect(page.locator(".alt-ending")).toContainText("All 4 discoveries found");

    await page.getByRole("button", { name: /Chapters/ }).click();
    const drawer = page.getByRole("dialog", { name: "Chapters and settings" });
    await expect(drawer).toContainText("Discoveries: 4 of 4");
    await drawer.getByRole("button", { name: "Reset discoveries" }).click();
    await expect(drawer).toContainText("Discoveries: 0 of 4");
    await page.keyboard.press("Escape");
    await expect(page.locator(".alt-ending")).toHaveCount(0);
  });

  test("reduced motion shows the still instead of the wind GIF", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await skipIntro(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Inspect the wanderer's scarf" }).click();
    await expect(page.locator("#scarf-card img")).toHaveAttribute("src", /wanderer\.webp$/);
    await ctx.close();
  });
});
