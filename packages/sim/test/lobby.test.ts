import { describe, expect, test } from 'vitest';
import { siteLevel } from '@ci/shared';
import { CATALOG } from './content';
import { findPath, walkable } from '../src/nav';
import { createWorld, emptyInput, step } from '../src/index';

// Places-and-calls plan, step P5: the Paid Leave PD front lobby can be walked into.
describe('the station lobby', () => {
  const town = CATALOG.levels['neighborhood']!;
  const site = town.sites!.find((s) => s.id === 'station-lobby')!;
  const level = siteLevel(town, site);
  const pt = (k: string) => site.points![k]!;
  const solidAt = (x: number, z: number) =>
    level.solids.some((s) => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ);

  test('is a lobby site with the points its calls use', () => {
    expect(site.kinds).toEqual(['lobby']);
    for (const k of [
      'playerStart',
      'frontStep',
      'suspectStart',
      'clerkStart',
      'shopperStart',
      'storeExit',
      'backYard',
    ])
      expect(site.points![k], k).toBeDefined();
  });

  // The side wings are enterable now too (every building opens, Eric Dec 19), each by its own door,
  // so a straight line from the lobby into either wing still hits a wall.
  test('the lobby is open, and walls keep it apart from the rest of the station', () => {
    const lobby = pt('suspectStart');
    expect(solidAt(lobby.x, lobby.z)).toBe(false);
    expect(walkable(level, lobby, { x: 12, z: -93 })).toBe(false);
    expect(walkable(level, lobby, { x: 33, z: -93 })).toBe(false);
  });

  test('the shift start is not blocked', () => {
    const start = town.points['playerStart']!;
    expect(solidAt(start.x, start.z)).toBe(false);
    expect(findPath(level, start, pt('frontStep'))).not.toBeNull();
  });

  test('walk in from the pavement, and the desk is behind a locked staff door', () => {
    for (const [a, b] of [
      ['playerStart', 'frontStep'],
      ['frontStep', 'suspectStart'],
      ['suspectStart', 'shopperStart'],
      ['suspectStart', 'backYard'],
    ] as const) {
      const p = findPath(level, pt(a), pt(b));
      expect(p, `${a} to ${b}`).not.toBeNull();
      for (let i = 1; i < p!.length - 1; i++) expect(walkable(level, p![i - 1]!, p![i]!)).toBe(true);
    }
    const staff = level.doors!.find((d) => d.id === 'station-lobby:staffDoor')!;
    expect(staff.locked).toBe(true);
  });
});

describe('the lobby calls', () => {
  const town = CATALOG.levels['neighborhood']!;
  const inLobby = (p: { x: number; z: number }) => p.x > 17 && p.x < 27 && p.z > -97.5 && p.z < -89;
  for (const id of ['report-an-officer', 'evidence-return']) {
    test(`${id} starts inside the lobby and plays without getting stuck`, () => {
      const inc = CATALOG.incidents.find((i) => i.id === id)!;
      expect(inc).toBeDefined();
      for (const seed of [1, 2, 3]) {
        const w = createWorld(town, inc, { seed, driverMode: 'asHappened', site: 'station-lobby' });
        expect(inLobby(w.driver.pos), `suspect at ${JSON.stringify(w.driver.pos)}`).toBe(true);
        expect(w.extras.length, 'no lookout').toBe(0);
        for (let i = 0; i < 30 * 10; i++) step(w, emptyInput(w));
        expect(Number.isFinite(w.driver.pos.x)).toBe(true);
      }
    }, 60_000);
  }
});
