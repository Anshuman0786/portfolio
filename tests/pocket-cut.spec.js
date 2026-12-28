// Pocket Cut: the phone edition. Layout at every device size, navigation, each scene's content,
// accessibility, audio, reduced motion. The computer and its four games are in pocket-crt.spec.js;
// loading, switching cuts and performance are in pocket-resilience.spec.js.
import { test, expect } from "@playwright/test";
import { CHAPTERS, EMAIL, VERIFIED_EXTERNAL, POCKET_SIZES, phone, watchErrors, scrollThrough, under, settled, touches } from "./helpers.js";
import { film, journal, talk, projects, milestones, interests, skills, person, socials, pocket, about } from "../src/content.js";

const headerBottom = (page) => page.evaluate(() => document.querySelector(".pocket-top").getBoundingClientRect().bottom);
const topOf = (page, sel) => page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top, sel);

for (const [width, height] of POCKET_SIZES) {
  test.describe(`layout at ${width}×${height}`, () => {
    test.use(phone(width, height));

    test("the Pocket Cut is the one mounted shell: real text at once, no overlay, no pinned film", async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto("/");
      const html = page.locator("html");
      await expect(html).toHaveClass(/pocket/);
      await expect(html).not.toHaveClass(/cine|portrait|intro-pending/);
      await expect(page.locator("#root")).toHaveAttribute("data-shell", "pocket");
      await expect(page.locator(".pocket-shell")).toHaveCount(1);
      await expect(page.locator(".film, .stage, .film-overlay, .reel-bar, .topbar")).toHaveCount(0);
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      const h1 = page.getByRole("heading", { level: 1 });
      await expect(h1).toContainText("Unfinished");
      await expect(h1).toContainText(person.name);
      // who he is, what he does and the three things most visitors want, before any interaction
      await expect(page.locator(".pocket-hero-role")).toContainText(person.role);
      await expect(page.locator(".pocket-hero-pitch")).toHaveText(person.pitch);
      await expect(page.locator(".pocket-hero")).toContainText(person.availability);
      const hero = page.locator(".pocket-hero");
      await expect(hero.getByRole("link", { name: /View projects/ })).toBeInViewport();
      await expect(hero.getByRole("link", { name: "Résumé" })).toHaveAttribute("href", "/media/documents/anshuman-nigam-resume.pdf");
      await expect(hero.getByRole("link", { name: "Résumé" })).toBeInViewport();
      await expect(hero.getByRole("link", { name: "Contact", exact: true })).toHaveAttribute("href", "#epilogue");
      // none of the hero's words are clipped by its box, at any size
      expect(await hero.evaluate((h) => h.scrollHeight - h.clientHeight)).toBeLessThanOrEqual(1);
      await expect(page.locator(".pocket-hero").getByRole("link", { name: "Recruiter view" })).toHaveAttribute("href", "/recruiter/");
      await expect(page.locator(".pocket-top")).toBeInViewport();
      // one of each chapter anchor, in order, and no id used twice anywhere
      expect(await page.evaluate(() => [...document.querySelectorAll(".pocket-scene")].map((s) => s.id))).toEqual(CHAPTERS);
      const dupes = await page.evaluate(() => {
        const seen = new Map();
        for (const el of document.querySelectorAll("[id]")) seen.set(el.id, (seen.get(el.id) || 0) + 1);
        return [...seen].filter(([, n]) => n > 1).map(([id]) => id);
      });
      expect(dupes).toEqual([]);
      // the body scrolls natively: nothing locks it
      expect(await page.evaluate(() => [getComputedStyle(document.body).overflowY, getComputedStyle(document.documentElement).overflowY])).not.toContain("hidden");
      expect(errors).toEqual([]);
    });

    test("whole story: no horizontal overflow, every painting loads at its own ratio, nothing under the gesture bar", async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto("/");
      await scrollThrough(page, 0.6);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await expect
        .poll(() => page.evaluate(() => [...document.querySelectorAll(".pocket-art")].filter((i) => !(i.complete && i.naturalWidth > 0)).map((i) => i.getAttribute("src"))), { timeout: 15000 })
        .toEqual([]);
      const art = await page.evaluate(() =>
        [...document.querySelectorAll(".pocket-art")].map((i) => ({
          name: i.getAttribute("src").split("/").pop(),
          attr: `${i.getAttribute("width")}x${i.getAttribute("height")}`,
          natural: `${i.naturalWidth}x${i.naturalHeight}`,
          alt: i.getAttribute("alt"),
        })),
      );
      // the seven portrait paintings (close shots and nearer planes reuse the same files)
      expect([...new Set(art.map((a) => a.name))].sort()).toEqual(["archives.webp", "cinema.webp", "epilogue.webp", "evolution.webp", "origins.webp", "wanderer.webp", "workshop.webp"]);
      for (const a of art) expect(a.attr, a.name).toBe(a.natural); // declared size is the real size: no layout shift
      // each chapter's painting is described once; its other uses are scenery (empty alt)
      for (const name of new Set(art.map((a) => a.name))) expect(art.filter((a) => a.name === name && a.alt.length > 20), name).toHaveLength(1);
      // the five paintings that join chapters: all loaded by now, at their real size, undescribed
      const plates = await page.evaluate(() => [...document.querySelectorAll(".pm-plate img")].map((i) => ({ name: i.getAttribute("src").split("/").pop(), ok: i.complete && i.naturalWidth === Number(i.getAttribute("width")), alt: i.alt })));
      expect([...new Set(plates.map((p) => p.name))].sort()).toEqual(["01-observatory-doorway.webp", "02-shared-desk.webp", "03-archive-threshold.webp", "04-archive-doors.webp", "06-cinema-screen.webp", "evolution.webp"]);
      for (const p of plates) expect(p, p.name).toMatchObject({ ok: true, alt: "" });
      // the last link clears the bottom edge with room to spare
      await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
      const last = await page.locator(".pocket-credits-links a").last().boundingBox();
      expect(last.y + last.height).toBeLessThanOrEqual(height - 12);
      expect(errors).toEqual([]);
    });

    test("touch targets are at least 44px and text sizes stay readable", async ({ page }) => {
      await page.goto("/");
      await scrollThrough(page, 1);
      const small = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll(".pocket-shell a, .pocket-shell button, .pocket-shell summary, .pocket-shell input:not([type=hidden]), .pocket-shell textarea")) {
          if (el.closest("[hidden], .pocket-hp") || el.classList.contains("pocket-hp") || el.classList.contains("skip-link")) continue;
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) continue; // not rendered (inside a closed file)
          if (r.height < 43.5 || r.width < 43.5) out.push(`${el.tagName} "${el.textContent.trim().slice(0, 30)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
        }
        return out;
      });
      expect(small).toEqual([]);
      const tiny = await page.evaluate(() => {
        const out = new Set();
        const walk = document.createTreeWalker(document.querySelector(".pocket-shell"), NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          if (!n.textContent.trim()) continue;
          const el = n.parentElement;
          if (el.closest(".sr-only, [hidden], .pocket-sound")) continue;
          const size = parseFloat(getComputedStyle(el).fontSize);
          if (size < 11) out.add(`${el.className || el.tagName} ${size}px`);
        }
        return [...out];
      });
      expect(tiny).toEqual([]);
      // form fields are 16px or more, so iOS does not zoom the page on focus
      const fields = await page.evaluate(() => [...document.querySelectorAll(".pocket-shell input, .pocket-shell textarea")].filter((f) => !f.classList.contains("pocket-hp")).map((f) => parseFloat(getComputedStyle(f).fontSize)));
      expect(fields.length).toBeGreaterThanOrEqual(3);
      for (const size of fields) expect(size).toBeGreaterThanOrEqual(16);
    });

    test("every chapter anchor lands its chapter under the header and names it", async ({ page }) => {
      for (const [i, id] of CHAPTERS.entries()) {
        await page.goto(`/#${id}`);
        await page.waitForSelector("html.pm-on", { state: "attached" });
        const bar = await headerBottom(page);
        // a chapter link lands on the chapter itself: its stage right under the header with the
        // way in already over (the workshop: its heading, just past the desk)
        const landing = id === "wanderer" ? "#wanderer" : id === "workshop" ? ".pocket-workshop .pocket-heading" : `#${id} .pocket-shot-stage`;
        expect(Math.abs((await topOf(page, landing)) - bar), id).toBeLessThanOrEqual(2);
        if (id !== "wanderer" && id !== "workshop") await expect(page.locator(`#${id} .pocket-shot`)).toHaveClass(/pm-passed/);
        await expect(page.locator(".pocket-count")).toContainText(`${film.chapters[i].no} / 07`);
        await expect(page.locator(".pocket-count .sr-only")).toHaveText(`Chapter ${i + 1} of 7: ${film.chapters[i].label}`);
        await expect(page.locator(`#${id}`).getByRole("heading", { level: i === 0 ? 1 : 2 })).toBeVisible();
      }
    });
  });
}

