import { describe, expect, test } from 'vitest';
import { callTime } from '@ci/shared';
import { CATALOG } from '../test/content';
import { aftermathCall } from '../src/aftermath';
import { createShift } from '../src/index';

/**
 * What the car calls say must match what stands there (Dec 22): the stopped car is the kind dispatch
 * names, its solid boxes are its own size, and the chased car keeps its paint at the crash.
 */
const town = CATALOG.levels['neighborhood']!;
const carSites = town.sites!.filter((s) => s.adds?.props?.some((p) => p.id === 'sedan'));

describe('car call scenes', () => {
  test('every parked car on a call is boxed at its own size', () => {
    expect(carSites.length).toBeGreaterThan(5);
    // Dale's lot once had two invisible walls 68 m long that ate bullets the length of Elm St.
    for (const s of carSites)
      for (const c of s.adds!.colliders ?? [])
        if (c.tag === 'car') expect(Math.max(c.half.x, c.half.z), s.id).toBeLessThan(3);
  });

  test('the plate dispatch calls a gray sedan is on a sedan, and the test drive is a hatchback', () => {
    const cars = [
      ...Object.values(CATALOG.levels).flatMap((l) => l.props),
      ...carSites.flatMap((s) => s.adds!.props!),
    ];
    const of = (plate: string) => cars.filter((p) => p.params?.plate === plate);
    expect(of('LAM-4712').length).toBeGreaterThan(1);
    for (const p of of('LAM-4712')) expect(p.params!.type).toBe('sedan');
    for (const p of of('DLR-0003')) expect(p.params!.type).toBe('hatch');
  });

  test('the crashed car is the one that was chased', () => {
    const shift = createShift(town, { incidents: CATALOG.incidents, seed: 4 } as Parameters<
      typeof createShift
    >[1]);
    const color = 0xd8402e;
    shift.patrol.cars.push({ ...shift.patrol.cars[0]!, id: 'runner', color, seats: [] });
    const sedan = aftermathCall(shift)!.call.site!.adds!.props!.find((p) => p.id === 'sedan')!;
    expect(sedan.params!.color).toBe(color);
  });

  test('a daytime call played on its own is not drawn at night', () => {
    const of = (id: string) =>
      callTime(
        CATALOG.incidents.find((i) => i.id === id)!,
        town,
      );
    expect(of('test-drive')).toBe('day');
    expect(of('pump-dispute')).toBe('dusk');
    expect(of('slumped-driver')).toBeNull();
    // Its own sky, set in the call, wins.
    expect(of('person-in-crisis')).toBeNull();
  });

  test('the station has pumps one to four', () => {
    const n = (town.landmarks ?? []).filter((l) => l.kind === 'fuelpump').flatMap((l) => l.text!.split(' '));
    expect(n.sort()).toEqual(['1', '2', '3', '4']);
  });
});
