import { describe, expect, test } from 'vitest';
import { surfaceAt } from '@ci/shared';
import { stateHash, step, createWorld, createShift, emptyInput, stepShift, shiftWorld } from '../src/index';
import { CATALOG } from '../test/content';

const town = CATALOG.levels.neighborhood!;
describe('Market Square', () => {
  for (const id of ['birch-produce', 'spin-cycle']) {
    test(id + ' seats both witnesses and leaves a clear approach', () => {
      const inc = CATALOG.incidents.find((i) => i.id === id)!;
      const site = town.sites!.find((s) => s.id === id)!;
      expect(site.district).toBe('market');
      for (let seed = 0; seed < 15; seed++) {
        const w = createWorld(town, inc, { seed, driverMode: 'comply' });
        expect(w.civilians.map((c) => c.name)).toEqual(
          expect.arrayContaining(id === 'birch-produce' ? ['Rosa', 'Cal'] : ['June', 'Inez']),
        );
      }
      const pair = [1, 2].map(() => createWorld(town, inc, { seed: 42, driverMode: 'random' }));
      for (const sim of pair) for (let t = 0; t < 300; t++) step(sim, emptyInput(sim));
      expect(stateHash(pair[0]!)).toEqual(stateHash(pair[1]!));
      const a = site.points!.playerStart!,
        b = site.points!.suspectStart!;
      for (let i = 0; i <= 50; i++) {
        const x = a.x + ((b.x - a.x) * i) / 50,
          z = a.z + ((b.z - a.z) * i) / 50;
        expect(
          town.solids.some(
            (s) => x > s.minX - 0.35 && x < s.maxX + 0.35 && z > s.minZ - 0.35 && z < s.maxZ + 0.35,
          ),
        ).toBe(false);
      }
    });
  }
  test('traffic and shoppers stay on their paths', () => {
    expect(town.routes?.some((r) => r.id === 'market-loop')).toBe(true);
    for (const route of [...town.routes!, ...town.walks!].filter(
      (r) => r.id.startsWith('market-') || r.id === 'quay-extension',
    )) {
      for (const [i, a] of route.points.entries()) {
        const b = route.points[(i + 1) % route.points.length]!;
        for (let n = 0; n <= 200; n++) {
          const x = a.x + ((b.x - a.x) * n) / 200,
            z = a.z + ((b.z - a.z) * n) / 200;
          const msg = route.id + ' at ' + x + ',' + z;
          expect(surfaceAt(town, x, z), msg).toBe(
            route.id === 'market-loop' ? 'road' : route.id === 'quay-extension' ? 'wood' : 'concrete',
          );
          expect(
            town.solids.some(
              (s) => x > s.minX - 0.3 && x < s.maxX + 0.3 && z > s.minZ - 0.3 && z < s.maxZ + 0.3,
            ),
            msg,
          ).toBe(false);
        }
      }
    }
  });
});

test('market traffic does not jam on the daytime shift', () => {
  for (const time of ['day', 'dusk'] as const)
    for (const seed of [1, 2, 4]) {
      const s = createShift(town, { seed, incidents: CATALOG.incidents, length: 1200, time });
      s.nextCallAt = 1e9;
      s.nextOnViewAt = 1e9;
      const still = new Map<string, number>();
      for (let i = 0; i < 30 * 150; i++) {
        const w = shiftWorld(s);
        stepShift(
          s,
          w.officers.map((_, j) => emptyInput(w, j)),
        );
        for (const c of s.patrol.cars) {
          if (c.ai?.mode !== 'drive') continue;
          const t = Math.abs(c.speed) < 0.3 ? (still.get(c.id) ?? 0) + 1 : 0;
          still.set(c.id, t);
          if (t >= 2700) throw Error(JSON.stringify({ time, seed, id: c.id, pos: c.pos, ai: c.ai }));
        }
      }
    }
}, 60000);