test.describe("navigation", () => {
  test.use(phone(390, 844));

  test("chapter menu: a disclosure with all seven chapters and the recruiter view", async ({ page }) => {
    await page.goto("/");
    const button = page.getByRole("button", { name: "Chapters" });
    const menu = page.locator("#pocket-menu");
    await expect(menu).toBeHidden();
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await button.tap();
    await expect(menu).toBeVisible();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(menu.locator("ol a")).toHaveCount(7);
    for (const c of film.chapters) await expect(menu.getByRole("link", { name: new RegExp(c.label) })).toHaveAttribute("href", `#${c.id}`);
    await expect(menu.getByRole("link", { name: /Recruiter view/ })).toHaveAttribute("href", "/recruiter/");
    await expect(menu.locator('a[aria-current="location"]')).toHaveText(/The Wanderer/);
    await expect(page.locator("dialog[open]")).toHaveCount(0); // not a modal: the page behind stays reachable

    // Escape closes and gives the focus back to the button
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();

    // a tap outside closes
    await button.tap();
    await expect(menu).toBeVisible();
    await page.touchscreen.tap(300, 330); // the open sky of the painting
    await expect(menu).toBeHidden();

    // choosing a chapter closes the menu and goes there
    await button.tap();
    await menu.getByRole("link", { name: /Evolution/ }).tap();
    await expect(menu).toBeHidden();
    await expect(page).toHaveURL(/#evolution$/);
    await settled(page);
    expect(Math.abs((await topOf(page, "#evolution .pocket-shot-stage")) - (await headerBottom(page)))).toBeLessThanOrEqual(2);
    await expect(page.locator("#evolution .pocket-shot")).toHaveClass(/pm-passed/);
    await expect(page.locator(".pocket-count")).toContainText("05 / 07");
    await button.tap();
    await expect(menu.locator('a[aria-current="location"]')).toHaveText(/Evolution/);
  });

  test("reading on updates the chapter, the progress line and the address; back to the top clears it", async ({ page }) => {
    await page.goto("/");
    const progress = () => page.locator(".pocket-progress span").evaluate((b) => new DOMMatrix(getComputedStyle(b).transform).a);
    expect(await progress()).toBe(0);
    await page.touchscreen.tap(195, 500); // a first touch: the deep-link hold ends
    await under(page, "#archives", 200);
    await expect(page.locator(".pocket-count")).toContainText("04 / 07");
    await expect(page).toHaveURL(/#archives$/);
    const mid = await progress();
    expect(mid).toBeGreaterThan(0.2);
    expect(mid).toBeLessThan(0.8);
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await expect(page.locator(".pocket-count")).toContainText("07 / 07");
    await expect(page).toHaveURL(/#epilogue$/);
    expect(await progress()).toBe(1);
    await page.locator(".pocket-credits").getByRole("link", { name: /Back to the beginning/ }).tap();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(page.locator(".pocket-count")).toContainText("01 / 07");
    // history was replaced while reading, not flooded: Back leaves the site's chapters behind
    expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(3);
  });

  test("hero: the work is one tap away; the story continues below", async ({ page }) => {
    await page.goto("/");
    await page.locator(".pocket-hero").getByRole("link", { name: /View projects/ }).tap();
    await expect(page).toHaveURL(/#archives$/);
    await settled(page);
    await expect(page.locator("#archives-title")).toBeInViewport();
    await page.locator(".pocket-brand").tap();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await page.locator(".pocket-hero").getByRole("link", { name: /Read the story/ }).tap();
    await settled(page);
    await expect(page.locator("#origins-title")).toBeInViewport();
  });

  test("recruiter view: same URL, straight from the menu, and back to the story", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Chapters" }).tap();
    await page.locator("#pocket-menu").getByRole("link", { name: /Recruiter view/ }).tap();
    await expect(page).toHaveURL(/\/recruiter\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(person.name);
    await expect(page.locator("[id^=project-]")).toHaveCount(9);
    await expect(page.locator(".pocket-shell")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.getByRole("link", { name: "Back to the film", exact: true }).click();
    await expect(page.locator(".pocket-shell")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("?view=recruiter still redirects on a phone", async ({ page }) => {
    await page.goto("/?view=recruiter");
    await expect(page).toHaveURL(/\/recruiter\/$/);
  });

  test("shared project links land on that file, opening it if it is one of the listed ones", async ({ page }) => {
    // a featured file is already laid out in the page: the link lands on it
    await page.goto("/#file-sentinel-ai");
    await expect(page.locator("#file-sentinel-ai h3")).toBeInViewport();
    await expect(page.locator(".pocket-count")).toContainText("04 / 07");
    await expect(page).toHaveURL(/#file-sentinel-ai$/); // the link is kept, not rewritten to #archives
    // the wide film's index anchor exists here too
    await page.goto("/#file-on-file");
    await expect(page.getByRole("heading", { name: "Also on file" })).toBeInViewport();
    // a listed file opens when it is the target, on load and on a hash change (back/forward, a link)
    const listed = projects.find((p) => !p.featured);
    await page.goto(`/#file-${listed.slug}`);
    await expect(page.locator(`#file-${listed.slug}`)).toHaveAttribute("open", "");
    await expect(page.locator(`#file-${listed.slug} summary`)).toBeInViewport();
    const other = projects.filter((p) => !p.featured)[1];
    await page.evaluate((id) => (location.hash = `#${id}`), `file-${other.slug}`);
    await expect(page.locator(`#file-${other.slug}`)).toHaveAttribute("open", "");
    await expect(page.locator(`#file-${other.slug} summary`)).toBeInViewport();
  });

  test("keyboard: skip link, visible focus, tab order reaches the story", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toHaveText("Skip to content");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement.closest("main") !== null)).toBe(true);
    const ring = await page.evaluate(() => {
      const s = getComputedStyle(document.activeElement);
      return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
    });
    expect(ring.style).not.toBe("none");
    expect(ring.width).toBeGreaterThanOrEqual(2);
  });
});

test.describe("structure and accessibility", () => {
  test.use(phone(390, 844));

  test("landmarks, one h1, a heading per chapter, labelled sections", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("banner")).toHaveCount(1);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("contentinfo")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const h2 = await page.locator(".pocket-shell h2").allTextContents();
    expect(h2).toHaveLength(6);
    for (const [i, c] of film.chapters.slice(1).entries()) expect(h2[i], c.id).toContain(c.label);
    for (const id of CHAPTERS) {
      const labelled = await page.locator(`#${id}`).getAttribute("aria-labelledby");
      await expect(page.locator(`#${labelled}`)).toHaveCount(1);
    }
    // the ways in (the doorway, the far door, the photograph, the screen, the cabinet, the desk) are
    // scenery, not chapters: hidden from assistive tech, their pictures undescribed
    const scenery = await page.evaluate(() => [...document.querySelectorAll(".pm-from, .pocket-desk, .pm-near")].map((e) => ({ hidden: e.closest('[aria-hidden="true"]') !== null, alts: [...e.querySelectorAll("img")].map((i) => i.alt) })));
    expect(scenery).toHaveLength(7);
    for (const s of scenery) {
      expect(s.hidden).toBe(true);
      expect(s.alts.join("")).toBe("");
    }
  });

  test("every control has a name; every field has a label", async ({ page }) => {
    await page.goto("/");
    const unnamed = await page.evaluate(() =>
      [...document.querySelectorAll(".pocket-shell button, .pocket-shell a")]
        .filter((el) => !(el.getAttribute("aria-label") || el.textContent.trim()))
        .map((el) => el.outerHTML.slice(0, 80)),
    );
    expect(unnamed).toEqual([]);
    await expect(page.getByLabel("Or ask in your own words")).toHaveCount(1);
    await expect(page.getByLabel("Your name")).toHaveCount(1);
    await expect(page.getByLabel("Message")).toHaveCount(1);
  });

  test("text scaled to 200% still fits the phone", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    await scrollThrough(page, 0.8);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    for (const name of ["Chapters", /Sound/]) {
      const box = await page.getByRole("button", { name }).first().boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
    }
    // the timeline still reads one card per row, unclipped
    await under(page, ".pocket-timeline");
    const cards = await page.locator(".pocket-note").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.right]));
    for (const [l, r] of cards) {
      expect(l).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(390);
    }
  });
});

