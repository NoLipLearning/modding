import { describe, expect, test } from 'vitest';
import {
  CAR_HALF,
  carBlocked,
  carPoint,
  createShift,
  emptyInput,
  seatOf,
  shiftWorld,
  stepShift,
  type PlayerInput,
  type Shift,
  type Vehicle,
} from '../src/index';
import { CATALOG } from '../test/content';

/**
 * A car that crashes into a wall stops against it (Dec 28: it stopped 40 cm short and rolled back a metre more, so there was
 * daylight between the crumpled nose and the wall). It must never end up in the wall, and always be able to leave again.
 */
const town = CATALOG.levels.neighborhood!;
/** The wall's face is at x = -8.5, and a car comes at it from the street, going toward -x. */
const FACE = -8.5;
const hood = { ...town, solids: [...town.solids, { minX: -9, maxX: FACE, minZ: -73.5, maxZ: -56 }] };
const SPEEDS = [1, 3, 5.9, 6.5, 9, 13, 18, 24];
const ANGLES = [-0.5, -0.3, -0.15, -0.05, 0, 0.05, 0.15, 0.3, 0.5];

function step(s: Shift, input: Partial<PlayerInput> = {}): void {
  const w = shiftWorld(s);
  stepShift(s, w.officers.map((_o, i) => ({ ...emptyInput(w, i), ...(i === 0 ? input : {}) }))); // prettier-ignore
}
/** Behind the wheel, 7 m from the wall, at an angle to it. `way` -1: backwards. */
function drive(speed: number, angle: number, way: number): { s: Shift; car: Vehicle } {
  const s = createShift(hood, { seed: 3, incidents: CATALOG.incidents, length: 1200, time: 'day' });
  s.nextCallAt = s.nextOnViewAt = 1e9;
  const w = shiftWorld(s);
  w.cars = w.cars.filter((c) => !c.ai);
  w.walkers = [];
  const car = w.cars[0]!;
  const yaw = (way * -Math.PI) / 2 + angle;
  Object.assign(car, { pos: { x: -3, y: 0, z: -65 }, yaw });
  w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
  step(s, { interact: true });
  step(s);
  expect(seatOf(w, 0)?.seat).toBe(0);
  Object.assign(car, { pos: { x: -3, y: 0, z: -65 }, yaw, speed: way * speed, steer: 0 });
  return { s, car };
}
/** How far its nearest corner is from the wall (below 0: in it). */
const gap = (car: Vehicle): number =>
  Math.min(...[-1, 1].flatMap((x) => [-1, 1].map((z) => carPoint(car, { x: x * CAR_HALF.x, z: z * CAR_HALF.z }).x))) - FACE; // prettier-ignore

/** Drives at it, waits, and drives away again. */
function crash(speed: number, angle: number, way: number, hold: boolean) {
  const { s, car } = drive(speed, angle, way);
  const w = shiftWorld(s);
  let [crashed, worst, inside] = [-1, Infinity, false];
  for (let i = 0; i < 90; i++) {
    // Off the pedal, or flat out into the wall for a second.
    step(s, { move: { x: 0, z: hold && i < 45 ? way : crashed < 0 && Math.abs(car.speed) < speed ? way * 0.3 : 0 } }); // prettier-ignore
    inside ||= carBlocked(w, car);
    if (crashed < 0 && w.events.some((e) => e.type === 'carCrash')) crashed = i;
    if (crashed >= 0) worst = Math.min(worst, gap(car));
  }
  const rest = gap(car);
  const from = { ...car.pos };
  for (let i = 0; i < 90; i++) {
    step(s, { move: { x: 0, z: -way } });
    inside ||= carBlocked(w, car);
  }
  return { crashed: crashed >= 0, rest, worst, inside, away: Math.hypot(car.pos.x - from.x, car.pos.z - from.z) }; // prettier-ignore
}

describe('a car and a wall', () => {
  for (const way of [1, -1])
    test(`it stops against the wall and gets away again, ${way > 0 ? 'nose' : 'tail'} first`, () => {
      const bad: string[] = [];
      let crashes = 0;
      for (const speed of way > 0 ? SPEEDS : SPEEDS.filter((v) => v < 9))
        for (const angle of ANGLES)
          for (const hold of [false, true]) {
            const r = crash(speed, angle, way, hold);
            const what = `${speed} m/s, ${angle} rad${hold ? ', foot down' : ''}: ${JSON.stringify(r)}`;
            if (r.inside) bad.push(`in the wall, ${what}`);
            if (r.away < 3) bad.push(`stuck, ${what}`);
            if (!r.crashed) continue;
            // Pushing on against it at a crawl, or sliding off past the end of it, goes as it always did.
            if (hold || Math.abs(angle) > 0.4) continue;
            crashes++;
            if (r.worst < -0.005) bad.push(`a corner in the wall, ${what}`);
            if (r.rest > 0.35) bad.push(`stops short, ${what}`);
          }
      expect(bad).toEqual([]);
      // (Backwards it never gets fast enough to crash.)
      if (way > 0) expect(crashes).toBeGreaterThan(20);
    });

  test('somebody standing right at the wall is hit, not driven into it', () => {
    const { s, car } = drive(12, 0, 1);
    const w = shiftWorld(s);
    const o = w.officers[0]!;
    const friend = { ...structuredClone(o), seated: false, pos: { x: FACE + 0.32, y: 0, z: -65 } };
    w.officers.push(friend);
    const met = () => w.events.some((e) => e.type === 'carHit');
    for (let i = 0; i < 60; i++) step(s);
    expect(met()).toBe(true);
    expect(carBlocked(w, car)).toBe(false);
  });
});
