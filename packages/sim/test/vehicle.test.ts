import type { SimEvent } from '@ci/shared';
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
import domesticJson from '../../../content/incidents/domestic-3b.json';
import {
  addOfficer,
  carHint,
  carPoint,
  createShift,
  emptyInput,
  newCar,
  restore,
  seatOf,
  snapshot,
  stateHash,
  stepAll,
  useHint,
  type PlayerInput,
  type World,
} from '../src/index';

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
  [trafficJson, domesticJson],
);
const hood = cat.levels.neighborhood!;

/** A patrol world on the map with the unit's car, the officer standing at its driver's door. */
function patrol(): World {
  const w = createShift(hood, { seed: 1, incidents: cat.incidents }).patrol;
  // No traffic in the way.
  w.cars = w.cars.filter((c) => !c.ai);
  w.walkers = [];
  const car = w.cars[0]!;
  w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
  return w;
}
function tick(w: World, input: Partial<PlayerInput> = {}, n = 1, who = 0): void {
  for (let k = 0; k < n; k++)
    stepAll(
      w,
      w.officers.map((_o, i) => ({ ...emptyInput(w, i), ...(i === who ? input : {}) })),
    );
}
const press = (w: World, who = 0) => {
  tick(w, { interact: true }, 1, who);
  tick(w, {}, 1, who);
};

