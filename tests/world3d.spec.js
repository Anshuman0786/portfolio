// The real-time world of Chapters 01 → 02 (src/world3d), in a browser with real graphics
// hardware. The default headless browser draws WebGL in software, which the site treats as "no
// 3D" (the painted journey plays, covered by chapters-01-02.spec.js); these tests ask for the
// GPU and skip themselves where there is none.
import { test, expect } from "@playwright/test";
import { skipIntro, watchErrors } from "./helpers.js";

test.use({ launchOptions: { args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] } });
test.describe.configure({ mode: "serial" });

const hardware = (page) =>
  page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const e = gl?.getExtension("WEBGL_debug_renderer_info");
    const r = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : "";
    return !!gl && !/swiftshader|llvmpipe|softpipe|software/i.test(r);
  });
// journey progress P (0…1) → scroll position, the inverse of World3D.jsx's journeyProgress
const J = 0.26;
const HANDOFF = 0.985;
const toP = (page, p) =>
  page.evaluate(
    ([p, J, HANDOFF]) => {
      const top = (el) => el.getBoundingClientRect().top + scrollY;
      const A = document.getElementById("wanderer");
      const B = document.getElementById("origins");
      const xf = Math.max(0, (-parseFloat(getComputedStyle(B).marginTop) || 0) - innerHeight);
      scrollTo({ top: p <= J ? top(A) + (p / J) * (top(B) - top(A)) : top(B) + ((p - J) / (1 - J)) * xf * HANDOFF, behavior: "instant" });
    },
    [p, J, HANDOFF],
  );
const settled = (page) => page.waitForFunction(() => Math.abs((window.__unfinishedPlayhead?.() ?? scrollY) - scrollY) < 0.5);
const drawn = (page) => page.evaluate(() => ({ P: window.__world3d.lastP, frames: window.__world3d.stats.frames }));
// is the canvas a picture (not one flat colour)?
async function varied(locator) {
  const png = await locator.screenshot();
  const seen = new Set();
  for (let i = 0; i < png.length; i += 997) seen.add(png[i]);
  return seen.size > 40;
}