test.describe("02 Origins", () => {
  test.use(phone(390, 844));

  test("journal: three pages on plain buttons, full text, a clear selected state", async ({ page }) => {
    await page.goto("/#origins");
    const tabs = page.getByRole("group", { name: "Journal pages" });
    await expect(tabs.getByRole("button")).toHaveText(journal.map((j) => j.title));
    await expect(page.locator(".pocket-notebook")).toContainText(about.body[0]);
    for (const pg of journal) {
      await tabs.getByRole("button", { name: pg.title }).tap();
      await expect(tabs.getByRole("button", { name: pg.title })).toHaveAttribute("aria-pressed", "true");
      await expect(tabs.locator('[aria-pressed="true"]')).toHaveCount(1);
      const entry = page.locator(".pocket-journal-entry.is-current");
      await expect(entry).toHaveCount(1);
      for (const line of pg.lines) await expect(entry).toContainText(line);
      await expect(page.locator(".pocket-journal-entry:visible")).toHaveCount(1);
    }
    // no horizontal gesture is needed or offered
    expect(await page.locator(".pocket-notebook").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await expect(page.locator(".pocket-notebook").getByRole("button", { name: /pencil|eraser/i })).toHaveCount(0);
  });

  test("Talk to me: every written question answers from the site's own data", async ({ page }) => {
    await page.goto("/#origins");
    const talkSection = page.locator(".pocket-talk");
    await expect(talkSection).toContainText("not a live chat");
    await expect(talkSection).toContainText("not an AI");
    await expect(talkSection).toContainText("Nothing you type leaves this page");
    const answer = page.locator(".pocket-answer");
    await expect(answer).toHaveText("Pick a question to begin.");
    await expect(talkSection.locator(".pocket-questions button")).toHaveText(talk.topics.map((t) => t.q));
    // anything that could carry a question away (paintings further down may still be loading)
    const requests = [];
    page.on("request", (r) => !["image", "font"].includes(r.resourceType()) && requests.push(r.url()));
    for (const t of talk.topics) {
      await talkSection.getByRole("button", { name: t.q, exact: true }).tap();
      await expect(talkSection.getByRole("button", { name: t.q, exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(talkSection.locator('.pocket-questions [aria-pressed="true"]')).toHaveCount(1);
      const turn = answer.locator(".pocket-answer-turn").last();
      await expect(turn.locator(".pocket-answer-q")).toHaveText(t.q);
      for (const line of t.a) await expect(turn).toContainText(line);
      if (t.link) await expect(turn.getByRole("link")).toHaveAttribute("href", t.link.href);
      else await expect(turn.getByRole("link")).toHaveCount(0);
    }
    // a conversation, in order: every question asked is still there with its answer
    await expect(answer.locator(".pocket-answer-q")).toHaveText(talk.topics.map((t) => t.q));
    await expect(answer).toHaveAttribute("role", "log");
    // and a real person is one tap away for anything else
    await expect(talkSection.getByRole("link", { name: "Write to me directly" })).toHaveAttribute("href", `mailto:${EMAIL}`);
    expect(requests).toEqual([]); // prepared answers: nothing is fetched or sent
  });

  test("a typed question is matched locally; one the notebook can't answer becomes an email draft", async ({ page }) => {
    await page.goto("/#origins");
    const input = page.getByLabel("Or ask in your own words");
    const ask = page.locator(".pocket-ask").getByRole("button", { name: "Ask" });
    const answer = page.locator(".pocket-answer");
    await expect(ask).toBeDisabled();
    await input.fill("which tech stack do you use?");
    await ask.tap();
    await expect(answer.locator(".pocket-answer-q").last()).toHaveText("which tech stack do you use?");
    await expect(answer).toContainText(`${skills[0].group}: ${skills[0].items.join(", ")}.`);
    await expect(input).toHaveValue("");
    await expect(page.locator('.pocket-questions [aria-pressed="true"]')).toHaveCount(0); // typed, not one of the chips

    const requests = [];
    page.on("request", (r) => !["image", "font"].includes(r.resourceType()) && requests.push(r.url()));
    await input.fill("what is your favourite colour & why?");
    await input.press("Enter");
    await expect(answer).toContainText(talk.fallback);
    const mail = answer.locator(".pocket-answer-turn").last().getByRole("link", { name: "Send this question by email" });
    const href = await mail.getAttribute("href");
    expect(href.startsWith(`mailto:${EMAIL}?subject=`)).toBe(true);
    expect(decodeURIComponent(href.split("&body=")[1])).toBe("what is your favourite colour & why?");
    expect(requests).toEqual([]);
  });
});

test.describe("04 Archives", () => {
  test.use(phone(390, 844));

  test("every featured project is readable as it lies; the rest are a list that opens in the page", async ({ page }) => {
    await page.goto("/#archives");
    const featured = projects.filter((p) => p.featured);
    const rest = projects.filter((p) => !p.featured);
    await expect(page.locator(".pocket-file")).toHaveCount(projects.length); // the count is content.js's, not a constant
    expect(await page.locator(".pocket-file").evaluateAll((els) => els.map((e) => e.id))).toEqual(projects.map((p) => `file-${p.slug}`));
    await expect(page.locator(".pocket-files .pocket-cue")).toContainText(`${featured.length} featured files, ${rest.length} more on file`);
    for (const p of featured) {
      const file = page.locator(`#file-${p.slug}`);
      expect(await file.evaluate((el) => el.tagName)).toBe("ARTICLE"); // not an accordion: nothing to open first
      // title, what it is, role, summary, result, stack and links are all visible straight away
      await expect(file.getByRole("heading", { level: 3 })).toHaveText(p.title);
      await expect(file.locator("> .pocket-file-meta")).toHaveText(p.status ? `${p.kind} · ${p.status}` : p.kind);
      await expect(file.locator("> .pocket-file-role")).toContainText(p.role);
      await expect(file.getByText(p.summary, { exact: true })).toBeVisible();
      if (p.outcome) await expect(file.locator("> .pocket-file-result")).toContainText(p.outcome);
      for (const t of p.tech) await expect(file.locator("> .pocket-stack")).toContainText(t);
      // links only where content.js records one, and real ones
      const hrefs = await file.locator("> .pocket-file-links a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      expect(hrefs).toEqual([p.live, p.github].filter(Boolean));
      for (const h of hrefs) expect(VERIFIED_EXTERNAL.has(h), h).toBe(true);
      // the longer detail is optional, in place
      const more = file.locator(".pocket-file-more");
      await expect(more).not.toHaveAttribute("open", "");
      await more.locator("summary").scrollIntoViewIfNeeded();
      await more.locator("summary").tap();
      await expect(more).toHaveAttribute("open", "");
      for (const pt of p.points) await expect(more).toContainText(pt);
      if (p.problem) await expect(more).toContainText(p.problem);
      else await expect(more.getByRole("heading", { name: "Problem" })).toHaveCount(0);
    }
    for (const p of rest) {
      const file = page.locator(`#file-${p.slug}`);
      const summary = file.locator("summary");
      await expect(summary.locator(".pocket-file-title")).toHaveText(p.title);
      await expect(summary).toContainText(p.summary); // readable before it is opened
      await summary.scrollIntoViewIfNeeded();
      await summary.tap();
      await expect(file).toHaveAttribute("open", "");
      const body = file.locator(".pocket-file-body");
      await expect(body).toContainText(p.role);
      for (const pt of p.points) await expect(body).toContainText(pt);
      for (const t of p.tech) await expect(body.locator(".pocket-stack")).toContainText(t);
    }
    await expect(page.locator("dialog[open]")).toHaveCount(0); // never a modal
    await expect(page).toHaveURL(new RegExp(`#file-${rest.at(-1).slug}$`)); // the open file is shareable
    // SentinelAI is still described as in progress
    await expect(page.locator("#file-sentinel-ai > .pocket-file-meta")).toContainText("In progress");
    await expect(page.locator(".pocket-files").getByRole("link", { name: /All projects on one page/ })).toHaveAttribute("href", "/recruiter/#r-projects");
  });

  test("the unlabelled box is the painted box and opens; the far door leads on", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/#archives");
    // the box: optional, physical, with its note also as real text
    const box = page.locator(".pocket-box");
    await under(page, ".pocket-box", 40);
    await expect(box.locator(".pocket-box-caption")).toContainText("no label");
    const flap = () => box.locator(".pocket-box-flap").evaluate((f) => ({ bg: f.querySelector("img").getAttribute("src"), m: new DOMMatrix(getComputedStyle(f).transform).m22 }));
    expect((await flap()).bg).toContain("/media/mobile/archives.webp"); // the painting's own lid
    await box.getByRole("button", { name: "Open the unlabelled box" }).tap();
    await expect(box).toHaveClass(/is-open/);
    await expect(box.locator(".pocket-box-caption")).toContainText("Not every idea made it into the film. The next one is still in the works.");
    await expect.poll(async () => (await flap()).m).toBeLessThan(0.5); // swung up on its rear edge
    await box.getByRole("button", { name: "Close the box" }).tap();
    await expect(box).not.toHaveClass(/is-open/);
    // the far door is the way into the next chapter (tests/pocket-motion.spec.js walks through it)
    expect(await page.evaluate(() => document.querySelector(".pocket-box").closest(".pocket-scene").parentElement.nextElementSibling?.querySelector(".pocket-scene")?.id)).toBe("evolution");
    await expect(page.locator(".pocket-shot-evolution .pm-leaf").first()).toHaveAttribute("src", "/media/transitions/04-archive-doors.webp");
    expect(errors).toEqual([]);
  });

  test("outbound links open a new tab safely and say so", async ({ page }) => {
    await page.goto("/");
    const bad = await page.$$eval('.pocket-shell a[target="_blank"]', (as) => as.filter((a) => !/noopener/.test(a.rel) || !/noreferrer/.test(a.rel) || !/opens in a new tab/.test(a.textContent)).map((a) => a.href));
    expect(bad).toEqual([]);
    const external = await page.$$eval(".pocket-shell a[href^=http]", (as) => [...new Set(as.map((a) => a.href))]);
    for (const href of external) expect(VERIFIED_EXTERNAL.has(href), href).toBe(true);
    expect(external.length).toBeGreaterThanOrEqual(6);
  });
});

test.describe("05 Evolution", () => {
  test.use(phone(390, 844));

  test("six milestones in order, real dates only, evidence in place", async ({ page }) => {
    await page.goto("/#evolution");
    const notes = page.locator(".pocket-note");
    await expect(notes).toHaveCount(6);
    await expect(notes.locator("h3")).toHaveText(milestones.map((m) => m.title));
    await expect(page.locator(".pocket-note-when")).toHaveText(milestones.filter((m) => m.when).map((m) => m.when));
    for (const [i, m] of milestones.entries()) {
      const note = notes.nth(i);
      await expect(note).toContainText(m.text);
      await expect(note.locator(".pocket-note-when")).toHaveCount(m.when ? 1 : 0); // a missing date is never invented
      const evidence = note.locator(".pocket-evidence");
      await evidence.locator("summary").scrollIntoViewIfNeeded();
      await expect(evidence.locator("summary")).toContainText(m.evidence.label);
      await evidence.locator("summary").tap();
      await expect(evidence).toHaveAttribute("open", "");
      await expect(evidence).toContainText(m.evidence.text);
      const hrefs = await note.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      expect(hrefs).toEqual([m.href, m.evidence.href].filter(Boolean));
    }
    // one card per row, tilted slightly, never clipped
    const boxes = await notes.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ l: r.left, r: r.right, t: r.top, b: r.bottom })));
    for (const [i, b] of boxes.entries()) {
      expect(b.l).toBeGreaterThanOrEqual(0);
      expect(b.r).toBeLessThanOrEqual(390);
      if (i) expect(b.t).toBeGreaterThanOrEqual(boxes[i - 1].b - 4);
    }
    // the transcript line is the source's wording, unchanged
    await expect(notes.first()).toContainText(milestones[0].evidence.text);
    // the Preza evidence is the real screenshot from the repo
    const shot = notes.nth(2).locator(".pocket-evidence img");
    await expect(shot).toHaveAttribute("src", "/media/projects/preza-storefront.webp");
    await expect.poll(() => shot.evaluate((i) => i.complete && i.naturalWidth)).toBe(640);
    // in-page evidence links stay in the page
    await notes.nth(3).getByRole("link", { name: "Open the archives" }).tap();
    await expect(page).toHaveURL(/#archives$/);
  });
});

test.describe("06 Beyond the Code", () => {
  test.use(phone(390, 844));

  test("four reels: the screen shows the choice, the note below carries the text", async ({ page }) => {
    await page.goto("/#cinema");
    const reels = page.getByRole("group", { name: "Reels" });
    await expect(reels.getByRole("button")).toHaveText(interests.map((i) => i.label));
    for (const it of interests) {
      await reels.getByRole("button", { name: it.label, exact: true }).tap();
      await expect(reels.locator('[aria-pressed="true"]')).toHaveText(it.label);
      await expect(page.locator(".pocket-projection-title")).toHaveText(it.label);
      const note = page.locator(".pocket-reel-note.is-current");
      await expect(note.getByRole("heading")).toHaveText(it.label);
      await expect(note).toContainText(it.text);
      await expect(page.locator(".pocket-reel-note:visible")).toHaveCount(1);
    }
    // the painted screen is decoration: its words are hidden from assistive tech, the note is real text
    await expect(page.locator(".pocket-projection")).toHaveAttribute("aria-hidden", "true");
    // the projection sits on the painted screen (23–78 % across, 24.6–42.1 % down the painting) and
    // rides the same camera layer, so it stays there however far the shot has been scrolled
    for (const gap of [0, 260, -180]) {
      await under(page, ".pocket-shot-cinema", gap);
      await settled(page);
      const [frame, art, proj] = await Promise.all([".pocket-shot-cinema .pocket-shot-frame", ".pocket-shot-cinema .pm-world > .pocket-art", ".pocket-projection"].map((sel) => page.locator(sel).boundingBox()));
      expect((proj.x - art.x) / art.width).toBeCloseTo(0.23, 2);
      expect((proj.y - art.y) / art.height).toBeCloseTo(0.246, 2);
      expect(proj.width / art.width).toBeCloseTo(0.55, 2);
      expect(art.width / art.height).toBeCloseTo(941 / 1672, 2); // the painting keeps its own shape, whatever the stage's
      // and inside the frame: the screen's picture never leaves its physical boundaries
      expect(proj.x).toBeGreaterThanOrEqual(frame.x);
      expect(proj.x + proj.width).toBeLessThanOrEqual(frame.x + frame.width + 0.5);
    }
  });

  test("the film leader is a voluntary 3·2·1 on the screen, replayable without a reload", async ({ page }) => {
    await page.goto("/#cinema");
    const run = page.locator(".pocket-reels").getByRole("button", { name: /film leader/i });
    await run.scrollIntoViewIfNeeded();
    for (let round = 0; round < 2; round++) {
      await run.tap();
      await expect(page.locator(".pocket-projection-digit")).toHaveText("3");
      await expect(page.getByRole("button", { name: /Leader running/ })).toBeDisabled();
      await expect(page.locator(".pocket-projection-digit")).toHaveText("2", { timeout: 2500 });
      await expect(page.locator(".pocket-projection-digit")).toHaveText("1", { timeout: 2500 });
      // never a cover: the page still scrolls and reads while it counts
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      await expect(page.locator(".pocket-projection-digit")).toHaveCount(0, { timeout: 3000 });
      await expect(page.locator(".pocket-projection-title")).toBeVisible();
      await expect(run).toBeEnabled();
    }
  });
});

test.describe("07 Epilogue", () => {
  test.use(phone(390, 844));

  test("the letter validates, hands off to the mail app and never claims it was sent", async ({ page }) => {
    await page.goto("/#epilogue");
    const letter = page.locator(".pocket-letter");
    const send = letter.getByRole("button", { name: /Open email app/ });
    await send.scrollIntoViewIfNeeded();
    await send.tap();
    await expect(letter.getByLabel("Your name")).toHaveAttribute("aria-invalid", "true");
    await expect(letter.getByLabel("Your name")).toBeFocused();
    await expect(letter.locator(".pocket-field-error").first()).toHaveText("Please add your name.");
    await letter.getByLabel("Your name").fill("Recruiter & Co");
    await send.tap();
    await expect(letter.getByLabel("Message")).toHaveAttribute("aria-invalid", "true");
    await letter.getByLabel("Message").fill("Hello there,\nwe'd like to talk.");
    const posts = [];
    page.on("request", (r) => r.method() !== "GET" && posts.push(r.url()));
    // headless Chromium has no mail handler: the mailto request may or may not surface
    const [req] = await Promise.all([
      page.waitForEvent("request", { predicate: (r) => r.url().startsWith("mailto:"), timeout: 3000 }).catch(() => null),
      send.tap(),
    ]);
    if (req) expect(req.url()).toContain(EMAIL);
    const status = letter.locator(".pocket-letter-status");
    await expect(status).toContainText("Nothing has been sent");
    await expect(status).not.toContainText(/message sent|thank you/i);
    const href = await status.getByRole("link", { name: "Open the draft again" }).getAttribute("href");
    expect(href.startsWith(`mailto:${EMAIL}?subject=`)).toBe(true);
    expect(decodeURIComponent(href.split("subject=")[1].split("&body=")[0])).toBe("Portfolio enquiry from Recruiter & Co");
    expect(decodeURIComponent(href.split("&body=")[1])).toBe("Hello there,\nwe'd like to talk.\n\nRecruiter & Co");
    expect(posts).toEqual([]); // the site itself sends nothing
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(letter).toContainText("Nothing is sent until you send it yourself");
  });

  test("direct ways to reach Anshuman point at the verified addresses", async ({ page, request }) => {
    await page.goto("/#epilogue");
    const reach = page.locator(".pocket-reach");
    await expect(reach.getByRole("link", { name: new RegExp(EMAIL) })).toHaveAttribute("href", `mailto:${EMAIL}`);
    const resume = reach.getByRole("link", { name: /résumé/i });
    await expect(resume).toHaveAttribute("href", "/media/documents/anshuman-nigam-resume.pdf");
    expect((await request.get("/media/documents/anshuman-nigam-resume.pdf")).status()).toBe(200);
    for (const s of socials) await expect(reach.getByRole("link", { name: new RegExp(`^${s.label}`) })).toHaveAttribute("href", s.href);
    // the field in view is not hidden behind anything fixed when focused (keyboard-friendly: in flow)
    await page.getByLabel("Message").tap();
    await expect(page.getByLabel("Message")).toBeInViewport();
    expect(await page.locator(".pocket-letter").evaluate((el) => getComputedStyle(el).position)).not.toBe("fixed");
    // the last shot of the film, then compact credits: the page ends shortly after it
    const gap = await page.evaluate(() => document.documentElement.scrollHeight - (document.querySelector(".pocket-finale").getBoundingClientRect().bottom + scrollY));
    expect(gap).toBeLessThan(520);
    await expect(page.locator(".pocket-finale-title")).toContainText(film.title);
    await expect(page.locator(".pocket-credits")).toContainText(person.name);
  });
});

test.describe("03 Workshop (the skills under the computer)", () => {
  test.use(phone(390, 844));

  test("three compact groups of real skills", async ({ page }) => {
    await page.goto("/#workshop");
    await expect(page.locator(".pocket-skills dt")).toHaveText(skills.map((g) => g.group));
    for (const [i, g] of skills.entries()) await expect(page.locator(".pocket-skills dd").nth(i)).toHaveText(g.items.join(" · "));
    await expect(page.locator("#workshop")).toContainText(pocket.powerCue);
  });
});

test.describe("sound", () => {
  test.use(phone(390, 844));
  const probe = (page) => page.evaluate(() => window.__unfinishedAudio?.());
  const audioRequests = (page) => {
    const list = [];
    page.on("request", (r) => /\/audio\/.+\.mp3$/.test(r.url()) && list.push(new URL(r.url()).pathname));
    return list;
  };

  test("off by default: nothing is created or fetched until a tap asks for it", async ({ page }) => {
    const reqs = audioRequests(page);
    await page.goto("/");
    await scrollThrough(page, 1);
    await page.locator("#file-preza .pocket-file-more > summary").tap();
    expect((await probe(page)).state).toBe("none");
    expect(reqs).toEqual([]);
    await expect(page.getByRole("button", { name: "Sound off" })).toHaveAttribute("aria-pressed", "false");
  });

  test("the toggle starts one score, follows the chapter, and stops it", async ({ page }) => {
    const errors = watchErrors(page);
    const reqs = audioRequests(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Sound off" }).tap();
    await expect(page.getByRole("button", { name: "Sound on" })).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => (await probe(page)).state).toBe("running");
    await expect.poll(async () => (await probe(page)).music, { timeout: 10000 }).toBe(true);
    expect((await probe(page)).scene).toBe("wanderer");
    await under(page, "#archives", 300);
    await expect.poll(async () => (await probe(page)).scene).toBe("archives");
    // sounds made by the page's own controls never start a second score
    await page.locator("#file-preza .pocket-file-more > summary").tap();
    await under(page, "#cinema", 500);
    await page.getByRole("group", { name: "Reels" }).getByRole("button", { name: "Story games" }).tap();
    expect((await probe(page)).voices).toBeLessThanOrEqual(2);
    expect(reqs.filter((r) => r.endsWith("/audio/score.mp3"))).toHaveLength(1);
    await page.getByRole("button", { name: "Sound on" }).tap();
    await expect(page.getByRole("button", { name: "Sound off" })).toHaveAttribute("aria-pressed", "false");
    await expect.poll(async () => (await probe(page)).music).toBe(false);
    expect(errors).toEqual([]);
  });

  test("a background tab is silent; coming back resumes only because sound is still wanted", async ({ page }) => {
    await page.goto("/");
    const setHidden = (hidden) =>
      page.evaluate((h) => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    await page.getByRole("button", { name: "Sound off" }).tap();
    await expect.poll(async () => (await probe(page)).state).toBe("running");
    await setHidden(true);
    await expect.poll(async () => (await probe(page)).state).toBe("suspended");
    await setHidden(false);
    await expect.poll(async () => (await probe(page)).state).toBe("running");
    await page.getByRole("button", { name: "Sound on" }).tap();
    await setHidden(true);
    await setHidden(false);
    await page.waitForTimeout(500);
    expect((await probe(page)).on).toBe(false);
    expect((await probe(page)).state).not.toBe("running");
  });

  test("the opening is opt-in from the hero: leader clicks on the beats, then the score; the page is never gated", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".pocket-hero-count")).toHaveCount(0);
    await page.locator(".pocket-hero").getByRole("button", { name: "Play the opening with sound" }).tap();
    await expect(page.locator(".pocket-hero-count")).toHaveText("3");
    await expect.poll(async () => (await probe(page)).leaderCues).toBeGreaterThanOrEqual(3);
    expect((await probe(page)).music).toBe(false); // the score waits for the countdown
    // the story stays readable and scrollable while it counts
    await page.evaluate(() => scrollTo({ top: 600, behavior: "instant" }));
    expect(await page.evaluate(() => scrollY)).toBe(600);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect.poll(async () => (await probe(page)).music, { timeout: 10000 }).toBe(true);
    await expect(page.locator(".pocket-hero-count")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sound on" })).toHaveAttribute("aria-pressed", "true");
    // replaying the leader in the booth does not stack a second score
    await under(page, ".pocket-reels", 300);
    await page.locator(".pocket-reels").getByRole("button", { name: /film leader/i }).tap();
    await expect(page.locator(".pocket-projection-digit")).toHaveText("3");
    await expect(page.locator(".pocket-projection-digit")).toHaveCount(0, { timeout: 6000 });
    await expect.poll(async () => (await probe(page)).music, { timeout: 10000 }).toBe(true);
    expect((await probe(page)).voices).toBeLessThanOrEqual(2);
  });

  test("a returning visitor sees no opening at all, only the story", async ({ page }) => {
    await page.goto("/");
    await page.reload();
    await expect(page.locator("dialog[open], .film-overlay, .pocket-hero-count")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
    expect((await probe(page)).state).toBe("none");
  });
});

test.describe("reduced motion", () => {
  test("the system preference keeps the phone layout and stills its motion", async ({ browser }) => {
    const ctx = await browser.newContext({ ...phone(390, 844), reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.goto("/");
    const html = page.locator("html");
    await expect(html).toHaveClass(/pocket/);
    await expect(html).toHaveClass(/reduced/);
    await expect(page.locator(".pocket-shell")).toBeVisible();
    await expect(page.locator(".film, .stage")).toHaveCount(0); // reduced motion never selects the desktop layout
    await page.touchscreen.tap(195, 500);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("auto");
    // shots do not drift, the lamp and the standby light do not pulse
    await under(page, "#origins");
    await expect(html).not.toHaveClass(/pm-on/);
    expect(await page.locator(".pocket-shot-origins .pm-cam").evaluate((c) => [getComputedStyle(c).transform, getComputedStyle(c.querySelector(".pocket-art")).transform])).toEqual(["none", "none"]);
    // no camera, no way-in layers, no atmosphere: each chapter's own picture, whole and still
    expect(await page.evaluate(() => [...document.querySelectorAll(".pm-from, .pm-near, .pocket-fx, .pocket-glow, .pocket-reel")].filter((e) => getComputedStyle(e).display !== "none").length)).toBe(0);
    expect(await page.evaluate(() => [...document.querySelectorAll(".pm-cam, .pm-portal, .pocket-hero-cam, .pocket-pan-strip, .pocket-finale-cam, .pocket-pin")].filter((e) => getComputedStyle(e).transform !== "none").length)).toBe(0);
    expect(await page.locator(".pocket-crt-power-icon").evaluate((i) => getComputedStyle(i).animationName)).toBe("none");
    expect(await page.locator(".pocket-beam").evaluate((i) => getComputedStyle(i).animationName)).toBe("none");
    // the camera cuts instead of moving; the screen is usable at once
    await under(page, ".pocket-crt");
    await page.locator(".pocket-crt-power").tap();
    await expect(page.locator(".pocket-crt")).toHaveAttribute("data-power", "on", { timeout: 300 });
    expect(await page.locator(".pocket-crt-camera").evaluate((c) => getComputedStyle(c).transitionDuration)).toMatch(/^(0s|1e-05s)$/);
    await expect(page.locator(".pocket-os-grid button").first()).toBeVisible();
    // everything still works: a game can be played (motion there is the game itself, and opt-in)
    await page.locator(".pocket-os-grid button", { hasText: "Arcade" }).tap();
    await page.locator(".pocket-os-grid button", { hasText: "Twin Signal" }).tap();
    await page.getByRole("button", { name: "Start", exact: true }).tap();
    await expect.poll(() => page.evaluate(() => window.__pocketArcade().status)).toBe("playing");
    expect(errors).toEqual([]);
    await ctx.close();
  });

  test("changing the preference while reading never changes the cut", async ({ browser }) => {
    const ctx = await browser.newContext(phone(390, 844));
    const page = await ctx.newPage();
    await page.goto("/#workshop");
    await page.evaluate(() => (window.__shell = document.querySelector(".pocket-shell")));
    const same = () => page.evaluate(() => document.querySelector(".pocket-shell") === window.__shell && window.__shell.isConnected);
    // the system setting flipping at runtime
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator("html")).toHaveClass(/reduced/);
    await expect(page.locator("html")).toHaveClass(/pocket/);
    await expect(page.locator(".film, .stage")).toHaveCount(0);
    expect(await same()).toBe(true);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(page.locator("html")).not.toHaveClass(/reduced/);
    expect(await same()).toBe(true);
    // the visitor's own switch in the menu (stored, so it survives a reload)
    await page.getByRole("button", { name: "Chapters" }).tap();
    const toggle = page.getByRole("button", { name: "Reduce motion" });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.tap();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("html")).toHaveClass(/reduced/);
    await expect(page.locator("html")).toHaveClass(/pocket/);
    expect(await same()).toBe(true);
    await expect(page).toHaveURL(/#workshop$/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/reduced/);
    await expect(page.locator("html")).toHaveClass(/pocket/);
    await expect(page.locator(".pocket-shell")).toBeVisible();
    await ctx.close();
  });
});

test.describe("scroll-led motion", () => {
  test.use(phone(390, 844));

  test("native scroll is never intercepted: no wheel/touch preventDefault, no snapping, no lock; only the bridge stages hold", async ({ page }) => {
    await page.goto("/");
    const css = await page.evaluate(() => ({
      snap: getComputedStyle(document.documentElement).scrollSnapType,
      bodySnap: getComputedStyle(document.body).scrollSnapType,
      // the only things that hold still are the six bridge stages: each one screen tall at most,
      // each inside a frame it travels less than a screen through. Nothing is fixed.
      held: [...document.querySelectorAll(".pocket-main *")].filter((e) => ["sticky", "fixed"].includes(getComputedStyle(e).position)).map((e) => ({
        cls: e.className,
        position: getComputedStyle(e).position,
        screens: e.offsetHeight / innerHeight,
        travel: (e.parentElement.offsetHeight - e.offsetHeight) / innerHeight,
      })),
      touch: getComputedStyle(document.querySelector(".pocket-main")).touchAction,
    }));
    expect(css.snap).toBe("none");
    expect(css.bodySnap).toBe("none");
    expect(css.held.map((h) => h.cls)).toEqual(["pocket-shot-stage", "pocket-desk-stage", "pocket-shot-stage", "pocket-shot-stage", "pocket-shot-stage", "pocket-shot-stage"]);
    for (const h of css.held) {
      expect(h.position).toBe("sticky");
      expect(h.screens, h.cls).toBeLessThanOrEqual(1);
      expect(h.travel, h.cls).toBeGreaterThan(0.5);
      expect(h.travel, h.cls).toBeLessThanOrEqual(0.8);
    }
    expect(css.touch).toBe("auto");
    // a real finger swipe on the story scrolls the document
    const t = await touches(page);
    await t.start({ x: 195, y: 700 });
    for (let y = 660; y >= 140; y -= 40) await t.move({ x: 195, y });
    await t.end();
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(300);
  });
});
