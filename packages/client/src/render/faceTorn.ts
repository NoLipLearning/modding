import type * as THREE from 'three';
import { Slot } from './sculpt/palette';

/**
 * What wounds have taken out of a face. The drawn face stays one whole picture on the skin as it was before
 * the shot, and the true outline of every hole is rubbed out of it: cutting the skin's own triangles away
 * ripped mouths and eyes into shards as soon as they moved.
 */
export type Torn = {
  /** Outlines of open flesh, seen from the front: x, y, x, y ... in the head's own units. */
  shapes: number[][];
  /** How much of the mouth and of each eye is gone, 0 to 1. */
  mouth: number;
  eyeL: number;
  eyeR: number;
};

const OPEN = new Set<number>([
  Slot.flesh,
  Slot.fleshB,
  Slot.fleshDark,
  Slot.rim,
  Slot.rimDark,
  Slot.bone,
  Slot.boneDark,
]);

const inside = (s: number[], x: number, y: number): boolean => {
  let odd = false;
  for (let i = 0, j = s.length - 2; i < s.length; j = i, i += 2)
    if (s[i + 1]! > y !== s[j + 1]! > y) {
      const at = s[i]! + ((y - s[i + 1]!) / (s[j + 1]! - s[i + 1]!)) * (s[j]! - s[i]!);
      if (x < at) odd = !odd;
    }
  return odd;
};

function share(shapes: number[][], cx: number, cy: number, rx: number, ry: number): number {
  let all = 0;
  let gone = 0;
  for (let i = -4; i <= 4; i++)
    for (let j = -4; j <= 4; j++) {
      if (i * i + j * j > 18) continue;
      const x = cx + (i / 4.25) * rx;
      const y = cy + (j / 4.25) * ry;
      all++;
      if (shapes.some((s) => inside(s, x, y))) gone++;
    }
  return gone / all;
}

const CELL = 0.005;
const COLS = 44;
const ROWS = 60;
const LEFT = -COLS * CELL * 0.5;
const LOW = 0.01;
/** Bits of skin smaller than this many cells, with a hole all round them, go with the hole. */
const CRUMB = 60;

/** The gaps and crumbs of skin inside the holes, as more shapes: flecks of ink and blood hung in the air there. */
function fill(shapes: number[][]): number[][] {
  const open = new Uint8Array(COLS * ROWS);
  const at = (i: number, j: number) => i >= 0 && j >= 0 && i < COLS && j < ROWS && open[j * COLS + i]! > 0;
  for (const s of shapes) {
    let [x0, x1, y0, y1] = [9, -9, 9, -9];
    for (let i = 0; i < s.length; i += 2) {
      x0 = Math.min(x0, s[i]!);
      x1 = Math.max(x1, s[i]!);
      y0 = Math.min(y0, s[i + 1]!);
      y1 = Math.max(y1, s[i + 1]!);
    }
    const to = (v: number, from: number, n: number) =>
      Math.max(0, Math.min(n - 1, Math.floor((v - from) / CELL)));
    for (let j = to(y0, LOW, ROWS); j <= to(y1, LOW, ROWS); j++)
      for (let i = to(x0, LEFT, COLS); i <= to(x1, LEFT, COLS); i++)
        if (inside(s, LEFT + (i + 0.5) * CELL, LOW + (j + 0.5) * CELL)) open[j * COLS + i] = 1;
  }
  const more: number[] = [];
  // A cell with a hole on two facing sides is a gap in it.
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++)
      if (!at(i, j) && ((at(i - 1, j) && at(i + 1, j)) || (at(i, j - 1) && at(i, j + 1))))
        more.push(j * COLS + i);
  for (const c of more) open[c] = 1;
  const seen = new Uint8Array(COLS * ROWS);
  for (let c = 0; c < seen.length; c++) {
    if (seen[c] || open[c]) continue;
    const lump = [c];
    let edge = false;
    seen[c] = 1;
    for (let k = 0; k < lump.length; k++) {
      const i = lump[k]! % COLS;
      const j = (lump[k]! / COLS) | 0;
      if (i === 0 || j === 0 || i === COLS - 1 || j === ROWS - 1) edge = true;
      for (const [a, b] of [
        [i + 1, j],
        [i - 1, j],
        [i, j + 1],
        [i, j - 1],
      ] as const) {
        const d = b * COLS + a;
        if (a < 0 || b < 0 || a >= COLS || b >= ROWS || seen[d] || open[d]) continue;
        seen[d] = 1;
        lump.push(d);
      }
    }
    if (!edge && lump.length < CRUMB) more.push(...lump);
  }
  return more.map((c) => {
    const x = LEFT + (c % COLS) * CELL;
    const y = LOW + ((c / COLS) | 0) * CELL;
    return [x, y, x + CELL, y, x + CELL, y + CELL, x, y + CELL];
  });
}

/** `slots`: what each corner of the wounded head is made of, three numbers a corner (the first counts). */
export function tornFace(geo: THREE.BufferGeometry, slots: ArrayLike<number>): Torn {
  const shapes: number[][] = [];
  const at = geo.getAttribute('position');
  const index = geo.getIndex()!;
  const n = Math.min(index.count, geo.drawRange.count);
  for (let i = 0; i + 2 < n; i += 3) {
    const c = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const open = c.map((v) => OPEN.has(slots[v * 3]!));
    if (!open.includes(true) || c.some((v) => at.getZ(v) < -0.02)) continue;
    // Skin blends into flesh across a triangle: the edge of the hole runs through the middle of it.
    const s: number[] = [];
    for (let k = 0; k < 3; k++) {
      const a = c[k]!;
      const b = c[(k + 1) % 3]!;
      if (open[k]) s.push(at.getX(a), at.getY(a));
      if (open[k] !== open[(k + 1) % 3]) s.push((at.getX(a) + at.getX(b)) / 2, (at.getY(a) + at.getY(b)) / 2);
    }
    shapes.push(s);
  }
  shapes.push(...fill(shapes));
  return {
    shapes,
    mouth: share(shapes, 0, 0.066, 0.038, 0.022),
    eyeL: share(shapes, 0.061, 0.186, 0.022, 0.028),
    eyeR: share(shapes, -0.061, 0.186, 0.022, 0.028),
  };
}
