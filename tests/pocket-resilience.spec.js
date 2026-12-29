// Pocket Cut: one shell at a time (and what carries across a change of cut), failure modes,
// slow networks, the initial transfer budget, and measured web vitals.
import { test, expect } from "@playwright/test";
import { CHAPTERS, phone, watchErrors, scrollThrough, under, settled, arcade, powerOn, openGame, stageAt } from "./helpers.js";

const probe = (page) => page.evaluate(() => window.__unfinishedAudio?.());
const ids = (page, id) => page.evaluate((id) => document.querySelectorAll(`[id="${id}"]`).length, id);

test.describe("one cut at a time", () => {
  test("phone → wide → phone: same chapter, same link, sound carries on, no opening overlay, nothing doubled", async ({ browser }) => {
    const ctx = await browser.newContext(phone(390, 844));
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    const score = [];
    page.on("request", (r) => r.url().endsWith("/audio/score.mp3") && score.push(r.url()));
    await page.goto("/#file-sentinel-ai");
    await expect(page.locator("#file-sentinel-ai h3")).toBeInViewport();
    await page.getByRole("button", { name: "Sound off" }).tap();
    await expect.poll(async () => (await probe(page)).music, { timeout: 10000 }).toBe(true);

    // the window becomes wide: the film mounts in place of the Pocket Cut
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.locator(".film")).toBeVisible();
    await expect(page.locator(".pocket-shell")).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveClass(/pocket/);
    await expect(page.locator("html")).toHaveClass(/cine/);
    await expect(page.locator(".film-overlay[open]")).toHaveCount(0); // no new loader
    for (const id of CHAPTERS) expect(await ids(page, id), id).toBe(1);
    await expect(page).toHaveURL(/#file-sentinel-ai$/); // the hash is kept
    await expect(page.locator(".chapters-current")).toContainText("The Archives");
    let a = await probe(page);
    expect(a).toMatchObject({ on: true, state: "running", music: true });
    expect(a.voices).toBeLessThanOrEqual(2);
    await expect(page.locator(".topbar .sound-btn")).toHaveAttribute("aria-pressed", "true");
    // the Pocket Cut cleaned up after itself
    expect(await page.evaluate(() => [typeof window.__pocketArcade, document.documentElement.classList.contains("pocket-smooth")])).toEqual(["undefined", false]);

    // and back
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator(".pocket-shell")).toBeVisible();
    await expect(page.locator(".film, .stage, .film-overlay, .topbar")).toHaveCount(0);
    for (const id of CHAPTERS) expect(await ids(page, id), id).toBe(1);
    await expect(page.locator(".pocket-count")).toContainText("04 / 07");
    await expect(page.locator("#file-sentinel-ai h3")).toBeInViewport();
    await expect(page.getByRole("button", { name: "Sound on" })).toHaveAttribute("aria-pressed", "true");
    a = await probe(page);
    expect(a).toMatchObject({ on: true, state: "running" });
    expect(a.voices).toBeLessThanOrEqual(2);
    expect(score).toHaveLength(1); // one download, one score, across both changes
    expect((await arcade(page)).loops).toBe(0);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  test("a wide window that shrinks while the loading screen is up lands in the story, and widening again shows no overlay", async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.locator("#loading")).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator(".pocket-shell")).toBeVisible();
    await expect(page.locator("html")).not.toHaveClass(/intro-pending/, { timeout: 17000 });
    await expect(page.locator(".film-overlay, dialog[open]")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
    expect(await page.evaluate(() => getComputedStyle(document.body).overflowY)).not.toBe("hidden");
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.locator(".film")).toBeVisible();
    await expect(page.locator(".film-overlay[open]")).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveClass(/intro-pending/);
    expect(errors).toEqual([]);
  });

  test("rotating a phone keeps the Pocket Cut mounted (no remount, no loader, same place)", async ({ browser }) => {
    const ctx = await browser.newContext(phone(390, 844));
    const page = await ctx.newPage();
    await page.goto("/#evolution");
    // (the phone is turned once the page is running: before that nothing can keep its place, and
    // where the browser's own clamp leaves it depends only on how tall the story happens to be)
    await expect(page.locator("html")).toHaveClass(/pm-on/);
    await page.evaluate(() => (window.__shell = document.querySelector(".pocket-shell")));
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator("html")).toHaveClass(/pocket/);
    expect(await page.evaluate(() => document.querySelector(".pocket-shell") === window.__shell)).toBe(true);
    await expect(page.locator(".pocket-count")).toContainText("05 / 07");
    await expect(page).toHaveURL(/#evolution$/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.querySelector(".pocket-shell") === window.__shell)).toBe(true);
    await ctx.close();
  });

  test("tablets: upright reads the Pocket Cut in one column; on its side it plays the wide film", async ({ browser }) => {
    const ctx = await browser.newContext({ ...phone(768, 1024), deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.goto("/");
    await expect(page.locator(".pocket-shell")).toBeVisible();
    const col = await page.locator(".pocket-main").boundingBox();
    expect(col.width).toBeGreaterThanOrEqual(600);
    expect(col.width).toBeLessThanOrEqual(720);
    expect(Math.abs(col.x + col.width / 2 - 384)).toBeLessThanOrEqual(1); // centred
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(page.locator(".film")).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/cine/);
    await expect(page.locator(".pocket-shell")).toHaveCount(0);
    expect(errors).toEqual([]);
    await ctx.close();
  });
});

