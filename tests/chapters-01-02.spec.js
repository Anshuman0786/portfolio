// Chapters 01 and 02: the opening that does not move, the one camera journey from the desert to
// the notebook (motion/gate.js), and the notebook itself (six pages, three spreads, a leaf that
// turns over the spine), on the wide film and on the Pocket Cut.
import { test, expect } from "@playwright/test";
import { EMAIL, skipIntro, watchErrors, sceneAt, seamAt, scrollCalm, phone, stageAt, pmVars } from "./helpers.js";
import { notebook, socials } from "../src/content.js";

const LINKS = [`mailto:${EMAIL}`, ...socials.map((s) => s.href)];
const hold = (page, v) => page.evaluate((v) => (window.__bookHold = v), v);
// the pages lying open: [left title, right title]
const open = (page) => page.locator(".nb-page:not([hidden]) h3").evaluateAll((els) => els.map((e) => e.textContent.replace(/\s+/g, " ").trim()));
const spreadOf = (i) => [notebook[2 * i].title, notebook[2 * i + 1].title];
// what a canvas shows: how much of it is painted, how much of that is left of `split` (0…1 across)
const painted = (locator, split = 0.5) =>
  locator.evaluate((c, split) => {
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    let left = 0;
    for (let y = 0; y < c.height; y += 3)
      for (let x = 0; x < c.width; x += 3)
        if (d[(y * c.width + x) * 4 + 3] > 40) {
          n++;
          if (x < c.width * split) left++;
        }
    return { n, left, right: n - left };
  }, split);
// a canvas that is the whole picture: opaque at its corners and its middle, and not one flat colour
const solid = (locator) =>
  locator.evaluate((c) => {
    const ctx = c.getContext("2d");
    const at = (x, y) => [...ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data];
    const pts = [at(2, 2), at(c.width - 3, 2), at(2, c.height - 3), at(c.width - 3, c.height - 3), at(c.width / 2, c.height / 2), at(c.width / 3, c.height / 4)];
    return { opaque: pts.every((p) => p[3] === 255), varied: new Set(pts.map((p) => p.slice(0, 3).join())).size > 2 };
  });
const fingerprint = (locator) =>
  locator.evaluate((c) => {
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let h = 0;
    for (let i = 0; i < d.length; i += 997) h = (h * 31 + d[i]) >>> 0;
    return h;
  });

