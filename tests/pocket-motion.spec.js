// Pocket Cut: the camera. Every scene moves with the scroll, the six ways from one chapter to the
// next play forwards and backwards and can be stopped anywhere, no painting ever shows an edge,
// atmosphere runs only on screen, and none of it depends on CSS scroll timelines.
// (Layout, content and accessibility are in pocket-cut.spec.js; the computer in pocket-crt.spec.js.)
import { test, expect } from "@playwright/test";
import { phone, watchErrors, under, settled, rise, pocketCamera as ready, matrix, pmVars as vars } from "./helpers.js";

const SIZES = [
  [360, 800],
  [390, 844],
  [412, 915],
];

// every picture that moves, with the frame it must keep covered
const COVERS = [
  [".pocket-hero-far > .pocket-art", ".pocket-hero"],
  [".pocket-hero-near > .pocket-art", ".pocket-hero"],
  [".pocket-shot-origins .pm-cam > .pocket-art", ".pocket-shot-origins .pocket-shot-frame"],
  [".pocket-crt-camera > .pocket-art", ".pocket-crt"],
  [".pocket-shot-archives .pm-cam > .pocket-art", ".pocket-shot-archives .pocket-shot-frame"],
  [".pocket-shot-archives .pm-near > .pocket-art", ".pocket-shot-archives .pocket-shot-frame"],
  [".pocket-shot-evolution .pm-cam > .pocket-art", ".pocket-shot-evolution .pocket-shot-frame"],
  [".pocket-shot-cinema .pm-cam > .pocket-art", ".pocket-shot-cinema .pocket-shot-frame"],
  [".pocket-shot-epilogue .pm-cam > .pocket-art", ".pocket-shot-epilogue .pocket-shot-frame"],
  [".pocket-finale-cam > .pocket-art", ".pocket-finale-frame"],
];

