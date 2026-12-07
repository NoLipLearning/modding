import { describe, expect, test } from 'vitest';
import { CATALOG as cat } from './content';
import {
  ARRIVE_RADIUS,
  carPoint,
  createShift,
  emptyInput,
  seatOf,
  shiftWorld,
  stepAll,
  stepShift,
  type PlayerInput,
  type World,
} from '../src/index';
import { UNSTICK_AFTER, unstick } from '../src/vehicle';

/**
 * The driving checklist (plan W12): what a new player does with the patrol car in the town, each as
 * a check. Night visibility is drawn by the client, so it is checked in the browser, not here.
 */
const hood = cat.levels.neighborhood!;
const incs = Object.values(cat.incidents).filter((i) => i.site && !i.case && !i.tutorial);

function patrol(): World {
  const w = createShift(hood, { seed: 1, incidents: incs }).patrol;
  w.cars = w.cars.filter((c) => !c.ai);
  w.walkers = [];
  return w;
}
function tick(w: World, input: Partial<PlayerInput> = {}, n = 1): void {
  for (let k = 0; k < n; k++)
    stepAll(
      w,
      w.officers.map((_o, i) => ({ ...emptyInput(w, i), ...(i === 0 ? input : {}) })),
    );
}
/** In the unit car on open road up Main St, stopped. */
function driving(): World {
  const w = patrol();
  const car = w.cars[0]!;
  car.pos = { x: 1, y: 0, z: -50 };
  car.yaw = 0;
  w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
  tick(w, { interact: true });
  tick(w);
  expect(seatOf(w, 0)).not.toBeNull();
  return w;
}
const gas = { move: { x: 0, z: 1 } };
const brake = { move: { x: 0, z: -1 } };

