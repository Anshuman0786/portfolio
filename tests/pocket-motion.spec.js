// Pocket Cut: the camera. Every scene moves with the scroll; the six ways from one chapter to the
// next each play on a stage that holds still for most of a screen, forwards and backwards, and can
// be stopped anywhere; no painting ever shows an edge; atmosphere runs only on screen; and none of
// it depends on CSS scroll timelines.
// (Layout, content and accessibility are in pocket-cut.spec.js; the computer in pocket-crt.spec.js;
// Back and Next in navigation.spec.js.)
import { test, expect } from "@playwright/test";
import { phone, watchErrors, under, settled, rise, stageAt, pocketCamera as ready, matrix, pmVars as vars } from "./helpers.js";

const SIZES = [
  [360, 800],
  [390, 844],
  [412, 915],
];
const SHOTS = ["origins", "archives", "evolution", "cinema", "epilogue"];
// which painting each way in is played on
const PLATES = {
  origins: "/media/transitions/01-observatory-doorway.webp",
  archives: "/media/transitions/03-archive-threshold.webp",
  evolution: "/media/transitions/04-archive-doors.webp",
  cinema: "/media/mobile/evolution.webp",
  epilogue: "/media/transitions/06-cinema-screen.webp",
};
const headerBottom = (page) => page.evaluate(() => document.querySelector(".pocket-top").getBoundingClientRect().bottom);
/** How far outside its frame's box the nearest edge of `inner` is (≤ 0 when it covers the frame). */
const gap = (page, inner, frame) =>
  page.evaluate(
    ([a, f]) => {
      const r = document.querySelector(a).getBoundingClientRect();
      const b = document.querySelector(f).getBoundingClientRect();
      return Math.max(r.left - b.left, r.top - b.top, b.right - r.right, b.bottom - r.bottom);
    },
    [inner, frame],
  );

