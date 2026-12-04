import { describe, expect, test } from 'vitest';
import { siteLevel } from '@ci/shared';
import { CATALOG } from './content';
import { findPath } from '../src/nav';
import { createWorld, emptyInput, step } from '../src/index';

// Places-and-calls plan, step P6: seven outdoor calls, each at the place of its kind.
const town = CATALOG.levels['neighborhood']!;
const SITES = [
  ['rail-crossing', 'crossing', 'stuck-at-crossing', ['playerStart', 'driverStand']],
  ['harbor-pier', 'pier', 'end-of-the-pier', ['playerStart', 'callerStart', 'suspectStart']],
  ['trailer-court', 'trailerCourt', 'grill-incident', ['playerStart', 'suspectStart', 'backYard']],
  ['church-lawn', 'church', 'bake-sale', ['playerStart', 'suspectStart', 'storeExit', 'backYard']],
  ['storage-yard', 'storage', 'unit-13', ['playerStart', 'suspectStart', 'backYard']],
  ['park-lane', 'barricade', 'flamingo-violation', ['playerStart', 'backYard']],
  ['dales-lot', 'usedCars', 'test-drive', ['playerStart', 'driverStand']],
] as const;

describe('the outdoor call places', () => {
  for (const [id, kind, call, walk] of SITES) {
    const site = town.sites!.find((s) => s.id === id)!;

    test(`${id} is a ${kind} site you can walk around`, () => {
      expect(site).toBeDefined();
      expect(site.kinds).toContain(kind);
      const level = siteLevel(town, site);
      // Every point is inside the walkable town (the pier end used to sit past the edge).
      const b = level.bounds;
      for (const [k, p] of Object.entries(site.points!))
        expect(p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ, k).toBe(true);
      for (let i = 1; i < walk.length; i++) {
        const a = site.points![walk[i - 1]!]!;
        const b = site.points![walk[i]!]!;
        expect(findPath(level, a, b), `${walk[i - 1]} to ${walk[i]}`).not.toBeNull();
      }
    });

    test(`${call} starts at ${id} and plays for ten seconds`, () => {
      const inc = CATALOG.incidents.find((i) => i.id === call)!;
      expect(inc).toBeDefined();
      for (const seed of [1, 2]) {
        const w = createWorld(town, inc, { seed, driverMode: 'asHappened', site: id });
        const near = Object.values(site.points!).some(
          (p) => Math.hypot(p.x - w.driver.pos.x, p.z - w.driver.pos.z) < 3,
        );
        expect(near, `suspect at ${JSON.stringify(w.driver.pos)}`).toBe(true);
        for (let i = 0; i < 30 * 10; i++) step(w, emptyInput(w));
        expect(Number.isFinite(w.driver.pos.x)).toBe(true);
      }
    }, 60_000);
  }
});
