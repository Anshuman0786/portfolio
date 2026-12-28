// V3 geometry: live content belongs inside the painted object, in the painting's coordinates.
// CRT glass, cabinet glass, projection screen, and the notebook's curved pages and turning leaf.
import { test, expect } from "@playwright/test";
import { skipIntro, watchErrors, sceneAt, scrollCalm, openComputer, reel } from "./helpers.js";
import { journal, talk } from "../src/content.js";

for (const [width, height] of [
  [1366, 768],
  [1536, 864],
]) {
  test.describe(`${width}×${height}`, () => {
    test.use({ viewport: { width, height } });

    test("workshop CRT: every app and game stays inside the traced tube face", async ({ page }) => {
      test.setTimeout(150_000);
      const errors = watchErrors(page);
      await skipIntro(page);
      await openComputer(page);
      const screen = page.locator(".crt-screen");
      expect(await screen.evaluate((el) => el.style.clipPath)).toMatch(/^polygon\(/);
      // the surface is the painting's own glass box (542,125 576×427 of 1672×941), moved by the camera
      const geo = await page.evaluate(() => {
        const w = document.querySelector(".world-workshop").getBoundingClientRect();
        const g = document.querySelector(".crt-screen").getBoundingClientRect();
        const k = w.width / 1672;
        return { x: (g.left - w.left) / k, y: (g.top - w.top) / k, w: g.width / k, h: g.height / k, vw: innerWidth, vh: innerHeight, g: [g.left, g.top, g.right, g.bottom] };
      });
      expect(geo.x).toBeCloseTo(542, 0);
      expect(geo.y).toBeCloseTo(125, 0);
      expect(geo.w).toBeCloseTo(576, 0);
      expect(geo.h).toBeCloseTo(427, 0);
      // the camera leaves the bezel in frame: the glass does not touch the viewport edges
      expect(geo.g[0]).toBeGreaterThan(20);
      expect(geo.g[2]).toBeLessThan(geo.vw - 20);
      expect(geo.g[3]).toBeLessThan(geo.vh - 10);
      // the clip really cuts the box's corners: nothing of the OS can be hit there
      const cornerHit = () =>
        page.evaluate(() => {
          const g = document.querySelector(".crt-screen").getBoundingClientRect();
          return [
            [g.left + 3, g.top + 3],
            [g.right - 3, g.top + 3],
            [g.right - 3, g.bottom - 3],
            [g.left + 3, g.bottom - 3],
          ].map(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".os"));
        });
      // every piece of live content lies within the glass box, with a margin from its edge
      const inside = () =>
        page.evaluate(() => {
          const g = document.querySelector(".crt-screen").getBoundingClientRect();
          const out = [];
          for (const el of document.querySelectorAll(".crt-screen .os *")) {
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height || getComputedStyle(el).visibility === "hidden") continue;
            if (el.closest(".terminal-log, .os-readme-text, .os-dir, .os-preview") && el.closest(".terminal-log, .os-readme-text, .os-dir, .os-preview") !== el) continue; // inner scrollers clip their own content
            if (r.left < g.left + 4 || r.right > g.right - 4 || r.top < g.top + 4 || r.bottom > g.bottom - 4) out.push(`${el.className || el.tagName}`);
          }
          return [...new Set(out)];
        });
      const check = async (label) => {
        expect(await cornerHit(), `${label}: corners`).toEqual([false, false, false, false]);
        expect(await inside(), `${label}: overflow`).toEqual([]);
      };
      await check("desktop");
      for (const app of ["Terminal", "Case Files", "Read Me", "Arcade"]) {
        await page.locator(".os-icon", { hasText: app }).click();
        await check(app);
        if (app === "Arcade") {
          for (const id of ["snake", "twin-signal", "reel-breaker", "retro-grand-prix"]) {
            await page.locator(`.os .arcade-pick[data-game="${id}"]`).click();
            await check(`${id} ready`);
            await page.locator(".os").getByRole("button", { name: "Start", exact: true }).click();
            await check(`${id} playing`);
            const c = await page.locator(".os .arcade-canvas").evaluate((el) => {
              const r = el.getBoundingClientRect();
              return r.width / r.height;
            });
            expect(c).toBeCloseTo(4 / 3, 1);
            await page.locator(".os").getByRole("button", { name: "Back to arcade" }).click();
          }
        }
        await page.locator(".os-close").click();
      }
      // Escape goes one level back each time: window → desktop → room
      await page.locator(".os-icon", { hasText: "Read Me" }).click();
      await page.keyboard.press("Escape");
      await expect(page.locator(".os-icons")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect.poll(async () => (await reel(page)).focus).toBe("story");
      expect(errors).toEqual([]);
    });

    test("chapter 6: the cabinet's games run on the painted cabinet's own glass; the projection stays on the screen", async ({ page }) => {
      const errors = watchErrors(page);
      await skipIntro(page);
      await page.goto("/#cinema");
      await sceneAt(page, "cinema", 0.62);
      // projection: inside its own box, on the measured screen, no page overflow
      const proj = await page.locator(".cinema-screen").evaluate((s) => ({ sw: s.scrollWidth - s.clientWidth, sh: s.scrollHeight - s.clientHeight, t: getComputedStyle(s).transform.startsWith("matrix3d") }));
      expect(proj).toEqual({ sw: 0, sh: 0, t: true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      for (const tag of await page.locator(".reel-tag").all()) {
        await tag.click();
        const o = await page.locator(".cinema-screen").evaluate((s) => [s.scrollWidth - s.clientWidth, s.scrollHeight - s.clientHeight]);
        expect(o).toEqual([0, 0]);
      }
      // cabinet
      await page.locator(".cabinet-hit").click();
      const cab = page.locator(".cab-screen");
      await expect(cab.locator(".arcade-pick")).toHaveCount(4);
      await expect(page.locator(".cabinet-close")).toHaveCount(0); // no built bezel floating over the painting
      expect(await cab.evaluate((el) => el.closest(".world") !== null && getComputedStyle(el).transform.startsWith("matrix3d"))).toBe(true);
      // the glass quad sits where the cabinet's tube face is painted (≈1455–1550, 477–556)
      const quad = await page.evaluate(() => {
        const w = document.querySelector(".world-cinema").getBoundingClientRect();
        const g = document.querySelector(".cab-screen").getBoundingClientRect();
        const k = w.width / 1672;
        return [(g.left - w.left) / k, (g.top - w.top) / k, (g.right - w.left) / k, (g.bottom - w.top) / k];
      });
      expect(quad[0]).toBeGreaterThan(1450);
      expect(quad[2]).toBeLessThan(1555);
      expect(quad[1]).toBeGreaterThan(472);
      expect(quad[3]).toBeLessThan(560);
      await cab.locator('.arcade-pick[data-game="twin-signal"]').click();
      await cab.getByRole("button", { name: "Start", exact: true }).click();
      await expect(cab.getByRole("status")).toContainText("Playing");
      const fit = await page.evaluate(() => {
        const g = document.querySelector(".cab-screen").getBoundingClientRect();
        const c = document.querySelector(".cab-screen canvas").getBoundingClientRect();
        return { inside: c.left >= g.left && c.right <= g.right && c.top >= g.top && c.bottom <= g.bottom, readable: c.width, onScreen: g.top > 40 && g.bottom < innerHeight && g.left > 0 && g.right < innerWidth };
      });
      expect(fit.inside).toBe(true);
      expect(fit.onScreen).toBe(true);
      expect(fit.readable).toBeGreaterThan(300); // the camera comes close enough to play
      await page.keyboard.press("Escape"); // game → cabinet menu
      await expect(cab.locator(".arcade-pick").first()).toBeVisible();
      await page.keyboard.press("Escape"); // cabinet → room
      await expect.poll(async () => (await reel(page)).focus).toBe("story");
      await expect(cab).toBeHidden();
      expect(errors).toEqual([]);
    });

    test("notebook: ink lies on the curved pages; tabs, Talk and the page turn all work", async ({ page }) => {
      const errors = watchErrors(page);
      await skipIntro(page);
      await page.goto("/#origins");
      await sceneAt(page, "origins", 0.5);
      await expect(page.locator(".journal.is-laid")).toHaveCount(1);
      // every word of the open entry is its own piece of ink with the paper's local frame
      const words = await page.locator(".journal-entry.is-current .ink").evaluateAll((els) =>
        els.map((e) => {
          const m = new DOMMatrix(getComputedStyle(e).transform);
          const r = e.getBoundingClientRect();
          return { t: e.textContent, slope: m.b / m.a, x: r.left, y: r.top, r: r.right, b: r.bottom, size: parseFloat(getComputedStyle(e).fontSize) };
        }),
      );
      expect(words.map((w) => w.t).join(" ")).toBe([journal[0].title, ...journal[0].lines].join(" "));
      const slopes = words.map((w) => w.slope);
      expect(Math.max(...slopes) - Math.min(...slopes)).toBeGreaterThan(0.01); // not one flat plane: the frame changes across the page
      // all of it on the left page of the painted book (art x 378–846, y 505–800)
      const page0 = await page.evaluate(() => {
        const w = document.querySelector(".world-journal").getBoundingClientRect();
        const k = w.width / 1672;
        return { l: w.left + 378 * k, r: w.left + 846 * k, t: w.top + 505 * k, b: w.top + 800 * k, k };
      });
      for (const w of words) {
        expect(w.x, w.t).toBeGreaterThan(page0.l);
        expect(w.r, w.t).toBeLessThan(page0.r);
        expect(w.y, w.t).toBeGreaterThan(page0.t);
        expect(w.b, w.t).toBeLessThan(page0.b);
      }
      // readable ink: deep brown, body at least ~14 px on screen at this size
      const body = words.find((w) => w.size < 20);
      expect(body.size * page0.k).toBeGreaterThanOrEqual(13.5);
      expect(await page.locator(".journal-entry.is-current .ink").first().evaluate((e) => getComputedStyle(e).color)).toBe("rgb(48, 39, 30)");
      // Talk: all six questions and the field are on the right-hand page, clear of the spine
      const chips = await page.locator(".talk-chip").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.right, r.top, r.bottom]));
      expect(chips).toHaveLength(talk.topics.length);
      const spine = page0.l + (847 - 378) * page0.k;
      for (const [l, r, t, b] of chips) {
        expect(l).toBeGreaterThan(spine + 10);
        expect(r).toBeLessThan(page0.l + (1312 - 378) * page0.k);
        expect(t).toBeGreaterThan(page0.t);
        expect(b).toBeLessThan(page0.b);
      }
      await expect(page.locator(".talk-note")).toHaveText("Written answers, not a live chat.");

      // the page turn, held at exact points
      const leaf = page.locator(".journal-leaf");
      await expect(leaf).toBeHidden();
      const tab = (name) => page.locator(".jtab", { hasText: name });
      const hold = (v) => page.evaluate((v) => (window.__journalHold = v), v);
      // how much of the canvas is painted, and whether any of it is over the right-hand page
      const paint = () =>
        leaf.evaluate((c) => {
          const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
          const spineX = Math.round(((852 - 330) / 540) * c.width);
          let n = 0;
          let right = 0;
          for (let y = 0; y < c.height; y += 3)
            for (let x = 0; x < c.width; x += 3)
              if (d[(y * c.width + x) * 4 + 3] > 40) {
                n++;
                if (x > spineX) right++;
              }
          return { n, right };
        });
      await hold(0);
      await tab(journal[1].title).click();
      await expect(leaf).toBeVisible();
      await expect(page.locator(".journal")).toHaveClass(/is-turning/);
      // forward: the next entry is already written on the page beneath the lifting leaf
      await expect(page.locator(".journal-entry.is-current h3")).toHaveText(journal[1].title);
      const samples = [];
      for (const p of [0, 0.25, 0.5, 0.75]) {
        await hold(p);
        await page.waitForTimeout(80);
        samples.push(await paint());
      }
      for (const s of samples) expect(s.right).toBe(0); // it never crosses onto the Talk page
      expect(samples[0].n).toBeGreaterThan(samples[3].n * 3); // lying flat it covers the page; near the end it is edge-on
      expect(samples[1].n).toBeGreaterThan(500); // mid-air it is a real sheet, not a hairline
      await expect(page.locator(".talk-chip").first()).toBeVisible(); // the right-hand page stays as it is
      await hold(null);
      await expect(leaf).toBeHidden();
      await expect(page.locator(".journal")).not.toHaveClass(/is-turning/);
      await expect(tab(journal[1].title)).toHaveAttribute("aria-current", "page");
      // backward: the earlier entry comes back as the leaf and is the page at the end
      await tab(journal[0].title).click();
      await expect(leaf).toBeHidden();
      await expect(page.locator(".journal-entry.is-current h3")).toHaveText(journal[0].title);
      // rapid clicks never overlap two leaves and end on the last page asked for
      await tab(journal[2].title).click();
      await tab(journal[1].title).click();
      await tab(journal[2].title).click();
      await expect(leaf).toBeHidden();
      await expect(page.locator(".journal-entry.is-current h3")).toHaveText(journal[2].title);
      await expect(tab(journal[2].title)).toHaveAttribute("aria-current", "page");
      // a turn interrupted by a hidden tab ends cleanly on its page
      await hold(0.4);
      await tab(journal[0].title).click();
      await expect(leaf).toBeVisible();
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await expect(leaf).toBeHidden();
      await expect(page.locator(".journal-entry.is-current h3")).toHaveText(journal[0].title);
      await hold(null);
      expect(errors).toEqual([]);
    });
  });
}

test("reduced motion and the reading layout: the notebook is plain readable blocks, pages switch at once", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await skipIntro(page);
  await page.goto("/#origins");
  await expect(page.locator(".journal.is-laid")).toHaveCount(0);
  expect(await page.locator(".journal-entry.is-current .ink").first().evaluate((e) => getComputedStyle(e).transform)).toBe("none");
  await page.locator(".jtab", { hasText: journal[2].title }).click();
  await expect(page.locator(".journal-entry.is-current")).toContainText(journal[2].lines[0]);
  await expect(page.locator(".journal-leaf")).toBeHidden();
  await ctx.close();
});