for (const [width, height] of SIZES) {
  test.describe(`the camera at ${width}×${height}`, () => {
    test.use(phone(width, height));

    test("all seven scenes move with the scroll, and scrub back to the same frame", async ({ page }) => {
      const errors = watchErrors(page);
      await ready(page);
      const moves = async (name, moving, place) => {
        await place(0);
        const first = await matrix(page, moving);
        await place(1);
        const second = await matrix(page, moving);
        expect(Math.abs(second.a - first.a) * 100 + Math.abs(second.e - first.e) + Math.abs(second.f - first.f), name).toBeGreaterThan(2);
        await place(0);
        expect(await matrix(page, moving), `${name}: reversible`).toEqual(first);
      };
      await moves("01 the desert pushes toward the observatory", ".pocket-hero-far", (b) => rise(page, ".pocket-hero", b ? 1.5 : 1));
      await moves("01 the ground comes forward faster than the hills", ".pocket-hero-near", (b) => rise(page, ".pocket-hero", b ? 1.5 : 1));
      await moves("02 → 03 the camera travels the desk", ".pocket-desk .pm-plate", (b) => stageAt(page, ".pocket-desk", b ? 0.8 : 0.2));
      for (const id of SHOTS) await moves(`${id}: the shot's own camera, once the way in is over`, `.pocket-shot-${id} .pm-cam`, (b) => stageAt(page, `.pocket-shot-${id}`, b ? 1.7 : 1));
      await moves("04 the near cabinets pass faster", ".pocket-shot-archives .pm-near", (b) => stageAt(page, ".pocket-shot-archives", b ? 1.7 : 1));
      await moves("07 the last shot pulls back", ".pocket-finale-cam", (b) => rise(page, ".pocket-finale", b ? 0.45 : 0.15));
      // calibration: a shot's zoom stays in the 1× to 1.25× band, its nearer plane a little past it
      await stageAt(page, ".pocket-shot-archives", 2.2);
      const far = (await matrix(page, ".pocket-shot-archives .pm-cam")).a;
      expect(far).toBeGreaterThan(1.08);
      expect(far).toBeLessThanOrEqual(1.2001);
      expect((await matrix(page, ".pocket-shot-archives .pm-near")).a / far).toBeGreaterThan(1.03);
      // 07 pulls back instead: closer when the way in ends than when the shot leaves
      await stageAt(page, ".pocket-shot-epilogue", 1);
      const close = (await matrix(page, ".pocket-shot-epilogue .pm-cam")).a;
      await stageAt(page, ".pocket-shot-epilogue", 2.2);
      expect((await matrix(page, ".pocket-shot-epilogue .pm-cam")).a).toBeLessThan(close - 0.05);
      // 03: the computer is approached as it is reached
      await rise(page, ".pocket-crt", 0.1);
      const before = await page.locator(".pocket-crt-camera").evaluate((c) => getComputedStyle(c).scale);
      await rise(page, ".pocket-crt", 1);
      const after = await page.locator(".pocket-crt-camera").evaluate((c) => getComputedStyle(c).scale);
      expect(Number(before === "none" ? 1 : before)).toBeCloseTo(1, 3);
      expect(Number(after)).toBeCloseTo(1.11, 2);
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
      // walk the whole story in quarter screens; at each stop, every picture on screen must cover
      // its frame (half a pixel of rounding allowed). While a way in is playing that is the old
      // scene's painting; once it is over, and everywhere else, the chapter's own.
      const gaps = await page.evaluate(async () => {
        const out = [];
        const top = document.querySelector(".pocket-top").getBoundingClientRect().bottom;
        const max = document.documentElement.scrollHeight - innerHeight;
        const short = (inner, frame, name, y) => {
          const r = inner.getBoundingClientRect();
          const f = frame.getBoundingClientRect();
          if (f.bottom < top || f.top > innerHeight) return;
          const g = Math.max(r.left - f.left, r.top - f.top, f.right - r.right, f.bottom - r.bottom);
          if (g > 0.6) out.push(`${name} @${Math.round(y)}: ${g.toFixed(1)}px`);
        };
        for (let y = 0; y <= max; y += innerHeight * 0.25) {
          scrollTo({ top: y, behavior: "instant" });
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          for (const shot of document.querySelectorAll(".pocket-shot")) {
            const frame = shot.querySelector(".pocket-shot-frame");
            const through = shot.matches(":not(.pm-passed)") && shot.querySelector(".pm-from-wall")?.style.clipPath;
            if (!shot.matches(".pm-passed")) short(shot.querySelector(".pm-plate"), frame, `${shot.dataset.pmBridge}: way in`, y);
            // (a picture still held behind an opening is smaller than the frame by design)
            if (!through) for (const art of shot.querySelectorAll(".pm-world > .pocket-art")) short(art, frame, `${shot.dataset.pmBridge}: painting`, y);
          }
          short(document.querySelector(".pocket-desk .pm-plate"), document.querySelector(".pocket-desk-stage"), "desk", y);
          for (const art of document.querySelectorAll(".pocket-hero-cam > .pocket-art")) if (getComputedStyle(art.parentElement).display !== "none") short(art, document.querySelector(".pocket-hero"), "hero", y);
          short(document.querySelector(".pocket-finale-cam > .pocket-art"), document.querySelector(".pocket-finale-frame"), "finale", y);
          if (!document.querySelector(".pocket-crt.is-open")) short(document.querySelector(".pocket-crt-camera > .pocket-art"), document.querySelector(".pocket-crt"), "computer", y);
        }
        return out;
      });
      expect(gaps).toEqual([]);
    });

    test("the six ways in: each holds its stage, follows the scroll both ways, and ends on the chapter alone", async ({ page }) => {
      const errors = watchErrors(page);
      await ready(page);
      const bar = await headerBottom(page);
      for (const id of SHOTS) {
        const shot = `.pocket-shot-${id}`;
        const stageTop = () => page.evaluate((s) => document.querySelector(`${s} .pocket-shot-stage`).getBoundingClientRect().top, shot);
        await expect(page.locator(`${shot} .pm-from-wall`)).toHaveAttribute("src", PLATES[id]);
        // as the stage arrives: the old scene fills it, nothing of the new chapter has replaced it
        await stageAt(page, shot, 0);
        expect((await vars(page, shot))["--pm-pass"]).toBeLessThan(0.002);
        await expect(page.locator(shot)).not.toHaveClass(/pm-passed/);
        await expect(page.locator(`${shot} .pm-from`)).toBeVisible();
        expect(await gap(page, `${shot} .pm-plate`, `${shot} .pocket-shot-frame`), id).toBeLessThanOrEqual(0.6);
        expect(Math.abs((await stageTop()) - bar), id).toBeLessThanOrEqual(1);
        const start = await matrix(page, `${shot} .pm-plate`);
        // half way: the stage has not moved (the page has), the camera has, and stopped it stays put
        await stageAt(page, shot, 0.5);
        expect(Math.abs((await stageTop()) - bar), id).toBeLessThanOrEqual(1);
        expect((await vars(page, shot))["--pm-pass"]).toBeCloseTo(0.5, 2);
        const mid = await matrix(page, `${shot} .pm-plate`);
        expect(mid.a, id).toBeGreaterThan(start.a * 1.05); // closer
        expect(await gap(page, `${shot} .pm-plate`, `${shot} .pocket-shot-frame`), id).toBeLessThanOrEqual(0.6);
        await page.waitForTimeout(350);
        expect(await matrix(page, `${shot} .pm-plate`)).toEqual(mid);
        // through: only the chapter is left, its picture exactly its own frame, its title up
        await stageAt(page, shot, 1);
        await expect(page.locator(shot)).toHaveClass(/pm-passed/);
        await expect(page.locator(`${shot} .pm-from`)).toBeHidden();
        expect(await page.locator(`${shot} .pm-portal`).evaluate((p) => p.style.transform)).toBe("");
        expect(await gap(page, `${shot} .pm-cam .pocket-art`, `${shot} .pocket-shot-frame`), id).toBeLessThanOrEqual(0.6);
        expect(await page.locator(`${shot} .pocket-shot-title`).evaluate((t) => getComputedStyle(t).opacity)).toBe("1");
        await expect(page.locator(`${shot} .pocket-shot-title`)).toBeInViewport();
        // released: the stage scrolls on like any other picture
        await stageAt(page, shot, 1.3);
        expect(await stageTop()).toBeLessThan(bar - 50);
        // and back out again: the same frames in reverse
        await stageAt(page, shot, 0.5);
        expect(await matrix(page, `${shot} .pm-plate`)).toEqual(mid);
        await expect(page.locator(shot)).not.toHaveClass(/pm-passed/);
        await stageAt(page, shot, 0);
        expect(await matrix(page, `${shot} .pm-plate`)).toEqual(start);
      }
      // through an opening, the new picture is held behind it: small at first, never larger than life
      for (const id of ["origins", "evolution", "cinema", "epilogue"]) {
        await stageAt(page, `.pocket-shot-${id}`, 0.15);
        const held = await matrix(page, `.pocket-shot-${id} .pm-portal`);
        expect(held.a, id).toBeLessThanOrEqual(1);
        // (the far door and the cinema screen are wider than an upright stage: what is behind them is life size)
        if (id === "origins" || id === "cinema") expect(held.a, id).toBeLessThan(0.9);
        expect(held.a, id).toBeGreaterThan(0.02);
      }
      // 03 → 04 is a walk onto the same corridor: the old scene thins out over the new one at rest
      await stageAt(page, ".pocket-shot-archives", 0.9);
      const thin = await page.locator(".pocket-shot-archives .pm-plate").evaluate((p) => Number(p.style.opacity));
      expect(thin).toBeGreaterThan(0);
      expect(thin).toBeLessThan(1);

      // 04 → 05: both leaves of the far door turn on their own hinges, and shut again going back
      const leaves = () =>
        page.evaluate(() =>
          [...document.querySelectorAll(".pocket-shot-evolution .pm-leaf")].map((l) => ({
            turn: Number(/rotateY\(([-\d.]+)deg\)/.exec(l.style.transform)?.[1] ?? 0),
            hinge: parseFloat(getComputedStyle(l).transformOrigin),
            src: l.getAttribute("src"),
          })),
        );
      await stageAt(page, ".pocket-shot-evolution", 0.1);
      expect((await leaves()).map((l) => l.turn)).toEqual([0, 0]);
      await stageAt(page, ".pocket-shot-evolution", 0.3);
      const part = await leaves();
      expect(part[0].turn).toBeGreaterThan(8);
      expect(part[0].turn).toBeLessThan(89);
      expect(part[1].turn).toBe(-part[0].turn);
      await stageAt(page, ".pocket-shot-evolution", 0.55);
      const open = await leaves();
      expect(open.map((l) => l.turn)).toEqual([89, -89]);
      expect(open.map((l) => Math.round(l.hinge))).toEqual([433, 1100]); // each on its outer edge
      expect(new Set(open.map((l) => l.src))).toEqual(new Set([PLATES.evolution])); // the painting's own door
      await stageAt(page, ".pocket-shot-evolution", 0.1);
      expect((await leaves()).map((l) => l.turn)).toEqual([0, 0]);

      // 02 → 03: one painting of one desk, travelled left to right, on a stage of its own
      await expect(page.locator(".pocket-desk .pm-plate img")).toHaveAttribute("src", "/media/transitions/02-shared-desk.webp");
      const desk = [];
      for (const q of [0, 0.25, 0.5, 0.75, 1]) {
        await stageAt(page, ".pocket-desk", q);
        desk.push((await matrix(page, ".pocket-desk .pm-plate")).e);
        expect(await gap(page, ".pocket-desk .pm-plate", ".pocket-desk-stage")).toBeLessThanOrEqual(0.6);
        expect(Math.abs((await page.evaluate(() => document.querySelector(".pocket-desk-stage").getBoundingClientRect().top)) - bar)).toBeLessThanOrEqual(1);
      }
      for (let i = 1; i < desk.length; i++) expect(desk[i]).toBeLessThan(desk[i - 1] - 20); // always the same way
      expect(desk[0] - desk[4]).toBeGreaterThan(width * 0.9); // more than a screen of desk goes past
      await stageAt(page, ".pocket-desk", 0.25);
      expect((await matrix(page, ".pocket-desk .pm-plate")).e).toBe(desk[1]);
      expect(errors).toEqual([]);
    });

    test("fast scrolling, reversing and stopping mid-way never leave a broken frame", async ({ page }) => {
      const errors = watchErrors(page);
      await ready(page);
      const state = () =>
        page.evaluate(() =>
          [...document.querySelectorAll("[data-pm]")].map(
            (el) => `${el.className}|${["--pm", "--pm-in", "--pm-out", "--pm-pass", "--swing"].map((n) => el.style.getPropertyValue(n)).join(",")}|${el.querySelector(".pm-plate")?.style.transform ?? ""}|${el.querySelector(".pm-portal")?.style.transform ?? ""}`,
          ),
        );
      await stageAt(page, ".pocket-shot-evolution", 0.4);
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
      const bad = await page.evaluate(() =>
        [...document.querySelectorAll("[data-pm]")].flatMap((el) =>
          ["--pm", "--pm-in", "--pm-out", "--pm-pass", "--swing"].map((n) => [n, el.style.getPropertyValue(n)]).filter(([, v]) => v !== "" && !(Number(v) >= 0 && Number(v) <= 1)).map(([n, v]) => `${el.className} ${n}=${v}`),
        ),
      );
      expect(bad).toEqual([]);
      // a stage never traps the page: a real wheel/finger scroll carries straight through a hold
      await stageAt(page, ".pocket-shot-archives", 0.2);
      const y0 = await page.evaluate(() => scrollY);
      await page.mouse.wheel(0, 900);
      await page.mouse.wheel(0, -500);
      await settled(page);
      expect(Math.abs((await page.evaluate(() => scrollY)) - (y0 + 400))).toBeLessThan(40);
      expect(errors).toEqual([]);
    });
  });
}

