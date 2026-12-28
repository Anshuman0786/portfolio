import { useEffect } from "react";
import { film } from "../../content.js";
import { chapterStore } from "../../lib/chapter.js";
import { requestFrame } from "../../motion/frame.js";

// The Pocket Cut reads like a document: native vertical scroll, nothing intercepted. This hook
// only *follows* the scroll:
//   · which chapter is under the reading line (header label, menu, audio ambience, URL hash)
//   · overall progress, written straight onto the header's hairline (one element's transform:
//     no React render and no style recalculation of the page per scroll frame)
//   · deep links: a hash naming a project file opens that file
//   · the next shots' paintings start loading 1.5 screens ahead, so no scene arrives blank
//   · headings lift a few pixels as they enter (transform only; they are never hidden)
const IDS = film.chapters.map((c) => c.id);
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
      const cur = decodeURIComponent(location.hash.slice(1));
      const el = cur && document.getElementById(cur);
      const section = document.getElementById(id);
      if (el && section?.contains(el)) return; // a link inside this chapter (#file-preza) stays
      if (el && hashHold && performance.now() - hashHold < 2500) return;
      const url = id === IDS[0] ? location.pathname + location.search : `#${id}`;
      if (url === `#${cur}` || (!cur && url === location.pathname + location.search)) return;
      history.replaceState(history.state, "", url);
    };

    const update = () => {
      const top = header?.getBoundingClientRect().bottom ?? 56;
      const line = top + (innerHeight - top) * 0.42;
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
      const max = document.documentElement.scrollHeight - innerHeight;
      const done = (max > 0 ? clamp(scrollY / max) : 0).toFixed(4);
      if (bar && done !== shown) bar.style.transform = `scaleX(${(shown = done)})`;
      const id = sections[idx]?.id ?? IDS[0];
      const prev = chapterStore.get();
      if (prev.id !== id || Math.abs(prev.progress - progress) > 0.02) chapterStore.set({ id, progress });
      if (active !== -1 && idx !== active) syncHash(id);
      active = idx;
    };
    const schedule = () => requestFrame(update);

    // #file-<slug> (shared project links, back/forward): open that file where it stands
    const reveal = () => {
      const id = decodeURIComponent(location.hash.slice(1));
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

    // headings lift in as they enter. Whatever is on screen at load is left alone.
    let first = true;
    const lift =
      "IntersectionObserver" in window
        ? new IntersectionObserver(
            (entries) => {
              for (const e of entries) {
                if (!e.isIntersecting) continue;
                if (!first) e.target.classList.add("is-in");
                lift.unobserve(e.target);
              }
              first = false;
            },
            { threshold: 0.18 },
          )
        : null;
    if (lift) root.querySelectorAll("[data-lift]").forEach((el) => lift.observe(el));

    // chapter links glide; the first load and deep links land at once (class added on first input)
    const smooth = () => document.documentElement.classList.add("pocket-smooth");

    const opts = { passive: true };
    addEventListener("scroll", schedule, opts);
    addEventListener("resize", schedule);
    addEventListener("orientationchange", schedule);
    addEventListener("load", schedule);
    addEventListener("hashchange", onHash);
    for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) {
      addEventListener(ev, releaseHold, opts);
      addEventListener(ev, smooth, { passive: true, once: true });
    }
    const ro = "ResizeObserver" in window ? new ResizeObserver(schedule) : null;
    ro?.observe(root);
    reveal();
    update();

    return () => {
      removeEventListener("scroll", schedule, opts);
      removeEventListener("resize", schedule);
      removeEventListener("orientationchange", schedule);
      removeEventListener("load", schedule);
      removeEventListener("hashchange", onHash);
      for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) {
        removeEventListener(ev, releaseHold, opts);
        removeEventListener(ev, smooth);
      }
      ro?.disconnect();
      ahead?.disconnect();
      lift?.disconnect();
      document.documentElement.classList.remove("pocket-smooth");
    };
  }, [rootRef]);
}
