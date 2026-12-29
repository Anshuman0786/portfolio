// Phase 4: opt-in audio. Nothing loads before a gesture; leader cues on the beats; chapter ambience;
// mute/volume/shortcut; background tab; missing and blocked audio degrade to silence.
import { test, expect } from "@playwright/test";
import { skipIntro, watchErrors, openTerminal } from "./helpers.js";

const probe = (page) => page.evaluate(() => window.__unfinishedAudio?.());
const audioRequests = (page) => {
  const list = [];
  page.on("request", (r) => /\/audio\/.+\.mp3$/.test(r.url()) && list.push(new URL(r.url()).pathname));
  return list;
};

test("fresh visit: no audio context, no audio fetched, sound shown off", async ({ page }) => {
  await skipIntro(page);
  const reqs = audioRequests(page);
  await page.goto("/");
  await page.mouse.wheel(0, 3000);
  await openTerminal(page);
  await page.locator("#terminal-input").fill("help");
  await page.locator("#terminal-input").press("Enter");
  expect((await probe(page)).state).toBe("none");
  expect(reqs).toEqual([]);
  await expect(page.locator(".topbar .sound-btn")).toHaveAttribute("aria-pressed", "false");
});

// (there is no entry page: the story opens muted, and the countdown is "Replay opening")
const soundOn = async (page) => {
  await page.locator(".topbar .sound-btn").click();
  await expect.poll(async () => (await probe(page)).state).toBe("running");
};

test("Replay opening with sound on: leader cues scheduled on the beats, the score back after the gate", async ({ page }) => {
  const errors = watchErrors(page);
  const reqs = audioRequests(page);
  await page.goto("/");
  await soundOn(page);
  await page.getByRole("button", { name: "Replay opening" }).click();
  await expect.poll(async () => (await probe(page)).leaderCues).toBeGreaterThanOrEqual(3);
  expect((await probe(page)).on).toBe(true);
  await expect(page.locator(".film-overlay")).toHaveJSProperty("open", false, { timeout: 5000 });
  await expect.poll(async () => (await probe(page)).music).toBe(true);
  expect([...new Set(reqs)].sort()).toEqual(["/media/audio/film-leader.mp3", "/media/audio/score.mp3"]);
  await expect(page.locator(".topbar .sound-btn")).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});

test("Skip during a sounded leader cancels pending cues and starts the score now", async ({ page }) => {
  await page.goto("/");
  await soundOn(page);
  await page.getByRole("button", { name: "Replay opening" }).click();
  await expect.poll(async () => (await probe(page)).leaderCues).toBeGreaterThanOrEqual(3);
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await probe(page)).leaderCues).toBe(0);
  await expect.poll(async () => (await probe(page)).music).toBe(true);
});

test.describe("with sound on", () => {
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await page.goto("/");
    await page.locator(".topbar .sound-btn").click();
    await expect.poll(async () => (await probe(page)).state).toBe("running");
  });

  test("chapter ambience follows the story (score muffled in the archives)", async ({ page }) => {
    expect((await probe(page)).scene).toBe("wanderer");
    await page.goto("/#archives");
    // a hash change in the same document keeps the context; re-enable after the reload of goto
    if ((await probe(page)).state !== "running") {
      await page.locator(".topbar .sound-btn").click();
      await expect.poll(async () => (await probe(page)).state).toBe("running");
    }
    await expect.poll(async () => (await probe(page)).scene).toBe("archives");
    await expect.poll(async () => (await probe(page)).lowpass, { timeout: 4000 }).toBeLessThan(2200);
  });

  test("mute button, M shortcut and volume (persisted; sound itself never auto-resumes)", async ({ page }) => {
    await page.locator(".topbar .sound-btn").click();
    await expect.poll(async () => (await probe(page)).state).toBe("suspended");
    expect((await probe(page)).on).toBe(false);

    await page.locator("body").press("m");
    await expect.poll(async () => (await probe(page)).on).toBe(true);
    await page.locator("body").press("m");
    await expect.poll(async () => (await probe(page)).on).toBe(false);

    await page.getByRole("button", { name: /Chapters/ }).click();
    const slider = page.getByRole("slider", { name: /Volume/ });
    await slider.fill("0.3");
    expect(await page.evaluate(() => localStorage.getItem("unfinished:v1:volume"))).toBe("0.3");
    await page.reload();
    expect((await probe(page)).state).toBe("none");
    await page.getByRole("button", { name: /Chapters/ }).click();
    await expect(page.getByRole("slider", { name: /Volume/ })).toHaveValue("0.3");
  });

  test("background tab suspends audio; returning resumes it", async ({ page }) => {
    const setHidden = (hidden) =>
      page.evaluate((h) => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    await setHidden(true);
    await expect.poll(async () => (await probe(page)).state).toBe("suspended");
    await setHidden(false);
    await expect.poll(async () => (await probe(page)).state).toBe("running");
  });

  test("recruiter view carries no sound", async ({ page }) => {
    await page.locator(".topbar").getByRole("link", { name: "Recruiter view" }).click();
    await expect(page).toHaveURL(/recruiter/);
    // the recruiter view does not even load the audio engine
    expect((await probe(page))?.state ?? "none").toBe("none");
  });
});

test("missing audio files: sound stays a silent no-op, nothing breaks", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await page.route("**/audio/*.mp3", (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto("/");
  await page.locator(".topbar .sound-btn").click();
  await page.getByRole("button", { name: "Replay opening" }).click();
  await expect(page.locator(".leader")).toBeVisible();
  await expect(page.locator(".film-overlay")).toHaveJSProperty("open", false, { timeout: 5000 });
  await page.waitForTimeout(300);
  const p = await probe(page);
  expect(p.music).toBe(false);
  expect(p.leaderCues).toBe(0);
  await openTerminal(page);
  await page.locator("#terminal-input").fill("help");
  await page.locator("#terminal-input").press("Enter");
  await expect(page.getByRole("log")).toContainText("Available commands");
  expect(pageErrors).toEqual([]);
});

test("browser blocks audio: says so, film continues silently", async ({ page }) => {
  await page.addInitScript(() => {
    // emulate an autoplay policy that never lets the context start
    Object.defineProperty(BaseAudioContext.prototype, "state", { configurable: true, get: () => "suspended" });
    AudioContext.prototype.resume = function () {
      return new Promise(() => {});
    };
  });
  await page.goto("/");
  await page.locator(".topbar .sound-btn").click();
  await page.getByRole("button", { name: "Replay opening" }).click();
  await expect(page.locator(".leader")).toBeVisible(); // the countdown isn't gated on sound
  await expect(page.locator(".film-overlay")).toHaveJSProperty("open", false, { timeout: 6000 });
  expect((await probe(page)).on).toBe(false);
  await page.getByRole("button", { name: /Chapters/ }).click();
  await expect(page.getByText("The browser blocked audio. The film continues silently.")).toBeVisible();
});