for (const [width, height] of SIZES) {
  test.describe(`the camera at ${width}×${height}`, () => {
    test.use(phone(width, height));

    test("all seven scenes move with the scroll, and scrub back to the same frame", async ({ page }) => {
      const errors = watchErrors(page);
      await ready(page);
      // [what moves, the frame that drives it, two moments of that frame's crossing]
      const scenes = [
        ["01 the desert pushes toward the observatory", ".pocket-hero-far", ".pocket-hero", 1, 1.5],
        ["01 the ground comes forward faster than the hills", ".pocket-hero-near", ".pocket-hero", 1, 1.5],
        ["02 the camera sinks toward the notebook", ".pocket-shot-origins .pm-cam", ".pocket-shot-origins", 1, 1.4],
        ["03 the camera travels along the desk", ".pocket-pan-strip", ".pocket-pan", 0.3, 0.9],
        ["04 down the aisle", ".pocket-shot-archives .pm-cam", ".pocket-shot-archives", 1, 1.4],
        ["04 the near cabinets pass faster", ".pocket-shot-archives .pm-near", ".pocket-shot-archives", 1, 1.4],
        ["05 down the board", ".pocket-shot-evolution .pm-cam", ".pocket-shot-evolution", 1, 1.4],
        ["06 toward the screen", ".pocket-shot-cinema .pm-cam", ".pocket-shot-cinema", 1, 1.4],
        ["07 back from the sun", ".pocket-shot-epilogue .pm-cam", ".pocket-shot-epilogue", 1, 1.4],
        ["07 the last shot pulls back", ".pocket-finale-cam", ".pocket-finale", 0.15, 0.45],
      ];
      for (const [name, moving, frame, a, b] of scenes) {
        await rise(page, frame, a);
        const first = await matrix(page, moving);
        await rise(page, frame, b);
        const second = await matrix(page, moving);
        const moved = Math.abs(second.a - first.a) * 100 + Math.abs(second.e - first.e) + Math.abs(second.f - first.f);
        expect(moved, name).toBeGreaterThan(2); // more than 2 % of zoom, or 2px of travel
        await rise(page, frame, a);
        expect(await matrix(page, moving), `${name}: reversible`).toEqual(first);
      }
      // calibration: the zooms stay in the 1× to 1.25× band (the near planes a little past it)
      await rise(page, ".pocket-shot-archives", 1.9);
      expect((await matrix(page, ".pocket-shot-archives .pm-cam")).a).toBeLessThanOrEqual(1.2001);
      expect((await matrix(page, ".pocket-shot-archives .pm-near")).a / (await matrix(page, ".pocket-shot-archives .pm-cam")).a).toBeGreaterThan(1.05);
      // 03: the computer is approached as it is reached
      await rise(page, ".pocket-crt", 0.1);
      const far = await page.locator(".pocket-crt-camera").evaluate((c) => getComputedStyle(c).scale);
      await rise(page, ".pocket-crt", 1);
      const near = await page.locator(".pocket-crt-camera").evaluate((c) => getComputedStyle(c).scale);
      expect(Number(far === "none" ? 1 : far)).toBeCloseTo(1, 3);
      expect(Number(near)).toBeCloseTo(1.11, 2);
      // 05: the thread is drawn as far as the page has been read; the notes move at their own pace
      await rise(page, ".pocket-timeline", 0.2);
      const thread = () => page.locator(".pocket-timeline").evaluate((t) => new DOMMatrix(getComputedStyle(t, "::before").transform).d);
      const early = await thread();
      await rise(page, ".pocket-timeline", 1.6);
      expect(await thread()).toBeGreaterThan(early + 0.2);
      const pace = await page.evaluate(() => [...document.querySelectorAll(".pocket-pin")].map((p) => new DOMMatrix(getComputedStyle(p).transform).f));
      expect(new Set(pace.map((v) => v.toFixed(1))).size).toBeGreaterThan(2);
      expect(Math.max(...pace.map(Math.abs))).toBeLessThanOrEqual(23);
      expect(errors).toEqual([]);
    });

    test("no painting ever shows an edge, wherever the scroll stops", async ({ page }) => {
      await ready(page);
      // walk the whole story in quarter screens; at each stop, every moving picture on screen
      // must still cover its frame (half a pixel of rounding allowed)
      const gaps = await page.evaluate(async (COVERS) => {
        const out = [];
        const top = document.querySelector(".pocket-top").getBoundingClientRect().bottom;
        const max = document.documentElement.scrollHeight - innerHeight;
        for (let y = 0; y <= max; y += innerHeight * 0.25) {
          scrollTo({ top: y, behavior: "instant" });
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          for (const [art, frame] of COVERS) {
            const a = document.querySelector(art);
            const f = document.querySelector(frame)?.getBoundingClientRect();
            if (!a || !f || f.bottom < top || f.top > innerHeight || getComputedStyle(a.parentElement).display === "none") continue;
            // a picture still held inside the opening it is entered through is checked below, by its way in
            if (a.closest("[data-pm-portal]:not(.pm-passed), [data-pm-pass]:not(.pm-passed)")) continue;
            if (document.querySelector(".pocket-crt.is-open") && art.includes("crt")) continue;
            const r = a.getBoundingClientRect();
            const gap = Math.max(r.left - f.left, r.top - f.top, f.right - r.right, f.bottom - r.bottom);
            if (gap > 0.6) out.push(`${art} @${Math.round(y)}: ${gap.toFixed(1)}px`);
          }
          // a way in still lying over its frame covers it too (until the camera is through)
          for (const shot of document.querySelectorAll("[data-pm-portal]:not(.pm-passed)")) {
            const f = shot.querySelector(".pocket-shot-frame").getBoundingClientRect();
            if (f.bottom < top || f.top > innerHeight) continue;
            const r = shot.querySelector(".pm-from-wall").getBoundingClientRect();
            const gap = Math.max(r.left - f.left, r.top - f.top, f.right - r.right, f.bottom - r.bottom);
            if (gap > 0.6) out.push(`${shot.dataset.pmPortal} way in @${Math.round(y)}: ${gap.toFixed(1)}px`);
          }
        }
        return out;
      }, COVERS);
      expect(gaps).toEqual([]);
    });

    test("the six ways in: connected, driven by the scroll both ways, coherent wherever they stop", async ({ page }) => {
      const errors = watchErrors(page);
      await ready(page);
      // 01 → 02, 04 → 05, 05 → 06, 06 → 07: through an opening painted in the scene being left
      for (const [id, leaving] of [["origins", "observatory-door"], ["evolution", "archives"], ["cinema", "evolution"], ["epilogue", "cinema"]]) {
        const shot = `.pocket-shot-${id}`;
        await expect(page.locator(`${shot} .pm-from-wall`)).toHaveAttribute("src", `/the-unfinished/pocket/${leaving}.webp`);
        // before: the old scene fills the frame, the new picture is held small inside its opening
        await rise(page, shot, 0.1);
        const before = await vars(page, shot);
        expect(before["--pm-pass"]).toBe(0);
        expect(before["--pm-z"]).toBe(1);
        expect(before["--pm-d"]).toBeLessThan(1);
        await expect(page.locator(shot)).not.toHaveClass(/pm-passed/);
        await expect(page.locator(`${shot} .pm-from`)).toBeVisible();
        // half way: stopped, and it stays exactly there (nothing is on a timer)
        await rise(page, shot, 0.6);
        const mid = await vars(page, shot);
        expect(mid["--pm-pass"]).toBeGreaterThan(0.2);
        expect(mid["--pm-pass"]).toBeLessThan(0.8);
        expect(mid["--pm-z"]).toBeGreaterThan(1.2);
        const held = [await matrix(page, `${shot} .pm-from`), await matrix(page, `${shot} .pm-portal`)];
        await page.waitForTimeout(350);
        expect([await matrix(page, `${shot} .pm-from`), await matrix(page, `${shot} .pm-portal`)]).toEqual(held);
        // through: the new chapter's picture is exactly its own frame, the old scene is gone
        await rise(page, shot, 1);
        const after = await vars(page, shot);
        expect(after["--pm-pass"]).toBe(1);
        expect(after["--pm-d"]).toBe(1);
        expect(after["--pm-u"]).toBe(1);
        await expect(page.locator(shot)).toHaveClass(/pm-passed/);
        expect(await matrix(page, `${shot} .pm-portal`)).toEqual({ a: 1, d: 1, e: 0, f: 0 });
        await expect(page.locator(`${shot} .pm-from`)).toBeHidden();
        await expect(page.locator(`${shot} .pocket-shot-title`)).toBeInViewport(); // the chapter heading was readable all along
        // and back out again: the same frames in reverse
        await rise(page, shot, 0.6);
        expect(await vars(page, shot)).toEqual(mid);
        await rise(page, shot, 0.1);
        expect(await vars(page, shot)).toEqual(before);
      }
      // 04 → 05: both leaves of the far door turn on their own hinges as the camera reaches them
      const leaves = () =>
        page.evaluate(() =>
          ["left", "right"].map((side) => {
            const l = document.querySelector(`.pm-leaf-${side}`);
            const m = new DOMMatrix(getComputedStyle(l).transform);
            return { side, origin: getComputedStyle(l).transformOrigin.split(" ")[0], turn: Math.round((Math.atan2(-m.m13, m.m11) * 180) / Math.PI) + 0 };
          }),
        );
      await rise(page, ".pocket-shot-evolution", 0.25);
      expect((await leaves()).map((l) => l.turn)).toEqual([0, 0]);
      await rise(page, ".pocket-shot-evolution", 0.62);
      const part = await leaves();
      expect(part[0].turn).toBeGreaterThan(15);
      expect(part[0].turn).toBeLessThan(84);
      expect(part[1].turn).toBe(-part[0].turn);
      await rise(page, ".pocket-shot-evolution", 0.8);
      const open = await leaves();
      expect(open.map((l) => l.turn)).toEqual([84, -84]);
      expect(parseFloat(open[0].origin)).toBe(0); // hung on its outer edge…
      expect(parseFloat(open[1].origin)).toBeGreaterThan(0); // …and so is the other
      await rise(page, ".pocket-shot-evolution", 0.25);
      expect((await leaves()).map((l) => l.turn)).toEqual([0, 0]);

      // 02 → 03: one move along the desk, from the notebook's painting to the bench's
      expect(await page.evaluate(() => [...document.querySelectorAll(".pocket-pan-shot img")].map((i) => i.getAttribute("src").split("/").pop()))).toEqual(["workshop.webp", "origins.webp"]);
      const pan = async (r) => {
        await rise(page, ".pocket-pan", r);
        return (await matrix(page, ".pocket-pan-strip")).e;
      };
      const [p0, p1, p2] = [await pan(0.12), await pan(0.55), await pan(1)];
      expect(p0).toBe(0);
      expect(p1).toBeLessThan(-40);
      expect(p2).toBeLessThan(p1 - 40); // always the same way: the camera keeps travelling right
      expect(Math.abs(p2 / width)).toBeCloseTo(0.82, 1);
      expect(await pan(0.55)).toBe(p1);

      // 03 → 04: the room slides off behind a cabinet that crosses faster than the room does
      const wipe = async (r) => {
        await rise(page, ".pocket-shot-archives", r);
        return page.evaluate(() => {
          const x = (sel) => document.querySelector(sel).getBoundingClientRect();
          const frame = x(".pocket-shot-archives .pocket-shot-frame");
          return { room: x(".pm-wipe-room > img").left - frame.left, post: x(".pm-wipe-post").left - frame.left, postRight: x(".pm-wipe-post").right - frame.left, w: frame.width };
        });
      };
      const w0 = await wipe(0.15);
      const w1 = await wipe(0.6);
      const w2 = await wipe(1);
      expect(w0.post / w0.w).toBeCloseTo(0.95, 2); // the cabinet waits on the edge of the frame
      expect(w1.post).toBeLessThan(w0.post - 40);
      expect((w0.post - w1.post) / (w0.room - w1.room)).toBeGreaterThan(1.15); // foreground faster than the room
      expect(w2.postRight).toBeLessThanOrEqual(0); // gone: only the corridor is left
      await expect(page.locator(".pocket-shot-archives")).toHaveClass(/pm-passed/);
      expect(await wipe(0.6)).toEqual(w1);
      expect(errors).toEqual([]);
    });

    test("fast scrolling, reversing and stopping mid-way never leave a broken frame", async ({ page }) => {
      const errors = watchErrors(page);
      await ready(page);
      const state = () =>
        page.evaluate(() =>
          [...document.querySelectorAll("[data-pm]")].map((el) => `${el.className}|${["--pm", "--pm-in", "--pm-out", "--pm-pass", "--pm-z", "--pm-u", "--pm-d"].map((n) => el.style.getPropertyValue(n)).join(",")}`),
        );
      await rise(page, ".pocket-shot-evolution", 0.55);
      const here = await state();
      // throw the page from end to end and back, several screens a frame
      await page.evaluate(async () => {
        const max = document.documentElement.scrollHeight - innerHeight;
        const start = scrollY;
        const frame = () => new Promise((r) => requestAnimationFrame(r));
        for (let y = start; y < max; y += innerHeight * 2.5) (scrollTo({ top: y, behavior: "instant" }), await frame());
        for (let y = max; y > 0; y -= innerHeight * 3.5) (scrollTo({ top: y, behavior: "instant" }), await frame());
        for (let i = 0; i < 12; i++) (scrollTo({ top: i % 2 ? max : 0, behavior: "instant" }), await frame());
        scrollTo({ top: start, behavior: "instant" });
        await frame();
        await frame();
      });
      expect(await state()).toEqual(here); // exactly the frame it was stopped on
      // every frame near the screen has a complete set of numbers; nothing is NaN or out of range
      const bad = await page.evaluate(() =>
        [...document.querySelectorAll("[data-pm]")].flatMap((el) =>
          ["--pm", "--pm-in", "--pm-out", "--pm-pass", "--pm-d"].map((n) => [n, el.style.getPropertyValue(n)]).filter(([, v]) => v !== "" && !(Number(v) >= 0 && Number(v) <= 1)).map(([n, v]) => `${el.className} ${n}=${v}`),
        ),
      );
      expect(bad).toEqual([]);
      // a real fling with a finger, then straight back: the page follows natively both ways
      await under(page, "#archives", 200);
      const y0 = await page.evaluate(() => scrollY);
      await page.mouse.wheel(0, 900);
      await page.mouse.wheel(0, -500);
      await settled(page);
      expect(Math.abs((await page.evaluate(() => scrollY)) - (y0 + 400))).toBeLessThan(40);
      expect(errors).toEqual([]);
    });
  });
}

