import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel } from '@ci/shared';
import apartmentJson from '../../../content/levels/apartment.json';
import domesticJson from '../../../content/incidents/domestic-3b.json';
import { createWorld, emptyInput, step } from '../src/index';

const apartment = loadLevel(apartmentJson);
const incident = IncidentSchema.parse(domesticJson);
const crowd = (seed: number, twists: 'random' | 'none'): string[] =>
  createWorld(apartment, incident, { seed, driverMode: 'comply', twists }).civilians.map((c) => c.id);

describe('comic walk-ons', () => {
  test("a call's walk-on turns up on some seeds only, decided by the seed", () => {
    const seeds = Array.from({ length: 60 }, (_, i) => i + 1);
    const withMom = seeds.filter((s) => crowd(s, 'random').includes('mom'));
    expect(withMom.length).toBeGreaterThan(3);
    expect(withMom.length).toBeLessThan(40);
    expect(seeds.filter((s) => crowd(s, 'random').includes('mom'))).toEqual(withMom);
  });

  test('scripted runs (twists off) never get one, and the regular cast is the same', () => {
    for (let s = 1; s < 30; s++) expect(crowd(s, 'none')).toEqual(['kara', 'neighbor']);
    const s = [...Array(60).keys()].find((i) => crowd(i + 1, 'random').includes('mom'))! + 1;
    expect(crowd(s, 'random').slice(0, 2)).toEqual(['kara', 'neighbor']);
  });

  test('when the officer gets close the call logs the arrival once', () => {
    const s = [...Array(60).keys()].find((i) => crowd(i + 1, 'random').includes('mom'))! + 1;
    const w = createWorld(apartment, incident, { seed: s, driverMode: 'comply', twists: 'random' });
    for (let i = 0; i < 90; i++) step(w, emptyInput(w));
    const gags = w.events.filter((e) => e.type === 'twist' && e.id === 'gag');
    expect(gags.length).toBe(1);
    expect(gags[0]).toMatchObject({ text: expect.stringContaining('mother') });
  });
});