/** A point in the car's own frame: x to its right, z ahead. */
function carLocal(car: { pos: { x: number; z: number }; yaw: number }, p: { x: number; z: number }) {
  const dx = p.x - car.pos.x;
  const dz = p.z - car.pos.z;
  const s = Math.sin(car.yaw);
  const c = Math.cos(car.yaw);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

describe('patrol car', () => {
  test('a shift starts with the unit car parked by the start point', () => {
    const w = createShift(hood, { seed: 1, incidents: cat.incidents }).patrol;
    const unit = w.cars.filter((c) => !c.ai);
    expect(unit).toHaveLength(1);
    expect(unit[0]!.police).toBe(true);
    expect(w.cars[0]).toBe(unit[0]);
    // Ten metres, straight out of the station's open door: you start in the ready room and see it from there.
    // (That holding forward really gets you to it is checked in qa/station.qa.test.ts.)
    const d = Math.hypot(w.cars[0]!.pos.x - w.officer.pos.x, w.cars[0]!.pos.z - w.officer.pos.z);
    expect(d).toBeLessThan(10.5);
  });

  test('F at the driver door gets in; the seat carries you, and the camera sits lower', () => {
    const w = patrol();
    expect(carHint(w)).toBe('F  Get in (drive)');
    press(w);
    expect(seatOf(w, 0)?.seat).toBe(0);
    expect(w.officer.seated).toBe(true);
    expect(useHint(w)).toMatch(/Get out/);
    const seat = carPoint(w.cars[0]!, { x: 0.4, z: -0.15 });
    expect(w.officer.pos.x).toBeCloseTo(seat.x);
  });

  test('throttle drives forward, steering turns, brake stops; you ride along', () => {
    const w = patrol();
    const car = w.cars[0]!;
    car.pos = { x: 1, y: 0, z: -50 }; // open road up Main St
    w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
    press(w);
    const z0 = car.pos.z;
    tick(w, { move: { x: 0, z: 1 } }, 90);
    expect(car.speed).toBeGreaterThan(8);
    expect(car.pos.z - z0).toBeGreaterThan(10);
    expect(w.officer.pos.z).toBeCloseTo(carPoint(car, { x: 0.4, z: -0.15 }).z, 3);
    // Right turns toward -x when heading +z.
    tick(w, { move: { x: 1, z: 0.3 } }, 30);
    expect(car.yaw).toBeLessThan(-0.1);
    let ticks = 0;
    for (; ticks < 90 && car.speed > 0.2; ticks++) tick(w, { move: { x: 0, z: -1 } });
    expect(ticks).toBeLessThan(45); // brakes are strong
    // Holding brake once stopped backs up.
    tick(w, { move: { x: 0, z: -1 } }, 30);
    expect(car.speed).toBeLessThan(-1);
  });

  test("can't get out while moving fast; out at the driver door once stopped", () => {
    const w = patrol();
    press(w);
    tick(w, { move: { x: 0, z: 1 } }, 60);
    press(w);
    expect(seatOf(w, 0)).not.toBeNull();
    expect(useHint(w)).toMatch(/Slow down/);
    for (let i = 0; i < 120 && w.cars[0]!.speed > 0.2; i++) tick(w, { move: { x: 0, z: -1 } });
    press(w);
    expect(seatOf(w, 0)).toBeNull();
    expect(w.officer.seated).toBe(false);
    const door = carPoint(w.cars[0]!, { x: 1.45, z: -0.15 });
    expect(Math.hypot(w.officer.pos.x - door.x, w.officer.pos.z - door.z)).toBeLessThan(0.3);
  });

  test('walls stop the car', () => {
    const w = patrol();
    const car = w.cars[0]!;
    // Point it east across Main St, at Alder Court's living-room wall (x = 13).
    car.pos = { x: 2, y: 0, z: 15 };
    car.yaw = Math.PI / 2;
    w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
    press(w);
    tick(w, { move: { x: 0, z: 1 } }, 150);
    expect(car.pos.x).toBeLessThan(13 - 2.3);
    expect(w.events.some((e) => e.type === 'carCrash')).toBe(true);
    // Which car and where, or a crash across town booms (and shakes the camera) as if it were yours.
    const crash = w.events.find((e): e is Extract<SimEvent, { type: 'carCrash' }> => e.type === 'carCrash')!;
    expect(crash).toMatchObject({ car: car.id });
    expect(Math.hypot(crash.at!.x - car.pos.x, crash.at!.z - car.pos.z)).toBeLessThan(3);
  });

  test('getting in turns you to face the windshield, not the passenger door', () => {
    const w = patrol();
    const car = w.cars[0]!;
    // You walk up to the driver door facing the car (sideways to it).
    w.officer.yaw = car.yaw + Math.PI / 2;
    press(w);
    // The officer looks along (-sin yaw, -cos yaw); the car drives along (sin yaw, cos yaw).
    const dot = -Math.sin(w.officer.yaw) * Math.sin(car.yaw) - Math.cos(w.officer.yaw) * Math.cos(car.yaw);
    expect(dot).toBeGreaterThan(0.99);
  });

  test('a glancing hit slides along the wall instead of stopping dead', () => {
    const w = patrol();
    const car = w.cars[0]!;
    // Up the road west of Main St, nose turned 25 degrees toward the shop wall at x = -8.5.
    car.pos = { x: -5.5, y: 0, z: -76 };
    car.yaw = -0.45;
    w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
    press(w);
    car.speed = 12;
    const z0 = car.pos.z;
    tick(w, { move: { x: 0, z: 1 } }, 28); // (a lamp post stands a little further up)
    // It touched the wall and kept going along it, still quick, and lined up with it.
    expect(car.pos.x).toBeLessThan(-6.4);
    expect(car.speed).toBeGreaterThan(7);
    expect(car.pos.z - z0).toBeGreaterThan(10);
    expect(Math.abs(car.yaw)).toBeLessThan(0.2);
    expect(w.events.some((e) => e.type === 'carCrash')).toBe(false);
  });

  test('a head-on hit on one corner glances the car away from that corner', () => {
    const w = patrol();
    // One unbroken wall over the shopfronts: a doorway there now sits right where the car hits.
    const wall = { minX: -9, maxX: -8.5, minZ: -73.5, maxZ: -56 };
    w.level = { ...w.level, solids: [...w.level.solids, wall] };
    const car = w.cars[0]!;
    // Square at the test wall (x = -8.5), skewed 9 degrees so the front-left corner leads.
    car.pos = { x: -2.5, y: 0, z: -66 };
    const start = -Math.PI / 2 - 0.15;
    car.yaw = start;
    w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
    press(w);
    car.yaw = start;
    car.speed = 12;
    let crashed = false;
    for (let i = 0; i < 20; i++) {
      tick(w);
      crashed ||= w.events.some((e) => e.type === 'carCrash');
    }
    expect(crashed).toBe(true);
    // Turned away from the hit corner (nose to the right: yaw down), not frozen square on.
    expect(start - car.yaw).toBeGreaterThan(0.05);
    expect(start - car.yaw).toBeLessThan(0.3);
  });

  test('the car pulls away punchily from a stop, with the same top speed', () => {
    const w = patrol();
    const car = w.cars[0]!;
    car.pos = { x: 1, y: 0, z: -50 };
    w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
    press(w);
    tick(w, { move: { x: 0, z: 1 } }, 60); // two seconds of gas
    expect(car.speed).toBeGreaterThan(14); // about 31 mph
    tick(w, { move: { x: 0, z: 1 } }, 60);
    expect(car.speed).toBeLessThanOrEqual(24);
  });

  test('L toggles the light bar; holding L toggles the siren', () => {
    const w = patrol();
    press(w);
    const car = w.cars[0]!;
    tick(w, { flashlightToggle: true });
    expect([car.lights, car.siren]).toEqual([true, false]);
    tick(w, { siren: true });
    expect([car.lights, car.siren]).toEqual([true, true]);
    tick(w, { flashlightToggle: true });
    expect([car.lights, car.siren]).toEqual([false, false]);
  });

  test('a second officer rides as passenger and cannot drive', () => {
    const w = patrol();
    addOfficer(w, 'Ben');
    press(w);
    w.officers[1]!.pos = carPoint(w.cars[0]!, { x: -1.45, z: -0.15 });
    press(w, 1);
    expect(seatOf(w, 1)?.seat).toBe(1);
    const z0 = w.cars[0]!.pos.z;
    tick(w, { move: { x: 0, z: 1 } }, 30, 1);
    expect(w.cars[0]!.pos.z).toBeCloseTo(z0, 3);
  });

  test('people on foot cannot walk through a car', () => {
    const w = patrol();
    const car = w.cars[0]!;
    w.officer.pos = carPoint(car, { x: 3, z: 0 });
    w.officer.yaw = -Math.PI / 2; // facing +x... turn to face the car (-x)
    tick(w, { move: { x: 0, z: 1 }, yaw: Math.PI / 2 }, 60);
    expect(w.officer.pos.x).toBeGreaterThan(car.pos.x + 0.95);
  });

  test('driving is deterministic and survives a snapshot', () => {
    const run = (w: World) => {
      press(w);
      tick(w, { move: { x: 0.4, z: 1 } }, 80);
    };
    const a = patrol();
    const b = patrol();
    run(a);
    run(b);
    expect(stateHash(a)).toBe(stateHash(b));
    const back = restore(hood, a.incident, snapshot(a));
    tick(a, { move: { x: 0, z: 1 } }, 20);
    tick(back, { move: { x: 0, z: 1 } }, 20);
    expect(stateHash(back)).toBe(stateHash(a));
  });

  test('a story call has no drivable cars', () => {
    expect(newCar('x', { x: 0, y: 0, z: 0 }).seats).toEqual([-1, -1]);
  });

  test('a car you drive never goes through a person on foot, and can still back away', () => {
    const w = patrol();
    press(w);
    const car = w.cars[0]!;
    // Someone stands in the road five metres ahead.
    const ahead = carPoint(car, { x: 0, z: 8 });
    w.walkers = [{ pos: ahead, yaw: 0, walk: 'x', next: 0, speed: 0, phase: 0 }];
    // Since PR 224 a walker jumps clear of a car coming at them. Either way the car never drives
    // through them: every tick they are outside its body (or it has stopped short of them).
    const k = w.walkers[0]!;
    for (let i = 0; i < 150; i++) {
      tick(w, { move: { x: 0, z: 1 } }, 1);
      const rel = carLocal(car, k.pos);
      expect(Math.abs(rel.x) < 0.9 && Math.abs(rel.z) < 2.3, `tick ${i}: car through the walker`).toBe(false);
    }
    const at = { ...car.pos };
    tick(w, { move: { x: 0, z: -1 } }, 60);
    expect(Math.hypot(car.pos.x - at.x, car.pos.z - at.z)).toBeGreaterThan(1);
  });
});
