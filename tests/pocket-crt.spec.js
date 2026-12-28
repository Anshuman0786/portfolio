// Pocket Cut: the workshop computer on a phone. One painted machine, one live screen, a camera
// that moves into the glass on a single tap, a terminal, and the four real games on touch
// controls. Read-only state comes from window.__pocketArcade (webdriver only).
import { test, expect } from "@playwright/test";
import { POCKET_SIZES, phone, watchErrors, under, settled, arcade, powerOn, openGame, touches, centre } from "./helpers.js";
import { person, skills, projects, socials } from "../src/content.js";
import { GAMES } from "../src/arcade/games/index.js";

const crt = (page) => page.locator(".pocket-crt");
const deck = (page) => page.locator(".pocket-crt-deck");
const btn = (page, name) => deck(page).getByRole("button", { name, exact: true });
const pad = (page, control) => page.locator(`.pocket-pad-btn[data-control="${control}"]`);
const frames = (page, n = 3) => page.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
const viewportBox = async (page, locator) => {
  const b = await locator.boundingBox();
  const top = await page.evaluate(() => document.querySelector(".pocket-top").getBoundingClientRect().bottom);
  const size = page.viewportSize();
  return { box: b, inside: b.x >= -0.5 && b.y >= top - 0.5 && b.x + b.width <= size.width + 0.5 && b.y + b.height <= size.height + 0.5 };
};
// how many distinct colours the picture has (a blank or unpainted canvas has one)
const colours = (page) =>
  page.locator(".pocket-crt-canvas").evaluate((c) => {
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    const set = new Set();
    for (let i = 0; i < d.length; i += 4 * 53) set.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return set.size;
  });
