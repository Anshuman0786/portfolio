// Painted openings, measured on the shipped paintings (native art pixels, 1672×941 unless noted).
// Each was traced from the pixels of the painting itself (review/tools/outline.py: flood fill of
// the opening from its centre, boundary sampled on 40 rays, inset a few source pixels), so live
// content clipped to it can never show past the painted edge at any zoom. One coordinate space:
// these are used inside the world that carries the camera matrix, never in viewport units.

/** Workshop CRT: bounding box of the dark tube face in workshop.webp. */
export const CRT_GLASS = [542, 125, 576, 427];
/** The tube face's real outline (its edges bow outward and the corners are round), inset 3 px,
 *  in % of CRT_GLASS. A rounded rectangle is not this shape: its corners poke over the bezel. */
export const CRT_GLASS_CLIP =
  "polygon(6.43% 6.52%, 16.42% 3.84%, 25.69% 2.31%, 34.26% 1.48%, 42.28% 0.93%, 50.08% 0.76%, 57.92% 0.71%, 66.04% 1.06%, 74.86% 1.54%, 84.23% 3.18%, 94.57% 5.68%, 97.92% 15.41%, 98.80% 25.35%, 99.03% 34.27%, 99.39% 42.36%, 99.39% 50.17%, 99.39% 57.98%, 99.03% 66.08%, 98.80% 75.00%, 98.08% 85.04%, 94.99% 95.08%, 84.11% 97.01%, 74.67% 98.42%, 65.90% 98.86%, 57.84% 99.19%, 50.08% 99.12%, 42.32% 99.19%, 34.26% 98.86%, 25.59% 98.23%, 16.06% 97.01%, 5.17% 95.08%, 1.93% 85.16%, 1.03% 75.17%, 0.80% 66.19%, 0.59% 58.01%, 0.78% 50.17%, 0.77% 42.36%, 1.13% 34.27%, 1.84% 25.60%, 2.85% 15.86%)";
