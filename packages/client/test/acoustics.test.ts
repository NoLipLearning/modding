import { describe, expect, test } from 'vitest';
import type { Level } from '@ci/shared';
import { classifySpace, MUFFLE, OcclusionCache, occlusionFor, ringStrength } from '../src/audio/acoustics';

const box = (minX: number, maxX: number, minZ: number, maxZ: number) => ({ minX, maxX, minZ, maxZ });
const level = {
  interior: {
    rooms: [
      { id: 'closet', name: 'Closet', areas: [box(0, 3, 0, 3)] },
      { id: 'big', name: 'Living room', areas: [box(10, 18, 0, 6)] },
      { id: 'h', name: 'Hallway', areas: [box(20, 22, 0, 4)] },
    ],
  },
} as unknown as Level;

describe('space classification', () => {
  test('outside every room is outdoors', () => {
    expect(classifySpace(level, 50, 50)).toBe('outdoors');
  });
  test('a small room, a big room and a hallway', () => {
    expect(classifySpace(level, 1, 1)).toBe('small');
    expect(classifySpace(level, 14, 3)).toBe('hall');
    expect(classifySpace(level, 21, 2)).toBe('hall');
  });
  test('a level with no interior is all outdoors', () => {
    expect(classifySpace({} as Level, 1, 1)).toBe('outdoors');
  });
});

describe('occlusion', () => {
  test('a blocked source is quieter and low-passed, a clear one untouched', () => {
    const b = occlusionFor(true);
    expect(b).toEqual(MUFFLE);
    expect(b.gain).toBeLessThan(1);
    expect(b.cutoff).toBeGreaterThan(0);
    expect(occlusionFor(false)).toEqual({ gain: 1, cutoff: 0 });
  });

  test('each source is tested at most a few times a second', () => {
    let t = 0;
    let calls = 0;
    const c = new OcclusionCache(() => t, 0.3);
    const test = () => (calls++, true);
    expect(c.blocked('a', test)).toBe(true);
    t = 0.1;
    c.blocked('a', test);
    expect(calls).toBe(1);
    c.blocked('b', test);
    expect(calls).toBe(2);
    t = 0.4;
    c.blocked('a', test);
    expect(calls).toBe(3);
  });
});

describe('ear ring', () => {
  test('rings when a shot is close, not when far', () => {
    expect(ringStrength(0)).toBe(1);
    expect(ringStrength(3)).toBeGreaterThan(ringStrength(6));
    expect(ringStrength(30)).toBe(0);
  });
});