// a synthetic pointer event with a chosen id (for ownership and release paths)
const pointer = (locator, type, id) =>
  locator.evaluate((el, [type, id]) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", bubbles: true, cancelable: true, clientX: 5, clientY: 5 })), [type, id]);
const setHidden = (page, hidden) =>
  page.evaluate((h) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

for (const [width, height] of POCKET_SIZES) {
  const landscape = width > height;
  test.describe(`computer at ${width}×${height}`, () => {
    test.use(phone(width, height));

    test("one tap powers it on; all four games launch, run, hold, pause, restart and go back", async ({ page }) => {
      test.setTimeout(90_000);
      const errors = watchErrors(page);
      await page.goto("/#workshop");
      await under(page, ".pocket-crt");
      const docTop = (sel) => page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top + scrollY, sel);
      const skillsBefore = await docTop(".pocket-skills");
      await expect(crt(page)).toHaveAttribute("data-power", "off");

      await page.locator(".pocket-crt-power").tap();
      // powered at once, by that single tap: no standby, no second tap
      await expect(crt(page)).toHaveAttribute("data-power", /boot|on/, { timeout: 250 });
      await expect(crt(page)).toHaveClass(/is-open/);
      await expect(crt(page)).toHaveAttribute("data-power", "on", { timeout: 1500 });
      await settled(page);
      await expect(page.locator(".pocket-os-grid button")).toHaveText([/Terminal/, /Arcade/]);
      await expect(page.locator(".pocket-os-grid button").first()).toBeFocused();
      // the page below did not move when the machine opened (upright: the stage keeps its height)
      if (!landscape) expect(Math.abs((await docTop(".pocket-skills")) - skillsBefore)).toBeLessThanOrEqual(1);
      // the glass and its first control are on screen together
      expect((await viewportBox(page, page.locator(".pocket-crt-glass"))).inside).toBe(true);
      await expect(btn(page, "Power off")).toBeInViewport({ ratio: 1 });

      for (const g of GAMES) {
        await openGame(page, g.title);
        let a = await arcade(page);
        expect(a).toMatchObject({ view: "game", game: g.id, status: "ready", loops: 0 });
        const canvas = page.locator(".pocket-crt-canvas");
        expect((await viewportBox(page, canvas)).inside, `${g.title} canvas in view`).toBe(true);
        await expect(page.locator(".pocket-pad-btn")).toHaveCount(g.touch.length);
        for (const control of g.touch) {
          const v = await viewportBox(page, pad(page, control));
          expect(v.inside, `${g.title} ${control} in view`).toBe(true);
          expect(v.box.height).toBeGreaterThanOrEqual(44);
          expect(v.box.width).toBeGreaterThanOrEqual(44);
        }
        for (const name of ["Start", "Games", "Power off"]) await expect(btn(page, name)).toBeInViewport({ ratio: 1 });
        expect(await colours(page)).toBeGreaterThan(2); // the attract frame is drawn

        await btn(page, "Start").tap();
        await expect.poll(async () => (await arcade(page)).status).toBe("playing");
        expect((await arcade(page)).loops).toBe(1);
        await frames(page, 4);
        expect(await colours(page)).toBeGreaterThan(2);

        // a held control stays held (not a click) until the finger lifts
        const t = await touches(page);
        const control = g.touch[0];
        await t.start({ ...(await centre(pad(page, control))), id: 1 });
        await expect.poll(async () => (await arcade(page)).held).toEqual([control]);
        await page.waitForTimeout(250);
        a = await arcade(page);
        if (a.status === "playing") expect(a.held).toEqual([control]);
        await t.end();
        await expect.poll(async () => (await arcade(page)).held).toEqual([]);

        // Snake may already have met a wall: restart puts every game back in play
        await btn(page, "Restart").tap();
        await expect.poll(async () => (await arcade(page)).status).toBe("playing");
        expect((await arcade(page)).loops).toBe(1);
        await btn(page, "Pause").tap();
        await expect.poll(async () => (await arcade(page)).status).toBe("paused");
        const frozen = await arcade(page);
        expect(frozen.loops).toBe(0); // no loop at all while paused
        await page.waitForTimeout(200);
        expect((await arcade(page)).state).toEqual(frozen.state);
        await btn(page, "Resume").tap();
        await expect.poll(async () => (await arcade(page)).status).toBe("playing");
        expect((await arcade(page)).loops).toBe(1);
        await btn(page, "Games").tap();
        a = await arcade(page);
        expect(a).toMatchObject({ view: "arcade", loops: 0, state: null });
      }

      await btn(page, "Power off").tap();
      await expect(crt(page)).toHaveAttribute("data-power", "off");
      await expect(crt(page)).not.toHaveClass(/is-open/);
      await expect(page.locator(".pocket-crt-power")).toBeFocused(); // focus returns to the screen control
      expect((await arcade(page)).loops).toBe(0);
      if (!landscape) expect(Math.abs((await docTop(".pocket-skills")) - skillsBefore)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
  });
}

test.describe("activation and camera", () => {
  test.use(phone(390, 844));

  test("touch, mouse and keyboard each power it on with one action", async ({ page }) => {
    await page.goto("/#workshop");
    await under(page, ".pocket-crt");
    const power = page.locator(".pocket-crt-power");
    const on = async () => {
      await expect(crt(page)).toHaveAttribute("data-power", /boot|on/, { timeout: 250 });
      await expect(crt(page)).toHaveAttribute("data-power", "on", { timeout: 1500 });
      await expect(page.locator(".pocket-os-grid button")).toHaveCount(2);
    };
    const off = async () => {
      await btn(page, "Power off").tap();
      await expect(crt(page)).toHaveAttribute("data-power", "off");
      await page.waitForTimeout(750); // camera back
    };
    // a finger
    await power.tap();
    await on();
    await off();
    // a mouse: one click on the glass
    const c = await centre(power);
    await page.mouse.move(c.x - 30, c.y - 20);
    await page.mouse.move(c.x, c.y, { steps: 4 });
    await page.mouse.down();
    await page.mouse.up();
    await on();
    await off();
    // the keyboard: Enter, then Space
    await power.focus();
    await page.keyboard.press("Enter");
    await on();
    await page.keyboard.press("Escape"); // from the desktop, Escape powers off…
    await expect(crt(page)).toHaveAttribute("data-power", "off");
    await expect(power).toBeFocused(); // …and the focus is back on the screen control
    await page.keyboard.press("Space");
    await on();
  });

  test("a tap during the camera move is not needed and does no harm", async ({ page }) => {
    await page.goto("/#workshop");
    await under(page, ".pocket-crt");
    const c = await centre(page.locator(".pocket-crt-power"));
    await page.touchscreen.tap(c.x, c.y);
    await page.waitForTimeout(150);
    await page.touchscreen.tap(c.x, c.y); // an impatient second tap, mid-move
    await expect(crt(page)).toHaveAttribute("data-power", "on", { timeout: 1500 });
    await expect(page.locator(".pocket-os-grid button")).toHaveCount(2);
    expect((await arcade(page)).view).toBe("home");
  });

  test("the camera is one transformed wrapper; the glass stays registered with the painting; fully reversible", async ({ page }) => {
    await page.goto("/#workshop");
    await under(page, ".pocket-crt");
    const camera = page.locator(".pocket-crt-camera");
    const matrix = () => camera.evaluate((c) => { const m = new DOMMatrix(getComputedStyle(c).transform); return { a: m.a, d: m.d, e: m.e, f: m.f }; });
    const registered = async () => {
      const [img, glass] = await Promise.all([page.locator(".pocket-crt-camera img").boundingBox(), page.locator(".pocket-crt-glass").boundingBox()]);
      return { left: (glass.x - img.x) / img.width, top: (glass.y - img.y) / img.height, width: glass.width / img.width, height: glass.height / img.height, ratio: img.width / img.height };
    };
    const check = (r) => {
      expect(r.left).toBeCloseTo(0.173, 2);
      expect(r.top).toBeCloseTo(0.2805, 2);
      expect(r.width).toBeCloseTo(0.635, 2);
      expect(r.height).toBeCloseTo(0.27, 2);
      expect(r.ratio).toBeCloseTo(941 / 1672, 2); // the painting keeps its own ratio, never 9:16
    };
    const closed = await matrix();
    expect(closed.a).toBeCloseTo(0.704225, 4);
    check(await registered());
    // idle, the whole machine is in frame: the painting spans the stage exactly
    const stage = await crt(page).boundingBox();
    const img = await page.locator(".pocket-crt-camera img").boundingBox();
    expect(Math.abs(img.x - stage.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(img.width - stage.width)).toBeLessThanOrEqual(1);
    expect(await camera.evaluate((c) => getComputedStyle(c).transitionDuration)).toBe("0.68s");
    // nothing else between the glass and the page is transformed (hit-testing stays exact)
    const transformed = await page.locator(".pocket-crt-glass").evaluate((g) => {
      const out = [];
      for (let el = g; el && !el.classList.contains("pocket-main"); el = el.parentElement) if (getComputedStyle(el).transform !== "none") out.push(el.className);
      return out;
    });
    expect(transformed).toEqual(["pocket-crt-camera"]);

    await page.locator(".pocket-crt-power").tap();
    await expect(crt(page)).toHaveAttribute("data-power", "on", { timeout: 1500 });
    await page.waitForTimeout(100);
    const open = await matrix();
    expect(open.a).toBeCloseTo(1, 4);
    expect(open.f).toBeLessThan(0);
    check(await registered());
    // close up, the glass is centred in the stage and nearly fills its width
    const s2 = await crt(page).boundingBox();
    const glass = await page.locator(".pocket-crt-glass").boundingBox();
    expect(Math.abs(glass.x + glass.width / 2 - (s2.x + s2.width / 2))).toBeLessThanOrEqual(s2.width * 0.01);
    expect(glass.width / s2.width).toBeCloseTo(0.9017, 2);
    expect((glass.y + glass.height / 2 - s2.y) / s2.width).toBeCloseTo(0.415, 2);
    // a tap lands where it looks like it lands
    const target = page.locator(".pocket-os-grid button").nth(1);
    const p = await centre(target);
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("button")?.textContent, [p.x, p.y])).toContain("Arcade");

    await btn(page, "Power off").tap();
    await page.waitForTimeout(800);
    const back = await matrix();
    expect(back.a).toBeCloseTo(closed.a, 4);
    expect(back.f).toBeCloseTo(closed.f, 1);
    check(await registered());
  });

  test("powering on brings the machine under the header when it was only partly in view", async ({ page }) => {
    await page.goto("/#workshop");
    await under(page, ".pocket-crt", -260); // the top of the machine is above the header
    await page.locator(".pocket-crt-power").tap();
    await expect(crt(page)).toHaveAttribute("data-power", "on", { timeout: 1500 });
    await settled(page);
    expect((await viewportBox(page, page.locator(".pocket-crt-glass"))).inside).toBe(true);
    await expect(btn(page, "Power off")).toBeInViewport({ ratio: 1 });
    // …and the visitor is never trapped there: the page still scrolls away natively
    const before = await page.evaluate(() => scrollY);
    const t = await touches(page);
    const from = await centre(page.locator(".pocket-deck-help"));
    await t.start(from);
    for (let y = from.y - 30; y > from.y - 330; y -= 30) await t.move({ x: from.x, y });
    await t.end();
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 100);
  });
});

test.describe("terminal", () => {
  test.use(phone(390, 844));

  test("commands are tapped, answers come from the site's data, everything stays in the glass", async ({ page }) => {
    await page.goto("/#workshop");
    await powerOn(page);
    await page.locator(".pocket-os-grid button", { hasText: "Terminal" }).tap();
    const log = page.getByRole("log", { name: "Terminal output" });
    await expect(log).toBeVisible();
    await expect(log).toBeFocused();
    await expect(crt(page).locator("input, textarea")).toHaveCount(0); // no field: the phone keyboard never opens
    const chips = page.getByRole("group", { name: "Commands" });
    await chips.getByRole("button", { name: "whoami", exact: true }).tap();
    await expect(log).toContainText(`${person.name}: ${person.role}`);
    await expect(log).toContainText(person.availability);
    await chips.getByRole("button", { name: "skills", exact: true }).tap();
    for (const g of skills) await expect(log).toContainText(`[${g.group}]`);
    await expect(log).toContainText(skills[1].items.join(" · "));
    await chips.getByRole("button", { name: "projects", exact: true }).tap();
    for (const p of projects.filter((p) => p.featured)) await expect(log).toContainText(p.title);
    await chips.getByRole("button", { name: "contact", exact: true }).tap();
    await expect(log.getByRole("link", { name: person.email })).toHaveAttribute("href", `mailto:${person.email}`);
    await chips.getByRole("button", { name: "github", exact: true }).tap();
    await expect(log.getByRole("link", { name: /github\.com/ })).toHaveAttribute("href", socials.find((s) => s.label === "GitHub").href);
    // the log is inside the glass and scrolls there
    const [g, l] = await Promise.all([page.locator(".pocket-crt-glass").boundingBox(), log.boundingBox()]);
    expect(l.x).toBeGreaterThanOrEqual(g.x - 0.5);
    expect(l.y + l.height).toBeLessThanOrEqual(g.y + g.height + 0.5);
    expect(await log.evaluate((el) => el.scrollHeight > el.clientHeight && Math.abs(el.scrollTop + el.clientHeight - el.scrollHeight) < 2)).toBe(true);
    await chips.getByRole("button", { name: "clear", exact: true }).tap();
    await expect(log.locator(".pocket-tl-out")).toHaveCount(0);
    await btn(page, "Home").tap();
    expect((await arcade(page)).view).toBe("home");
    await expect(page.locator(".pocket-os-grid button").first()).toBeFocused();
  });
});

test.describe("arcade", () => {
  test.use(phone(390, 844));

  test("four real games in a 2×2 on the same screen", async ({ page }) => {
    await page.goto("/#workshop");
    await powerOn(page);
    await page.locator(".pocket-os-grid button", { hasText: "Arcade" }).tap();
    const picks = page.locator(".pocket-os-grid.is-games button");
    await expect(picks).toHaveCount(4);
    expect(await picks.evaluateAll((els) => els.map((e) => e.firstChild.textContent))).toEqual(["Snake", "Twin Signal", "Reel Breaker", "Retro Grand Prix"]);
    const boxes = await picks.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ x: Math.round(r.x), y: Math.round(r.y), w: r.width, h: r.height })));
    expect(new Set(boxes.map((b) => b.x)).size).toBe(2);
    expect(new Set(boxes.map((b) => b.y)).size).toBe(2);
    for (const b of boxes) {
      expect(b.w).toBeGreaterThanOrEqual(44);
      expect(b.h).toBeGreaterThanOrEqual(44);
    }
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    // every game uses the one screen: the same glass element holds each canvas in turn
    for (const g of GAMES) {
      await openGame(page, g.title);
      await expect(page.locator(".pocket-crt-glass > canvas")).toHaveCount(1);
      await expect(page.locator("canvas")).toHaveCount(1);
      await expect(page.locator(".pocket-crt-canvas")).toHaveAttribute("aria-label", new RegExp(`^${g.title} playfield`));
    }
    await expect(page).toHaveURL(/\/#workshop$/); // never another page
  });

  test("the picture is letterboxed in the glass and a touch maps to the right spot on the field", async ({ page }) => {
    await page.goto("/#workshop");
    await openGame(page, "Twin Signal");
    await btn(page, "Start").tap();
    await expect.poll(async () => (await arcade(page)).status).toBe("playing");
    const canvas = page.locator(".pocket-crt-canvas");
    expect(await canvas.evaluate((c) => getComputedStyle(c).objectFit)).toBe("contain");
    expect(await canvas.evaluate((c) => getComputedStyle(c).touchAction)).toBe("none");
    const box = await canvas.boundingBox();
    const scale = Math.min(box.width / 480, box.height / 360);
    const left = box.x + (box.width - 480 * scale) / 2;
    const top = box.y + (box.height - 360 * scale) / 2;
    const at = (lx, ly) => ({ x: left + lx * scale, y: top + ly * scale });
    const scrollBefore = await page.evaluate(() => scrollY);
    const t = await touches(page);
    const p1 = at(120, 90);
    await t.start(p1);
    await expect.poll(async () => (await arcade(page)).pointer.active).toBe(true);
    let ptr = (await arcade(page)).pointer;
    // the touch helper rounds to whole pixels: allow that much, in field units
    expect(Math.abs(ptr.x - (Math.round(p1.x) - left) / scale)).toBeLessThan(0.01);
    expect(Math.abs(ptr.y - (Math.round(p1.y) - top) / scale)).toBeLessThan(0.01);
    expect(Math.abs(ptr.x - 120)).toBeLessThan(1.5);
    expect(Math.abs(ptr.y - 90)).toBeLessThan(1.5);
    // dragging moves the tower toward the finger, and the page does not scroll under it
    const p2 = at(120, 300);
    for (let i = 1; i <= 6; i++) await t.move({ x: p1.x, y: p1.y + ((p2.y - p1.y) * i) / 6 });
    // (pointer moves are delivered with the next frame)
    await expect.poll(async () => Math.abs((await arcade(page)).pointer.y - 300)).toBeLessThan(1.5);
    await expect.poll(async () => (await arcade(page)).state.py).toBeGreaterThan(220);
    expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
    await t.end();
    await expect.poll(async () => (await arcade(page)).pointer.active).toBe(false);
    // the backing store follows the drawn size (sharp on a dense screen), still 4:3
    const store = await canvas.evaluate((c) => [c.width, c.height]);
    expect(store[0] / store[1]).toBeCloseTo(4 / 3, 2);
    expect(store[0]).toBeGreaterThanOrEqual(480);
  });

  test("Twin Signal and Reel Breaker: buttons hold, drag steers, Fire serves", async ({ page }) => {
    await page.goto("/#workshop");
    const t = await touches(page);
    await openGame(page, "Twin Signal");
    await btn(page, "Start").tap();
    const y0 = (await arcade(page)).state.py;
    await t.start({ ...(await centre(pad(page, "up"))), id: 1 });
    await expect.poll(async () => (await arcade(page)).state.py).toBeLessThan(y0 - 40);
    await t.end();
    const y1 = (await arcade(page)).state.py;
    await t.start({ ...(await centre(pad(page, "down"))), id: 1 });
    await expect.poll(async () => (await arcade(page)).state.py).toBeGreaterThan(y1 + 40);
    await t.end();
    await expect(page.locator(".pocket-deck-label")).toHaveText(/^You \d, CPU \d\.$/);

    await openGame(page, "Reel Breaker");
    expect((await arcade(page)).status).toBe("ready");
    // Fire on the pad starts the game and serves in one press
    await t.start({ ...(await centre(pad(page, "fire"))), id: 1 });
    await expect.poll(async () => (await arcade(page)).status).toBe("playing");
    await expect.poll(async () => (await arcade(page)).state.ball.stuck).toBe(false);
    await t.end();
    const x0 = (await arcade(page)).state.px;
    await t.start({ ...(await centre(pad(page, "left"))), id: 1 });
    await expect.poll(async () => (await arcade(page)).state.px).toBeLessThan(x0 - 60);
    await t.end();
    // drag on the glass: the paddle goes to the finger
    const box = await page.locator(".pocket-crt-canvas").boundingBox();
    await t.start({ x: box.x + box.width * 0.8, y: box.y + box.height * 0.6 });
    await expect.poll(async () => (await arcade(page)).state.px).toBeGreaterThan(300);
    await t.end();
    await expect(page.locator(".pocket-deck-label")).toHaveText(/^Score \d+\. Lives \d\. Reel 1 of 3\.$/);
  });

  test("Snake: arrows and flicks turn it; the wall ends the run cleanly", async ({ page }) => {
    await page.goto("/#workshop");
    await openGame(page, "Snake");
    // an arrow both starts the game and makes the first turn
    const t = await touches(page);
    await t.start({ ...(await centre(pad(page, "up"))), id: 1 });
    await expect.poll(async () => (await arcade(page)).status).toBe("playing");
    await expect.poll(async () => (await arcade(page)).state.dir).toBe("up");
    await t.end();
    // a flick on the glass turns it without scrolling the page
    const scrollBefore = await page.evaluate(() => scrollY);
    const c = await centre(page.locator(".pocket-crt-canvas"));
    await t.start(c);
    await t.move({ x: c.x - 20, y: c.y });
    await t.move({ x: c.x - 45, y: c.y + 3 });
    await t.end();
    await expect.poll(async () => (await arcade(page)).state.dir).toBe("left");
    expect(await page.evaluate(() => scrollY)).toBe(scrollBefore);
    // left until the wall
    await expect.poll(async () => (await arcade(page)).status, { timeout: 8000 }).toBe("lost");
    const a = await arcade(page);
    expect(a.loops).toBe(0);
    expect(a.held).toEqual([]);
    await expect(page.locator(".pocket-deck-label")).toHaveText(/^Game over\. Score \d+\.$/);
    await expect(deck(page).getByRole("status")).toHaveText(/^Snake: Game over\. Score \d+\.$/);
    await expect(btn(page, "Restart")).toHaveClass(/is-primary/);
    await expect(btn(page, "Restart")).toHaveCount(1);
    await expect(btn(page, "Pause")).toHaveCount(0);
  });
});

