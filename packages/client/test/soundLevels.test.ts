import { expect, test } from 'vitest';
import { rateToFit } from '../src/audio/clips';
import { PLACED_MAKE_UP, SWELL } from '../src/audio/sfx';

test('a clip longer than the time its line has is said quicker, never cut short', () => {
  // "Oh my God" by a man in the $80 ticket call: a 1.3 s take slowed to 0.86 had 1.36 s to be said in.
  expect(1.3 / rateToFit(0.86, 1.3, 1.36)).toBeLessThanOrEqual(1.36 + 1e-9);
  expect(rateToFit(1.1, 1, 5)).toBe(1.1);
  expect(rateToFit(0.86, 1, Infinity)).toBe(0.86);
});

test('the swells a fire is made of add up to one steady sound (it chuffed four times a second)', () => {
  const half = (SWELL.length - 1) / 2;
  for (let i = 0; i <= half; i++) expect(SWELL[i]! ** 2 + SWELL[i + half]! ** 2).toBeCloseTo(1, 5);
});

test("a person's plain talk is as loud as the officer's (tools/audio-scan: taped calls, Dec 24)", () => {
  // At 2.2 people stood 2 to 3 dB over the officer and dispatch in three taped calls: a fair make-up is that much less.
  const lift = 20 * Math.log10(PLACED_MAKE_UP);
  expect(lift).toBeGreaterThan(3.2);
  expect(lift).toBeLessThan(5);
});