test.describe("the wide film, with the world", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test.beforeEach(async ({ page }) => {
    await skipIntro(page);
    await page.goto("/");
    await page.waitForSelector("#origins");
    test.skip(!(await hardware(page)), "no graphics hardware in this browser");
    await page.waitForSelector("#wanderer .stage.has-world3d", { timeout: 30000 });
    await expect(page.locator("html")).not.toHaveClass(/intro-pending/, { timeout: 30000 }); // the loading screen has lifted
  });

  test("the hero keeps its words and its figure over the living desert", async ({ page }) => {
    const errors = watchErrors(page);
    await expect(page.locator(".film-title")).toBeVisible();
    await expect(page.locator(".hero-name")).toBeVisible();
    await expect(page.locator(".wanderer-figure img")).toHaveCount(1);
    const canvas = page.locator("#wanderer canvas.world3d");
    expect(await varied(canvas)).toBe(true);
    // stopped, the picture is still alive: frames keep being drawn (clouds, wind, the lantern)
    const a = await drawn(page);
    await page.waitForTimeout(600);
    const b = await drawn(page);
    expect(b.frames).toBeGreaterThan(a.frames + 10);
    expect(b.P).toBe(0);
    // the words are anchored through the establishing shot, then thin out as the camera sets off
    const box = () => page.locator(".film-title").boundingBox();
    const first = await box();
    await toP(page, 0.2);
    await settled(page);
    expect(await box()).toEqual(first);
    await toP(page, 0.4);
    await settled(page);
    await expect(page.locator(".hero-copy")).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("one scroll value drives camera, gate and handoff; backwards is the same journey", async ({ page }) => {
    const errors = watchErrors(page);
    const frame = (p) => page.evaluate((p) => window.__world3d.frame(p), p);
    const stage = () => page.evaluate(() => document.querySelector("#origins > .stage").dataset.vis);
    // forwards: the lens only ever gets nearer the door until it is through it
    let lastZ = Infinity;
    for (const p of [0, 0.3, 0.45, 0.6, 0.7, 0.8, 0.9]) {
      await toP(page, p);
      await settled(page);
      await page.waitForTimeout(120);
      const d = await drawn(page);
      expect(d.P, `drawn at ${p}`).toBeCloseTo(p, 2);
      const f = await frame(p);
      expect(f.pos[2], `nearer at ${p}`).toBeLessThan(lastZ);
      lastZ = f.pos[2];
      expect(await stage(), `Origins hidden at ${p}`).not.toBe("full");
      expect(await varied(page.locator("#wanderer canvas.world3d")), `a picture at ${p}`).toBe(true);
    }
    // the same frame at the same place, coming back
    const there = await frame(0.6);
    await toP(page, 0.6);
    await settled(page);
    await page.waitForTimeout(120);
    expect((await drawn(page)).P).toBeCloseTo(0.6, 2);
    expect(await frame(0.6)).toEqual(there);
    // the end: Origins' own stage, and the world stops drawing under it
    await toP(page, 1.02);
    await settled(page);
    await page.waitForTimeout(300);
    expect(await stage()).toBe("full");
    const a = await drawn(page);
    await page.waitForTimeout(400);
    expect((await drawn(page)).frames).toBe(a.frames);
    await expect(page.locator("#origins-title")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("rapid scrolling, a hidden tab and a return never leave it stuck", async ({ page }) => {
    const errors = watchErrors(page);
    // thrash the scroll position: every frame is drawn from where the page is, nothing queues up
    for (let i = 0; i < 40; i++) await toP(page, [0.1, 0.95, 0.5, 0.8, 0.3][i % 5]);
    await toP(page, 0.7);
    await settled(page);
    await page.waitForTimeout(200);
    expect((await drawn(page)).P).toBeCloseTo(0.7, 2);
    // hidden: nothing is drawn. Back: it carries on from the right frame.
    const hide = (hidden) =>
      page.evaluate((hidden) => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (hidden ? "hidden" : "visible") });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    await hide(true);
    await page.waitForTimeout(150);
    const a = await drawn(page);
    await page.waitForTimeout(500);
    expect((await drawn(page)).frames).toBe(a.frames);
    await hide(false);
    await page.waitForTimeout(500);
    const b = await drawn(page);
    expect(b.frames).toBeGreaterThan(a.frames + 5);
    expect(b.P).toBeCloseTo(0.7, 2);
    // and the page still answers: chapter navigation works from the middle of the journey
    await page.evaluate(() => (location.hash = "#workshop"));
    await expect.poll(() => page.evaluate(() => document.querySelector("#workshop > .stage")?.dataset.vis)).toBe("full");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
});

test.describe("cold start", () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  test("the loading screen waits for the world (geometry, textures, shaders, a drawn frame), then reveals it complete", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/", { waitUntil: "commit" }); // a fresh context: empty cache, no stored state
    await expect(page.locator("#loading")).toBeVisible();
    test.skip(!(await hardware(page)), "no graphics hardware in this browser");
    // while it is up, nothing of the world is on show and nothing can be clicked through it
    await expect(page.locator("#loading button, #loading a")).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveClass(/intro-pending/, { timeout: 30000 });
    const load = await page.evaluate(() => window.__unfinishedLoad);
    expect(Object.keys(load.parts).sort()).toEqual(["code", "fonts", "frame", "geometry", "pictures", "shaders", "textures"]);
    for (const [part, done] of Object.entries(load.parts)) expect(done, part).toBe(1);
    // revealed complete: the world is drawing, every texture has its picture, quality is settled
    await expect(page.locator("#wanderer .stage.has-world3d")).toHaveCount(1);
    const state = await page.evaluate(() => ({ missing: window.__world3d.textures().filter((t) => !t.loaded).length, quality: window.__world3d.stats.quality, frames: window.__world3d.stats.frames }));
    expect(state.missing).toBe(0);
    expect(state.quality).toBe("high");
    expect(state.frames).toBeGreaterThan(20); // the calibration frames were drawn before the reveal
    expect(await varied(page.locator("#wanderer canvas.world3d"))).toBe(true);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(page.locator(".topbar .sound-btn")).toHaveAttribute("aria-pressed", "false");
    expect(errors).toEqual([]);
  });

  test("the scarf's two tails move while the page is still; the neck, face and body do not", async ({ page }) => {
    await skipIntro(page);
    await page.goto("/");
    await page.waitForSelector(".wanderer-figure.is-live", { timeout: 30000 });
    await expect(page.locator("html")).not.toHaveClass(/intro-pending/, { timeout: 30000 });
    await page.waitForTimeout(1800); // (the figure's own reveal has finished)
    const change = await page.evaluate(async () => {
      const c = document.querySelector(".figure-canvas");
      const grab = () => new Promise((r) => requestAnimationFrame(() => { const t = document.createElement("canvas"); t.width = 360; t.height = 540; const x = t.getContext("2d"); x.drawImage(c, 0, 0, 360, 540); r(x.getImageData(0, 0, 360, 540).data); }));
      const frames = [];
      for (let i = 0; i < 5; i++) { frames.push(await grab()); await new Promise((r) => setTimeout(r, 240)); }
      const region = (x0, y0, x1, y1) => { let n = 0, d = 0; for (let f = 1; f < frames.length; f++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * 360 + x) * 4; d += Math.abs(frames[f][i] - frames[f - 1][i]) + Math.abs(frames[f][i + 3] - frames[f - 1][i + 3]); n++; } return d / n; };
      // regions of the 720 × 1080 drawing, at half size
      return { upper: region(280, 75, 345, 110), lower: region(260, 115, 315, 150), neck: region(105, 85, 180, 115), face: region(128, 30, 165, 75), body: region(70, 130, 185, 520) };
    });
    expect(change.upper).toBeGreaterThan(5);
    expect(change.lower).toBeGreaterThan(5);
    // (still: under a twentieth of one grey level on average, i.e. nothing but resampling noise)
    expect(change.neck).toBeLessThan(0.05);
    expect(change.face).toBeLessThan(0.05);
    expect(change.body).toBeLessThan(0.05);
  });
});

test.describe("graphics quality", () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  test("native 1080p (supersampled) at High; Low, Medium and High can be chosen and take effect at once", async ({ page }) => {
    await skipIntro(page);
    const errors = watchErrors(page);
    await page.goto("/");
    await page.waitForSelector("#origins");
    test.skip(!(await hardware(page)), "no graphics hardware in this browser");
    await page.waitForSelector("#wanderer .stage.has-world3d", { timeout: 30000 });
    await expect(page.locator("html")).not.toHaveClass(/intro-pending/, { timeout: 30000 }); // the loading screen has lifted
    const stats = () => page.evaluate(() => ({ quality: window.__world3d.stats.quality, pixels: window.__world3d.stats.pixels, scale: window.__world3d.stats.scale }));
    await page.waitForTimeout(1500);
    // auto starts at High on this machine: every device pixel of a 1080p stage and a quarter more
    // each way (High supersamples a 1× screen), with no resolution shed
    expect(await stats()).toEqual({ quality: "high", pixels: [2400, 1350], scale: 1 });
    await page.locator(".chapters-btn").click();
    const group = page.getByRole("group", { name: "Graphics quality" });
    await expect(group.getByRole("button", { name: /^Auto/ })).toHaveAttribute("aria-pressed", "true");
    for (const level of ["Low", "Medium", "High"]) {
      await group.getByRole("button", { name: level, exact: true }).click();
      await expect.poll(async () => (await stats()).quality).toBe(level.toLowerCase());
      await page.waitForTimeout(250);
      expect(await varied(page.locator("#wanderer canvas.world3d")), `${level} draws a picture`).toBe(true);
    }
    // the choice is remembered
    await page.reload();
    await page.waitForSelector("#wanderer .stage.has-world3d", { timeout: 30000 });
    await expect(page.locator("html")).not.toHaveClass(/intro-pending/, { timeout: 30000 }); // the loading screen has lifted
    expect((await stats()).quality).toBe("high");
    expect(await page.evaluate(() => localStorage.getItem("unfinished:v1:gfx"))).toBe("high");
    expect(errors).toEqual([]);
  });
  test("?quality=low starts there", async ({ page }) => {
    await skipIntro(page);
    await page.goto("/?quality=low");
    await page.waitForSelector("#origins");
    test.skip(!(await hardware(page)), "no graphics hardware in this browser");
    await page.waitForSelector("#wanderer .stage.has-world3d", { timeout: 30000 });
    await expect(page.locator("html")).not.toHaveClass(/intro-pending/, { timeout: 30000 }); // the loading screen has lifted
    expect(await page.evaluate(() => window.__world3d.stats.quality)).toBe("low");
  });
});

test("without WebGL the painted journey plays instead", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await skipIntro(page);
  const errors = watchErrors(page);
  await page.goto("/?gl=off");
  await page.waitForSelector("#origins");
  await toP(page, 0.7);
  await expect.poll(() => page.locator("#wanderer .gate-reel").evaluate((c) => getComputedStyle(c).visibility), { timeout: 15000 }).toBe("visible");
  await expect(page.locator("#wanderer .stage.has-world3d")).toHaveCount(0);
  expect(await page.evaluate(() => window.__world3d)).toBeUndefined();
  expect(errors).toEqual([]);
});