test.describe("holding still", () => {
  test.use(phone(390, 844));
  test.setTimeout(80_000);

  test("stopped half way through the door for thirty seconds, then resumed in either direction", async ({ page }) => {
    const errors = watchErrors(page);
    await ready(page);
    const shot = ".pocket-shot-evolution";
    const frame = async () => ({
      plate: await matrix(page, `${shot} .pm-plate`),
      held: await matrix(page, `${shot} .pm-portal`),
      turn: await page.locator(`${shot} .pm-leaf`).first().evaluate((l) => l.style.transform),
      y: await page.evaluate(() => scrollY),
    });
    await stageAt(page, shot, 0.3);
    const stopped = await frame();
    expect(stopped.turn).toMatch(/rotateY\((1\d|2\d|3\d|4\d|5\d|6\d|7\d|8\d)(\.\d+)?deg\)/); // mid-swing
    await page.waitForTimeout(30_000);
    expect(await frame()).toEqual(stopped); // nothing drifted, nothing timed out, nothing reset
    await expect(page.locator(shot)).toHaveClass(/pm-live/);
    // on: the door finishes opening and the camera goes through
    await stageAt(page, shot, 1);
    await expect(page.locator(shot)).toHaveClass(/pm-passed/);
    // back: to the very same frame, then shut
    await stageAt(page, shot, 0.3);
    expect(await frame()).toEqual(stopped);
    await stageAt(page, shot, 0);
    expect(await page.locator(`${shot} .pm-leaf`).first().evaluate((l) => l.style.transform)).toBe("");
    expect(errors).toEqual([]);
  });
});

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
  // a box's place on its chapter's painting, as fractions of the painting
  const onArt = (page, shot, selector) =>
    page.evaluate(
      ([shot, sel]) => {
        const art = document.querySelector(`.pocket-shot-${shot} .pm-cam .pocket-art`).getBoundingClientRect();
        return [...document.querySelectorAll(`.pocket-shot-${shot} ${sel}`)].map((c) => {
          const r = c.getBoundingClientRect();
          return { left: (r.left - art.left) / art.width, right: (r.right - art.left) / art.width, top: (r.top - art.top) / art.height, bottom: (r.bottom - art.top) / art.height };
        });
      },
      [shot, selector],
    );

  test("dust, rain, heat, reels and water are alive on screen and confined to where they belong", async ({ page }) => {
    const errors = watchErrors(page);
    await ready(page);
    await page.waitForTimeout(400);
    // 01: dust across the shot, heat on the horizon, the scarf
    for (const n of await painted(page, ".pocket-hero .pocket-fx")) expect(n).toBeGreaterThan(50);
    expect(await page.locator(".pocket-hero .pocket-fx").count()).toBe(4);
    // 02: rain is drawn on the two window panes only
    await stageAt(page, ".pocket-shot-origins", 1);
    await page.waitForTimeout(400);
    for (const n of await painted(page, ".pocket-rain")) expect(n).toBeGreaterThan(50);
    const panes = await onArt(page, "origins", ".pocket-rain");
    expect(panes[0].left).toBeCloseTo(258 / 1080, 2);
    expect(panes[1].right).toBeCloseTo(974 / 1080, 2);
    for (const p of panes) expect(p.bottom).toBeCloseTo(488 / 1440, 2); // nothing below the sill
    // the page under the window is written on the notebook, and follows the page being read
    await expect(page.locator(".pocket-nb-page.is-left")).toHaveText("Education");
    await page.getByRole("group", { name: "Journal pages" }).getByRole("button", { name: "How I learn" }).tap();
    await expect(page.locator(".pocket-nb-page.is-left")).toHaveText("How I learn");
    await expect(page.locator(".pocket-journal-entry.is-leaving")).toHaveCount(1); // the old page swings over…
    await expect(page.locator(".pocket-journal-entry.is-leaving")).toHaveCount(0); // …and is gone
    await expect(page.locator(".pocket-journal-entry:visible")).toHaveCount(1);
    // 06: both reels turn, in place; dust hangs in the beam; the projection is on the painted screen
    await stageAt(page, ".pocket-shot-cinema", 1);
    const spin = () => page.locator(".pocket-reel-face").evaluateAll((l) => l.map((f) => getComputedStyle(f).transform));
    const s0 = await spin();
    await page.waitForTimeout(500);
    const s1 = await spin();
    expect(s1[0]).not.toBe(s0[0]);
    expect(s1[1]).not.toBe(s0[1]);
    expect((await painted(page, ".pocket-beam-dust"))[0]).toBeGreaterThan(30);
    const [screen] = await onArt(page, "cinema", ".pocket-projection");
    expect(screen.left).toBeCloseTo(0.23, 2);
    expect(screen.top).toBeCloseTo(0.246, 2);
    expect(screen.right - screen.left).toBeCloseTo(0.55, 2);
    // 07: the water moves, and only the water (between the far shore and the bow)
    await stageAt(page, ".pocket-shot-epilogue", 1);
    await page.waitForTimeout(400);
    expect((await painted(page, ".pocket-shot-epilogue .pocket-water"))[0]).toBeGreaterThan(500);
    const [water] = await onArt(page, "epilogue", ".pocket-water");
    expect(water.top).toBeCloseTo(856 / 1586, 2);
    expect(water.bottom).toBeCloseTo(1006 / 1586, 2);
    expect(errors).toEqual([]);
  });

  test("nothing runs off screen: one frame loop, live only where a scene is showing", async ({ page }) => {
    await ready(page);
    const live = () => page.evaluate(() => [...document.querySelectorAll(".pm-live")].map((e) => e.className.match(/pocket-(hero|shot-\w+|crt|desk|finale|timeline)/)?.[0]));
    expect(await live()).toEqual(["pocket-hero"]);
    // in the middle of the project files there is no painting on screen: nothing is live, the
    // shared loop has no atmosphere to draw, and every canvas has been wiped
    await under(page, "#file-on-file", 120);
    await page.waitForTimeout(200);
    expect(await live()).toEqual([]);
    const drawn = await page.locator("canvas[data-fx]").evaluateAll((list) =>
      list.filter((c) => {
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        for (let i = 3; i < d.length; i += 4) if (d[i]) return true;
        return false;
      }).length,
    );
    expect(drawn).toBe(0);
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
    // switching motion off in the menu stills everything at once: no stage holds, every shot is a
    // picture in the page; and the menu says plainly that motion is off. Back on resumes it.
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.getByRole("button", { name: "Chapters" }).tap();
    const reduce = page.getByRole("button", { name: /Reduce motion/i });
    await expect(reduce).toHaveAttribute("aria-pressed", "false");
    await reduce.tap();
    await expect(reduce).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("html")).not.toHaveClass(/pm-on/);
    expect(await live()).toEqual([]);
    expect(await page.evaluate(() => [...document.querySelectorAll(".pocket-main *")].filter((e) => getComputedStyle(e).position === "sticky").length)).toBe(0);
    expect(await page.locator("[data-pm]").evaluateAll((l) => l.filter((e) => e.style.getPropertyValue("--pm") !== "" || e.querySelector(".pm-plate")?.style.transform).length)).toBe(0);
    await reduce.tap();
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
    await expect(page.locator("html")).not.toHaveClass(/pm-on|enhanced/);
    await expect(page.locator(".pocket-shot-frame")).toHaveCount(5);
    // no stage holds, no way-in layer hides a chapter, no atmosphere is half-drawn, nothing is transformed
    expect(await page.evaluate(() => [...document.querySelectorAll(".pocket-main *")].filter((e) => getComputedStyle(e).position === "sticky").length)).toBe(0);
    expect(await page.evaluate(() => [...document.querySelectorAll(".pm-from, .pm-near, .pocket-fx, .pocket-glow, .pocket-reel")].filter((e) => getComputedStyle(e).display !== "none").length)).toBe(0);
    expect(await page.evaluate(() => [...document.querySelectorAll(".pm-cam, .pm-portal, .pm-plate, .pocket-hero-cam, .pocket-finale-cam")].filter((e) => getComputedStyle(e).transform !== "none").length)).toBe(0);
    for (const id of SHOTS) {
      await under(page, `.pocket-shot-${id}`);
      await expect(page.locator(`.pocket-shot-${id} .pm-cam .pocket-art`)).toBeVisible();
      await expect(page.locator(`.pocket-shot-${id} .pocket-shot-title`)).toBeInViewport();
      // a picture in the page, not a screen-high stage
      expect(await page.locator(`.pocket-shot-${id}`).evaluate((s) => s.offsetHeight / innerHeight)).toBeLessThan(0.95);
    }
    await under(page, ".pocket-desk");
    await expect(page.locator(".pocket-desk .pm-plate img")).toBeVisible();
    expect(await gap(page, ".pocket-desk .pm-plate img", ".pocket-desk-stage")).toBeLessThanOrEqual(0.6);
    await expect(page.locator(".pocket-finale-title")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2 })).toHaveCount(6);
  });
});

test("the stylesheet uses no CSS scroll timelines anywhere in the Pocket Cut", async ({ page }) => {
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
