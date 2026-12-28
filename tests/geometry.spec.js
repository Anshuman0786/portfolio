// V3 geometry: live content belongs inside the painted object, in the painting's coordinates.
// CRT glass, cabinet glass, projection screen, and the notebook's curved pages and turning leaf.
import { test, expect } from "@playwright/test";
import { skipIntro, watchErrors, sceneAt, seamAt, scrollCalm, openComputer, reel } from "./helpers.js";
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
      // and no control is shaved by the curve of the glass: each corner of each button is its own
      const shaved = () =>
        page.evaluate(() => {
          const out = [];
          for (const el of document.querySelectorAll(".crt-screen .os button, .crt-screen .os canvas")) {
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height) continue;
            const scroller = el.closest(".terminal-log, .os-readme-text, .os-dir, .os-preview");
            if (scroller) continue;
            for (const [x, y] of [[r.left + 1.5, r.top + 1.5], [r.right - 1.5, r.top + 1.5], [r.right - 1.5, r.bottom - 1.5], [r.left + 1.5, r.bottom - 1.5]]) {
              const hit = document.elementFromPoint(x, y);
              if (!hit || !(el === hit || el.contains(hit) || hit.closest(".os"))) out.push(el.textContent.trim().slice(0, 20) || el.className);
            }
          }
          return [...new Set(out)];
        });
      const check = async (label) => {
        expect(await cornerHit(), `${label}: corners`).toEqual([false, false, false, false]);
        expect(await inside(), `${label}: overflow`).toEqual([]);
        expect(await shaved(), `${label}: shaved by the glass`).toEqual([]);
      };
      await check("desktop");
      // this test is about where things are drawn, so its controls are activated directly
      // (pointer and keyboard activation have their own tests in crt-activation and phase 3)
      const press = (locator) => locator.dispatchEvent("click");
      for (const app of ["Terminal", "Case Files", "Read Me", "Arcade"]) {
        await press(page.locator(".os-icon", { hasText: app }));
        await expect(page.locator(".os-window")).toBeVisible();
        await check(app);
        if (app === "Arcade") {
          for (const id of ["snake", "twin-signal", "reel-breaker", "retro-grand-prix"]) {
            await press(page.locator(`.os .arcade-pick[data-game="${id}"]`));
            await expect(page.locator(".os .arcade-canvas")).toBeVisible();
            await check(`${id} ready`);
            await press(page.locator(".os").getByRole("button", { name: "Start", exact: true }));
            // hold the frame still (Snake would otherwise end mid-measurement and reflow its buttons)
            await press(page.locator(".os").getByRole("button", { name: "Pause" }));
            await expect(page.locator(".os").getByRole("button", { name: "Resume" })).toBeVisible();
            await check(`${id} paused in play`);
            const c = await page.locator(".os .arcade-canvas").evaluate((el) => {
              const r = el.getBoundingClientRect();
              return r.width / r.height;
            });
            expect(c).toBeCloseTo(4 / 3, 1);
            await press(page.locator(".os").getByRole("button", { name: "Back to arcade" }));
            await expect(page.locator(".os .arcade-pick").first()).toBeVisible();
          }
        }
        await press(page.locator(".os-close"));
        await expect(page.locator(".os-icons")).toBeVisible();
      }
      expect((await reel(page)).focus).toBe("focused"); // the machine stayed in use throughout
      await press(page.locator(".os-icon", { hasText: "Read Me" }));
      // Escape goes one level back each time: window → desktop → room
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
        const w = document.querySelector(".world-origins").getBoundingClientRect();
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

