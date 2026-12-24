import * as THREE from 'three';
import { fine, out, SEGMENT_BY_NAME, type SegmentName, type Variant } from './anatomy';
import { sampleGrid } from './carve';
import type { Built } from './body';
import { Slot } from './palette';

/**
 * The picture a person's clothes are painted from. The body's corners are 1.5 cm apart, so a tie or a
 * pocket coloured corner by corner had blurred, ragged edges. Each part is therefore also looked at
 * pixel by pixel (about 4 mm): trunk and hips from the front and from behind, limbs unrolled. The
 * shapes are the sculpt's own (`sample` in anatomy.ts), with the thin things only a picture can show
 * (`fine`): stitching, pockets, belt loops. Which slot each pixel has is shared by everyone with the same
 * shape (`Built.tile`); the colours are each person's own.
 */
export const PARTS: readonly SegmentName[] = [
  'spine',
  'hips',
  'shoulderL',
  'shoulderR',
  'elbowL',
  'elbowR',
  'hipL',
  'hipR',
  'kneeL',
  'kneeR',
];
/** Parts from here on are unrolled; the ones before are seen from the front and from behind. */
export const CYL_FROM = 2;
export const PAINT_W = 352;
export const PAINT_H = 460;
type Tile = { x: number; y: number; w: number; h: number };
/** Where each part's picture is: a left limb and its right share one. */
const TILES: readonly Tile[] = [
  { x: 0, y: 0, w: 176, h: 232 },
  { x: 0, y: 232, w: 176, h: 96 },
  { x: 0, y: 328, w: 88, h: 132 },
  { x: 88, y: 328, w: 88, h: 132 },
  { x: 176, y: 328, w: 88, h: 132 },
  { x: 264, y: 328, w: 88, h: 132 },
];
const tileOf = (part: number) => TILES[part < CYL_FROM ? part : CYL_FROM + ((part - CYL_FROM) >> 1)]!;
/** Per part: left edge, width, bottom, height of what the picture covers (its own space). */
export const BOX: readonly (readonly [number, number, number, number])[] = PARTS.map((n) => {
  const b = SEGMENT_BY_NAME.get(n)!.box;
  return [b[0], b[1] - b[0], b[2], b[3] - b[2]];
});
/** Per part: where that is in the picture (0 to 1). The back of a trunk is one width to the right. */
export const RECT = PARTS.map((_, i) => {
  const t = tileOf(i);
  return [t.x / PAINT_W, t.y / PAINT_H, t.w / PAINT_W, t.h / PAINT_H] as const;
});

/** Set on a pixel where one piece of clothing meets another: drawn darker, like an inked line. */
const EDGE = 128;
/** What counts as one piece, so that a stitch or a hem gets no line of its own. */
const layer = (s: number) =>
  s === Slot.topRing || s === Slot.topStitch
    ? Slot.top
    : s === Slot.bottomSeam || s === Slot.bottomHem || s === Slot.stitch
      ? Slot.bottom
      : s;

