import { OUTFIT_WORDS } from '@ci/shared';
import { RESIDENTS, rollLook } from '@ci/sim';
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { getBuilt, SEGMENTS, Slot, variantFor } from '../src/render/sculpt';
import { bakeTile } from '../src/render/sculpt/paint';
import { buildPalette, type SculptColors } from '../src/render/sculpt/palette';

/** The courthouse judge sat there in a bathrobe (Dec 26): a gown of their own, black whatever else they have on. */
const look: SculptColors = {
  skin: 0xe0b08a,
  top: 0x9ad0c0,
  bottom: 0xc8c0b0,
  hair: 0xe4e2dc,
  outfit: 'judge',
};
const seg = (name: string) => SEGMENTS.find((s) => s.name === name)!;
/** The slots of the pixels of the front of the trunk. */
const front = (sex: 'm' | 'f') => {
  const v = variantFor({ ...look, sex });
  const all = bakeTile('spine', v, getBuilt(seg('spine'), v, 'high'), false)!;
  const n = [0, 0, 0];
  for (let j = 0; j < 232; j++)
    for (let i = 0; i < 176; i++) {
      const s = all[j * 352 + i]! & 127;
      if (s === Slot.wearLight) n[0]!++;
      if (s === Slot.wearAccent) n[1]!++;
      if (s === Slot.top || s === Slot.topRing) n[2]!++;
    }
  return n as [number, number, number];
};

it('a black gown with white linen at the neck, on a man and on a woman', () => {
  for (const sex of ['m', 'f'] as const) {
    const [white, accent, black] = front(sex);
    expect(white, sex).toBeGreaterThan(800);
    expect(accent, sex).toBeGreaterThan(80); // his tie, the edge of her lace
    expect(black, sex).toBeGreaterThan(white * 4);
    const p = buildPalette({ ...look, sex });
    for (const slot of [Slot.top, Slot.bottom, Slot.shoe])
      expect(Math.max(...p.subarray(slot * 3, slot * 3 + 3)), `${sex} ${slot}`).toBeLessThan(0.05);
  }
});

it('wide sleeves, white cuffs, dress shoes, and no slippers', () => {
  const v = variantFor({ ...look, sex: 'm' });
  expect(v.shoe).toBe('dress');
  const suit = variantFor({ ...look, sex: 'm', outfit: 'suit' });
  const wide = (w: typeof v, y: number) => {
    let x = 0.13;
    while (x > 0 && seg('elbowL').sample(x, y, 0, w) > 0) x -= 0.001;
    return x;
  };
  expect(wide(v, -0.22)).toBeGreaterThan(wide(suit, -0.22) + 0.025);
  // Past the hem there is only the shirt's cuff.
  expect(wide(v, -0.26)).toBeLessThan(0.065);
  const built = getBuilt(seg('elbowL'), v, 'low').position as THREE.BufferAttribute;
  expect(built.count).toBeGreaterThan(100);
});

it('nobody in town rolls it by chance, and dispatch can say it', () => {
  for (let i = 0; i < 2000; i++) expect(rollLook(i, 'civ').outfit).not.toBe('judge');
  expect(OUTFIT_WORDS.judge).toMatch(/judge's robe/);
});

it('the courthouse judge wears it', () => expect(RESIDENTS.judge!.look.outfit).toBe('judge'));