test.describe("Retro Grand Prix", () => {
  test.use(phone(390, 844));

  test("position, lap, damage and score are shown; steering holds; brake and steering work together", async ({ page }) => {
    await page.goto("/#workshop");
    await openGame(page, "Retro Grand Prix");
    await expect(pad(page, "down")).toHaveText("Brake");
    await expect(pad(page, "down")).toHaveAttribute("aria-label", "Hold: Brake");
    await expect(pad(page, "left")).toHaveAttribute("aria-label", "Hold: Left");
    await btn(page, "Start").tap();
    await expect(page.locator(".pocket-deck-label")).toHaveText(/^Position \d of 8\. Lap 1 of 3\. Damage \d of 3\. Score \d+\.$/);
    // throttle is automatic
    await expect.poll(async () => (await arcade(page)).state.speed).toBeGreaterThan(120);
    const t = await touches(page);
    const left = await centre(pad(page, "left"));
    const brake = await centre(pad(page, "down"));
    const right = await centre(pad(page, "right"));

    // hold left: the car keeps moving left for as long as the finger is down
    const x0 = (await arcade(page)).state.x;
    await t.start({ ...left, id: 1 });
    await expect.poll(async () => (await arcade(page)).held).toEqual(["left"]);
    await expect.poll(async () => (await arcade(page)).state.x).toBeLessThan(x0 - 25);
    // a second finger brakes while the first still steers
    await t.start({ ...left, id: 1 }, { ...brake, id: 2 });
    await expect.poll(async () => (await arcade(page)).held).toEqual(["down", "left"]);
    await expect.poll(async () => (await arcade(page)).state.speed).toBeLessThan(100);
    // lifting the steering finger keeps the brake
    await t.end({ ...left, id: 1 });
    await expect.poll(async () => (await arcade(page)).held).toEqual(["down"]);
    await t.end();
    await expect.poll(async () => (await arcade(page)).held).toEqual([]);
    // and the other way
    const x1 = (await arcade(page)).state.x;
    await t.start({ ...right, id: 1 });
    await expect.poll(async () => (await arcade(page)).state.x).toBeGreaterThan(x1 + 25);
    await t.end();

    // steering by dragging on the glass while braking with a button
    const box = await page.locator(".pocket-crt-canvas").boundingBox();
    await t.start({ x: box.x + box.width * 0.5, y: box.y + box.height * 0.7, id: 1 });
    await expect.poll(async () => (await arcade(page)).pointer.active).toBe(true);
    await t.start({ x: box.x + box.width * 0.5, y: box.y + box.height * 0.7, id: 1 }, { ...brake, id: 2 });
    await expect.poll(async () => (await arcade(page)).held).toEqual(["down"]);
    expect((await arcade(page)).pointer.active).toBe(true);
    await t.end();
    const a = await arcade(page);
    expect(a.held).toEqual([]);
    expect(a.pointer.active).toBe(false);
  });

  test("every way a press can end releases it: cancel, lost capture, blur, hidden tab", async ({ page }) => {
    await page.goto("/#workshop");
    await openGame(page, "Retro Grand Prix");
    await btn(page, "Start").tap();
    await expect.poll(async () => (await arcade(page)).status).toBe("playing");
    const t = await touches(page);
    const left = pad(page, "left");

    // the system cancels the touch (a call, a gesture)
    await t.start({ ...(await centre(left)), id: 1 });
    await expect.poll(async () => (await arcade(page)).held).toEqual(["left"]);
    await t.cancel();
    await expect.poll(async () => (await arcade(page)).held).toEqual([]);

    // capture is lost
    await pointer(left, "pointerdown", 41);
    expect((await arcade(page)).held).toEqual(["left"]);
    await pointer(left, "lostpointercapture", 41);
    expect((await arcade(page)).held).toEqual([]);

    // two fingers on one control: it stays held until both are up
    await pointer(left, "pointerdown", 51);
    await pointer(left, "pointerdown", 52);
    await pointer(left, "pointerup", 51);
    expect((await arcade(page)).held).toEqual(["left"]);
    await pointer(left, "pointerup", 52);
    expect((await arcade(page)).held).toEqual([]);
    // a stray release from a pointer that never pressed changes nothing
    await pointer(left, "pointerdown", 61);
    await pointer(left, "pointerup", 99);
    expect((await arcade(page)).held).toEqual(["left"]);

    // the window loses focus mid-press: inputs clear and the race pauses
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    let a = await arcade(page);
    expect(a.held).toEqual([]);
    expect(a.status).toBe("paused");
    expect(a.loops).toBe(0);
    await pointer(left, "pointerup", 61);

    // resuming starts clean: nothing held, time carries on from where it stopped
    const frozen = a.state.time;
    await page.waitForTimeout(300);
    await btn(page, "Resume").tap();
    await expect.poll(async () => (await arcade(page)).status).toBe("playing");
    a = await arcade(page);
    expect(a.held).toEqual([]);
    expect(a.state.time - frozen).toBeLessThan(0.25); // the 300ms spent paused was not simulated

    // the tab goes to the background
    await pointer(left, "pointerdown", 71);
    await setHidden(page, true);
    a = await arcade(page);
    expect(a.status).toBe("paused");
    expect(a.loops).toBe(0);
    expect(a.held).toEqual([]);
    await setHidden(page, false);
    await page.waitForTimeout(200);
    expect((await arcade(page)).status).toBe("paused"); // nothing resumes by itself
    await expect(page.locator(".pocket-deck-label")).toHaveText(/^Paused\. Position/);
  });

  test("a race is a race: laps count up or contact costs damage, and the result is announced once", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/#workshop");
    await openGame(page, "Retro Grand Prix");
    await btn(page, "Start").tap();
    // drive the centre line by dragging; rival traffic is real, so either the lap counter moves
    // or a touch of wheels costs a damage pip
    const box = await page.locator(".pocket-crt-canvas").boundingBox();
    const t = await touches(page);
    await t.start({ x: box.x + box.width * 0.5, y: box.y + box.height * 0.75 });
    const announced = new Set();
    await expect
      .poll(
        async () => {
          const a = await arcade(page);
          announced.add(await deck(page).getByRole("status").textContent());
          return a.status !== "playing" || a.state.lap >= 2 || a.state.damage >= 1;
        },
        { timeout: 60_000, intervals: [500] },
      )
      .toBe(true);
    const a = await arcade(page);
    expect(a.state.dist).toBeGreaterThan(500);
    expect(a.state.time).toBeGreaterThan(2);
    expect(a.state.rivals).toHaveLength(7);
    expect(a.state.pos).toBeGreaterThanOrEqual(1);
    expect(a.state.pos).toBeLessThanOrEqual(8);
    await expect(page.locator(".pocket-deck-label")).toHaveText(/(Position \d of 8\. Lap \d of 3\. Damage \d of 3\. Score \d+\.|Retired on lap|Chequered flag)/);
    // the live region speaks on events (started, paused, finished), not every frame
    expect(announced.size).toBeLessThanOrEqual(2);
    expect(await page.locator(".pocket-deck-status").evaluate((el) => el.closest("[aria-live]")?.getAttribute("aria-live") ?? "none")).toBe("none");
    await t.end();
  });
});