/** The slot of every pixel of a part, or null for a part with no clothes on it. `rough` for slow machines. */
export function bakeTile(name: SegmentName, v: Variant, built: Built, rough: boolean): Uint8Array | null {
  const part = PARTS.indexOf(name);
  if (part < 0) return null;
  const seg = SEGMENT_BY_NAME.get(name)!;
  const t = tileOf(part);
  const flat = part < CYL_FROM;
  const w = flat ? t.w * 2 : t.w;
  const slots = new Uint8Array(w * t.h).fill(255);
  const [x0, wide, y0, high] = BOX[part]!;
  const step = rough ? 2 : 1;
  const g = built.grid;
  const reach = flat ? 0.3 : 0.125;
  fine.on = true;
  for (let j = 0; j < t.h; j += step) {
    let last = reach;
    for (let i = 0; i < w; i += step) {
      const y = y0 + ((j + 0.5) / t.h) * high;
      let x = 0;
      let dx = 0;
      let dz: number;
      if (flat) {
        x = x0 + (((i % t.w) + 0.5) / t.w) * wide;
        dz = i < t.w ? 1 : -1;
      } else {
        const a = ((i + 0.5) / w - 0.5) * Math.PI * 2;
        dx = Math.sin(a) * seg.side;
        dz = Math.cos(a);
      }
      // In from outside until the skin.
      // From just outside where the spot next to it was, if that is clear of the body.
      let r = Math.min(reach, last + 0.02);
      if (r < reach && sampleGrid(g, x + dx * r, y, dz * r) < 0.004) r = reach;
      for (let k = 0; k < 40 && r > -0.02; k++) {
        const d = sampleGrid(g, x + dx * r, y, dz * r);
        if (d < 0.0008) break;
        r -= d >= 1 ? 0.02 : Math.max(0.0015, d * 0.8);
      }
      last = r <= -0.02 ? reach : r;
      if (r <= -0.02 || (!flat && r <= 0.01)) continue;
      seg.sample(x + dx * r, y, dz * r, v);
      for (let b = 0; b < step; b++)
        for (let a = 0; a < step; a++) if (j + b < t.h && i + a < w) slots[(j + b) * w + i + a] = out.slot;
    }
  }
  fine.on = false;
  // Past the outline the nearest colour goes on, so none of the empty picture shows at an edge.
  const half = flat ? t.w : w;
  for (let j = 0; j < t.h; j++)
    for (let s = 0; s < w; s += half) {
      const row = slots.subarray(j * w + s, j * w + s + half);
      const first = row.findIndex((q) => q !== 255);
      if (first < 0) continue;
      let last = half - 1;
      while (row[last] === 255) last--;
      row.fill(row[first]!, 0, first).fill(row[last]!, last + 1);
      for (let i = first; i < last; i++) if (row[i] === 255) row[i] = row[i - 1]! & 127;
    }
  for (let j = 1; j < t.h; j++) if (slots[j * w] === 255) slots.copyWithin(j * w, (j - 1) * w, j * w);
  for (let j = t.h - 2; j >= 0; j--)
    if (slots[j * w] === 255) slots.copyWithin(j * w, (j + 1) * w, (j + 2) * w);
  const plain = slots.slice();
  for (let j = 0; j < t.h; j++)
    for (let i = 0; i < w; i++) {
      const at = j * w + i;
      const me = layer(plain[at]!);
      const right = i + 1 < w && (i + 1) % half ? layer(plain[at + 1]!) : me;
      const up = j + 1 < t.h ? layer(plain[at + w]!) : me;
      if (right !== me || up !== me) slots[at]! |= EDGE;
    }
  return slots;
}

/** Colours a person's picture. Every part with a tile is put in its place. */
export function paintPicture(
  into: THREE.DataTexture | null,
  tiles: readonly (readonly [SegmentName, Uint8Array | null | undefined, Float32Array])[],
): THREE.DataTexture {
  const tex = into ?? new THREE.DataTexture(new Uint8Array(PAINT_W * PAINT_H * 4), PAINT_W, PAINT_H);
  const data = tex.image.data as Uint8Array;
  const pixels = new Uint32Array(data.buffer, data.byteOffset, PAINT_W * PAINT_H);
  const c = new THREE.Color();
  // The four bytes of each slot's colour in one go: this runs whenever anybody walks in.
  const bytes = new Uint8Array(256 * 4);
  const words = new Uint32Array(bytes.buffer);
  let of: Float32Array | null = null;
  for (const [name, slots, palette] of tiles) {
    const part = PARTS.indexOf(name);
    if (!slots || part < 0) continue;
    if (of !== palette) {
      of = palette;
      for (let s = 0; s < 256; s++) {
        const p = (s & 127) * 3;
        c.setRGB(palette[p] ?? 0, palette[p + 1] ?? 0, palette[p + 2] ?? 0);
        if (s & EDGE) c.multiplyScalar(0.5);
        c.convertLinearToSRGB();
        bytes.set([c.r * 255, c.g * 255, c.b * 255, 255], s * 4);
      }
    }
    const t = tileOf(part);
    const w = part < CYL_FROM ? t.w * 2 : t.w;
    for (let j = 0; j < t.h; j++) {
      const row = (t.y + j) * PAINT_W + t.x;
      for (let i = 0; i < w; i++) pixels[row + i] = words[slots[j * w + i]!]!;
    }
  }
  if (!into) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
  }
  tex.needsUpdate = true;
  return tex;
}
