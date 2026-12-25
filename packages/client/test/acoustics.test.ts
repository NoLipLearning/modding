import { describe, expect, test } from 'vitest';
import type { Level } from '@ci/shared';
import { createWorld } from '@ci/sim';
import { CATALOG } from '../../sim/test/content';
import { classifySpace, HeardCache, heardFrom, MUFFLE, ringStrength } from '../src/audio/acoustics';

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

// Eric, Dec 24: "make it so the hearing is more directional and I can just tell the person is in the other room".
describe('a voice in the next room', () => {
  const call = CATALOG.incidents.find((i) => i.id === 'domestic-3b')!;
  const fresh = () => createWorld(CATALOG.levels[call.level]!, call, { seed: 1, driverMode: 'comply' });
  const DOOR = 1; // the bedroom's: x 3.6 to 4.5 in the wall at z 5
  const living = { x: 1.2, y: 1.6, z: 2.5 };
  const bedroom = { x: 1.2, y: 1.5, z: 7 };
  const open = (w: ReturnType<typeof fresh>) => {
    w.doors[DOOR]!.open = true;
    w.doors[DOOR]!.angle = w.level.doors![DOOR]!.openAngle;
    return w;
  };

  test('in the same room it is untouched', () => {
    const at = { x: 4, y: 1.5, z: 3 };
    expect(heardFrom(fresh(), living, at)).toEqual({ gain: 1, cutoff: 0, at });
  });

  test('with the door shut only the dull part gets through the wall', () => {
    expect(heardFrom(fresh(), living, bedroom)).toEqual({ ...MUFFLE, at: bedroom });
  });

  test('with the door open it comes out of the doorway, clearer than through the wall and duller than in the room', () => {
    const h = heardFrom(open(fresh()), living, bedroom);
    expect(h.gain).toBeGreaterThan(MUFFLE.gain);
    expect(h.gain).toBeLessThan(1);
    expect(h.cutoff).toBeGreaterThan(MUFFLE.cutoff);
    // He stands straight ahead behind the wall, and is heard off to the side, where the doorway is.
    const side = Math.atan2(h.at.x - living.x, h.at.z - living.z);
    expect(side).toBeGreaterThan(Math.atan2(3.4 - living.x, 5 - living.z));
    expect(side).toBeLessThan(Math.atan2(4.7 - living.x, 5 - living.z));
    // As far off as the way through the door, so walking up to the doorway never makes him boom.
    expect(Math.hypot(h.at.x - living.x, h.at.z - living.z)).toBeGreaterThan(5);
  });

  test('each source is worked out at most a few times a second', () => {
    let t = 0;
    let calls = 0;
    const c = new HeardCache(() => t, 0.3);
    const test = () => (calls++, { ...MUFFLE, at: bedroom });
    c.get('a', test);
    t = 0.1;
    c.get('a', test);
    expect(calls).toBe(1);
    c.get('b', test);
    expect(calls).toBe(2);
    t = 0.4;
    c.get('a', test);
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