for (const [width, height] of [[1366, 768], [1920, 1080]]) {
  test.describe(`the wide film at ${width}×${height}`, () => {
    test.use({ viewport: { width, height } });
    test.beforeEach(async ({ page }) => skipIntro(page));

    test("01: the opening's words never move, and nothing replaces the figure", async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto("/");
      await sceneAt(page, "wanderer", 0);
      const boxes = () =>
        page.evaluate(() =>
          [".film-title", ".hero-name", ".hero-role", ".hero-sub", ".hero-intro", ".hero-actions"].map((s) => {
            const r = document.querySelector(s).getBoundingClientRect();
            return [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 10) / 10);
          }),
        );
      const first = await boxes();
      // through the whole of the chapter's own time, and into the start of the way out
      for (const t of [0.1, 0.2, 0.3, 0.45, 0.7, 1]) {
        await sceneAt(page, "wanderer", t);
        expect(await boxes(), `t=${t}`).toEqual(first);
      }
      await seamAt(page, "origins", 0.05);
      expect(await boxes(), "as the camera sets off").toEqual(first);
      // they thin out over the first tenth of the journey and are then out of the way
      const fade = () => page.locator(".hero-copy").evaluate((e) => [Number(getComputedStyle(e).opacity), getComputedStyle(e).visibility]);
      const [o1] = await fade();
      expect(o1).toBeGreaterThan(0.2);
      expect(o1).toBeLessThan(0.8);
      await seamAt(page, "origins", 0.12);
      expect(await fade()).toEqual([0, "hidden"]);
      await seamAt(page, "origins", 0);
      expect(await fade()).toEqual([1, "visible"]);
      // the standing figure is the only figure: no portrait card, no dusk, no swelling sun
      await expect(page.locator(".portrait-insert, .dusk, .bridge-observatory")).toHaveCount(0);
      await expect(page.locator(".wanderer-figure img")).toHaveCount(1);
      expect(errors).toEqual([]);
    });

    test("01 → 02: one journey over five paintings, cut to cut; the same frame at the same q, both ways", async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto("/");
      const reelCanvas = page.locator("#wanderer .gate-reel");
      const state = () =>
        page.evaluate(() => {
          const c = document.querySelector("#wanderer .gate-reel");
          const b = document.querySelector("#origins > .stage");
          const f = document.querySelector(".wanderer-figure").getBoundingClientRect();
          return {
            canvas: getComputedStyle(c).visibility === "visible",
            desk: b.dataset.vis !== "hidden" && b.style.clipPath === "",
            deskStyle: b.style.clipPath + b.style.maskImage + b.style.opacity,
            figureOn: f.left < innerWidth && f.top < innerHeight,
            heroZoom: new DOMMatrix(getComputedStyle(document.querySelector("#wanderer .world")).transform).a,
          };
        });
      // wait for the three paintings (they are fetched while the visitor is on the opening shot)
      await seamAt(page, "origins", 0.5);
      await expect.poll(async () => (await state()).canvas, { timeout: 15000 }).toBe(true);

      // 0 – 0.25: the desert's own painting, pushing in; the figure leaves the frame as the camera passes him
      await seamAt(page, "origins", 0);
      const rest = await state();
      expect(rest).toMatchObject({ canvas: false, figureOn: true });
      await seamAt(page, "origins", 0.1);
      const pushing = await state();
      expect(pushing.canvas).toBe(false);
      expect(pushing.heroZoom).toBeGreaterThan(rest.heroZoom * 1.1);
      await seamAt(page, "origins", 0.24);
      const close = await state();
      expect(close).toMatchObject({ canvas: false, desk: false, figureOn: false });
      expect(close.heroZoom).toBeGreaterThan(rest.heroZoom * 2.5);

      // 0.25 – 0.92: the approach, the door and the room, on the canvas: the whole frame, never a panel
      const prints = {};
      for (const q of [0.25, 0.3, 0.43, 0.5, 0.65, 0.76, 0.9]) {
        await seamAt(page, "origins", q);
        const s = await state();
        expect(s, `q=${q}`).toMatchObject({ canvas: true, desk: false });
        expect(await solid(reelCanvas), `q=${q}`).toEqual({ opaque: true, varied: true });
        expect(await reelCanvas.evaluate((c) => [c.clientWidth, c.clientHeight]), `q=${q}`).toEqual([width, height]);
        prints[q] = await fingerprint(reelCanvas);
      }
      expect(new Set(Object.values(prints)).size).toBe(7); // each is a different frame

      // 0.92 – 1: the desk's own painting, live; nothing left over it
      await seamAt(page, "origins", 0.93);
      expect(await state()).toMatchObject({ canvas: false, desk: true, deskStyle: "" });
      await expect(page.locator(".nb.is-laid .nb-page:not([hidden]) .ink").first()).toBeVisible(); // the pages are written as the camera arrives
      await seamAt(page, "origins", 1);
      expect(await state()).toMatchObject({ canvas: false, desk: true, deskStyle: "" });

      // backwards, and after a pause in another tab, each q is exactly the frame it was
      for (const q of [0.76, 0.5, 0.3]) {
        await seamAt(page, "origins", q);
        expect(await fingerprint(reelCanvas), `back to q=${q}`).toBe(prints[q]);
      }
      await seamAt(page, "origins", 0.5);
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await page.waitForTimeout(2200);
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await scrollCalm(page);
      expect(await state()).toMatchObject({ canvas: true, desk: false });
      expect(await fingerprint(reelCanvas)).toBe(prints[0.5]);
      await seamAt(page, "origins", 0);
      expect(await state()).toMatchObject({ canvas: false, figureOn: true });
      expect((await state()).heroZoom).toBeCloseTo(rest.heroZoom, 4);
      expect(errors).toEqual([]);
    });

    test("02: six handwritten pages on the painted paper; the right-hand page turns over the spine", async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto("/#origins");
      await sceneAt(page, "origins", 0.5);
      await expect(page.locator(".nb.is-laid")).toHaveCount(1);
      await expect(page.locator(".nb-page")).toHaveCount(6);
      expect(await open(page)).toEqual(spreadOf(0));
      // the old journal is gone: no tabs, no questions, no input, no conversation
      await expect(page.locator(".jtab, .journal-tabs, .talk, .talk-chip, .talk-form, #talk-input")).toHaveCount(0);

      // every word is its own piece of ink in the handwriting face, lying on its own page
      expect(await page.evaluate(() => document.fonts.check("700 34px Caveat") && document.fonts.check("400 24px Caveat"))).toBe(true);
      const geo = await page.evaluate(() => {
        const w = document.querySelector(".world-origins").getBoundingClientRect();
        const k = w.width / 1672;
        const X = (x) => w.left + x * k;
        const Y = (y) => w.top + y * k;
        return { k, spine: X(843), left: X(372), right: X(1316), top: Y(500), bottom: Y(802) };
      });
      const ink = await page.locator(".nb-page:not([hidden])").evaluateAll((pages) =>
        pages.map((pg) =>
          [...pg.querySelectorAll(".ink:not(.nb-number)")].map((e) => {
            const m = new DOMMatrix(getComputedStyle(e).transform);
            const r = e.getBoundingClientRect();
            const cs = getComputedStyle(e);
            return { t: e.textContent, slope: m.b / m.a, l: r.left, r: r.right, top: r.top, b: r.bottom, size: parseFloat(cs.fontSize), family: cs.fontFamily, color: cs.color, bg: cs.backgroundColor };
          }),
        ),
      );
      expect(ink[0].map((w) => w.t).join(" ")).toBe([notebook[0].title, ...notebook[0].lines].join(" "));
      expect(ink[1].map((w) => w.t).join(" ")).toBe([notebook[1].title, ...notebook[1].lines].join(" "));
      for (const [i, words] of ink.entries())
        for (const w of words) {
          expect(w.family).toMatch(/^Caveat/);
          expect(w.color).toBe("rgb(56, 41, 29)");
          expect(w.bg).toBe("rgba(0, 0, 0, 0)"); // ink on the painted paper: no panel behind it
          expect(w.top, w.t).toBeGreaterThan(geo.top);
          expect(w.b, w.t).toBeLessThan(geo.bottom);
          if (i === 0) {
            expect(w.l, w.t).toBeGreaterThan(geo.left);
            expect(w.r, w.t).toBeLessThan(geo.spine + 2);
          } else {
            expect(w.l, w.t).toBeGreaterThan(geo.spine - 2);
            expect(w.r, w.t).toBeLessThan(geo.right);
          }
        }
      // the writing follows the page: the frame changes across it, and the title is larger than the body
      const slopes = ink[0].map((w) => w.slope);
      expect(Math.max(...slopes) - Math.min(...slopes)).toBeGreaterThan(0.01);
      expect(ink[0][0].size).toBeGreaterThan(ink[0].at(-1).size * 1.3);
      expect(ink[0].at(-1).size * geo.k).toBeGreaterThanOrEqual(18);

      // the controls are written on the pages: no Previous on the first spread
      const next = page.locator(".nb-next");
      const prev = page.locator(".nb-prev");
      await expect(prev).toBeHidden();
      await expect(next).toHaveText("Next page");
      const leaf = page.locator(".nb-leaf");
      await expect(leaf).toBeHidden();

      // forward, held at exact points. The canvas spans both pages; the spine is at this share of it
      const spine = (843 - 340) / 1000;
      await hold(page, 0);
      await next.click();
      await expect(leaf).toBeVisible();
      // beneath the leaf: the left page that stays, and the NEXT right-hand page
      expect(await open(page)).toEqual([notebook[0].title, notebook[3].title]);
      const at = {};
      for (const p of [0, 0.25, 0.5, 0.75, 1]) {
        await hold(page, p);
        await page.waitForTimeout(90);
        at[p] = await painted(leaf, spine);
        if (p < 1) await expect(leaf).toBeVisible();
      }
      expect(at[0].left).toBeLessThan(at[0].n * 0.02); // it starts as the whole right-hand page
      expect(at[0].n).toBeGreaterThan(3000);
      expect(at[0.25].right).toBeGreaterThan(at[0.25].left * 3);
      expect(at[0.5].n).toBeGreaterThan(400); // edge-on over the binding, still a sheet
      expect(at[0.5].n).toBeLessThan(at[0].n * 0.6);
      expect(at[0.75].left).toBeGreaterThan(at[0.75].right * 3); // it has crossed the spine
      await hold(page, undefined);
      await expect(leaf).toBeHidden();
      expect(await open(page)).toEqual(spreadOf(1)); // both pages committed together
      await expect(prev).toBeVisible();

      // backward: the same leaf, the other way
      await hold(page, 0.25);
      await prev.click();
      await expect(leaf).toBeVisible();
      await page.waitForTimeout(90);
      const back = await painted(leaf, spine);
      expect(back.left).toBeGreaterThan(back.right * 3); // p runs 1 → 0: early in the turn it is still over the left
      expect(await open(page)).toEqual([notebook[0].title, notebook[3].title]);
      await hold(page, undefined);
      await expect(leaf).toBeHidden();
      expect(await open(page)).toEqual(spreadOf(0));
      await expect(prev).toBeHidden();
      await expect(next).toBeFocused(); // the control that went away handed the focus on

      // rapid presses: one leaf at a time, never two in the air, and the book lands on a real spread
      await next.click();
      await next.click({ force: true });
      await next.click({ force: true });
      await expect(leaf).toBeHidden();
      expect(await open(page)).toEqual(spreadOf(1));
      await page.keyboard.press("Enter"); // the keyboard turns it too
      await expect(leaf).toBeHidden();
      expect(await open(page)).toEqual(spreadOf(2));

      // the last spread: no Next; the real links, on the page, and nowhere to another chapter
      await expect(next).toHaveText("Go to Beginning");
      await expect(page.getByRole("button", { name: "Next page" })).toHaveCount(0);
      const links = page.locator(".nb-page:not([hidden]) a");
      expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute("href")))).toEqual(LINKS);
      for (const a of await links.all()) {
        const href = await a.getAttribute("href");
        if (href.startsWith("mailto:")) await expect(a).not.toHaveAttribute("target", /./);
        else {
          await expect(a).toHaveAttribute("target", "_blank");
          await expect(a).toHaveAttribute("rel", "noopener noreferrer");
        }
        const box = await a.boundingBox();
        expect(box.x).toBeGreaterThan(geo.spine - 2);
        expect(await a.evaluate((el) => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el; })).toBe(true);
      }
      await links.first().focus();
      await expect(links.first()).toBeFocused();

      // back to the beginning: two leaves, one after the other; a hidden tab lands it at once
      await hold(page, 0.5);
      await next.click();
      await expect(leaf).toBeVisible();
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await expect(leaf).toBeHidden();
      expect(await open(page)).toEqual(spreadOf(0));
      await page.evaluate(() => Object.defineProperty(document, "hidden", { configurable: true, get: () => false }));
      await hold(page, undefined);
      await next.click();
      await expect(leaf).toBeHidden();
      await next.click();
      await expect(leaf).toBeHidden();
      await next.click(); // "Go to Beginning", run in full
      await expect(leaf).toBeHidden();
      expect(await open(page)).toEqual(spreadOf(0));
      // turning pages never moved the page or the chapter
      expect(await page.evaluate(() => location.hash)).toBe("#origins");
      expect(errors).toEqual([]);
    });
  });
}