describe('the driving checklist (plan W12)', () => {
  test('1. pulls away briskly: past 30 km/h in three seconds', () => {
    const w = driving();
    tick(w, gas, 90);
    expect(w.cars[0]!.speed).toBeGreaterThan(30 / 3.6);
  });

  test('2. has a top speed, about 85 km/h', () => {
    const w = driving();
    w.cars[0]!.pos = { x: 1, y: 0, z: -300 };
    tick(w, gas, 30 * 20);
    expect(w.cars[0]!.speed).toBeLessThanOrEqual(24);
  });

  test('3. brakes from 50 km/h inside 15 metres', () => {
    const w = driving();
    const car = w.cars[0]!;
    car.speed = 14;
    const z0 = car.pos.z;
    for (let i = 0; i < 90 && car.speed > 0.05; i++) tick(w, brake);
    expect(car.pos.z - z0).toBeLessThan(15);
  });

  test('4. lifting off rolls it to a stop', () => {
    const w = driving();
    w.cars[0]!.speed = 6;
    tick(w, {}, 30 * 8);
    expect(Math.abs(w.cars[0]!.speed)).toBeLessThan(0.01);
  });

  test('5. reverses, but slowly', () => {
    const w = driving();
    tick(w, brake, 90);
    expect(w.cars[0]!.speed).toBeLessThan(-2);
    expect(w.cars[0]!.speed).toBeGreaterThanOrEqual(-6);
  });

  test('6. gas while rolling back brakes first, then drives on', () => {
    const w = driving();
    w.cars[0]!.speed = -4;
    tick(w, gas, 15);
    expect(w.cars[0]!.speed).toBeGreaterThan(-0.5);
  });

  test('7. turns tightly at walking pace: a full circle in under 12 m across', () => {
    const w = driving();
    const car = w.cars[0]!;
    car.pos = { x: 1, y: 0, z: -150 };
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < 30 * 15; i++) {
      tick(w, { move: { x: 1, z: car.speed < 3 ? 0.6 : 0 } });
      minX = Math.min(minX, car.pos.x);
      maxX = Math.max(maxX, car.pos.x);
    }
    expect(maxX - minX).toBeLessThan(12);
  });

  test('8. steers gentler at speed than at a crawl', () => {
    const slow = driving();
    slow.cars[0]!.speed = 3;
    tick(slow, { move: { x: 1, z: 0.2 } }, 30);
    const fast = driving();
    fast.cars[0]!.speed = 20;
    tick(fast, { move: { x: 1, z: 1 } }, 30);
    expect(Math.abs(fast.cars[0]!.steer)).toBeLessThan(Math.abs(slow.cars[0]!.steer));
  });

  test('9. right turns right, left turns left', () => {
    const r = driving();
    r.cars[0]!.speed = 5;
    tick(r, { move: { x: 1, z: 0.4 } }, 30);
    const l = driving();
    l.cars[0]!.speed = 5;
    tick(l, { move: { x: -1, z: 0.4 } }, 30);
    expect(r.cars[0]!.yaw).toBeLessThan(0);
    expect(l.cars[0]!.yaw).toBeGreaterThan(0);
  });

  test('10. a wall at top speed stops it, never passes through, and logs a crash', () => {
    const w = driving();
    const car = w.cars[0]!;
    car.pos = { x: 2, y: 0, z: 15 };
    car.yaw = Math.PI / 2;
    car.speed = 24;
    tick(w, gas, 60);
    expect(car.pos.x).toBeLessThan(13 - 2.3);
    expect(w.events.some((e) => e.type === 'carCrash')).toBe(true);
  });

  test('11. a gentle bump is not a crash', () => {
    const w = driving();
    const car = w.cars[0]!;
    car.pos = { x: 6, y: 0, z: 15 };
    car.yaw = Math.PI / 2;
    car.speed = 2;
    tick(w, { move: { x: 0, z: 0.2 } }, 90);
    expect(w.events.some((e) => e.type === 'carCrash')).toBe(false);
  });

  test('12. pressing into a wall frees the car within a few seconds', () => {
    const w = driving();
    const car = w.cars[0]!;
    car.pos = { x: 8, y: 0, z: 15 };
    car.yaw = Math.PI / 2;
    tick(w, gas, 30 * (UNSTICK_AFTER + 2));
    // Either it was put back on the road or it is still trying, never wedged past the limit.
    expect(car.stuck ?? 0).toBeLessThan(UNSTICK_AFTER);
  });

  test('13. a freed car lands on a road, pointing along it, stopped', () => {
    const w = driving();
    const car = w.cars[0]!;
    car.pos = { x: 9, y: 0, z: 15 };
    car.speed = 3;
    expect(unstick(w, car)).toBe(true);
    expect(car.speed).toBe(0);
    const onRoad = (hood.surfaces ?? []).some(
      (s) =>
        s.kind === 'road' &&
        car.pos.x >= s.area.minX &&
        car.pos.x <= s.area.maxX &&
        car.pos.z >= s.area.minZ &&
        car.pos.z <= s.area.maxZ,
    );
    expect(onRoad).toBe(true);
    expect(Math.abs(Math.sin(car.yaw * 2))).toBeLessThan(1e-6);
  });

  test('14. the car does not drive into another car', () => {
    const w = createShift(hood, { seed: 1, incidents: incs }).patrol;
    w.walkers = [];
    const car = w.cars.find((c) => !c.ai)!;
    const other = w.cars.find((c) => c.ai)!;
    w.cars = [car, other];
    other.pos = { x: 1, y: 0, z: -40 };
    other.yaw = 0;
    other.ai = undefined;
    car.pos = { x: 1, y: 0, z: -55 };
    car.yaw = 0;
    w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
    tick(w, { interact: true });
    tick(w);
    tick(w, gas, 120);
    expect(other.pos.z - car.pos.z).toBeGreaterThan(3.5);
  });

  test('15. the light bar goes on and off from the driver seat', () => {
    const w = driving();
    tick(w, { flashlightToggle: true });
    expect(w.cars[0]!.lights).toBe(true);
    tick(w, { flashlightToggle: true });
    expect(w.cars[0]!.lights).toBe(false);
  });

  test('16. you cannot jump out at speed, and you can once slow', () => {
    const w = driving();
    w.cars[0]!.speed = 10;
    tick(w, { interact: true });
    tick(w);
    expect(seatOf(w, 0)).not.toBeNull();
    for (let i = 0; i < 90 && w.cars[0]!.speed > 0.2; i++) tick(w, brake);
    tick(w, { interact: true });
    tick(w);
    expect(seatOf(w, 0)).toBeNull();
  });

  test('17. parking anywhere inside the arrive radius starts the call (no exact spot)', () => {
    for (const seed of [1, 2, 3]) {
      const s = createShift(hood, { seed, incidents: incs, length: 900 });
      s.nextCallAt = s.t + 1;
      s.nextOnViewAt = 1e9;
      for (let i = 0; i < 30 * 60 && !s.calls.length; i++) stepShift(s, [emptyInput(shiftWorld(s))]);
      stepShift(s, [{ ...emptyInput(shiftWorld(s)), answer: true }]);
      const c = s.calls[0]!;
      expect(c.state).toBe('enRoute');
      const car = s.patrol.cars.find((x) => !x.ai)!;
      const o = s.patrol.officers[0]!;
      o.pos = carPoint(car, { x: 1.45, z: -0.15 });
      stepShift(s, [{ ...emptyInput(shiftWorld(s)), interact: true }]);
      stepShift(s, [emptyInput(shiftWorld(s))]);
      // Park at the edge of the radius, off to one side.
      car.pos = { x: c.at.x + (ARRIVE_RADIUS - 1) * 0.6, y: 0, z: c.at.z + (ARRIVE_RADIUS - 1) * 0.8 };
      car.speed = 0;
      for (let i = 0; i < 10 && c.state === 'enRoute'; i++) stepShift(s, [emptyInput(shiftWorld(s))]);
      expect(c.state, `seed ${seed}`).toBe('onScene');
    }
  });

  test('18. arriving on foot counts too', () => {
    const s = createShift(hood, { seed: 5, incidents: incs, length: 900 });
    s.nextCallAt = s.t + 1;
    s.nextOnViewAt = 1e9;
    for (let i = 0; i < 30 * 60 && !s.calls.length; i++) stepShift(s, [emptyInput(shiftWorld(s))]);
    stepShift(s, [{ ...emptyInput(shiftWorld(s)), answer: true }]);
    const c = s.calls[0]!;
    s.patrol.officers[0]!.pos = { x: c.at.x + ARRIVE_RADIUS - 2, y: 0, z: c.at.z };
    for (let i = 0; i < 10 && c.state === 'enRoute'; i++) stepShift(s, [emptyInput(shiftWorld(s))]);
    expect(c.state).toBe('onScene');
  });

  test('19. the driver seat carries you wherever the car goes', () => {
    const w = driving();
    const car = w.cars[0]!;
    tick(w, gas, 60);
    const seat = carPoint(car, { x: 0.4, z: -0.15 });
    expect(Math.hypot(w.officer.pos.x - seat.x, w.officer.pos.z - seat.z)).toBeLessThan(0.01);
  });

  test('20. a car nobody drives stays put', () => {
    const w = patrol();
    const car = w.cars[0]!;
    const at = { ...car.pos };
    tick(w, gas, 60);
    expect(Math.hypot(car.pos.x - at.x, car.pos.z - at.z)).toBeLessThan(0.01);
  });
});