test.describe("seams and archive objects", () => {
  test.use({ viewport: { width: 1366, height: 768 } });
  const cover = Math.max(1366 / 1672, 768 / 941);
  const worldScale = (page, plate) => page.locator(`.world-${plate}`).evaluate((w) => new DOMMatrix(getComputedStyle(w).transform).a);

  test("02 → 03 is one camera along one desk: the shared-desk painting between the two, never a zoom into blank paper", async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntro(page);
    await page.goto("/");
    const bridge = () =>
      page.evaluate(() => {
        const layer = document.querySelector("#origins .bridge-desk");
        const art = layer.querySelector(".bridge-plate");
        const r = art.getBoundingClientRect();
        return { shown: getComputedStyle(layer).visibility === "visible", covers: r.left <= 0.5 && r.top <= 0.5 && r.right >= innerWidth - 0.5 && r.bottom >= innerHeight - 0.5, x: r.left, src: art.querySelector("img").getAttribute("src"), mask: layer.style.maskImage };
      });
    let prevX = -Infinity;
    let prevBridge = Infinity;
    for (const q of [0.1, 0.25, 0.4, 0.5, 0.6, 0.7, 0.9]) {
      await seamAt(page, "workshop", q);
      const kA = (await worldScale(page, "origins")) / cover;
      const kB = (await worldScale(page, "workshop")) / cover;
      expect(kA, `q=${q}`).toBeLessThanOrEqual(2.45); // the old seam pushed to 6.2× into the page
      expect(kB, `q=${q}`).toBeLessThanOrEqual(2.45);
      // the bench is not shown until it can be held, keyboard on keyboard, over the bridge's own
      const st = await page.locator("#workshop > .stage").evaluate((s) => ({ opacity: s.style.opacity, mask: s.style.maskImage, clip: s.style.clipPath }));
      if (q < 0.6) expect(st.clip, `q=${q}`).toMatch(/^inset\(50%/);
      expect(st.mask, `q=${q}`).toBe("");
      // the bridge: there for the middle of the seam, always covering the frame, always travelling right
      const br = await bridge();
      expect(br.shown, `q=${q}`).toBe(true);
      expect(br.covers, `q=${q}`).toBe(true);
      expect(br.src).toBe("/media/transitions/02-shared-desk.webp");
      if (br.mask) expect(br.mask).toMatch(/^linear-gradient\(90deg/); // it comes in behind a soft edge, across wood
      if (q <= 0.7) {
        expect(br.x, `q=${q}`).toBeLessThanOrEqual(prevBridge + 0.5);
        prevBridge = br.x;
      }
      // the notebook's camera only ever travels right too
      const x = await page.evaluate(() => {
        const a = document.querySelector(".world-origins");
        const m = new DOMMatrix(getComputedStyle(a).transform);
        return (innerWidth / 2 - m.e) / m.a;
      });
      if (q <= 0.4) {
        expect(x, `q=${q}`).toBeGreaterThanOrEqual(prevX - 1);
        prevX = x;
      }
      expect((await reel(page)).shown.length).toBeGreaterThanOrEqual(1);
    }
    expect(prevBridge).toBeLessThan(-700); // the whole desk went past the lens
    // the notebook's ink stays on the page while the camera leaves it
    await seamAt(page, "workshop", 0.05);
    expect(await page.locator(".journal-entry.is-current .ink").first().evaluate((e) => getComputedStyle(e).opacity)).toBe("1");
    // exact at both ends: each chapter rests on its own shot, nothing left over
    await seamAt(page, "workshop", 0.97);
    expect(await page.locator("#workshop > .stage").evaluate((s) => s.style.maskImage + s.style.clipPath + s.style.opacity)).toBe("");
    await seamAt(page, "workshop", 1);
    expect((await bridge()).shown).toBe(false);
    await seamAt(page, "workshop", 0);
    expect((await bridge()).shown).toBe(false);
    expect(errors).toEqual([]);
  });

  test("04 → 05: the far door has its own painting; both leaves swing on their hinges and the camera walks through; no iris, no oval", async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntro(page);
    await page.goto("/");
    const door = () =>
      page.evaluate(() => {
        const layer = document.querySelector("#archives .bridge-door");
        const [l, r] = ["leafL", "leafR"].map((n) => layer.querySelector(`[data-prop="${n}"]`));
        const stage = document.querySelector("#evolution > .stage");
        const turn = (el) => Number(/rotateY\(([-\d.]+)deg\)/.exec(el.style.transform)?.[1] ?? 0);
        const box = layer.querySelector(".bridge-plate").getBoundingClientRect();
        return { angle: turn(l), right: turn(r), shown: getComputedStyle(layer).visibility === "visible", covers: box.left <= 0.5 && box.top <= 0.5 && box.right >= innerWidth - 0.5 && box.bottom >= innerHeight - 0.5, clip: stage.style.clipPath, mask: stage.style.maskImage, opacity: stage.style.opacity };
      });
    await seamAt(page, "evolution", 0);
    expect(await door()).toMatchObject({ angle: 0, shown: false, mask: "", opacity: "" });
    await seamAt(page, "evolution", 0.26); // at the door: its close painting is the frame, still shut, next room not shown
    let d = await door();
    expect(d).toMatchObject({ angle: 0, shown: true, covers: true });
    expect(d.clip).toMatch(/^inset\(50%/); // the next room is cut to nothing until the leaves part
    const angles = [];
    for (const q of [0.36, 0.44, 0.52, 0.66]) {
      await seamAt(page, "evolution", q);
      d = await door();
      angles.push(d.angle);
      expect(d.right, `q=${q}`).toBeCloseTo(-d.angle, 5); // both leaves, each away from the other
      expect(d.shown, `q=${q}`).toBe(true);
      expect(d.covers, `q=${q}`).toBe(true);
      expect(d.mask, `q=${q}`).toBe(""); // not an iris
      expect(d.opacity, `q=${q}`).toBe(""); // not a fade
      expect(d.clip, `q=${q}`).toMatch(/^polygon\(/); // the next room, cut to the arched opening between the leaves
    }
    expect(angles[0]).toBeGreaterThan(1);
    expect(angles[1]).toBeGreaterThan(angles[0]);
    expect(angles[2]).toBeGreaterThan(angles[1]);
    expect(angles[3]).toBeCloseTo(89, 0);
    // the leaves are that painting's own door, each hung on its outer edge
    const leaves = await page.evaluate(() =>
      ["leafL", "leafR"].map((n) => {
        const el = document.querySelector(`#archives .bridge-door [data-prop="${n}"]`);
        return { src: el.getAttribute("src"), origin: parseFloat(getComputedStyle(el).transformOrigin) };
      }),
    );
    expect(leaves.map((l) => l.src)).toEqual(["/media/transitions/04-archive-doors.webp", "/media/transitions/04-archive-doors.webp"]);
    expect(leaves[0].origin).toBeCloseTo(433, 0);
    expect(leaves[1].origin).toBeCloseTo(1100, 0);
    // the opening on screen is door-shaped: taller than wide at first, centred on the seam
    await seamAt(page, "evolution", 0.4);
    const poly = (await door()).clip.match(/[-\d.]+px/g).map(parseFloat);
    const xs = poly.filter((_, i) => i % 2 === 0);
    const ys = poly.filter((_, i) => i % 2 === 1);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(Math.max(...xs) - Math.min(...xs));
    expect(Math.abs((Math.max(...xs) + Math.min(...xs)) / 2 - 683)).toBeLessThan(6);
    // through the doorway: the room is the frame, nothing left clipped; reversing closes the door again
    await seamAt(page, "evolution", 0.99);
    expect((await door()).clip).toBe("");
    await seamAt(page, "evolution", 1);
    expect(await door()).toMatchObject({ angle: 0, shown: false, clip: "" });
    await seamAt(page, "evolution", 0.26);
    expect(await door()).toMatchObject({ angle: 0, shown: true });
    await seamAt(page, "evolution", 0.02);
    expect(await door()).toMatchObject({ angle: 0, shown: false });
    expect(errors).toEqual([]);
  });

  test("archives: every case file fits whole; the unlabelled box is the painted box and really opens", async ({ page }) => {
    const errors = watchErrors(page);
    await skipIntro(page);
    await page.goto("/#archives");
    await sceneAt(page, "archives", 0.25);
    const links = page.locator(".archive-index a");
    for (let i = 0; i < (await links.count()); i++) {
      await links.nth(i).click();
      await scrollCalm(page);
      const fit = await page.evaluate(() => {
        const c = document.querySelector(".dossier-slot.is-current .dossier-card");
        const r = c.getBoundingClientRect();
        const last = [...c.querySelectorAll("a, button")].at(-1).getBoundingClientRect();
        return { overflow: c.scrollHeight - c.clientHeight, top: r.top, bottom: r.bottom, action: last.bottom, controls: document.querySelector(".track-controls").getBoundingClientRect().top, vh: innerHeight };
      });
      expect(fit.overflow, `file ${i + 1}`).toBeLessThanOrEqual(1); // nothing left to an inner scrollbar
      expect(fit.top).toBeGreaterThan(56);
      expect(fit.action, `file ${i + 1}`).toBeLessThan(fit.controls); // its actions are on screen, above the rail
    }
    // the box: from the plain link beside the index, anywhere in the chapter
    await page.getByRole("button", { name: "Inspect the unlabelled box in the aisle" }).click();
    const box = page.locator(".box-secret");
    await expect(box).toHaveClass(/is-open/, { timeout: 6000 });
    await expect(page.locator("#box-card")).toHaveText("Not every idea made it into the film. The next one is still in the works.");
    const flap = await page.locator(".box-flap").evaluate((f) => ({ bg: getComputedStyle(f).backgroundImage, t: getComputedStyle(f).transform, clip: f.style.clipPath }));
    expect(flap.bg).toContain("/media/desktop/archives.webp"); // the painting's own lid, not a drawn one
    expect(flap.clip).toMatch(/^polygon/);
    expect(flap.t).toMatch(/^matrix3d/); // swung up in 3D on its rear edge
    // the note stands in the box, readable, and its foot is hidden by the painted front wall
    const note = await page.evaluate(() => {
      const w = document.querySelector(".world-archives").getBoundingClientRect();
      const k = w.width / 1672;
      const slot = document.querySelector(".box-slot").getBoundingClientRect();
      const n = document.querySelector(".box-note");
      return { slotBottom: (slot.bottom - w.top) / k, font: parseFloat(getComputedStyle(n).fontSize) * k, onScreen: slot.top > 56 && slot.bottom < innerHeight };
    });
    expect(note.slotBottom).toBeCloseTo(689, 0);
    expect(note.font).toBeGreaterThanOrEqual(14);
    expect(note.onScreen).toBe(true);
    await page.keyboard.press("Escape");
    await expect(box).not.toHaveClass(/is-open/);
    await expect.poll(async () => (await reel(page)).focus).toBe("story");
    expect(await page.locator(".box-flap").evaluate((f) => getComputedStyle(f).visibility)).toBe("hidden"); // closed: the painting is what is seen
    // and by clicking the painted box itself, in the aisle
    await sceneAt(page, "archives", 0.08);
    await page.getByRole("button", { name: "Open the unlabelled box" }).click();
    await expect(box).toHaveClass(/is-open/, { timeout: 6000 });
    // scrolling on closes it (never a trap)
    await page.mouse.move(400, 400);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 150);
    await expect(box).not.toHaveClass(/is-open/);
    expect(errors).toEqual([]);
  });
});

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
