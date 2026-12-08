import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import {
  CHAOS_WARNINGS,
  badReview,
  chaosCall,
  chaosShift,
  computeReview,
  newCar,
  sanity,
  toRecording,
  createWorld,
} from '../src/index';

const folder = (name: string) => {
  const dir = new URL(`../../../content/${name}/`, import.meta.url);
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as unknown);
};
const catalog = buildCatalog(folder('levels'), folder('incidents'));

// A quick pass of the chaos bot (`npm run chaos` runs the long one): every call for 90 seconds of
// random play must not crash, produce a number that isn't one, or review into nonsense.
describe('chaos bot, quick pass', () => {
  for (const incident of catalog.incidents)
    test(`${incident.id} survives random play`, () => {
      const r = chaosCall(catalog.levels[incident.level]!, incident, { seed: 7, maxSeconds: 90 });
      expect(r.problems.filter((p) => !CHAOS_WARNINGS.includes(p.kind))).toEqual([]);
    }, 30_000);

  test('the same seed and inputs play out the same way', () => {
    const inc = catalog.incidents.find((i) => i.id === 'domestic-3b')!;
    const r = chaosCall(catalog.levels[inc.level]!, inc, {
      seed: 11,
      maxSeconds: 60,
      checkDeterminism: true,
    });
    expect(r.problems.filter((p) => p.kind === 'desync')).toEqual([]);
  });

  test('a short patrol shift survives random play', () => {
    const r = chaosShift(catalog.levels.neighborhood!, catalog.incidents, { seed: 3, maxSeconds: 120 });
    expect(r.problems.filter((p) => !CHAOS_WARNINGS.includes(p.kind))).toEqual([]);
  });

  test('spots someone outside the map and a car driving through a person', () => {
    const inc = catalog.incidents.find((i) => i.id === 'traffic-stop')!;
    const w = createWorld(catalog.levels[inc.level]!, inc, { seed: 1, driverMode: 'comply' });
    expect(sanity(w)).toEqual([]);
    const home = { ...w.officer.pos };
    w.officer.pos.x = w.level.bounds.maxX + 10;
    expect(sanity(w).map(([k]) => k)).toEqual(['outOfMap']);
    w.officer.pos = home;
    const car = newCar('test', { ...home }, 0, false);
    car.speed = 8;
    w.cars.push(car);
    expect(sanity(w).map(([k]) => k)).toEqual(['carThroughPerson']);
    // Parked on the same spot is not a problem: people lean on parked cars.
    car.speed = 0;
    expect(sanity(w)).toEqual([]);
  });

  test('spots an impossible review', () => {
    const inc = catalog.incidents.find((i) => i.id === 'traffic-stop')!;
    const r = computeReview(
      toRecording(createWorld(catalog.levels[inc.level]!, inc, { seed: 1, driverMode: 'comply' })),
    );
    expect(badReview(r)).toBeNull();
    expect(badReview({ ...r, score: 140 })).toBe('score 140');
    expect(badReview({ ...r, hits: 3, shots: 1 })).toBe('3 hits from 1 shots');
    expect(badReview({ ...r, officerDown: true, grade: 'B' })).toBe('officer down but graded B');
  });
});
