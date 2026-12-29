import { useEffect } from "react";
import { film } from "../../content.js";
import { chapterStore } from "../../lib/chapter.js";
import { requestFrame } from "../../motion/frame.js";
import { hashId } from "../../lib/hash.js";
import { motionStore } from "../../motion/preferences.js";
import { createPocketMotion } from "./pocketMotion.js";

// The Pocket Cut reads like a document: native vertical scroll, nothing intercepted. This hook
// only *follows* the scroll:
//   · which chapter is under the reading line (header label, menu, audio ambience, URL hash)
//   · overall progress, written straight onto the header's hairline (one element's transform:
//     no React render and no style recalculation of the page per scroll frame)
//   · deep links: a hash naming a project file opens that file
//   · the next shots' paintings start loading 1.5 screens ahead, so no scene arrives blank
//   · the visitor's place: when the screen changes shape (a phone turned on its side) or motion
//     is switched on or off, the page is put back at the same point of the same chapter
//   · the camera: how far each frame has travelled up the screen, handed to pocketMotion.js in
//     this same per-frame job (one scroll listener, one scheduler for the whole page)
const IDS = film.chapters.map((c) => c.id);

/**
 * Go to a chapter: at once, onto the chapter itself (past its way in: the styles give each
 * chapter's anchor that landing), as a history entry the browser's own Back returns from.
 */