test("reduced motion on the wide film: the six pages are plain readable blocks with their links", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await skipIntro(page);
  await page.goto("/#origins");
  await expect(page.locator(".nb.is-laid")).toHaveCount(0);
  await expect(page.locator(".nb-page")).toHaveCount(6);
  for (const p of await page.locator(".nb-page").all()) await expect(p).toBeVisible();
  expect(await page.locator(".nb-page .ink").first().evaluate((e) => getComputedStyle(e).transform)).toBe("none");
  expect(await page.locator(".nb-page a").evaluateAll((as) => as.map((a) => a.getAttribute("href")))).toEqual(LINKS);
  await expect(page.locator(".nb-turn:visible, .gate-reel:visible")).toHaveCount(0);
  await ctx.close();
});

for (const [width, height] of [[360, 800], [390, 844], [430, 932]]) {
  test.describe(`the Pocket Cut at ${width}×${height}`, () => {
    test.use(phone(width, height));
    const SHOT = ".pocket-shot-origins";

    test("01 → 02 plays on the Origins stage and comes to rest on the whole open notebook", async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto("/");
      await expect(page.locator(".pocket-origins.has-book")).toHaveCount(1);
      const reelCanvas = page.locator(`${SHOT} .pm-reel`);
      const state = () =>
        page.evaluate((sel) => {
          const shot = document.querySelector(sel);
          const c = shot.querySelector(".pm-reel");
          const title = shot.querySelector(".pocket-shot-title");
          return {
            canvas: getComputedStyle(c).visibility === "visible",
            portal: shot.querySelector(".pm-portal").style.transform,
            passed: shot.classList.contains("pm-passed"),
            title: Number(getComputedStyle(title).opacity),
            bar: getComputedStyle(shot.querySelector(".pocket-book-bar")).visibility,
          };
        }, SHOT);
      // the hold is local and sticky; it is longer than the other ways in, and it is never a lock
      const stage = await page.evaluate((sel) => {
        const shot = document.querySelector(sel);
        const st = shot.querySelector(".pocket-shot-stage");
        return { sticky: getComputedStyle(st).position, travel: (shot.offsetHeight - st.offsetHeight) / innerHeight, stage: st.offsetHeight / innerHeight, body: getComputedStyle(document.body).overflowY };
      }, SHOT);
      expect(stage.sticky).toBe("sticky");
      expect(stage.stage).toBeLessThanOrEqual(1);
      expect(stage.travel).toBeGreaterThan(2);
      expect(stage.travel).toBeLessThan(4.6); // the way in is a real walk now (src/world3d): 4.2 screens
      expect(stage.body).not.toBe("hidden");

      await stageAt(page, SHOT, 0.5);
      await expect.poll(async () => (await state()).canvas, { timeout: 15000 }).toBe(true);
      const prints = {};
      for (const q of [0.1, 0.25, 0.43, 0.5, 0.65, 0.76, 0.9]) {
        await stageAt(page, SHOT, q);
        expect((await pmVars(page, SHOT))["--pm-pass"]).toBeCloseTo(q, 2);
        const s = await state();
        expect(s, `q=${q}`).toMatchObject({ canvas: true, passed: false, title: 0, bar: "hidden", portal: "" });
        expect(await solid(reelCanvas), `q=${q}`).toEqual({ opaque: true, varied: true });
        prints[q] = await fingerprint(reelCanvas);
      }
      expect(new Set(Object.values(prints)).size).toBe(7);
      // the last shot is the stage's own painting, moved by the camera to its resting place
      await stageAt(page, SHOT, 0.94);
      const arriving = await state();
      expect(arriving).toMatchObject({ canvas: false, passed: false });
      expect(arriving.portal).toMatch(/^matrix\(/);
      expect(new DOMMatrixReadOnlyShim(arriving.portal).a).toBeGreaterThan(1);
      await stageAt(page, SHOT, 1);
      expect(await state()).toMatchObject({ canvas: false, passed: true, portal: "", title: 1, bar: "visible" });
      // at rest: the painting's whole width, the whole book inside the screen
      const rest = await page.evaluate((sel) => {
        const art = document.querySelector(`${sel} .pm-world > .pocket-art`).getBoundingClientRect();
        const pages = [...document.querySelectorAll(`${sel} .nb-page:not([hidden]) .ink`)].map((e) => e.getBoundingClientRect());
        const bar = document.querySelector(`${sel} .pocket-book-bar`).getBoundingClientRect();
        return { left: art.left, width: art.width, ratio: art.height / art.width, inkL: Math.min(...pages.map((r) => r.left)), inkR: Math.max(...pages.map((r) => r.right)), inkB: Math.max(...pages.map((r) => r.bottom)), barTop: bar.top, barBottom: bar.bottom };
      }, SHOT);
      expect(rest.left).toBeCloseTo(0, 0);
      expect(rest.width).toBeCloseTo(width, 0);
      expect(rest.ratio).toBeCloseTo(1440 / 1080, 2); // proportional: never stretched
      expect(rest.inkL).toBeGreaterThan(0);
      expect(rest.inkR).toBeLessThan(width);
      expect(rest.inkB).toBeLessThan(rest.barTop); // the controls are under the book, not over its writing
      expect(rest.barBottom).toBeLessThanOrEqual(height);
      // back up the scroll: the same frames
      for (const q of [0.65, 0.25]) {
        await stageAt(page, SHOT, q);
        expect(await fingerprint(reelCanvas), `back to q=${q}`).toBe(prints[q]);
      }
      expect(errors).toEqual([]);
    });

    test("02: the notebook is read on the stage: turn, read a page close, come back; the links are real", async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto("/#origins");
      await stageAt(page, SHOT, 1);
      await expect(page.locator(`${SHOT}.pm-passed`)).toHaveCount(1);
      // the separate paper notebook, its tabs and its chat are gone
      await expect(page.locator(".pocket-notebook, .pocket-tabs[aria-label='Journal pages'], .pocket-talk, .pocket-questions, .pocket-ask, .pocket-nb")).toHaveCount(0);
      const bar = page.locator(".pocket-book-bar");
      const btn = (name) => bar.getByRole("button", { name, exact: true });
      const read = bar.locator(".pocket-book-read");
      expect(await open(page)).toEqual(spreadOf(0));
      await expect(btn("Previous page")).toBeHidden();
      await expect(bar.locator(".pocket-book-count")).toHaveText("1 / 3");
      for (const b of await bar.getByRole("button").all()) if (await b.isVisible()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);

      // reading a page: the camera comes down to it; nothing opens over the page, and the page still scrolls
      const cam = () => page.locator(`${SHOT} .pm-cam`).evaluate((c) => new DOMMatrix(getComputedStyle(c).transform).a);
      const body = () => page.locator(".nb-page:not([hidden]) p .ink").first().evaluate((e) => e.getBoundingClientRect().height);
      const small = await body();
      await expect(read).toHaveText("Read left page");
      await read.tap();
      await expect(page.locator(".pocket-origins")).toHaveClass(/is-reading/);
      await expect.poll(cam).toBeGreaterThan(1.9);
      await expect(read).toHaveText("Read right page");
      await page.waitForTimeout(480);
      const big = await body();
      expect(big).toBeGreaterThan(small * 1.9);
      expect(big).toBeGreaterThanOrEqual(19); // a line of handwriting a thumb's width from the eye can read
      const leftPage = await page.locator(".nb-page[data-side='left']:not([hidden]) .ink:not(.nb-number)").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.right]));
      for (const [l, r] of leftPage) {
        expect(l).toBeGreaterThanOrEqual(0);
        expect(r).toBeLessThanOrEqual(width);
      }
      await expect(page.locator("dialog[open], [role='dialog']")).toHaveCount(0);
      // the header's Back is the way out of the close reading
      await expect(page.locator(".pocket-top .back-btn, .pocket-top [class*='back']").first()).toContainText("View spread");
      const y0 = await page.evaluate(() => scrollY);
      await page.evaluate(() => scrollBy(0, -120));
      expect(await page.evaluate(() => scrollY)).toBe(y0 - 120); // not trapped
      await page.evaluate((y) => scrollTo(0, y), y0);
      await read.tap();
      await expect(read).toHaveText("View spread");
      await page.waitForTimeout(480); // the camera's move from one page to the other
      const rightPage = await page.locator(".nb-page[data-side='right']:not([hidden]) .ink:not(.nb-number)").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.right]));
      for (const [l, r] of rightPage) {
        expect(l).toBeGreaterThanOrEqual(0);
        expect(r).toBeLessThanOrEqual(width);
      }
      await read.tap();
      await expect(page.locator(".pocket-origins")).not.toHaveClass(/is-reading/);
      await expect.poll(cam).toBeCloseTo(1, 3);
      // a tap on a page reads it; Escape comes back
      await page.locator(".pocket-book-tap").nth(1).tap();
      await expect(read).toHaveText("View spread");
      await page.locator(`${SHOT} .pocket-shot-frame`).press("Escape").catch(() => {});
      await page.keyboard.press("Escape");
      if (await page.locator(".pocket-origins.is-reading").count()) await read.tap();
      await expect(page.locator(".pocket-origins")).not.toHaveClass(/is-reading/);

      // turning: one leaf on the canvas, right to left; the spread is committed together
      const leaf = page.locator(`${SHOT} .nb-leaf`);
      const spine = (540 - 20) / 1040;
      await hold(page, 0.25);
      await btn("Next page").tap();
      await expect(leaf).toBeVisible();
      await page.waitForTimeout(90);
      const early = await painted(leaf, spine);
      expect(early.right).toBeGreaterThan(early.left * 3);
      expect(await open(page)).toEqual([notebook[0].title, notebook[3].title]);
      await hold(page, 0.75);
      await page.waitForTimeout(90);
      const late = await painted(leaf, spine);
      expect(late.left).toBeGreaterThan(late.right * 3);
      await hold(page, undefined);
      await expect(leaf).toBeHidden();
      expect(await open(page)).toEqual(spreadOf(1));
      await expect(bar.locator(".pocket-book-count")).toHaveText("2 / 3");
      await expect(btn("Previous page")).toBeVisible();
      // rapid taps turn one leaf, never two
      await btn("Next page").tap();
      await bar.getByRole("button").nth(1).tap({ force: true });
      await expect(leaf).toBeHidden();
      expect(await open(page)).toEqual(spreadOf(2));

      // the last spread: no Next; read the right-hand page and the links are there to be tapped
      await expect(btn("Next page")).toHaveCount(0);
      await expect(btn("Go to Beginning")).toBeVisible();
      await read.tap();
      await read.tap();
      await expect(read).toHaveText("View spread");
      await expect.poll(cam).toBeGreaterThan(1.9);
      await page.waitForTimeout(480);
      const links = page.locator(".nb-page:not([hidden]) a");
      expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute("href")))).toEqual(LINKS);
      for (const a of await links.all()) {
        const box = await a.boundingBox();
        expect(box.height, await a.textContent()).toBeGreaterThanOrEqual(40);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.y + box.height).toBeLessThan(await bar.evaluate((b) => b.getBoundingClientRect().top));
        expect(await a.evaluate((el) => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el; }), await a.textContent()).toBe(true);
        if (!(await a.getAttribute("href")).startsWith("mailto:")) await expect(a).toHaveAttribute("rel", "noopener noreferrer");
      }
      // back to the beginning returns to the whole spread, leaf by leaf
      await btn("Go to Beginning").tap();
      await expect(leaf).toBeHidden();
      expect(await open(page)).toEqual(spreadOf(0));
      await expect(page.locator(".pocket-origins")).not.toHaveClass(/is-reading/);
      await expect(btn("Previous page")).toBeHidden();
      expect(await page.evaluate(() => location.hash)).toBe("#origins");
      expect(errors).toEqual([]);
    });
  });
}

// (a tiny stand-in so the test file can read a matrix() string without a browser)
function DOMMatrixReadOnlyShim(text) {
  const [a] = text.match(/-?[\d.]+/g).map(Number);
  this.a = a;
}

test.describe("the Pocket Cut without the moving stage", () => {
  test.use({ ...phone(390, 844), reducedMotion: "reduce" });
  test("reduced motion: the six pages are paper under the picture, with their links", async ({ page }) => {
    await page.goto("/#origins");
    await expect(page.locator(".pocket-origins.has-book")).toHaveCount(0);
    const paper = page.locator(".pocket-notebook");
    await expect(paper.locator(".nb-page")).toHaveCount(6);
    for (const p of await paper.locator(".nb-page").all()) await expect(p).toBeVisible();
    expect(await paper.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")))).toEqual(LINKS);
    for (const a of await paper.locator("a").all()) expect((await a.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await expect(page.locator(".pocket-book-bar, .pm-reel:visible")).toHaveCount(0);
    expect(await paper.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });
});
