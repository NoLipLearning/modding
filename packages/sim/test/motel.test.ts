import { describe, expect, test } from 'vitest';
import { siteLevel } from '@ci/shared';
import { CATALOG } from './content';
import { findPath, walkable } from '../src/nav';
import { createWorld, emptyInput, step } from '../src/index';

// Places-and-calls plan, step P4: rooms 2 and 4 of the Alibi Inn can be walked into.
describe('the Alibi Inn rooms', () => {
  const town = CATALOG.levels['neighborhood']!;
  for (const [id, kind, z0] of [
    ['motel-2', 'motel2', -48],
    ['motel-4', 'motel4', -56],
  ] as const) {
    const site = town.sites!.find((s) => s.id === id)!;
    const level = siteLevel(town, site);
    const pt = (k: string) => site.points![k]!;

    test(`${id} is a motel room site with its own kind`, () => {
      expect(site.kinds).toEqual(['motelRoom', kind]);
      for (const k of [
        'playerStart',
        'frontStep',
        'suspectStart',
        'victimStart',
        'bathDoorFront',
        'backYard',
      ])
        expect(site.points![k], k).toBeDefined();
    });

    // Every room in town can be entered now (Eric, Dec 19), so the rooms either side are open too,
    // but a wall still stands between them: you can't walk straight through into the neighbours.
    test(`${id} is open inside, and walls keep it apart from the rooms either side`, () => {
      const solidAt = (x: number, z: number) =>
        level.solids.some((s) => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ);
      expect(solidAt(pt('victimStart').x, pt('victimStart').z)).toBe(false);
      expect(solidAt(73, z0 + 2)).toBe(false);
      expect(walkable(level, { x: 73, z: z0 + 2 }, { x: 73, z: z0 - 2 })).toBe(false);
      expect(walkable(level, { x: 73, z: z0 + 2 }, { x: 73, z: z0 + 6 })).toBe(false);
    });

    test(`${id}: walk from the car park into the room and the bathroom`, () => {
      const legs: [string, string][] = [
        ['playerStart', 'frontStep'],
        ['frontStep', 'victimStart'],
        ['victimStart', 'bathDoorFront'],
        ['bathDoorFront', 'suspectStart'],
        ['suspectStart', 'backYard'],
      ];
      for (const [a, b] of legs) {
        const p = findPath(level, pt(a), pt(b));
        expect(p, `${a} to ${b}`).not.toBeNull();
        for (let i = 1; i < p!.length - 1; i++) expect(walkable(level, p![i - 1]!, p![i]!)).toBe(true);
      }
    });
  }
});

describe('the motel calls', () => {
  const town = CATALOG.levels['neighborhood']!;
  const inRoom = (p: { x: number; z: number }) => p.x > 70 && p.x < 77.3;
  for (const [id, site] of [
    ['checkout-time', 'motel-2'],
    ['room-four', 'motel-4'],
    ['motel-noise', 'motel-2'],
    ['motel-noise', 'motel-4'],
  ] as const) {
    test(`${id} at ${site} starts inside the room and plays without getting stuck`, () => {
      const inc = CATALOG.incidents.find((i) => i.id === id)!;
      expect(inc).toBeDefined();
      for (const seed of [1, 2]) {
        const w = createWorld(town, inc, { seed, driverMode: 'asHappened', site });
        expect(inRoom(w.driver.pos), `suspect at ${JSON.stringify(w.driver.pos)}`).toBe(true);
        for (let i = 0; i < 30 * 10; i++) step(w, emptyInput(w));
        expect(Number.isFinite(w.driver.pos.x)).toBe(true);
      }
    }, 60_000);
  }

  test('the locked bathroom door can be talked open', () => {
    const inc = CATALOG.incidents.find((i) => i.id === 'checkout-time')!;
    const w = createWorld(town, inc, { seed: 4, driverMode: 'asHappened', site: 'motel-2' });
    const bath = w.level.doors!.findIndex((d) => d.id === 'motel-2:bathDoor');
    expect(w.doors[bath]!.locked).toBe(true);
    const at = w.site!.points!['bathDoorFront']!;
    w.officer.pos = { x: at.x, y: 0, z: at.z };
    w.events.push({ t: w.t, type: 'cmd', id: 'calm', text: 'Calm down', group: 'talk' });
    for (let i = 0; i < 10; i++) step(w, emptyInput(w));
    expect(w.doors[bath]!.locked).toBe(false);
    expect(w.doors[bath]!.open).toBe(true);
  });
});