test.describe("when things fail", () => {
  test("wide screen: the film's own chunk fails to load, and the page drops to the complete no-JS layout", async ({ page }) => {
    await page.route(/\/assets\/ExperienceShell-.*\.js$/, (r) => r.fulfill({ status: 503, body: "" }));
    await page.goto("/");
    await expect(page.locator("html")).not.toHaveClass(/intro-pending|cine|(^|\s)js(\s|$)/, { timeout: 6500 });
    await expect(page.locator("h1")).toBeVisible();
    for (const name of ["Origins", "The Workshop", "The Archives", "Evolution", "Beyond the Code", "The story continues."])
      await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
    await expect(page.locator(".js-only:visible")).toHaveCount(0);
    await expect(page.locator(".pocket-shell")).toHaveCount(0);
  });

  test.describe("no JavaScript on a phone", () => {
    test.use({ ...phone(390, 844), javaScriptEnabled: false });
    test("the page is complete, readable HTML with the portrait hero", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("h1")).toContainText("Anshuman Nigam");
      for (const name of ["Origins", "The Workshop", "The Archives", "Evolution", "Beyond the Code", "The story continues."])
        await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
      for (const title of ["Preza.co.in", "SentinelAI", "Mini Search Engine"]) await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
      await expect(page.locator(".topbar").getByRole("link", { name: "Recruiter view" })).toBeVisible();
      // the hero is the phone painting; the wide plate and the separate figure are not fetched
      expect(await page.locator(".world-wanderer .plate-img").first().evaluate((i) => i.currentSrc)).toMatch(/\/media\/mobile\/wanderer\.webp$/);
      expect(await page.locator(".wanderer-figure img").evaluate((i) => i.currentSrc)).toMatch(/^data:image\/gif/);
    });
  });

  test.describe("on a phone", () => {
    test.use(phone(390, 844));

    for (const [what, pattern] of [
      ["the app bundle", /\/assets\/index-.*\.js$/],
      ["the Pocket Cut's own chunk", /\/assets\/PocketShell-.*\.js$/],
    ]) {
      test(`${what} fails to load: the prerendered story stays readable and usable`, async ({ page }) => {
        const pageErrors = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        await page.route(pattern, (r) => r.fulfill({ status: 503, body: "" }));
        await page.goto("/");
        await expect(page.locator(".pocket-shell")).toBeVisible();
        await expect(page.locator("html")).not.toHaveClass(/intro-pending|cine/);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        for (const id of CHAPTERS) expect(await ids(page, id), id).toBe(1);
        await expect(page.locator(".pocket-hero").getByRole("link", { name: "Recruiter view" })).toBeVisible();
        // every page of the notebook and every reel note is laid out when nothing can switch them
        if (what === "the app bundle") {
          await expect(page.locator(".pocket-notebook .nb-page:visible")).toHaveCount(6);
          await expect(page.locator(".pocket-reel-note:visible")).toHaveCount(4);
          await expect(page.locator(".js-only:visible")).toHaveCount(0);
        }
        // the dossiers are native <details>: they open without the app
        await page.locator("#file-preza .pocket-file-more > summary").scrollIntoViewIfNeeded();
        await page.locator("#file-preza .pocket-file-more > summary").tap();
        await expect(page.locator("#file-preza .pocket-file-body")).toBeVisible();
        // chapter links are plain anchors
        await page.goto("/#epilogue");
        await expect(page.locator("#epilogue-title")).toBeInViewport();
        expect(pageErrors).toEqual([]);
      });
    }

    test("slow paintings: the text is there at once, each scene holds its place, nothing shifts", async ({ page }) => {
      await page.route(/\/media\/(mobile|transitions)\/.*\.webp$/, async (route) => {
        await new Promise((r) => setTimeout(r, 1500));
        await route.continue();
      });
      await page.addInitScript(() => {
        window.__cls = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
        }).observe({ type: "layout-shift", buffered: true });
      });
      await page.goto("/", { waitUntil: "domcontentloaded" });
      // before any painting has arrived
      expect(await page.locator(".pocket-hero-art").evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(false);
      await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
      await expect(page.locator(".pocket-hero").getByRole("link", { name: /View projects/ })).toBeInViewport();
      await expect(page.locator(".pocket-hero-role")).toBeVisible();
      // unloaded scenes are a quiet hue at the right size: never white, never collapsed, no shimmer
      const frames = await page.evaluate(() =>
        [...document.querySelectorAll(".pocket-hero, .pocket-desk, .pocket-shot-frame, .pocket-crt")].map((f) => {
          const s = getComputedStyle(f);
          const [r, g, b] = s.backgroundColor.match(/\d+/g).map(Number);
          return { cls: f.className, h: f.getBoundingClientRect().height, lum: (r * 299 + g * 587 + b * 114) / 1000, anim: s.animationName };
        }),
      );
      expect(frames).toHaveLength(8);
      for (const f of frames) {
        expect(f.h, f.cls).toBeGreaterThan(200);
        expect(f.lum, f.cls).toBeLessThan(90);
        expect(f.lum, f.cls).toBeGreaterThan(15);
        expect(f.anim, f.cls).toBe("none");
      }
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      await scrollThrough(page, 0.6);
      await expect.poll(() => page.evaluate(() => [...document.querySelectorAll(".pocket-art")].every((i) => i.complete && i.naturalWidth > 0)), { timeout: 30000 }).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height); // the page never grew as art arrived
      expect(await page.evaluate(() => window.__cls)).toBeLessThanOrEqual(0.01);
    });

    test("paintings that never arrive: every chapter still reads, the computer still plays", async ({ page }) => {
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await page.route(/\/media\/(mobile|transitions)\/.*\.webp$/, (r) => r.abort());
      await page.goto("/");
      await scrollThrough(page, 0.8);
      for (const id of CHAPTERS) {
        await page.goto(`/#${id}`);
        await expect(page.locator(`#${id}`).getByRole("heading").first()).toBeInViewport();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await page.goto("/#workshop");
      await openGame(page, "Twin Signal");
      await page.locator(".pocket-crt-deck").getByRole("button", { name: "Start", exact: true }).tap();
      await expect.poll(async () => (await arcade(page)).status).toBe("playing");
      expect(pageErrors).toEqual([]);
    });

    test("going offline after the page has loaded: everything local keeps working", async ({ page, context }) => {
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await page.goto("/");
      await scrollThrough(page, 0.6);
      await expect.poll(() => page.evaluate(() => [...document.querySelectorAll(".pocket-art")].every((i) => i.complete && i.naturalWidth > 0)), { timeout: 15000 }).toBe(true);
      await context.setOffline(true);
      await stageAt(page, ".pocket-shot-origins", 1);
      await page.locator(".pocket-book-bar").getByRole("button", { name: "Next page" }).tap();
      await expect(page.locator(".pocket-book-count")).toHaveText("2 / 3");
      await under(page, "#file-preza");
      await page.locator("#file-preza .pocket-file-more > summary").tap();
      await expect(page.locator("#file-preza .pocket-file-body")).toBeVisible();
      await powerOn(page);
      await openGame(page, "Snake");
      await page.locator(".pocket-crt-deck").getByRole("button", { name: "Start", exact: true }).tap();
      await expect.poll(async () => (await arcade(page)).status).not.toBe("ready");
      // sound cannot be fetched: the toggle fails quietly and the story carries on
      await page.getByRole("button", { name: /^Sound/ }).tap();
      await page.waitForTimeout(600);
      await expect(page.locator(".pocket-shell")).toBeVisible();
      expect(pageErrors).toEqual([]);
      await context.setOffline(false);
    });
  });
});

