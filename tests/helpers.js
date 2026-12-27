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

/** Skip the film leader (as a returning visitor in the same session would). */
export async function skipIntro(page) {
  await page.addInitScript(() => {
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
