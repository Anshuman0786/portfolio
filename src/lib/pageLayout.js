// Typesetting for the notebook page. Pure: the caller supplies `measure(text, font)` (a canvas
// 2D context in the browser, a stub in tests). Blocks are wrapped to the column and returned as
// individual words with their page-local position, so each word can be laid on the curved paper
// (DOM) and the very same layout can be painted onto the turning leaf (canvas).

/** CSS/canvas font shorthand for a block or word, optionally scaled (for a denser texture). */
export const fontOf = (b, scale = 1) => `${b.weight} ${b.size * scale}px ${b.family}`;

/**
 * blocks: [{ kind, text, weight, family, size, lead, gap }]
 * Returns { words: [{ text, x, y, w, kind, block, weight, family, size, lead }], height }.
 * y is the top of the word's line box; a line is `lead` tall.
 */
export function layoutBlocks(blocks, { x = 0, y = 0, width, measure }) {
  const words = [];
  let top = y;
  blocks.forEach((b, block) => {
    const font = fontOf(b);
    const space = measure(" ", font, b);
    let cx = 0;
    let line = 0;
    for (const text of String(b.text).split(/\s+/).filter(Boolean)) {
      const w = measure(text, font, b);
      if (cx > 0 && cx + w > width) {
        cx = 0;
        line++;
      }
      words.push({ text, x: x + cx, y: top + line * b.lead, w, kind: b.kind, block, weight: b.weight, family: b.family, size: b.size, lead: b.lead });
      cx += w + space;
    }
    top += (line + 1) * b.lead + (b.gap ?? 0);
  });
  return { words, height: top - y };
}
