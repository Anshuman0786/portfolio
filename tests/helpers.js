// Shared test helpers.
export const VERIFIED_EXTERNAL = new Set([
  "https://preza.co.in/",
  "https://github.com/Anshuman0786",
  "https://github.com/Anshuman0786/Sentinal-AI",
  "https://github.com/Anshuman0786/Snake-Game",
  "https://www.linkedin.com/in/anshuman-nigam-a857562b4/",
  "https://leetcode.com/u/anshuman_2007/",
  "https://www.hackerrank.com/profile/anshumannigam40",
]);
export const EMAIL = "anshumannigam40@gmail.com";
export const CHAPTERS = ["wanderer", "origins", "workshop", "archives", "evolution", "cinema", "epilogue"];

/**
 * Open the page with no loading screen in front of it: for tests of everything else, which act on
 * the page the moment it has loaded. (The loading screen has its own tests: phase2-cinematic and
 * world3d.) The session flag is what a visitor already in the story carries.
 */
export async function skipIntro(page) {
  await page.addInitScript(() => {
    window.__unfinishedNoLoading = true;
    try {
      sessionStorage.setItem("unfinished:v1:intro", "1");
    } catch {
      /* ignore */
    }
  });
}

/** Collect page errors, console errors and failed responses. */
export function watchErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
  page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  return errors;
}

/** Scroll through the whole document so lazy images load and every scene runs. */
export async function scrollThrough(page, step = 0.5) {
  await page.evaluate(async (step) => {
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y <= h; y += innerHeight * step) {
      scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
  }, step);
}

/** Resolve once the page has stopped scrolling (anchor jumps and land nudges settle first). */
export const scrollCalm = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        let last = -1;
        let calm = 0;
        const tick = () => {
          // the film's playhead eases after the scroll position: calm means both have stopped
          const play = window.__unfinishedPlayhead?.() ?? scrollY;
          calm = scrollY === last && Math.abs(play - scrollY) < 0.5 ? calm + 1 : 0;
          last = scrollY;
          if (calm >= 4) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );

/** Scroll (instantly) to scene `id` at timeline time `t` (mirrors motion/timeline sceneY). */
export async function sceneAt(page, id, t) {
  await scrollCalm(page);
  await page.evaluate(
    ([id, t]) => {
      const el = document.getElementById(id);
      const xin = (e) => (e ? Math.max(0, (-parseFloat(getComputedStyle(e).marginTop) || 0) - innerHeight) : 0);
      const next = el.nextElementSibling?.classList.contains("scene") ? el.nextElementSibling : null;
      const top = el.getBoundingClientRect().top + scrollY;
      const dur = el.offsetHeight - innerHeight - xin(el) - xin(next);
      scrollTo({ top: top + xin(el) + t * dur, behavior: "instant" });
    },
    [id, t],
  );
  await scrollCalm(page);
}

/** Walk up to the workshop CRT, use it (camera moves into the glass), wait for the desktop. */
export async function openComputer(page) {
  await page.goto("/#workshop");
  await sceneAt(page, "workshop", 0.3);
  await page.getByRole("button", { name: "Use the computer" }).click();
  await page.locator(".os-icons").waitFor({ timeout: 8000 });
}

/** openComputer, then start the Terminal program. */
export async function openTerminal(page) {
  await openComputer(page);
  await page.locator(".os-icon", { hasText: "Terminal" }).click();
  await page.locator("#terminal-input").waitFor();
}

// ─── Pocket Cut (phones, upright tablets) ───────────────────────────────────────────────────
/** The brief's device sizes: five phones, a tablet held upright, a phone on its side. */
export const POCKET_SIZES = [
  [320, 568],
  [360, 800],
  [390, 844],
  [412, 915],
  [430, 932],
  [768, 1024],
  [844, 390],
];

/** Context options for a touch device of that size. */
// `screen` matches the viewport, as on a real handset: the browser's early media-query pass (which
// decides the <link rel="preload" media> fetches) reads the device size before the page lays out.
export const phone = (width = 390, height = 844) => ({ viewport: { width, height }, screen: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

/** Read-only state of the Pocket Cut's computer (src/components/pocket/PocketCRT.jsx). */
export const arcade = (page) => page.evaluate(() => window.__pocketArcade?.());

/** Scroll at once so `selector` sits just under the sticky header (`gap` px lower). */
export const under = (page, selector, gap = 0) =>
  page.evaluate(
    ([s, g]) => {
      const el = document.querySelector(s);
      const top = document.querySelector(".pocket-top").getBoundingClientRect().bottom;
      scrollTo({ top: el.getBoundingClientRect().top + scrollY - top - g, behavior: "instant" });
    },
    [selector, gap],
  );

/** Wait until the page has stopped scrolling (smooth chapter jumps, bring-into-view). */
export const settled = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        let last = -1;
        let calm = 0;
        const tick = () => {
          calm = scrollY === last ? calm + 1 : 0;
          last = scrollY;
          if (calm >= 6) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );

/** Power the Pocket Cut's computer on with one tap and wait for its desktop. */
export async function powerOn(page) {
  await under(page, ".pocket-crt");
  await page.locator(".pocket-crt-power").tap();
  await page.locator('.pocket-crt[data-power="on"]').waitFor();
  await settled(page);
}

/** powerOn, then Arcade, then the named game (left at its Start screen). */
export async function openGame(page, title) {
  if ((await arcade(page))?.power !== "on") await powerOn(page);
  if ((await arcade(page)).view === "game") await page.getByRole("button", { name: "Games", exact: true }).tap();
  if ((await arcade(page)).view !== "arcade") await page.locator(".pocket-os-grid button", { hasText: "Arcade" }).tap();
  await page.locator(".pocket-os-grid button", { hasText: title }).tap();
  await page.locator(".pocket-crt-canvas").waitFor();
}

/** Real touch input through the browser (multi-touch capable): returns start/move/end helpers.
 *  start/move take every finger that is down; end takes the fingers to lift (none = all of them). */
export async function touches(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, points) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), id: p.id ?? 0, radiusX: 4, radiusY: 4, force: 1 })) });
  return {
    start: (...points) => send("touchStart", points),
    move: (...points) => send("touchMove", points),
    end: (...lifted) => send("touchEnd", lifted),
    cancel: () => send("touchCancel", []),
  };
}

