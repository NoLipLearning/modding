import type * as THREE from 'three';
import { PartKit } from './partKit';

/**
 * The paperwork of a traffic stop, for a hand, a table or the ground. Every piece lies flat with its
 * long side along +x and its face up, starting at the hand's end (x 0).
 */
const INK = 0x3a3c44;

/** Rows of writing on a sheet `w` long and `d` wide, its top at `y`. */
function rows(k: PartKit, x0: number, w: number, d: number, y: number, n: number, ink = INK): PartKit {
  for (let i = 0; i < n; i++) {
    const long = d * (0.55 + ((i * 37) % 5) * 0.07);
    k.box(ink, [0.005, 0.001, long], [x0 + w - ((i + 1) * w) / (n + 1), y, (d - long) / 2 - d * 0.06]);
  }
  return k;
}

export const PAPERWORK: Record<string, () => THREE.Group> = {
  /** The citation book: hard back, a wad of yellow slips, the top one half filled in, and a pen. */
  ticketBook: () => {
    const k = new PartKit()
      .box(0x1c2230, [0.23, 0.008, 0.115], [0.115, 0.004, 0])
      .box(0xe8dfc0, [0.2, 0.018, 0.1], [0.105, 0.017, 0])
      .box(0xe9cf4a, [0.2, 0.002, 0.1], [0.105, 0.027, 0])
      .box(0x1c2230, [0.03, 0.03, 0.115], [0.215, 0.015, 0])
      .box(0xb02a22, [0.012, 0.001, 0.07], [0.185, 0.029, 0])
      .box(0x101318, [0.14, 0.009, 0.009], [0.1, 0.034, -0.035], [0, 0.35, 0])
      .box(0xc8ccd2, [0.016, 0.006, 0.006], [0.023, 0.034, -0.063], [0, 0.35, 0]);
    return rows(k, 0.02, 0.15, 0.09, 0.0285, 6).build('hold:ticketBook');
  },
  /** One slip torn off it: the $80. */
  ticket: () =>
    rows(
      new PartKit()
        .box(0xe9cf4a, [0.2, 0.002, 0.1], [0.1, 0.002, 0])
        .box(0xb02a22, [0.02, 0.001, 0.07], [0.18, 0.0035, 0])
        .box(0xb02a22, [0.022, 0.001, 0.045], [0.03, 0.0035, 0.02]),
      0.04,
      0.13,
      0.09,
      0.0035,
      5,
    ).build('hold:ticket'),
  clipboard: () =>
    rows(
      new PartKit()
        .box(0x6b4a2c, [0.32, 0.006, 0.23], [0.16, 0.003, 0])
        .box(0xf2efe6, [0.28, 0.006, 0.21], [0.145, 0.009, 0])
        .box(0xc8ccd2, [0.03, 0.014, 0.1], [0.3, 0.013, 0])
        .box(0x8a9098, [0.012, 0.02, 0.06], [0.312, 0.018, 0]),
      0.02,
      0.25,
      0.19,
      0.0125,
      9,
    ).build('hold:clipboard'),
  /** The insurance card, which expired. */
  insurance: () =>
    rows(
      new PartKit()
        .box(0xf4f2ea, [0.15, 0.002, 0.085], [0.075, 0.002, 0])
        .box(0x2a5ab0, [0.02, 0.001, 0.085], [0.14, 0.0035, 0]),
      0.01,
      0.11,
      0.075,
      0.0035,
      4,
    ).build('hold:insurance'),
  /** Everything from the console at once: letters, receipts and one thing that might be it. */
  papers: () => {
    const k = new PartKit()
      .box(0xf2efe6, [0.28, 0.004, 0.21], [0.14, 0.003, 0], [0, 0.05, 0])
      .box(0xe4dcc8, [0.27, 0.004, 0.2], [0.15, 0.008, 0.01], [0, -0.16, 0.01])
      .box(0xf6f4ee, [0.24, 0.003, 0.11], [0.13, 0.013, -0.03], [0, 0.22, 0])
      .box(0xd8b0a8, [0.18, 0.003, 0.08], [0.17, 0.017, 0.04], [0, -0.3, 0])
      .box(0x9ab0c8, [0.05, 0.001, 0.06], [0.2, 0.0155, -0.05], [0, 0.22, 0]);
    return rows(k, 0.03, 0.14, 0.09, 0.0155, 4).build('hold:papers');
  },
};