test.describe("keyboard", () => {
  test.use(phone(390, 844));

  test("standard keys work while the focus is in the machine, and nowhere else", async ({ page }) => {
    await page.goto("/#workshop");
    await openGame(page, "Retro Grand Prix");
    await expect(page.locator(".pocket-crt-canvas")).toBeFocused();
    await page.keyboard.press("Enter"); // Enter starts
    await expect.poll(async () => (await arcade(page)).status).toBe("playing");
    await page.keyboard.down("ArrowLeft");
    expect((await arcade(page)).held).toEqual(["left"]);
    await page.keyboard.down("s"); // WASD too; two keys at once
    expect((await arcade(page)).held).toEqual(["down", "left"]);
    await page.keyboard.up("ArrowLeft");
    expect((await arcade(page)).held).toEqual(["down"]);
    await page.keyboard.up("s");
    expect((await arcade(page)).held).toEqual([]);
    await page.keyboard.press("p");
    expect((await arcade(page)).status).toBe("paused");
    await page.keyboard.press("Space");
    await expect.poll(async () => (await arcade(page)).status).toBe("playing");
    // a pad button works from the keyboard as a hold as well
    await pad(page, "right").focus();
    await page.keyboard.down("Enter");
    expect((await arcade(page)).held).toEqual(["right"]);
    await page.keyboard.up("Enter");
    expect((await arcade(page)).held).toEqual([]);

    // outside the machine the same keys belong to the page
    await page.evaluate(() => document.activeElement.blur());
    const y = await page.evaluate(() => scrollY);
    await page.keyboard.down("ArrowLeft");
    await page.keyboard.press("ArrowDown");
    expect((await arcade(page)).held).toEqual([]);
    await page.keyboard.up("ArrowLeft");
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y); // the arrow scrolled the page

    // Escape climbs out one level at a time: game → arcade → desktop → off
    await page.locator(".pocket-crt-canvas").focus();
    await page.keyboard.press("Escape");
    expect(await arcade(page)).toMatchObject({ view: "arcade", loops: 0 });
    await page.keyboard.press("Escape");
    expect((await arcade(page)).view).toBe("home");
    await page.keyboard.press("Escape");
    await expect(crt(page)).toHaveAttribute("data-power", "off");
    await expect(page.locator(".pocket-crt-power")).toBeFocused();
  });

  test("the button that starts a game keeps the focus as it becomes Pause, Resume and Restart", async ({ page }) => {
    await page.goto("/#workshop");
    await openGame(page, "Twin Signal");
    const primary = deck(page).locator("button.is-primary");
    await primary.focus();
    await expect(primary).toHaveText("Start");
    await page.keyboard.press("Enter");
    await expect(primary).toHaveText("Pause");
    await expect(primary).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(primary).toHaveText("Resume");
    await expect(primary).toBeFocused();
    expect((await arcade(page)).status).toBe("paused");
    await page.keyboard.press("Space");
    await expect(primary).toHaveText("Pause");
    await expect(primary).toBeFocused();
    expect((await arcade(page)).loops).toBe(1);
  });

  test("Space fires where the game has a Fire, and pauses where it has not", async ({ page }) => {
    await page.goto("/#workshop");
    await openGame(page, "Reel Breaker");
    await page.keyboard.press("Space"); // starts
    await expect.poll(async () => (await arcade(page)).status).toBe("playing");
    await page.keyboard.press("Space"); // serves
    await expect.poll(async () => (await arcade(page)).state.ball.stuck).toBe(false);
    expect((await arcade(page)).status).toBe("playing");
    await openGame(page, "Twin Signal");
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await arcade(page)).status).toBe("playing");
    await page.keyboard.press("Space");
    expect((await arcade(page)).status).toBe("paused");
  });
});

