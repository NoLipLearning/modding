import { describe, expect, test } from 'vitest';
import { loadOrder } from '../src/audio/clips';

describe('voice clips load in an order that serves the first conversation', () => {
  test('officer lines first, then the speakers take turns instead of every driver line first', () => {
    const ids = ['civilian/a', 'civilian/b', 'driver/a', 'driver/b', 'driver/c', 'officer/a', 'dispatch/a'];
    const out = loadOrder(ids);
    expect(out[0]).toBe('officer/a');
    expect(
      out
        .slice(1, 4)
        .map((i) => i.split('/')[0])
        .sort(),
    ).toEqual(['civilian', 'dispatch', 'driver']);
    expect([...out].sort()).toEqual([...ids].sort());
  });
});