test.describe("atmosphere", () => {
  test.use(phone(390, 844));

  const painted = (page, selector) =>
    page.locator(selector).evaluateAll((list) =>
      list.map((c) => {
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
        return n;
      }),
    );

  test("dust, rain, heat, reels and water are alive on screen and confined to where they belong", async ({ page }) => {
    const errors = watchErrors(page);
    await ready(page);
    await page.waitForTimeout(400);
    // 01: dust across the shot, heat on the horizon, the scarf
    for (const n of await painted(page, ".pocket-hero .pocket-fx")) expect(n).toBeGreaterThan(50);
    expect(await page.locator(".pocket-hero .pocket-fx").count()).toBe(4);
    // 02: rain is drawn on the two window panes only, and stays inside the frame
    await rise(page, ".pocket-shot-origins", 1);
    await page.waitForTimeout(400);
    for (const n of await painted(page, ".pocket-rain")) expect(n).toBeGreaterThan(50);
    const panes = await page.evaluate(() => {
      const art = document.querySelector(".pocket-shot-origins .pm-cam > .pocket-art").getBoundingClientRect();
      return [...document.querySelectorAll(".pocket-rain")].map((c) => {
        const r = c.getBoundingClientRect();
        return [(r.left - art.left) / art.width, (r.right - art.left) / art.width, (r.bottom - art.top) / art.height];
      });
    });
    expect(panes[0][0]).toBeCloseTo(258 / 1080, 2);
    expect(panes[1][1]).toBeCloseTo(974 / 1080, 2);
    for (const p of panes) expect(p[2]).toBeCloseTo(488 / 1440, 2); // nothing below the sill
    // the page under the window is written on the notebook, and follows the page being read
    await expect(page.locator(".pocket-nb-page.is-left")).toHaveText("Education");
    await page.getByRole("group", { name: "Journal pages" }).getByRole("button", { name: "How I learn" }).tap();
    await expect(page.locator(".pocket-nb-page.is-left")).toHaveText("How I learn");
    await expect(page.locator(".pocket-journal-entry.is-leaving")).toHaveCount(1); // the old page swings over…
    await expect(page.locator(".pocket-journal-entry.is-leaving")).toHaveCount(0); // …and is gone
    await expect(page.locator(".pocket-journal-entry:visible")).toHaveCount(1);
    // 06: both reels turn, in place; dust hangs in the beam
    await rise(page, ".pocket-shot-cinema", 1);
    const spin = () => page.locator(".pocket-reel-face").evaluateAll((l) => l.map((f) => getComputedStyle(f).transform));
    const s0 = await spin();
    await page.waitForTimeout(500);
    const s1 = await spin();
    expect(s1[0]).not.toBe(s0[0]);
    expect(s1[1]).not.toBe(s0[1]);
    expect((await painted(page, ".pocket-beam-dust"))[0]).toBeGreaterThan(30);
    // 07: the water moves, and only the water (between the far shore and the bow)
    await rise(page, ".pocket-shot-epilogue", 1);
    await page.waitForTimeout(400);
    expect((await painted(page, ".pocket-shot-epilogue .pocket-water"))[0]).toBeGreaterThan(500);
    const water = await page.evaluate(() => {
      const art = document.querySelector(".pocket-shot-epilogue .pm-cam > .pocket-art").getBoundingClientRect();
      const r = document.querySelector(".pocket-shot-epilogue .pocket-water").getBoundingClientRect();
      return [(r.top - art.top) / art.height, (r.bottom - art.top) / art.height];
    });
    expect(water[0]).toBeCloseTo(856 / 1586, 2);
    expect(water[1]).toBeCloseTo(1006 / 1586, 2);
    expect(errors).toEqual([]);
  });

  test("nothing runs off screen: one frame loop, live only where a scene is showing", async ({ page }) => {
    await ready(page);
    const live = () => page.evaluate(() => [...document.querySelectorAll(".pm-live")].map((e) => e.className.match(/pocket-(hero|shot-\w+|crt|pan|finale|timeline)/)?.[0]));
    expect(await live()).toEqual(["pocket-hero"]);
    // in the middle of the project files there is no painting on screen: nothing is live, the
    // shared loop has no atmosphere to draw, and every canvas has been wiped
    await under(page, "#file-on-file", 120);
    await page.waitForTimeout(200);
    expect(await live()).toEqual([]);
    const blank = await page.locator("canvas[data-fx]").evaluateAll((list) =>
      list.filter((c) => {
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        for (let i = 3; i < d.length; i += 4) if (d[i]) return true;
        return false;
      }).length,
    );
    expect(blank).toBe(0);
    // looping CSS (lamps, reels, the tube) is running only inside live frames
    const running = await page.evaluate(() =>
      document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity && a.effect.target?.closest?.(".pocket-main")).map((a) => a.animationName),
    );
    expect(running.filter((n) => /waver|reel|tube|screen/.test(n))).toEqual([]);
    // the camera itself costs nothing while the page is still: no frames are requested
    const idle = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const raf = window.requestAnimationFrame;
          let calls = 0;
          window.requestAnimationFrame = (fn) => (calls++, raf.call(window, fn));
          setTimeout(() => ((window.requestAnimationFrame = raf), resolve(calls)), 500);
        }),
    );
    expect(idle).toBe(0);
    // switching motion off in the menu stills everything at once, and back on resumes it
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.getByRole("button", { name: "Chapters" }).tap();
    await page.getByRole("button", { name: /Reduce motion/i }).tap();
    await expect(page.locator("html")).not.toHaveClass(/pm-on/);
    expect(await live()).toEqual([]);
    expect(await page.locator("[data-pm]").evaluateAll((l) => l.filter((e) => e.style.getPropertyValue("--pm") !== "").length)).toBe(0);
    await page.getByRole("button", { name: /Reduce motion/i }).tap();
    await expect(page.locator("html")).toHaveClass(/pm-on/);
    await expect.poll(live).toEqual(["pocket-hero"]);
  });
});

