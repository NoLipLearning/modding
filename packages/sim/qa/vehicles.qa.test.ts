import { describe, expect, test } from 'vitest';
import {
  carPoint,
  createShift,
  emptyInput,
  seatOf,
  shiftHash,
  shiftWorld,
  stepShift,
  type PlayerInput,
  type Shift,
} from '../src/index';
import { CATALOG } from '../test/content';

/**
 * Plan 16 track V: driving feel. A patrol car driven into walls never wedges, glancing hits keep
 * their speed, head-on hits stop and turn the car off the hit corner, and two co-op copies of the
 * same drive end in exactly the same place.
 */
const town = CATALOG.levels.neighborhood!;
/** One unbroken test wall over the west shops' front, so doorways moving on the map can't change these. */
const hood = {
  ...town,
  solids: [...town.solids, { minX: -9, maxX: -8.5, minZ: -73.5, maxZ: -56 }],
};

function patrol(seed = 3): Shift {
  const s = createShift(hood, { seed, incidents: CATALOG.incidents, length: 1200, time: 'night' });
  s.nextCallAt = 1e9;
  s.nextOnViewAt = 1e9;
  const w = shiftWorld(s);
  w.cars = w.cars.filter((c) => !c.ai);
  w.walkers = [];
  return s;
}

function step(s: Shift, input: Partial<PlayerInput> = {}): void {
  const w = shiftWorld(s);
  stepShift(
    s,
    w.officers.map((_o, i) => ({ ...emptyInput(w, i), ...(i === 0 ? input : {}) })),
  );
}

/** Puts the officer behind the wheel of the unit's car at a spot and heading. */
function seat(s: Shift, pos: { x: number; z: number }, yaw: number): void {
  const w = shiftWorld(s);
  const car = w.cars[0]!;
  car.pos = { x: pos.x, y: 0, z: pos.z };
  car.yaw = yaw;
  w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
  step(s, { interact: true });
  step(s);
  car.yaw = yaw;
  expect(seatOf(w, 0)?.seat).toBe(0);
}

/** A 20 s drive with full throttle and steering sweeps: it hits walls, kerbs and corners on the way. */
const script = (i: number): Partial<PlayerInput> => ({
  move: { x: Math.sin(i / 37) > 0.4 ? 1 : Math.sin(i / 37) < -0.4 ? -1 : 0, z: i % 150 < 120 ? 1 : -1 },
});

describe('driving feel (plan 16 V)', () => {
  test('two co-op copies of a crashy 20 s drive stay identical', () => {
    const a = patrol();
    const b = patrol();
    seat(a, { x: 1, z: -40 }, 0);
    seat(b, { x: 1, z: -40 }, 0);
    for (let i = 0; i < 600; i++) {
      step(a, script(i));
      step(b, script(i));
      if (i % 30 === 29) expect(shiftHash(a)).toBe(shiftHash(b));
    }
  });

  test('driving the same crashy script never leaves the car wedged for more than a second', () => {
    const s = patrol(5);
    seat(s, { x: 1, z: -40 }, 0);
    const car = shiftWorld(s).cars[0]!;
    let still = 0;
    let worst = 0;
    for (let i = 0; i < 600; i++) {
      const was = { ...car.pos };
      step(s, script(i));
      const moved = Math.hypot(car.pos.x - was.x, car.pos.z - was.z);
      still = moved < 0.004 ? still + 1 : 0;
      worst = Math.max(worst, still);
    }
    // Throttle is held most of the time, so standing still that long means stuck on something.
    expect(worst / 30).toBeLessThan(4.5);
  });

  test('a 20 degree scrape along a wall keeps most of the speed', () => {
    const s = patrol();
    // West of Main St, nose turned toward the test wall at x = -8.5 (it runs z -73.5 to -56).
    seat(s, { x: -5.5, z: -76 }, -0.35);
    const car = shiftWorld(s).cars[0]!;
    car.speed = 15;
    for (let i = 0; i < 20; i++) step(s, { move: { x: 0, z: 1 } });
    expect(car.speed).toBeGreaterThan(9);
  });

  test('a head-on hit stops the car and swings it off the hit corner', () => {
    const s = patrol();
    const start = -Math.PI / 2 - 0.15;
    seat(s, { x: -2.5, z: -66 }, start);
    const car = shiftWorld(s).cars[0]!;
    car.speed = 15;
    for (let i = 0; i < 15; i++) step(s);
    expect(Math.abs(car.speed)).toBeLessThan(3);
    expect(start - car.yaw).toBeGreaterThan(0.05);
  });
});