describe('on foot (plan W12)', () => {
  test('a door swings away from whoever opens it, from either side', async () => {
    const { toggleDoor, updateDoors, doorSegment } = await import('../src/doors');
    const { createWorld } = await import('../src/index');
    const level = cat.levels.apartment!;
    const inc = Object.values(cat.incidents).find((i) => i.id === 'domestic-3b')!;
    let checked = 0;
    for (const side of [1, -1]) {
      const w = createWorld(level, inc, { seed: 1, driverMode: 'asHappened' });
      level.doors!.forEach((def, i) => {
        const st = w.doors[i]!;
        if (def.kind === 'gate' || st.locked || st.open) return;
        // Normal of the closed panel (the way a positive swing moves it), and its middle.
        const n = { x: -Math.sin(def.rotY), z: -Math.cos(def.rotY) };
        const [a, b] = doorSegment(def, 0);
        const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        w.officer.pos = { x: mid.x + n.x * side, y: 0, z: mid.z + n.z * side };
        toggleDoor(w, i);
        for (let k = 0; k < 60; k++) updateDoors(w);
        const tip = doorSegment(def, st.angle)[1];
        const tipSide = (tip.x - mid.x) * n.x + (tip.z - mid.z) * n.z;
        expect(Math.sign(tipSide), `${def.id} from ${side}`).toBe(-side);
        checked++;
      });
    }
    expect(checked).toBeGreaterThan(1);
  });
});