test.describe("if the camera never starts", () => {
  test.use(phone(390, 844));

  test("the app fails to load: every chapter's picture is whole and still, and everything is readable", async ({ page }) => {
    await page.route(/\/assets\/PocketShell-.*\.js$/, (r) => r.fulfill({ status: 503, body: "" }));
    await page.goto("/");
    await expect(page.locator(".pocket-shell")).toBeVisible();
    await expect(page.locator("html")).not.toHaveClass(/pm-on/);
    await expect(page.locator(".pocket-shot-frame")).toHaveCount(5);
    // no way-in layer hides a chapter, no atmosphere is left half-drawn, nothing is transformed
    expect(await page.evaluate(() => [...document.querySelectorAll(".pm-from, .pm-near, .pocket-fx, .pocket-glow, .pocket-reel")].filter((e) => getComputedStyle(e).display !== "none").length)).toBe(0);
    expect(await page.evaluate(() => [...document.querySelectorAll(".pm-cam, .pm-portal, .pocket-hero-cam, .pocket-pan-strip, .pocket-finale-cam")].filter((e) => getComputedStyle(e).transform !== "none").length)).toBe(0);
    for (const id of ["origins", "archives", "evolution", "cinema", "epilogue"]) {
      await under(page, `.pocket-shot-${id}`);
      await expect(page.locator(`.pocket-shot-${id} .pm-cam > .pocket-art`)).toBeVisible();
      await expect(page.locator(`.pocket-shot-${id} .pocket-shot-title`)).toBeInViewport();
    }
    await expect(page.locator(".pocket-pan .is-to img")).toBeVisible();
    await expect(page.locator(".pocket-finale-title")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2 })).toHaveCount(6);
  });
});

test("the stylesheet no longer uses CSS scroll timelines anywhere in the Pocket Cut", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const uses = await page.evaluate(async () => {
    const out = [];
    for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
      const css = await (await fetch(link.href)).text();
      for (const m of css.matchAll(/[^{}]*\{[^{}]*(?:animation-timeline|view-timeline|scroll-timeline)[^{}]*\}/g)) if (/pocket|pm-/.test(m[0])) out.push(m[0].slice(0, 80));
    }
    return out;
  });
  expect(uses).toEqual([]);
});