test.describe("loop hygiene and scores", () => {
  test.use(phone(390, 844));

  test("never more than one animation loop, whatever is mashed; none when nothing is playing", async ({ page }) => {
    await page.goto("/#workshop");
    await powerOn(page);
    await page.evaluate(() => {
      window.__maxLoops = 0;
      window.__sampler = setInterval(() => (window.__maxLoops = Math.max(window.__maxLoops, window.__pocketArcade().loops)), 8);
    });
    for (const g of GAMES) {
      await openGame(page, g.title);
      await btn(page, "Start").tap();
      await btn(page, "Restart").tap();
      await btn(page, "Restart").tap();
      await btn(page, "Pause").tap();
      await btn(page, "Resume").tap();
      await btn(page, "Restart").tap();
      expect((await arcade(page)).loops).toBe(1);
      await btn(page, "Games").tap();
      expect((await arcade(page)).loops).toBe(0);
    }
    await openGame(page, "Snake");
    await btn(page, "Start").tap();
    await btn(page, "Power off").tap(); // straight from a running game
    expect((await arcade(page)).loops).toBe(0);
    expect(await page.evaluate(() => window.__maxLoops)).toBe(1);
  });

  test("a game scrolled out of sight pauses and stays paused", async ({ page }) => {
    await page.goto("/#workshop");
    await openGame(page, "Twin Signal");
    await btn(page, "Start").tap();
    await expect.poll(async () => (await arcade(page)).status).toBe("playing");
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await expect.poll(async () => (await arcade(page)).status).toBe("paused");
    expect((await arcade(page)).loops).toBe(0);
    await under(page, ".pocket-crt");
    await page.waitForTimeout(300);
    expect((await arcade(page)).status).toBe("paused");
    await expect(btn(page, "Resume")).toBeVisible();
  });

  test("best scores persist, use the wide film's keys, and show on both cuts", async ({ page, browser }) => {
    test.setTimeout(90_000);
    await page.goto("/#workshop");
    await page.evaluate(() => localStorage.setItem("unfinished.arcade.v1.snake", "7")); // set earlier, on any device layout
    await page.reload();
    await powerOn(page);
    await page.locator(".pocket-os-grid button", { hasText: "Arcade" }).tap();
    await expect(page.locator('.pocket-os-grid button[data-game="snake"] small')).toHaveText("Best 7");
    await expect(page.locator('.pocket-os-grid button[data-game="reel-breaker"] small')).toHaveText("Best 0");

    // earn a real score: serve, and let the ball knock a capsule loose
    await openGame(page, "Reel Breaker");
    await expect(page.locator(".pocket-deck-best")).toHaveText("Best 0");
    const t = await touches(page);
    await t.start({ ...(await centre(pad(page, "fire"))), id: 1 });
    await t.end();
    await expect.poll(async () => (await arcade(page)).score, { timeout: 20_000 }).toBeGreaterThan(0);
    await btn(page, "Games").tap(); // leaving keeps what the run reached
    const best = Number(await page.evaluate(() => localStorage.getItem("unfinished.arcade.v1.reel-breaker")));
    expect(best).toBeGreaterThan(0);
    await expect(page.locator('.pocket-os-grid button[data-game="reel-breaker"] small')).toHaveText(`Best ${best}`);
    // a worse run never lowers it
    await openGame(page, "Reel Breaker");
    await btn(page, "Start").tap();
    await btn(page, "Games").tap();
    expect(Number(await page.evaluate(() => localStorage.getItem("unfinished.arcade.v1.reel-breaker")))).toBe(best);
    // only the four production keys exist: no second set for the phone
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /arcade|best/i.test(k)).sort())).toEqual(["unfinished.arcade.v1.reel-breaker", "unfinished.arcade.v1.snake"]);

    // survives a reload
    await page.reload();
    await powerOn(page);
    await page.locator(".pocket-os-grid button", { hasText: "Arcade" }).tap();
    await expect(page.locator('.pocket-os-grid button[data-game="reel-breaker"] small')).toHaveText(`Best ${best}`);

    // and the wide film's arcade shows the same numbers
    const wide = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: await page.context().storageState() });
    const desk = await wide.newPage();
    await desk.addInitScript(() => sessionStorage.setItem("unfinished:v1:intro", "1"));
    await desk.goto("/#workshop");
    await desk.getByRole("button", { name: "Use the computer" }).click();
    await desk.locator(".os-icon", { hasText: "Arcade" }).click();
    await expect(desk.locator('.arcade-pick[data-game="reel-breaker"] .arcade-best')).toHaveText(`Best ${best}`);
    await expect(desk.locator('.arcade-pick[data-game="snake"] .arcade-best')).toHaveText("Best 7");
    await wide.close();
  });

  test("storage that refuses writes never breaks a game", async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("denied", "QuotaExceededError");
      };
    });
    await page.goto("/#workshop");
    await openGame(page, "Reel Breaker");
    await pad(page, "fire").tap(); // starts and serves
    await expect.poll(async () => (await arcade(page)).score, { timeout: 20_000 }).toBeGreaterThan(0);
    await btn(page, "Games").tap();
    // the run's score still shows for this visit; nothing was stored, nothing threw
    await expect(page.locator('.pocket-os-grid button[data-game="reel-breaker"] small')).toHaveText(/^Best [1-9]\d*$/);
    expect(await page.evaluate(() => localStorage.getItem("unfinished.arcade.v1.reel-breaker"))).toBeNull();
    expect(errors).toEqual([]);
  });
});

