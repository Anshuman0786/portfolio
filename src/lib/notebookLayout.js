import { layoutBlocks, fontOf } from "./pageLayout.js";

// How the notebook's pages are written: one handwriting face, sizes in page units (a page is
// 400 units wide: motion/notebook.js). Pure: the caller supplies `measure(text, font)`. The very
// same layout places the real DOM words on the resting pages and paints the turning leaf.
export const HAND = 'Caveat, "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';
export const INK = "#38291d";
const MARGIN = 30;
const TOP = 24;
const HEAD = { kind: "h", weight: 700, family: HAND, size: 34, lead: 38, gap: 8 };
const LINE = { kind: "p", weight: 400, family: HAND, size: 24.5, lead: 27, gap: 8 };
const LINK = { kind: "a", weight: 700, family: HAND, size: 24, lead: 28, gap: 0 };
const NUMBER = { kind: "n", weight: 400, family: HAND, size: 16, lead: 20 };
const CONTROL = { kind: "c", weight: 700, family: HAND, size: 21, lead: 30 };
export { fontOf };

/**
 * One page, typeset. `side` is 0 for a left-hand page, 1 for a right-hand one.
 *   words    [{ text, x, y, w, kind, block, … }] headings and paragraphs, word by word
 *   links    [{ label, href, x, y, w, h, … }] one line each, a box a finger can hit
 *   number   the page number, in the outer bottom corner
 *   bottom   where the writing ends (it must stay above the foot of the page)
 */
export function layoutPage(page, index, { pw, ph }, measure, { linkLead = LINK.lead } = {}) {
  const side = index % 2;
  const width = pw - 2 * MARGIN;
  const blocks = [{ ...HEAD, text: page.title }, ...page.lines.map((text) => ({ ...LINE, text }))];
  const { words, height } = layoutBlocks(blocks, { x: MARGIN, y: TOP, width, measure });
  let y = TOP + height + 2;
  const link = { ...LINK, lead: linkLead };
  const links = (page.links ?? []).map((l) => {
    const w = measure(l.label, fontOf(link));
    const box = { ...link, ...l, text: l.label, x: MARGIN, y, w, h: linkLead };
    y += linkLead;
    return box;
  });
  const text = String(index + 1);
  const nw = measure(text, fontOf(NUMBER));
  const number = { ...NUMBER, text, w: nw, x: side ? pw - MARGIN - nw : MARGIN, y: ph - 30 };
  return { words, links, number, bottom: y };
}

/** A control written at the foot of a page: on the inner side, clear of the page number. */
export function layoutControl(label, side, { pw, ph }, measure) {
  const w = measure(label, fontOf(CONTROL));
  return { ...CONTROL, text: label, w, h: CONTROL.lead, x: side ? MARGIN - 4 : pw - MARGIN - w + 4, y: ph - 36 };
}
