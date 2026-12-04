import { describe, expect, test } from 'vitest';
import { createLensDrops, LENS_DROPS, LENS_LIFE, LENS_RANGE } from '../src/render/lensDrops';

describe('blood on the bodycam lens', () => {
  test('a close hit puts a few drops on the glass, more the closer it is; a far one puts none', () => {
    const lens = createLensDrops(() => 1);
    expect(lens.hit(LENS_RANGE + 0.1, 7)).toBe(0);
    expect(lens.count()).toBe(0);
    const arm = lens.hit(1.4, 7);
    expect(arm).toBeGreaterThanOrEqual(2);
    lens.reset();
    expect(lens.hit(0.2, 7)).toBeGreaterThan(arm);
    // Every drop is on the screen.
    for (let i = 0; i < LENS_DROPS; i++) {
      if (lens.data[i * 4 + 3]! < 0) continue;
      expect(lens.data[i * 4]).toBeGreaterThan(0.05);
      expect(lens.data[i * 4]).toBeLessThan(0.95);
      expect(lens.data[i * 4 + 1]).toBeGreaterThan(0.2);
    }
  });

  test('drops fade away, never pile up past the limit, and gore set to none means no drops', () => {
    const lens = createLensDrops(() => 1);
    for (let s = 0; s < 10; s++) lens.hit(0.3, s);
    expect(lens.count()).toBe(LENS_DROPS);
    for (let i = 0; i < LENS_LIFE * 30 + 2; i++) lens.update(1 / 30);
    expect(lens.count()).toBe(0);
    const off = createLensDrops(() => 0);
    expect(off.hit(0.3, 1)).toBe(0);
    expect(off.count()).toBe(0);
  });

  test('the same shot lands the same drops (so the video matches)', () => {
    const a = createLensDrops(() => 1);
    const b = createLensDrops(() => 1);
    a.hit(0.8, 1234);
    b.hit(0.8, 1234);
    expect([...a.data]).toEqual([...b.data]);
  });
});
