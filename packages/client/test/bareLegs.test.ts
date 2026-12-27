import { expect, it } from 'vitest';
import { getBuilt, SEGMENTS, Slot, variantFor } from '../src/render/sculpt';
import { bakeTile } from '../src/render/sculpt/paint';

/** A man "in his underwear" had skin-coloured trousers on, with a hem at the ankle (Dec 26). */
it('no trousers means bare legs: no hem, no seams and no trouser cloth below the knee', () => {
  const look = { skin: 0xd8a878, top: 0xf0f0f0, bottom: 0xd8a878, hair: 0x2a2018 };
  const cloth = (bottom: number) => {
    const v = variantFor({ ...look, bottom });
    const seg = SEGMENTS.find((s) => s.name === 'kneeL')!;
    const slots = new Set([...bakeTile('kneeL', v, getBuilt(seg, v, 'low'), false)!].map((s) => s & 127));
    return [Slot.bottom, Slot.bottomHem, Slot.stitch].filter((s) => slots.has(s)).length;
  };
  expect(cloth(0xd8a878)).toBe(0);
  expect(cloth(0x2b3552)).toBeGreaterThan(1);
});
