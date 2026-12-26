import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import route9Json from '../../../content/levels/route9.json';
import apartmentJson from '../../../content/levels/apartment.json';
import houseJson from '../../../content/levels/house.json';
import donutJson from '../../../content/levels/donut-shop.json';
import motelJson from '../../../content/levels/motel-room.json';
import lobbyJson from '../../../content/levels/station-lobby.json';
import bankJson from '../../../content/levels/bank.json';
import courthouseJson from '../../../content/levels/courthouse.json';
import jailJson from '../../../content/levels/jail.json';
import cartelJson from '../../../content/levels/cartel-yard.json';
import hoodJson from '../../../content/levels/neighborhood.json';
import trafficJson from '../../../content/incidents/traffic-stop.json';
import { createShift, emptyInput, shiftWorld, stepShift, addShiftOfficer } from '../src/index';
import { SECOND_CAR, secondCar } from '../src/shift';
import { carBlocked as blocked } from '../src/vehicle';

const cat = buildCatalog(
  [
    route9Json,
    apartmentJson,
    houseJson,
    donutJson,
    motelJson,
    lobbyJson,
    bankJson,
    courthouseJson,
    jailJson,
    cartelJson,
    hoodJson,
  ],
  [trafficJson],
);
const hood = cat.levels.neighborhood!;
const make = (names: string[]) =>
  createShift(hood, { seed: 4, incidents: cat.incidents, length: 600, names });
const unitCars = (s: ReturnType<typeof make>) => shiftWorld(s).cars.filter((c) => c.police && !c.ai);

describe('second patrol car (plan O6)', () => {
  test('one car for one or two officers, two from three up', () => {
    expect(unitCars(make(['A'])).length).toBe(1);
    expect(unitCars(make(['A', 'B'])).length).toBe(1);
    expect(unitCars(make(['A', 'B', 'C'])).length).toBe(2);
    const five = make(['A', 'B', 'C', 'D', 'E']);
    expect(unitCars(five).map((c) => c.id)).toEqual(['unit', SECOND_CAR]);
  });

  test('it parks clear of walls and of the first car', () => {
    const s = make(['A', 'B', 'C']);
    const w = shiftWorld(s);
    const [a, b] = unitCars(s);
    expect(blocked(w, b!)).toBe(false);
    expect(Math.hypot(a!.pos.x - b!.pos.x, a!.pos.z - b!.pos.z)).toBeGreaterThan(5);
  });

  test('a third player joining mid-shift brings it, once', () => {
    const s = make(['A', 'B']);
    addShiftOfficer(s, 'C');
    expect(unitCars(s).length).toBe(2);
    addShiftOfficer(s, 'D');
    expect(unitCars(s).length).toBe(2);
    expect(secondCar(shiftWorld(s))).toBe(false);
  });

  test('two copies of a three-officer shift stay in step', () => {
    const a = make(['A', 'B', 'C']);
    const b = make(['A', 'B', 'C']);
    for (let i = 0; i < 300; i++) {
      for (const s of [a, b])
        stepShift(
          s,
          shiftWorld(s).officers.map((_o, k) => emptyInput(shiftWorld(s), k)),
        );
    }
    expect(JSON.stringify(unitCars(a))).toBe(JSON.stringify(unitCars(b)));
  });
});
