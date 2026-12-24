// Nobody walks or drives through anybody (Eric, Dec 24): the mob in horde mode, and patrol's walkers and traffic.
import { levelGeometry } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import { walksOf } from '../src/brain/life';
import {
  createShift,
  createWorld,
  emptyInput,
  hordeIncident,
  newCar,
  shiftWorld,
  step,
  stepShift,
  type Shift,
  type Vehicle,
} from '../src/index';
import { CAR_HALF } from '../src/vehicle';
import { CATALOG } from '../test/content';

const hood = CATALOG.levels.neighborhood!;
const patrol = (seed: number): Shift => {
  const s = createShift(hood, { seed, incidents: CATALOG.incidents, length: 1200, time: 'day' });
  s.nextCallAt = s.nextOnViewAt = 1e9;
  return s;
};
const tick = (s: Shift) =>
  stepShift(
    s,
    shiftWorld(s).officers.map((_o, i) => emptyInput(shiftWorld(s), i)),
  );
/** How deep a spot is inside a car (m; above 0 is inside). */
const depth = (c: Vehicle, p: { x: number; z: number }): number => {
  const [s, k, dx, dz] = [Math.sin(c.yaw), Math.cos(c.yaw), p.x - c.pos.x, p.z - c.pos.z];
  return Math.min(CAR_HALF.x - Math.abs(dx * k - dz * s), CAR_HALF.z - Math.abs(dx * s + dz * k));
};

describe('nobody goes through anybody', () => {
  test('the mob never stands two on one spot, and still attacks', () => {
    const base = hordeIncident(CATALOG.incidents.find((i) => i.id === 'bar-fight')!);
    const w = createWorld(CATALOG.levels[base.level]!, base, { seed: 3, driverMode: 'comply', horde: true });
    let inside = 0;
    for (let i = 0; i < 30 * 30; i++) {
      w.officer.hp = 1e9;
      step(w, emptyInput(w));
      const up = w.civilians.filter((c) => c.fighter && c.state !== 'down' && c.state !== 'gone');
      up.forEach((a, k) => {
        for (const b of up.slice(k + 1))
          if (Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < 0.45) inside++;
      });
    }
    expect(inside / 30, 'seconds inside each other').toBeLessThan(0.5);
    expect(w.events.filter((e) => e.type === 'punch').length).toBeGreaterThan(5);
  });

  test('no sidewalk runs through a wall', () => {
    const { solids } = levelGeometry(hood);
    const through: string[] = [];
    for (const { id, points } of walksOf(hood))
      points.forEach((a, i) => {
        const b = points[(i + 1) % points.length]!;
        for (let k = 0; k <= 200; k++) {
          const [x, z] = [a.x + ((b.x - a.x) * k) / 200, a.z + ((b.z - a.z) * k) / 200];
          if (solids.some((s) => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ)) {
            through.push(`${id} leg ${i}`);
            break;
          }
        }
      });
    expect(through).toEqual([]);
  });

  test('two cars that meet at a junction do not end up parked inside each other', () => {
    const s = patrol(3);
    let inside = 0;
    for (let i = 0; i < 30 * 30; i++) {
      tick(s);
      const cars = shiftWorld(s).cars.filter((c) => c.ai);
      cars.forEach((a, k) => {
        for (const b of cars.slice(k + 1))
          if (Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < CAR_HALF.x * 2) inside++;
      });
    }
    expect(inside / 30, 'seconds inside each other').toBeLessThan(0.5);
  });

  test('somebody walking goes round a car parked on the sidewalk', () => {
    const s = patrol(1);
    const w = shiftWorld(s);
    const pts = walksOf(hood).find((x) => x.id === 'alder-north')!.points;
    const [a, b] = [pts[0]!, pts[1]!];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const [fx, fz] = [(b.x - a.x) / len, (b.z - a.z) / len];
    const at = (d: number) => ({ x: a.x + fx * d, y: 0, z: a.z + fz * d });
    for (const across of [0, Math.PI / 2]) {
      const mid = len / 2;
      w.cars = [newCar('parked', at(mid), Math.atan2(fx, fz) + across)];
      const walker = w.walkers[0]!;
      w.walkers = [walker];
      Object.assign(walker, { walk: 'alder-north', next: 1, pos: at(mid - 6), yaw: Math.atan2(fx, fz) });
      let worst = -1;
      for (let i = 0; i < 30 * 20; i++) {
        // No errands on the way.
        delete walker.life;
        tick(s);
        worst = Math.max(worst, depth(w.cars[0]!, walker.pos));
      }
      expect(worst, 'how deep in the car (m)').toBeLessThan(0);
      const along = (walker.pos.x - a.x) * fx + (walker.pos.z - a.z) * fz;
      expect(along, 'got past it').toBeGreaterThan(mid + 3);
    }
  });
});
