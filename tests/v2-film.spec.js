// V2 Director's Cut: the continuous film. Physical transitions at every seam (both directions),
// camera focus on objects, reachable hit targets, deep links, and no flash frames.
import { test, expect } from "@playwright/test";
import { skipIntro, watchErrors, sceneAt, scrollCalm } from "./helpers.js";

const SEAMS = [
  ["wanderer", "origins"],
  ["origins", "workshop"],
  ["workshop", "archives"],
  ["archives", "evolution"],
  ["evolution", "cinema"],
  ["cinema", "epilogue"],
];

/** Scroll so the incoming scene `b` is at transition progress q (0 = not begun, 1 = arrived). */
async function seamAt(page, b, q) {
  await page.evaluate(
    ([b, q]) => {
      const el = document.getElementById(b);
      const xin = Math.max(0, (-parseFloat(getComputedStyle(el).marginTop) || 0) - innerHeight);
      const top = el.getBoundingClientRect().top + scrollY;
      scrollTo({ top: top + q * xin, behavior: "instant" });
    },
    [b, q],
  );
  await scrollCalm(page);
}

const vis = (page, id) => page.locator(`#${id} > .stage`).getAttribute("data-vis");
const opacity = (page, id) => page.locator(`#${id} > .stage`).evaluate((s) => Number(getComputedStyle(s).opacity));

/** Luminance spread of the current frame: a full-screen flash (white/amber/flat) has almost none. */
async function frameStats(page) {
  const png = (await page.screenshot({ type: "png" })).toString("base64");
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 160;
    c.height = 100;
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0, 160, 100);
    const d = x.getImageData(0, 0, 160, 100).data;
    let sum = 0;
    let sq = 0;
    let bright = 0;
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      sum += l;
      sq += l * l;
      if (l > 225) bright++;
    }
    const mean = sum / n;
    return { mean, sd: Math.sqrt(sq / n - mean * mean), bright: bright / n };
  }, png);
}

test.beforeEach(async ({ page }) => skipIntro(page));

test.describe("seams: physical transitions, both directions", () => {
  test.describe.configure({ timeout: 90_000 });
  for (const [a, b] of SEAMS) {
    test(`${a} → ${b}`, async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto("/");
      const states = [];
      for (const q of [0, 0.25, 0.5, 0.75, 1, 0.75, 0.5, 0.25, 0]) {
        await seamAt(page, b, q);
        const [va, vb, oa, ob] = [await vis(page, a), await vis(page, b), await opacity(page, a), await opacity(page, b)];
        states.push(`${q}:${va}/${vb}`);
        // at rest a stage is never translucent, clipped or masked: seams leave nothing behind
        if (q === 0 || q === 1) {
          expect(oa, `${a} opacity at q=${q}`).toBe(1);
          expect(ob, `${b} opacity at q=${q}`).toBe(1);
          const left = await page.locator(`#${b} > .stage`).evaluate((s) => s.style.clipPath + s.style.maskImage + s.style.opacity);
          expect(left, `${b} portal styles at q=${q}`).toBe("");
        }
        // the outgoing shot is never faded: only the incoming one is opened (portal, iris or matched dissolve)
        expect(oa, `${a} opacity at q=${q}`).toBe(1);
        if (q === 0) {
          expect(va).toBe("full");
          expect(vb).toBe("hidden");
        } else if (q === 1) {
          expect(vb).toBe("full");
        } else {
          // mid-seam: the outgoing world is still drawn under the incoming one
          expect(va).not.toBe("hidden");
          expect(["portal", "full", "hidden"]).toContain(vb);
        }
        // nothing invented is laid over the paintings any more
        await expect(page.locator(".occ, [data-occ]:not(.projection)")).toHaveCount(0);
        // no full-screen flash (white, amber or flat paper) at any sampled point
        const f = await frameStats(page);
        expect(f.sd, `frame detail at ${a}→${b} q=${q} (mean ${f.mean.toFixed(0)})`).toBeGreaterThan(14);
        expect(f.bright, `blown-out pixels at ${a}→${b} q=${q}`).toBeLessThan(0.5);
      }
      expect(states.join(" ")).toBeTruthy();
      expect(errors).toEqual([]);
    });
  }
});

