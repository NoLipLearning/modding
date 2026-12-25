import { expect, test } from 'vitest';
import { rollLook, streetLook } from '../src/index';
import { apart, SAME } from '../src/wardrobe';

test('fourteen passers-by: nobody meets their double, and men and women stay who their voice says', () => {
  const crowd = Array.from({ length: 14 }, (_, i) => streetLook(i));
  for (const sex of ['m', 'f'])
    for (const [i, a] of crowd.filter((l) => l.sex === sex).entries())
      for (const b of crowd.filter((l) => l.sex === sex).slice(i + 1))
        expect(a.outfit !== b.outfit || apart(a.top, b.top) >= SAME).toBe(true);
  crowd.forEach((l, i) => expect(l.sex).toBe(rollLook(i * 7919 + 13, 'walker').sex));
  expect(new Set(crowd.map((l) => l.hairdo)).size).toBeGreaterThanOrEqual(6);
  expect(new Set(crowd.map((l) => l.outfit)).size).toBeGreaterThanOrEqual(8);
  expect(crowd.some((l) => l.old)).toBe(true);
});
