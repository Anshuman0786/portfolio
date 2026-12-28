// The wide film's bridge shots: a painting made to join two chapters lies over the outgoing stage
// for the length of its seam. Each is there only while its seam plays, covers the frame whenever
// it is opaque, plays the same frame for the same scroll position in either direction, and leaves
// the incoming chapter exactly on its own shot. (02 → 03 and 04 → 05 in detail: geometry.spec.js.)
import { test, expect } from "@playwright/test";
import { watchErrors, skipIntro, scrollCalm } from "./helpers.js";

const seamAt = async (page, id, q) => {
  await scrollCalm(page);
  await page.evaluate(
    ([id, q]) => {
      const el = document.getElementById(id);
      const xin = Math.max(0, (-parseFloat(getComputedStyle(el).marginTop) || 0) - innerHeight);
      scrollTo({ top: el.getBoundingClientRect().top + scrollY + q * xin, behavior: "instant" });
    },
    [id, q],
  );
  await scrollCalm(page);
};
// [the chapter the seam leads into, the chapter it leaves, the bridge, its painting, a q at which it is the whole frame]
const SEAMS = [
  ["origins", "wanderer", "observatory", "01-observatory-doorway", 0.5],
  ["workshop", "origins", "desk", "02-shared-desk", 0.5],
  ["archives", "workshop", "arch", "03-archive-threshold", 0.5],
  ["evolution", "archives", "door", "04-archive-doors", 0.4],
  ["epilogue", "cinema", "screen", "06-cinema-screen", 0.5],
];

for (const [width, height] of [[1366, 768], [1920, 1080]]) {
  test.describe(`bridge shots at ${width}×${height}`, () => {
    test.use({ viewport: { width, height } });
    test.setTimeout(120_000); // five seams, each visited a dozen times

    test("each bridge is there only for its seam, covers the frame, and scrubs both ways", async ({ page }) => {
      const errors = watchErrors(page);
      await skipIntro(page);
      await page.goto("/");
      const look = (from, id) =>
        page.evaluate(
          ([from, id]) => {
            const layer = document.querySelector(`#${from} .bridge-${id}`);
            const art = layer.querySelector(".bridge-plate");
            const r = art.getBoundingClientRect();
            return {
              shown: getComputedStyle(layer).visibility === "visible" && layer.closest(".stage").dataset.vis !== "hidden" && layer.closest(".stage").dataset.vis !== "away",
              opacity: Number(getComputedStyle(layer).opacity),
              masked: !!layer.style.maskImage,
              covers: r.left <= 0.5 && r.top <= 0.5 && r.right >= innerWidth - 0.5 && r.bottom >= innerHeight - 0.5,
              pose: art.style.transform,
              src: art.querySelector("img").getAttribute("src"),
              loaded: art.querySelector("img").complete && art.querySelector("img").naturalWidth > 0,
            };
          },
          [from, id],
        );
      for (const [into, from, id, file, full] of SEAMS) {
        // before and after its seam it is not there at all
        await seamAt(page, into, 0);
        expect((await look(from, id)).shown, `${id} at 0`).toBe(false);
        // in the middle it is the whole frame, at full strength, its painting loaded
        await seamAt(page, into, full);
        const mid = await look(from, id);
        expect(mid, `${id} at ${full}`).toMatchObject({ shown: true, opacity: 1, masked: false, covers: true, loaded: true, src: `/media/transitions/${file}.webp` });
        // it moves with the scroll…
        await seamAt(page, into, full + 0.12);
        const later = await look(from, id);
        expect(later.pose, id).not.toBe(mid.pose);
        expect(later.covers, id).toBe(true);
        // …and the same position is the same frame, from either side
        await seamAt(page, into, full);
        expect((await look(from, id)).pose, id).toBe(mid.pose);
        // whenever it is opaque and unmasked it covers the frame, all the way through
        for (const q of [0.2, 0.3, 0.7, 0.85]) {
          await seamAt(page, into, q);
          const f = await look(from, id);
          if (f.shown && f.opacity === 1 && !f.masked) expect(f.covers, `${id} at ${q}`).toBe(true);
        }
        // the chapter arrived at is on its own shot: nothing clipped, masked or faded, no bridge left
        await seamAt(page, into, 1);
        expect((await look(from, id)).shown, `${id} at 1`).toBe(false);
        expect(await page.locator(`#${into} > .stage`).evaluate((s) => s.style.clipPath + s.style.maskImage + s.style.opacity + s.dataset.vis)).toBe("full");
      }
      expect(errors).toEqual([]);
    });

    test("what is seen through an opening is the next chapter, cut exactly to the opening", async ({ page }) => {
      const errors = watchErrors(page);
      await skipIntro(page);
      await page.goto("/");
      const incoming = (id) =>
        page.locator(`#${id} > .stage`).evaluate((s) => {
          const pts = (s.style.clipPath.match(/[-\d.]+px/g) ?? []).map(parseFloat);
          const xs = pts.filter((_, i) => i % 2 === 0);
          const ys = pts.filter((_, i) => i % 2 === 1);
          return { clip: s.style.clipPath, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), cx: (Math.max(...xs) + Math.min(...xs)) / 2, mask: s.style.maskImage };
        });
      // 01 → 02: the desk is behind the observatory's doorway, a tall opening, before it is the frame
      await seamAt(page, "origins", 0.56);
      const door = await incoming("origins");
      expect(door.clip).toMatch(/^polygon\(/);
      expect(door.h).toBeGreaterThan(door.w * 1.5);
      expect(door.mask).toBe(""); // not an iris of light any more: a doorway
      // 06 → 07: the lake is on the screen and nowhere else: a wide rectangle that only grows
      let last = 0;
      for (const q of [0.1, 0.3, 0.5, 0.7]) {
        await seamAt(page, "epilogue", q);
        const screen = await incoming("epilogue");
        expect(screen.clip, `q=${q}`).toMatch(/^polygon\(/);
        expect(screen.w, `q=${q}`).toBeGreaterThan(screen.h * 1.5);
        expect(screen.w, `q=${q}`).toBeGreaterThan(last);
        last = screen.w;
      }
      await seamAt(page, "epilogue", 0.99);
      expect((await incoming("epilogue")).clip).toBe(""); // the screen is larger than the frame: the lake is the frame
      // 03 → 04: the corridor is not cut to anything: it thins in over the bridge's own corridor,
      // with the two vanishing points together
      await seamAt(page, "archives", 0.86);
      const aisle = await page.evaluate(() => {
        const stage = document.querySelector("#archives > .stage");
        const world = new DOMMatrix(getComputedStyle(document.querySelector(".world-archives")).transform);
        const plate = new DOMMatrix(document.querySelector("#workshop .bridge-arch .bridge-plate").style.transform);
        return { opacity: Number(stage.style.opacity), clip: stage.style.clipPath, own: [world.a * 837.5 + world.e, world.a * 570 + world.f], bridge: [plate.a * 882 + plate.e, plate.a * 548 + plate.f] };
      });
      expect(aisle.clip).toBe("");
      expect(aisle.opacity).toBeGreaterThan(0);
      expect(aisle.opacity).toBeLessThan(1);
      expect(Math.hypot(aisle.own[0] - aisle.bridge[0], aisle.own[1] - aisle.bridge[1])).toBeLessThan(Math.max(innerWidthOf(page), 1) * 0.06);
      expect(errors).toEqual([]);
    });
  });
}
const innerWidthOf = (page) => page.viewportSize().width;
