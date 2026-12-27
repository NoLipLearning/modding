import { rollLook } from '@ci/sim';
import { expect, it } from 'vitest';
import { getBuilt, SEGMENTS, Slot, variantFor } from '../src/render/sculpt';
import { lettered } from '../src/render/sculpt/anatomy';
import { bakeTile } from '../src/render/sculpt/paint';

/** Eric, Dec 26: "do the white uniform shirt but add more detail to the shirt and give it offical markings". */
const v = variantFor({ skin: 0xc59374, top: 0xf2f4f6, bottom: 0x1b1f27, hair: 0x2a2018, outfit: 'medic' });
const tile = (name: 'spine' | 'shoulderL' | 'shoulderR') => {
  const seg = SEGMENTS.find((s) => s.name === name)!;
  // The slot of every pixel, then the soft ones among them (paint.ts).
  const pixels = bakeTile(name, v, getBuilt(seg, v, 'low'), false)!.subarray(
    0,
    name === 'spine' ? 352 * 232 : 88 * 132,
  );
  return new Set([...pixels].map((s) => s & 127));
};

it('what is printed on it has soft edges, not steps', () => {
  const seg = SEGMENTS.find((s) => s.name === 'spine')!;
  const all = bakeTile('spine', v, getBuilt(seg, v, 'low'), false)!;
  const soft = all.subarray(352 * 232);
  expect(soft.length % 5).toBe(0);
  expect(soft.length / 5).toBeGreaterThan(300);
  // Part one colour and part the other, somewhere on nearly every edge.
  const mixed = soft.filter((_, i) => i % 5 === 4).filter((k) => k > 0);
  expect(mixed.length / (soft.length / 5)).toBeGreaterThan(0.3);
});

it('the shirt has its navy marks, white letters and gold badge, and a patch on both sleeves', () => {
  for (const part of ['spine', 'shoulderL', 'shoulderR'] as const)
    for (const slot of [Slot.wear, Slot.wearLight, Slot.wearAccent])
      expect(tile(part).has(slot), `${part} ${slot}`).toBe(true);
});

it('the letters read the right way round', () => {
  // The top left of the L is there, the top right is not; an M comes down in the middle.
  expect(lettered('L', -1, 2, 1, 1)).toBe(true);
  expect(lettered('L', 1, 2, 1, 1)).toBe(false);
  expect(lettered('M', -1.6, 0, 1, 1) && lettered('M', 1.6, 0, 1, 1) && lettered('M', 0, -0.6, 1, 1)).toBe(
    true,
  );
});

it('nobody in town rolls a medic uniform by chance', () => {
  for (let i = 0; i < 2000; i++) expect(rollLook(i, 'civ').outfit).not.toBe('medic');
});