/** Centre of an element, in viewport pixels. */
export const centre = async (locator) => {
  const b = await locator.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

// ─── seams of the wide film ─────────────────────────────────────────────────────────────────
export const SEAMS = [
  ["wanderer", "origins"],
  ["origins", "workshop"],
  ["workshop", "archives"],
  ["archives", "evolution"],
  ["evolution", "cinema"],
  ["cinema", "epilogue"],
];

/** Scroll position where the seam into scene `id` is at progress q (from the real scene geometry). */
export const seamY = (page, id, q) =>
  page.evaluate(
    ([id, q]) => {
      const el = document.getElementById(id);
      const xin = Math.max(0, (-parseFloat(getComputedStyle(el).marginTop) || 0) - innerHeight);
      return Math.round(el.getBoundingClientRect().top + scrollY + xin * q);
    },
    [id, q],
  );

/** Jump (instantly) so the seam into `id` is at progress q, and wait for the camera to rest. */
export async function seamAt(page, id, q) {
  const y = await seamY(page, id, q);
  await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
  await scrollCalm(page);
}

/** What the reel is showing right now (read-only). */
export const reel = (page) =>
  page.evaluate(() => ({
    y: Math.round(scrollY),
    play: Math.round(window.__unfinishedPlayhead?.() ?? -1),
    focus: document.documentElement.dataset.focus || "story",
    cine: document.documentElement.classList.contains("cine"),
    dialogs: document.querySelectorAll("dialog[open]").length,
    bodyLocked: getComputedStyle(document.body).overflowY === "hidden" || getComputedStyle(document.documentElement).overflowY === "hidden",
    // stages that are really painted: displayed, visible, not fully transparent, not clipped to nothing
    shown: [...document.querySelectorAll(".scene > .stage")]
      .filter((st) => {
        const cs = getComputedStyle(st);
        return cs.display !== "none" && cs.visibility !== "hidden" && Number(cs.opacity) > 0.02 && !/inset\(50%/.test(cs.clipPath);
      })
      .map((st) => st.parentElement.id),
    reel: window.__unfinishedReel?.() ?? null,
  }));

/** Count animation frames the page produces in `ms` (a dead main thread or scheduler gives ~0). */
export const framesIn = (page, ms = 400) =>
  page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        let n = 0;
        const t0 = performance.now();
        const f = () => (n++, performance.now() - t0 < ms ? requestAnimationFrame(f) : resolve(n));
        requestAnimationFrame(f);
      }),
    ms,
  );

// ─── Pocket Cut camera (tests/pocket-motion*.spec.js) ───────────────────────────────────────
/** Put the top of `selector` a fraction `rise` of the way from the bottom of the screen (0) to the header (1). */
export const rise = async (page, selector, r) => {
  await page.evaluate(
    ([sel, r]) => {
      const el = document.querySelector(sel);
      const top = document.querySelector(".pocket-top").getBoundingClientRect().bottom;
      scrollTo({ top: scrollY + el.getBoundingClientRect().top - (innerHeight - r * (innerHeight - top)), behavior: "instant" });
    },
    [selector, r],
  );
  await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
};
/** Open the story and wait for the camera (pocketMotion.js) to be running. */
export const pocketCamera = async (page) => {
  await page.goto("/");
  await page.waitForSelector("html.pm-on", { state: "attached" });
};
export const matrix = (page, selector) =>
  page.locator(selector).evaluate((el) => {
    const m = new DOMMatrix(getComputedStyle(el).transform);
    return { a: +m.a.toFixed(4), d: +m.d.toFixed(4), e: +m.e.toFixed(2), f: +m.f.toFixed(2) };
  });
export const pmVars = (page, selector) =>
  page.locator(selector).evaluate((el) => Object.fromEntries(["--pm", "--pm-in", "--pm-out", "--pm-pass", "--swing"].map((n) => [n, Number(el.style.getPropertyValue(n) || NaN)])));

/**
 * Put a Pocket Cut bridge stage at progress q of its hold: 0 as its stage reaches the header, 1 as
 * the frame's travel past it is used up; above 1, that many travels beyond the release.
 */
export const stageAt = async (page, selector, q) => {
  await page.evaluate(
    ([sel, q]) => {
      const el = document.querySelector(sel);
      const stage = el.querySelector(".pocket-shot-stage, .pocket-desk-stage");
      const top = document.querySelector(".pocket-top").getBoundingClientRect().bottom;
      scrollTo({ top: scrollY + el.getBoundingClientRect().top - top + q * (el.offsetHeight - stage.offsetHeight), behavior: "instant" });
    },
    [selector, q],
  );
  await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
};
