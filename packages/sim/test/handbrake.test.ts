import { describe, expect, test } from 'vitest';
import { CATALOG as cat } from './content';
import {
  carPoint,
  createShift,
  emptyInput,
  newCar,
  seatOf,
  snapshot,
  stateHash,
  restore,
  stepAll,
  type PlayerInput,
  type World,
} from '../src/index';

/** The handbrake (Space at the wheel) and the dents a crash leaves in the player's own car. */
const hood = cat.levels.neighborhood!;
const incs = Object.values(cat.incidents).filter((i) => i.site && !i.case && !i.tutorial);

function tick(w: World, input: Partial<PlayerInput> = {}, n = 1): void {
  for (let k = 0; k < n; k++)
    stepAll(
      w,
      w.officers.map((_o, i) => ({ ...emptyInput(w, i), ...(i === 0 ? input : {}) })),
    );
}
/** At the wheel of the unit's car on open road up Main St, doing `speed`. */
function driving(speed: number): World {
  const w = createShift(hood, { seed: 1, incidents: incs }).patrol;
  w.cars = w.cars.filter((c) => !c.ai);
  w.walkers = [];
  const car = w.cars[0]!;
  car.pos = { x: 1, y: 0, z: -50 };
  car.yaw = 0;
  w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
  tick(w, { interact: true });
  tick(w);
  expect(seatOf(w, 0)).not.toBeNull();
  car.speed = speed;
  return w;
}
const pull = (x: number) => ({ jump: true, move: { x, z: 0 } });
const deg = (r: number) => (r * 180) / Math.PI;

describe('the handbrake', () => {
  test('with the wheel turned the tail comes round while the car goes on the way it was going', () => {
    const w = driving(17);
    const car = w.cars[0]!;
    const z0 = car.pos.z;
    tick(w, pull(1), 20);
    // Pointing well to the right by now, still going up the road.
    expect(deg(-car.yaw)).toBeGreaterThan(45);
    expect(car.pos.z - z0).toBeGreaterThan(7);
    expect(Math.abs(car.pos.x - 1)).toBeLessThan(2);
    expect(car.drift).toBeDefined();
  });

  test('let go, the tyres bite and it drives off the way it points', () => {
    const w = driving(17);
    const car = w.cars[0]!;
    tick(w, pull(1), 22);
    const slid = car.speed;
    tick(w, { move: { x: 0, z: 1 } }, 45);
    expect(car.drift).toBeUndefined();
    const was = { ...car.pos };
    tick(w, { move: { x: 0, z: 1 } }, 5);
    const way = Math.atan2(car.pos.x - was.x, car.pos.z - was.z);
    expect(Math.abs(Math.atan2(Math.sin(way - car.yaw), Math.cos(way - car.yaw)))).toBeLessThan(0.05);
    expect(slid).toBeLessThan(17);
  });

  test('held all the way at speed it swings right round, and stops', () => {
    const w = driving(20);
    const car = w.cars[0]!;
    tick(w, pull(1), 150);
    expect(deg(Math.abs(car.yaw))).toBeGreaterThan(140);
    expect(deg(Math.abs(car.yaw))).toBeLessThan(260);
    expect(Math.abs(car.speed)).toBeLessThan(0.05);
  });

  test('pulled in a straight line it only stops', () => {
    const w = driving(17);
    const car = w.cars[0]!;
    tick(w, pull(0), 120);
    expect(Math.abs(car.yaw)).toBeLessThan(0.02);
    expect(Math.abs(car.speed)).toBeLessThan(0.05);
  });

  test('at walking pace it does not spin the car on the spot', () => {
    const w = driving(3);
    tick(w, pull(1), 60);
    expect(deg(Math.abs(w.cars[0]!.yaw))).toBeLessThan(25);
  });

  test('forty slides in a row never get the car stuck, off the map or going at an impossible speed', () => {
    const w = driving(0);
    const car = w.cars[0]!;
    const b = w.level.bounds;
    for (let n = 0; n < 40; n++) {
      tick(w, { move: { x: 0, z: n % 5 === 4 ? -1 : 1 } }, 45);
      tick(w, pull(n % 2 ? 1 : -1), 6 + ((n * 7) % 30));
      expect(Math.abs(car.speed)).toBeLessThanOrEqual(24);
      expect(Number.isFinite(car.pos.x + car.pos.z + car.yaw)).toBe(true);
      expect(car.pos.x > b.minX && car.pos.x < b.maxX && car.pos.z > b.minZ && car.pos.z < b.maxZ).toBe(true);
    }
    expect(car.dents?.length ?? 0).toBeLessThanOrEqual(6);
  });

  test('a partner joining mid-slide sees the same slide', () => {
    const w = driving(18);
    tick(w, pull(1), 12);
    const copy = restore(w.level, w.incident, snapshot(w));
    tick(w, pull(1), 10);
    tick(copy, pull(1), 10);
    tick(w, {}, 30);
    tick(copy, {}, 30);
    expect(stateHash(copy)).toBe(stateHash(w));
  });
});

describe('dents in your own car', () => {
  /** Straight into a car parked across the road at `speed`. */
  const into = (speed: number) => {
    const w = driving(speed);
    const parked = newCar('parked', { x: 1, y: 0, z: -40 }, Math.PI / 2, false);
    w.cars.push(parked);
    tick(w, {}, 45);
    return { car: w.cars[0]!, parked, w };
  };

  test('a crash leaves one at the front, and one in the car that was hit', () => {
    const { car, parked } = into(16);
    expect(car.dents?.length).toBe(1);
    expect(car.dents![0]!.z).toBe(2.4);
    expect(parked.dents?.length).toBe(1);
    expect(Math.abs(parked.dents![0]!.x)).toBe(0.95);
  });

  test('harder is deeper, and a nudge leaves nothing', () => {
    expect(into(4).car.dents).toBeUndefined();
    expect(into(20).car.dents![0]!.deep).toBeGreaterThan(into(10).car.dents![0]!.deep);
  });

  test('the same corner over and over is never more than crumpled', () => {
    const { car, w } = into(18);
    for (let n = 0; n < 12; n++) {
      car.pos = { x: 1, y: 0, z: -50 };
      car.yaw = 0;
      car.speed = 18;
      tick(w, {}, 45);
    }
    expect(car.dents!.reduce((n, d) => n + d.deep, 0)).toBeLessThanOrEqual(1.05);
  });

  test('sliding tail first into something dents the side or the tail, not the nose', () => {
    const w = driving(19);
    const car = w.cars[0]!;
    w.cars.push(newCar('parked', { x: 1, y: 0, z: -38 }, Math.PI / 2, false));
    tick(w, pull(1), 60);
    expect(car.dents?.length).toBeGreaterThan(0);
    expect(car.dents![0]!.z).toBeLessThan(2.4);
  });
});