test.describe("a phone on its side", () => {
  test.use(phone(844, 390));

  test("glass and controls sit side by side, so a game is fully playable in the short screen", async ({ page }) => {
    await page.goto("/#workshop");
    await openGame(page, "Retro Grand Prix");
    await settled(page);
    const glass = await viewportBox(page, page.locator(".pocket-crt-glass"));
    expect(glass.inside).toBe(true);
    for (const control of ["left", "down", "right"]) {
      const v = await viewportBox(page, pad(page, control));
      expect(v.inside, control).toBe(true);
      expect(v.box.x).toBeGreaterThan(glass.box.x + glass.box.width); // beside the glass, not under it
      expect(v.box.height).toBeGreaterThanOrEqual(44);
    }
    await expect(btn(page, "Start")).toBeInViewport({ ratio: 1 });
    await btn(page, "Start").tap();
    const t = await touches(page);
    const x0 = (await arcade(page)).state.x;
    await t.start({ ...(await centre(pad(page, "right"))), id: 1 });
    await expect.poll(async () => (await arcade(page)).state.x).toBeGreaterThan(x0 + 20);
    await t.end();
    // rotating upright mid-game keeps the machine on and the game paused or playing, never lost
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator(".pocket-shell")).toBeVisible();
    const a = await arcade(page);
    expect(a.power).toBe("on");
    expect(a.game).toBe("retro-grand-prix");
    expect(a.loops).toBeLessThanOrEqual(1);
    await expect(page.locator(".pocket-crt-canvas")).toBeVisible();
  });
});
