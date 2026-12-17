import { describe, expect, test } from 'vitest';
import { HORN_RANGE, audioLog, sfx } from '../src/audio/sfx';

describe('car horn', () => {
  test('is safe to call before audio has started, and is silent then (nothing to log or leak)', () => {
    audioLog.length = 0;
    expect(() => {
      sfx.carHorn({ x: 3, y: 1, z: 4 });
      sfx.carHorn({ x: 3, y: 1, z: 4 }, true);
      sfx.carHorn({ x: HORN_RANGE * 2, y: 1, z: 0 });
    }).not.toThrow();
    expect(audioLog).toEqual([]);
    expect(HORN_RANGE).toBeGreaterThan(30);
  });
});