test.describe("the Pocket Cut, with the world", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  test("the same world in an upright frame, ending on the notebook, which still turns", async ({ page }) => {
    await skipIntro(page);
    const errors = watchErrors(page);
    await page.goto("/");
    await page.waitForSelector(".pocket-shot-origins");
    test.skip(!(await hardware(page)), "no graphics hardware in this browser");
    const travel = (q) =>
      page.evaluate((q) => {
        const el = document.querySelector(".pocket-shot-origins");
        const stage = el.querySelector(".pocket-shot-stage");
        const top = parseFloat(getComputedStyle(stage).top) || 0;
        scrollTo({ top: el.getBoundingClientRect().top + scrollY - top + q * (el.offsetHeight - stage.offsetHeight), behavior: "instant" });
      }, q);
    await travel(0.5);
    const canvas = page.locator("canvas.pm-world3d");
    await expect.poll(() => canvas.evaluate((c) => getComputedStyle(c).visibility), { timeout: 30000 }).toBe("visible");
    expect(await varied(canvas)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    // the end of the travel: the stage's own notebook, and its controls
    await travel(1);
    await expect.poll(() => canvas.evaluate((c) => getComputedStyle(c).visibility)).not.toBe("visible");
    const next = page.getByRole("button", { name: "Next page" });
    await expect(next).toBeVisible();
    const box = await next.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(40);
    await next.tap();
    await expect(page.locator(".pocket-book-count")).toHaveText("2 / 3");
    expect(errors).toEqual([]);
  });
});