test.describe("camera focus and reachable objects", () => {
  test("CRT: the camera fits the monitor bezel below the header, then returns to the exact story shot", async ({ page }) => {
    await page.setViewportSize({ width: 1348, height: 926 });
    await page.goto("/#workshop");
    await sceneAt(page, "workshop", 0.3);
    const world = page.locator("#workshop .world");
    const mat = () => world.evaluate((el) => { const m = new DOMMatrix(getComputedStyle(el).transform); return { a: m.a, e: m.e, f: m.f }; });
    const before = await world.evaluate((el) => getComputedStyle(el).transform);
    const k0 = (await mat()).a;
    const y0 = await page.evaluate(() => scrollY);
    await page.getByRole("button", { name: "Use the computer" }).click();
    await page.locator(".os-icons").waitFor();
    const m = await mat();
    expect(m.a).toBeGreaterThan(k0 * 1.15); // a real push-in
    // the bezel (art 480,75 → 1180,630) lands inside the viewport, under the header
    const nav = await page.locator(".topbar").evaluate((t) => t.getBoundingClientRect().bottom);
    const bez = { l: m.e + 480 * m.a, t: m.f + 75 * m.a, r: m.e + 1180 * m.a, b: m.f + 630 * m.a };
    expect(bez.l).toBeGreaterThanOrEqual(-2);
    expect(bez.r).toBeLessThanOrEqual(1348 + 2);
    expect(bez.t).toBeGreaterThanOrEqual(nav - 2);
    expect(bez.b).toBeLessThanOrEqual(926 + 2);
    expect(await page.evaluate(() => scrollY)).toBe(y0); // focus never scrolls the page
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect.poll(() => world.evaluate((el) => getComputedStyle(el).transform)).toBe(before);
  });

  test("cinema cabinet is fully in frame and clickable at 1348×926", async ({ page }) => {
    await page.setViewportSize({ width: 1348, height: 926 });
    await page.goto("/#cinema");
    await sceneAt(page, "cinema", 0.6);
    const box = await page.locator(".cabinet-hit").boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(1348);
    expect(box.y + box.height).toBeLessThanOrEqual(926);
    await page.locator(".cabinet-hit").click();
    await expect(page.getByRole("region", { name: "Arcade cabinet" })).toBeVisible();
  });

  test("every painted canister projects its note onto the screen", async ({ page }) => {
    await page.goto("/#cinema");
    await sceneAt(page, "cinema", 0.2);
    const cans = page.locator(".canister");
    const n = await cans.count();
    expect(n).toBe(4);
    const seen = new Set();
    for (let i = 0; i < n; i++) {
      await cans.nth(i).click();
      await expect(cans.nth(i)).toHaveAttribute("aria-pressed", "true");
      seen.add(await page.locator(".cinema-screen .screen-label").textContent());
    }
    expect(seen.size).toBe(4);
  });

  test("archive drawers open their case file in place (no dimmed modal backdrop)", async ({ page }) => {
    await page.goto("/#archives");
    await sceneAt(page, "archives", 0.05);
    await page.locator(".wall-drawer").first().click();
    const dialog = page.getByRole("dialog", { name: /Preza/ });
    await expect(dialog).toBeVisible();
    const backdrop = await dialog.evaluate((d) => getComputedStyle(d, "::backdrop").backgroundImage + getComputedStyle(d, "::backdrop").backgroundColor);
    expect(backdrop).not.toMatch(/rgba\(10, 9, 7, 0\.78\)/);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
});

test.describe("deep links and chrome", () => {
  test("#file-<slug> deep links reveal that file in the drawer", async ({ page }) => {
    await page.goto("/#file-snake-game");
    await expect(page.locator(".track-status")).toContainText("File 5 of 7");
    await expect(page.locator("#card-snake-game")).toBeInViewport();
    await expect(page).toHaveURL(/#file-snake-game$/);
  });

  test("the development debug overlay is not in the production build", async ({ page }) => {
    await page.goto("/?debug");
    await page.waitForTimeout(400);
    await expect(page.locator(".debug-hud")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.classList.contains("debug"))).toBe(false);
  });

  test("no amber/gold field washes remain in the stylesheet output", async ({ page }) => {
    await page.goto("/");
    const fields = await page.locator(".field, .field-amber, .field-gold, .field-paper, .scrim").count();
    expect(fields).toBe(0);
  });
});

test.describe("reading layout (reduced motion) keeps every feature", () => {
  test("the computer and the cabinet both play; the box has a reading-view control", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await skipIntro(page);
    const errors = watchErrors(page);
    await page.goto("/#workshop");
    await expect(page.locator("html")).not.toHaveClass(/cine/);
    await page.locator(".crt-power").click();
    await page.locator(".os-icons").waitFor();
    await page.locator(".os-icon", { hasText: "Arcade" }).click();
    await page.locator(".os .arcade-pick", { hasText: "Retro Grand Prix" }).click();
    await page.locator(".os").getByRole("button", { name: "Start" }).click();
    await expect(page.locator(".os .arcade-status")).toContainText("Playing");
    await page.getByRole("button", { name: "Power off", exact: true }).first().click();
    await expect(page.locator(".os")).toHaveCount(0);

    await page.goto("/#cinema");
    await page.locator(".cinema-copy").getByRole("button", { name: "Play the arcade cabinet" }).click();
    const cab = page.getByRole("region", { name: "Arcade cabinet" });
    await cab.locator(".arcade-pick", { hasText: "Twin Signal" }).click();
    await cab.getByRole("button", { name: "Start" }).click();
    await expect(cab.getByRole("status")).toContainText("Playing");
    await cab.getByRole("button", { name: "Back to arcade" }).click();
    await cab.getByRole("button", { name: "Back to room" }).click();
    await expect(cab).toHaveCount(0);

    await page.goto("/#archives");
    await page.getByRole("button", { name: "Inspect the unlabelled box in the aisle" }).click();
    await expect(page.locator("#box-card-alt")).toContainText("The next one is still in the works.");
    expect(errors).toEqual([]);
    await ctx.close();
  });
});