// @measured: these time real frames and taps under a 4× CPU throttle, so they run by themselves
// (npm run test:e2e runs them last, on one worker), not beside seven other browsers.
test.describe("weight and speed (measured) @measured", () => {
  test.use(phone(390, 844));
  // timings are taken while other test workers share the CPU: allow a re-measure before failing
  test.describe.configure({ retries: 2 });

  test("first load on a phone: only what the phone shows is fetched", async ({ page }, info) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    const reqs = new Map();
    cdp.on("Network.requestWillBeSent", (e) => reqs.set(e.requestId, { url: e.request.url, priority: e.request.initialPriority, type: e.type, bytes: 0 }));
    cdp.on("Network.loadingFinished", (e) => reqs.has(e.requestId) && (reqs.get(e.requestId).bytes = e.encodedDataLength));
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const list = [...reqs.values()].map((r) => ({ ...r, path: new URL(r.url).pathname }));
    const paths = list.map((r) => r.path);
    // nothing of the wide film: not its paintings, not its code; and no audio before a tap
    expect(paths.filter((p) => p.includes("/media/desktop/"))).toEqual([]);
    expect(paths.filter((p) => /ExperienceShell/.test(p))).toEqual([]);
    expect(paths.filter((p) => /\.(mp3|gif)$/.test(p))).toEqual([]);
    expect(paths.filter((p) => /PocketShell-.*\.js$/.test(p))).toHaveLength(1);
    // the hero is fetched once, early, at high priority; the rest of the art is lazy
    const hero = list.filter((r) => r.path.endsWith("/mobile/wanderer.webp"));
    expect(hero).toHaveLength(1);
    expect(hero[0].priority).toBe("High");
    // after the hero only the next shots down the page start loading, lazily and at low priority
    // (how far ahead is the browser's own lazy-loading distance, at least 1.5 screens); the far
    // chapters wait until the reader gets near them
    const pocketArt = paths.filter((p) => /\/media\/(mobile|transitions)\//.test(p));
    for (const far of ["archives", "evolution", "cinema", "epilogue"]) expect(pocketArt).not.toContain(`/media/mobile/${far}.webp`);
    for (const r of list.filter((r) => /\/media\/(mobile|transitions)\//.test(r.path) && !r.path.endsWith("wanderer.webp"))) expect(r.priority, r.path).toBe("Low");
    const sum = (f) => list.filter(f).reduce((n, r) => n + r.bytes, 0);
    // fonts: the three faces in use and the notebook's handwriting (two weights), latin only
    const fonts = paths.filter((p) => p.endsWith(".woff2"));
    expect(fonts.length).toBeLessThanOrEqual(6);
    for (const f of fonts) expect(f).toMatch(/latin-(wght|400|500)-normal|caveat-latin-(400|700)/);
    expect(sum((r) => /caveat/.test(r.path))).toBeLessThan(120 * 1024);

    const kb = (n) => Math.round(n / 102.4) / 10;
    const report = {
      document: kb(sum((r) => r.type === "Document")),
      css: kb(sum((r) => r.path.endsWith(".css"))),
      js: kb(sum((r) => r.path.endsWith(".js"))),
      fonts: kb(sum((r) => r.path.endsWith(".woff2"))),
      "hero painting": kb(hero[0].bytes),
      "next shots (lazy, low priority)": kb(sum((r) => /\/media\/(mobile|transitions)\//.test(r.path) && !r.path.endsWith("wanderer.webp"))),
      total: kb(sum(() => true)),
      requests: list.length,
    };
    console.log("[pocket transfer KB]", JSON.stringify(report));
    info.annotations.push({ type: "transfer-kb", description: JSON.stringify(report) });
    expect(hero[0].bytes).toBeLessThan(200 * 1024);
    // critical path = everything the first screen needs (the lazy shots below it excluded), as
    // transferred (the server compresses text): the brief's budget is 600 KB
    const critical = sum((r) => !(/\/media\/(mobile|transitions)\//.test(r.path) && !r.path.endsWith("wanderer.webp")));
    console.log("[pocket critical KB]", kb(critical));
    expect(critical).toBeLessThan(600 * 1024);
  });

  test("web vitals on a throttled phone: LCP, CLS and tap latency", async ({ page }, info) => {
    test.setTimeout(120_000);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    // roughly a mid-range phone on 4G: 150 ms round trip, 4 Mbit/s down, CPU 4× slower
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (4 * 1024 * 1024) / 8, uploadThroughput: (1 * 1024 * 1024) / 8 });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.addInitScript(() => {
      window.__vitals = { lcp: 0, lcpEl: "", cls: 0, events: [] };
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) {
          window.__vitals.lcp = e.startTime;
          window.__vitals.lcpEl = e.element ? e.element.className || e.element.tagName : "";
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) if (!e.hadRecentInput) window.__vitals.cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((l) => {
        for (const e of l.getEntries())
          if (e.interactionId) window.__vitals.events.push({ name: e.name, d: e.duration, on: (e.target?.className || e.target?.tagName || "").toString().slice(0, 40) });
      }).observe({ type: "event", buffered: true, durationThreshold: 16 });
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const load = await page.evaluate(() => ({ ...window.__vitals, fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0 }));

    // a tour of taps, still under the CPU throttle
    await page.getByRole("button", { name: "Chapters" }).tap();
    await page.locator("#pocket-menu").getByRole("link", { name: /Origins/ }).tap();
    await settled(page);
    await stageAt(page, ".pocket-shot-origins", 1);
    await page.locator(".pocket-book-bar").getByRole("button", { name: "Next page" }).tap();
    await page.locator(".pocket-book-read").tap();
    await under(page, "#file-preza");
    await page.locator("#file-preza .pocket-file-more > summary").tap();
    await under(page, ".pocket-crt");
    await page.locator(".pocket-crt-power").tap();
    await expect(page.locator(".pocket-crt")).toHaveAttribute("data-power", "on", { timeout: 4000 });
    await page.locator(".pocket-os-grid button", { hasText: "Arcade" }).tap();
    await page.locator(".pocket-os-grid button", { hasText: "Retro Grand Prix" }).tap();
    await page.locator(".pocket-crt-deck").getByRole("button", { name: "Start", exact: true }).tap();
    await page.waitForTimeout(1500);
    await page.locator(".pocket-crt-deck").getByRole("button", { name: "Power off", exact: true }).tap();
    await under(page, ".pocket-reels", 300);
    await page.getByRole("group", { name: "Reels" }).getByRole("button", { name: "Analog cinema" }).tap();
    await scrollThrough(page, 0.5);
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => window.__vitals);
    const worst = after.events.reduce((m, e) => (e.d > m.d ? e : m), { name: "none", d: 0, on: "" });
    console.log("[pocket interactions]", JSON.stringify(after.events.filter((e) => e.name === "pointerdown" || e.name === "click").map((e) => `${e.name}:${e.on}:${e.d}`)));
    const report = {
      "FCP ms": Math.round(load.fcp),
      "LCP ms": Math.round(load.lcp),
      "LCP element": load.lcpEl,
      "CLS (load)": Number(load.cls.toFixed(4)),
      "CLS (whole tour)": Number(after.cls.toFixed(4)),
      "slowest interaction ms": worst.d,
      "slowest interaction": `${worst.name} on ${worst.on}`,
      interactions: after.events.length,
      throttle: "150ms RTT, 4Mbit/s, CPU 4x",
    };
    console.log("[pocket vitals]", JSON.stringify(report));
    info.annotations.push({ type: "vitals", description: JSON.stringify(report) });
    expect(load.lcp).toBeGreaterThan(0);
    expect(load.lcp).toBeLessThanOrEqual(2500);
    expect(after.cls).toBeLessThanOrEqual(0.1);
    expect(worst.d).toBeLessThanOrEqual(200);
  });

  test("scrolling the whole story with the game exited keeps frame times steady", async ({ page }, info) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.goto("/");
    await scrollThrough(page, 0.6); // everything decoded once
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    // a steady programmatic scroll through the document, timing every frame
    const stats = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const max = document.documentElement.scrollHeight - innerHeight;
          const deltas = [];
          let last = performance.now();
          let y = 0;
          const tick = (now) => {
            deltas.push(now - last);
            last = now;
            y += 28;
            scrollTo({ top: y, behavior: "instant" });
            if (y < max) requestAnimationFrame(tick);
            else {
              deltas.sort((a, b) => a - b);
              resolve({ frames: deltas.length, median: deltas[deltas.length >> 1], p95: deltas[Math.floor(deltas.length * 0.95)], worst: deltas.at(-1), long: deltas.filter((d) => d > 50).length });
            }
          };
          requestAnimationFrame(tick);
        }),
    );
    console.log("[pocket scroll frames, CPU 4x]", JSON.stringify(stats));
    info.annotations.push({ type: "scroll-frames", description: JSON.stringify(stats) });
    expect((await arcade(page)).loops).toBe(0); // no animation loop is running while reading
    expect(stats.p95).toBeLessThan(34); // 95 % of frames within two refreshes, even throttled
    expect(stats.long / stats.frames).toBeLessThan(0.02);
    // reading the story does not restyle the page per frame: the progress hairline is one element
    expect(await page.evaluate(() => document.querySelector(".pocket-shell").getAttribute("style"))).toBeNull();
  });
});