export function jumpToChapter(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (hashId() !== id) history.pushState(history.state, "", id === IDS[0] ? location.pathname + location.search : `#${id}`);
  el.scrollIntoView({ behavior: "instant", block: "start" });
}
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function usePocketScroll(rootRef) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const sections = IDS.map((id) => document.getElementById(id)).filter(Boolean);
    const header = root.querySelector(".pocket-top");
    const bar = root.querySelector(".pocket-progress span");
    let active = -1;
    let shown = "";
    // a deep-linked hash is held while the page settles; any visitor input ends the hold
    let hashHold = performance.now();
    const releaseHold = () => (hashHold = 0);

    const syncHash = (id) => {
      const cur = hashId();
      const el = cur && document.getElementById(cur);
      const section = document.getElementById(id);
      if (el && section?.contains(el)) return; // a link inside this chapter (#file-preza) stays
      if (el && hashHold && performance.now() - hashHold < 2500) return;
      const url = id === IDS[0] ? location.pathname + location.search : `#${id}`;
      if (url === `#${cur}` || (!cur && url === location.pathname + location.search)) return;
      history.replaceState(history.state, "", url);
    };

    let motion = null;
    let place = null; // { el, at }: the chapter under the reading line, and how far through it
    // while the page is being put back after a re-layout, where it happens to be is not where the
    // visitor is: the place is not re-noted and the address does not follow, until it is back
    let pending = null;
    const readingLine = (top) => top + (innerHeight - top) * 0.42;
    const html = document.documentElement;
    const update = () => {
      // while the cut is being changed (a window grown wide) the phone layout is on its way out:
      // what it would report is not where the visitor is, and the address must not follow it
      if (!html.classList.contains("pocket")) return;
      const top = header?.getBoundingClientRect().bottom ?? 56;
      const line = readingLine(top);
      let idx = 0;
      let rect = null;
      for (let i = 0; i < sections.length; i++) {
        const r = sections[i].getBoundingClientRect();
        if (i === 0 || r.top <= line) {
          idx = i;
          rect = r;
        }
      }
      const progress = rect ? clamp((line - rect.top) / Math.max(1, rect.height)) : 0;
      if (rect && sections[idx] && !pending) place = { el: sections[idx], at: (line - rect.top) / Math.max(1, rect.height) };
      const max = document.documentElement.scrollHeight - innerHeight;
      const done = (max > 0 ? clamp(scrollY / max) : 0).toFixed(4);
      if (bar && done !== shown) bar.style.transform = `scaleX(${(shown = done)})`;
      const id = sections[idx]?.id ?? IDS[0];
      const prev = chapterStore.get();
      if (prev.id !== id || Math.abs(prev.progress - progress) > 0.02) chapterStore.set({ id, progress });
      if (!pending) {
        if (active !== -1 && idx !== active) syncHash(id);
        active = idx;
      }
      motion?.frame(top); // last: it writes styles, everything above only reads
    };
    const schedule = () => requestFrame(update);
    // (the place is noted as the page scrolls, not a frame later: a rotation straight after a
    // jump must still know where the visitor was)
    const onScroll = () => {
      if (!html.classList.contains("pocket")) return;
      // a turned screen re-lays the page out and the browser may clamp the scroll position (and
      // say so here) before the resize is announced: that is not the visitor moving, and it must
      // not overwrite the place they are about to be put back to
      if (innerWidth !== shape[0] || Math.abs(innerHeight - shape[1]) > 140) return schedule();
      stillLanding();
      const top = header?.getBoundingClientRect().bottom ?? 56;
      const line = readingLine(top);
      for (let i = sections.length - 1; i >= 0; i--) {
        const r = sections[i].getBoundingClientRect();
        if (i && r.top > line) continue;
        if (!pending) place = { el: sections[i], at: (line - r.top) / Math.max(1, r.height) };
        break;
      }
      schedule();
    };
    // A change of the screen's shape re-lays the whole story out (the stages are a screen tall):
    // put the visitor back where they were. The address bar sliding away is not such a change.
    let shape = [innerWidth, innerHeight];
    const onResize = () => {
      const turned = innerWidth !== shape[0] || Math.abs(innerHeight - shape[1]) > 140;
      shape = [innerWidth, innerHeight];
      if (!turned) return schedule();
      // turned before any place was noted (a deep link still landing): the link's chapter is the place
      if (!(pending ?? place)) {
        const target = document.getElementById(hashId());
        const el = target && sections.find((sec) => sec === target || sec.contains(target));
        if (el) place = { el, at: 0.01 };
      }
      if (!(pending ?? place)) return schedule();
      putBack(1);
    };
    // put the visitor back where they were, `frames` from now (once the new layout is in place)
    // The new layout does not arrive all at once (the scenes re-render, a font lands), so the
    // page is put back now and again each time the story's height changes over the next half
    // second, then left alone. Any touch of the page ends it at once: the visitor is steering.
    let settleTimer = 0;
    const putBack = (frames) => {
      const keep = (pending ??= place);
      if (!keep) return;
      const step = (n) => requestAnimationFrame(() => (n > 1 ? step(n - 1) : pending === keep && restore(keep)));
      step(frames);
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        if (pending !== keep) return;
        restore(keep);
        pending = null;
        update();
      }, 500);
    };
    const letGo = () => {
      if (!pending) return;
      pending = null;
      clearTimeout(settleTimer);
      schedule();
    };
    const restore = (keep) => {
      if (!keep.el.isConnected || !html.classList.contains("pocket")) return;
      const r = keep.el.getBoundingClientRect();
      const top = header?.getBoundingClientRect().bottom ?? 56;
      window.scrollTo({ top: Math.max(0, Math.round(scrollY + r.top + keep.at * r.height - readingLine(top))), behavior: "instant" });
      update();
    };
    // Switching motion on or off re-lays the story out too (the stages stop holding, the notebook
    // becomes paper): the same care. Two frames, so what the scenes re-render is in place.
    let reduced = motionStore.get().reduced;
    const offPrefs = motionStore.subscribe(() => {
      const now = motionStore.get().reduced;
      if (now === reduced) return;
      reduced = now;
      putBack(2);
    });
    motion = createPocketMotion(root, schedule);

    // #file-<slug> (shared project links, back/forward): open that file where it stands
    const reveal = () => {
      const id = hashId();
      const el = id && document.getElementById(id);
      if (!el || !root.contains(el)) return;
      let opened = false;
      for (let d = el.closest("details"); d; d = d.parentElement?.closest("details")) {
        if (!d.open) {
          d.open = true;
          opened = true;
        }
      }
      if (opened) requestAnimationFrame(() => el.scrollIntoView({ behavior: "instant", block: "start" }));
    };
    const onHash = () => {
      hashHold = performance.now();
      reveal();
      schedule();
    };

    // paintings: the browser's own lazy loading starts late on some phones. Start each one when it
    // is within a screen and a half, unless the visitor asked to save data.
    const lazy = [...root.querySelectorAll('img[loading="lazy"]')];
    const saveData = navigator.connection?.saveData === true;
    const ahead =
      !saveData && "IntersectionObserver" in window
        ? new IntersectionObserver(
            (entries) => {
              for (const e of entries) {
                if (!e.isIntersecting) continue;
                e.target.loading = "eager";
                ahead.unobserve(e.target);
              }
            },
            { rootMargin: "150% 0px" },
          )
        : null;
    if (ahead) lazy.forEach((img) => ahead.observe(img));

    // every link to a chapter (the menu, the hero's buttons, "see the work") jumps: gliding there
    // would run the bridges between as a blur
    const onLink = (e) => {
      const a = e.target.closest?.('a[href^="#"]');
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const id = a.getAttribute("href").slice(1);
      if (!IDS.includes(id) || !root.contains(a)) return;
      e.preventDefault();
      jumpToChapter(id);
    };
    root.addEventListener("click", onLink);
    // links within a chapter glide; the first load and deep links land at once (class added on first input)
    const smooth = () => document.documentElement.classList.add("pocket-smooth");

    const opts = { passive: true };
    addEventListener("scroll", onScroll, opts);
    addEventListener("resize", onResize);
    addEventListener("orientationchange", onResize);
    addEventListener("load", schedule);
    addEventListener("hashchange", onHash);
    for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) {
      addEventListener(ev, releaseHold, opts);
      addEventListener(ev, letGo, opts);
      addEventListener(ev, smooth, { passive: true, once: true });
    }
    // A visitor who arrived on a link and has not touched the page yet is still "landing": if the
    // story's height changes under them in those first seconds (the screen turned, motion was
    // switched, a late font), put them back on what the link names rather than leave the scroll
    // position pointing at some other chapter.
    // Landing ends the moment the page is scrolled anywhere else, by a finger, a script or the
    // browser's own find-in-page: from then on where the page is, is where it was put.
    const landing = () => {
      if (!hashHold || performance.now() - hashHold > 4000 || !html.classList.contains("pocket")) return null;
      const el = hashId() && document.getElementById(hashId());
      return el && root.contains(el) ? el : null;
    };
    const stillLanding = () => {
      const el = landing();
      if (!el) return;
      const off = el.getBoundingClientRect().top - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
      const atEnd = scrollY >= document.documentElement.scrollHeight - innerHeight - 2; // a target too near the foot to reach the top
      if (Math.abs(off) > 4 && !(atEnd && off > 0)) releaseHold();
    };
    const reland = () => landing()?.scrollIntoView({ behavior: "instant", block: "start" });
    stillLanding(); // (a page already somewhere else when this starts was never landing)
    const ro =
      "ResizeObserver" in window
        ? new ResizeObserver(() => {
            reland();
            if (pending) restore(pending);
            schedule();
          })
        : null;
    ro?.observe(root);
    reveal();
    update();

    return () => {
      removeEventListener("scroll", onScroll, opts);
      removeEventListener("resize", onResize);
      removeEventListener("orientationchange", onResize);
      removeEventListener("load", schedule);
      removeEventListener("hashchange", onHash);
      for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) {
        removeEventListener(ev, releaseHold, opts);
        removeEventListener(ev, letGo, opts);
        removeEventListener(ev, smooth);
      }
      root.removeEventListener("click", onLink);
      ro?.disconnect();
      clearTimeout(settleTimer);
      offPrefs();
      ahead?.disconnect();
      motion.stop();
      document.documentElement.classList.remove("pocket-smooth");
    };
  }, [rootRef]);
}
