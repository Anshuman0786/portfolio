// Shared arcade palette: amber phosphor on olive charcoal.
export const PALETTE = {
  bg: "#11140e",
  dim: "#2a2f22",
  grid: "rgba(199,142,72,0.07)",
  amber: "#c78e48",
  phosphor: "#e7b56a",
  ivory: "#e8ddc5",
  sand: "#bea17b",
  rust: "#893d33",
  olive: "#9db58a",
};

export const FONT = "16px 'IBM Plex Mono', monospace";
export const FONT_SMALL = "12px 'IBM Plex Mono', monospace";

export function clear(ctx, W, H) {
  ctx.globalAlpha = 1;
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, W, H);
}

// Faint horizontal lines every 3px.
export function scanlines(ctx, W, H) {
  ctx.fillStyle = "rgba(17,20,14,0.28)";
  for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
}

export function text(ctx, str, x, y, color = PALETTE.phosphor, align = "left", font = FONT) {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// Draw a bitmap glyph (array of strings, '#' = on) at pixel scale s.
export function glyph(ctx, rows, x, y, s, color) {
  ctx.fillStyle = color;
  for (let r = 0; r < rows.length; r++)
    for (let c = 0; c < rows[r].length; c++) if (rows[r][c] === "#") ctx.fillRect(x + c * s, y + r * s, s, s);
}
