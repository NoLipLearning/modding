import { expect, it } from 'vitest';
import { createWorld } from '../src/index';
import { throughCars } from '../src/carGlass';
import { geometryNow } from '../src/stopCar';
import { CATALOG } from './content';

// Dec 27: every look through a car window went over every box and every parked car of the place again. The HUD
// looks dozens of times a picture, and that was a fifth of the bar fight and the horde.
it('a second look does not go over the parked cars of the place again', () => {
  const inc = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 3, driverMode: 'comply' });
  let reads = 0;
  const boxes = new Proxy(geometryNow(w).colliders, {
    get: (list, k, me) => {
      reads++;
      return Reflect.get(list, k, me) as unknown;
    },
  });
  const look = () => {
    reads = 0;
    throughCars(w, boxes, { ...w.officer.pos, y: 1.6 }, { x: 0, y: 0, z: 1 }, 20);
    return reads;
  };
  expect(look(), 'the first look reads them').toBeGreaterThan(100);
  expect(look(), 'the second does not').toBe(0);
});
