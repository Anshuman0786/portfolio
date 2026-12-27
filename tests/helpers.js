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
