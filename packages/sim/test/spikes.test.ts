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
import {
  addOfficer,
  carPoint,
  createShift,
  emptyInput,
  FLAT_MAX,
  FLEET_S,
  layPreview,
  restore,
  snapshot,
  stateHash,
  startPursuit,
  stepAll,
  STRIP_LEN,
  stripsIn,
  TRUNK,
  TRUNK_OPEN_S,
  trunkCar,
  trunkOpen,
  recordFrame,
  useHint,
  type PlayerInput,
  type Vehicle,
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
  [trafficJson],
);
const hood = cat.levels.neighborhood!;

function patrol(traffic = false): World {
  const w = createShift(hood, { seed: 1, incidents: cat.incidents }).patrol;
  if (!traffic) w.cars = w.cars.filter((c) => !c.ai);
  w.walkers = [];
  // Out of the road, at the unit car's door.
  w.officer.pos = carPoint(w.cars[0]!, { x: 1.45, z: -0.15 });
  return w;
}
function tick(w: World, input: Partial<PlayerInput> = {}, n = 1, who = 0): void {
  for (let k = 0; k < n; k++)
    stepAll(
      w,
      w.officers.map((_o, i) => ({ ...emptyInput(w, i), ...(i === who ? input : {}) })),
    );
}
const press = (w: World, who = 0, more: Partial<PlayerInput> = {}) => {
  tick(w, { ...more, interact: true }, 1, who);
  tick(w, more, 1, who);
};
/** A traffic car with a long straight stretch of its route still ahead of it. */
function carOnAStraight(w: World): Vehicle {
  return w.cars.find((c) => {
    const to = c.ai && hood.routes?.find((r) => r.id === c.ai!.route)?.points[c.ai.next];
    return !!to && Math.hypot(to.x - c.pos.x, to.z - c.pos.z) > 45;
  })!;
}
const types = (w: World) => w.events.map((e) => e.type);
/** A strip across the car's path, `ahead` metres in front of it, `side` metres off its line. */
function stripAhead(w: World, car: Vehicle, ahead: number, side = 0): void {
  w.strips = [
    {
      a: carPoint(car, { x: side - STRIP_LEN / 2, z: ahead }),
      b: carPoint(car, { x: side + STRIP_LEN / 2, z: ahead }),
      by: 0,
      t: 0,
    },
  ];
}

describe('spike strips', () => {
  test('take one from the back of the patrol car, throw it, pick it up, put it back', () => {
    const w = patrol();
    const car = w.cars[0]!;
    w.officer.pos = carPoint(car, TRUNK);
    expect(useHint(w)).toMatch(/Take a spike strip \(2 left\)/);
    press(w);
    expect(w.officer.strip).toBe(true);
    expect(stripsIn(car)).toBe(1);
    expect(useHint(w)).toMatch(/Put the spike strip back/);
    // Both hands are full: the pistol stays where it is.
    tick(w, { weapon: 1 }, 2);
    expect(w.officer.weapon).toBe(0);
    // Walk off and throw it: it lands in front of you, reaching across the road.
    w.officer.pos = { x: car.pos.x + 8, y: 0, z: car.pos.z + 8 };
    const want = layPreview(w.officer);
    expect(useHint(w)).toMatch(/Throw the spike strip/);
    press(w);
    expect(w.officer.strip).toBeUndefined();
    expect(w.strips).toHaveLength(1);
    expect(w.strips![0]!.a.x).toBeCloseTo(want.a.x, 1);
    expect(
      Math.hypot(w.strips![0]!.b.x - w.strips![0]!.a.x, w.strips![0]!.b.z - w.strips![0]!.a.z),
    ).toBeCloseTo(STRIP_LEN);
    expect(useHint(w)).toMatch(/Pick up the spike strip/);
    press(w);
    expect(w.strips).toHaveLength(0);
    expect(w.officer.strip).toBe(true);
    w.officer.pos = carPoint(car, TRUNK);
    press(w);
    expect(stripsIn(car)).toBe(2);
    expect(types(w).filter((t) => t.startsWith('strip'))).toEqual([
      'stripTaken',
      'stripLaid',
      'stripTaken',
      'stripStowed',
    ]);
  });

  test('two officers cannot both take the same strip: the car holds two and no more', () => {
    const w = patrol();
    addOfficer(w);
    addOfficer(w);
    const car = w.cars[0]!;
    // Shoulder to shoulder at the back of the car.
    w.officers.forEach((o, i) => (o.pos = carPoint(car, { x: TRUNK.x + (i - 1) * 0.7, z: TRUNK.z })));
    tick(w, {}, 1);
    stepAll(
      w,
      w.officers.map((_o, i) => ({ ...emptyInput(w, i), interact: true })),
    );
    expect(w.officers.filter((o) => o.strip)).toHaveLength(2);
    expect(stripsIn(car)).toBe(0);
    // The one who went without can have it when somebody puts theirs back.
    const has = w.officers.findIndex((o) => o.strip);
    const without = w.officers.findIndex((o) => !o.strip);
    tick(w, {}, 1);
    press(w, without);
    expect(w.officers[without]!.strip).toBeUndefined();
    press(w, has);
    expect(stripsIn(car)).toBe(1);
    press(w, without);
    expect(w.officers[without]!.strip).toBe(true);
    expect(stripsIn(car)).toBe(0);
  });

  test('two civilians hit pursuit spikes, honk once each and clear the lane without a permanent stop', () => {
    const w = patrol(true);
    const lead = carOnAStraight(w);
    const behind = structuredClone(lead);
    behind.id = 'following';
    behind.pos = carPoint(lead, { x: 0, z: -13 });
    w.cars = [...w.cars.filter((c) => !c.ai), lead, behind];
    expect(startPursuit(w, { point: 'fifth-main', seed: 2, countdown: 60 })).toBe(true);
    stripAhead(w, lead, 9);
    const start = { ...lead.pos };
    tick(w, {}, 30 * 9);
    for (const car of [lead, behind]) {
      expect(w.events.some((e) => e.type === 'spiked' && e.id === car.id)).toBe(true);
      expect(w.events.filter((e) => e.type === 'carHonk' && e.id === car.id)).toHaveLength(1);
      expect(car.ai!.mode).toBe('drive');
      expect(car.flats).toBeUndefined();
      expect(Math.hypot(car.pos.x - start.x, car.pos.z - start.z)).toBeGreaterThan(15);
    }
    expect(w.strips).toHaveLength(1);
    expect(types(w)).not.toContain('pulledOver');
  });

  test('a strip left from the call still lets passing traffic clear after the chase', () => {
    const w = patrol(true);
    const car = carOnAStraight(w);
    w.cars = w.cars.filter((c) => !c.ai || c === car);
    startPursuit(w, { point: 'fifth-main', seed: 2 });
    stripAhead(w, car, 9);
    w.pursuit!.phase = 'over';
    w.pursuit!.overAt = w.t;
    tick(w, {}, 30 * 7);
    expect(types(w)).toContain('spiked');
    expect(car.ai!.mode).toBe('drive');
    expect(car.flats).toBeUndefined();
  });

  test('a car that crosses a strip gets flats and stops within 60 metres; it is not a traffic stop', () => {
    const w = patrol(true);
    const car = carOnAStraight(w);
    tick(w, {}, 30);
    stripAhead(w, car, 9);
    for (let i = 0; i < 30 * 40 && car.ai!.mode !== 'flat'; i++) tick(w);
    const hit = w.events.find((e) => e.type === 'spiked');
    expect(hit && 'id' in hit && hit.id).toBe(car.id);
    expect(car.flats).toBeGreaterThan(0);
    expect(car.ai!.mode).toBe('flat');
    const at = (hit as { pos: { x: number; z: number } }).pos;
    expect(Math.hypot(car.pos.x - at.x, car.pos.z - at.z)).toBeLessThan(60);
    expect(types(w)).not.toContain('pulledOver');
    // It stays put.
    const p = { ...car.pos };
    tick(w, {}, 90);
    expect(Math.hypot(car.pos.x - p.x, car.pos.z - p.z)).toBeLessThan(0.1);
  });

  test('a car that passes beside the strip keeps its tyres', () => {
    const w = patrol(true);
    const car = carOnAStraight(w);
    tick(w, {}, 30);
    // Market traffic can cross the remote end of this test strip in the other lane.
    // Isolate the passing car so any spike event really is a false hit.
    w.cars = w.cars.filter((c) => !c.ai || c.id === car.id);
    // The near end of the strip is a metre and a half clear of the car's side.
    stripAhead(w, car, 9, STRIP_LEN / 2 + 2.5);
    const from = { ...car.pos };
    tick(w, {}, 30 * 4);
    expect(Math.hypot(car.pos.x - from.x, car.pos.z - from.z)).toBeGreaterThan(15);
    expect(car.flats).toBeUndefined();
    expect(types(w)).not.toContain('spiked');
  });

  test('the patrol car on flats tops out at walking pace, until fleet services changes the tyres', () => {
    const w = patrol();
    const car = w.cars[0]!;
    w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
    press(w);
    expect(w.officer.seated).toBe(true);
    stripAhead(w, car, 5);
    const gas = { move: { x: 0, z: 1 } };
    let top = 0;
    for (let i = 0; i < 30 * 8; i++) {
      tick(w, gas);
      if (car.flats) top = Math.max(top, i > 30 * 5 ? car.speed : 0);
    }
    expect(car.flats).toBeGreaterThan(0);
    expect(car.speed).toBeGreaterThan(0.5);
    expect(top).toBeLessThanOrEqual(FLAT_MAX + 0.01);
    expect(w.events.some((e) => e.type === 'radio' && /fleet services/.test(e.text))).toBe(true);
    for (let i = 0; i < 30 * FLEET_S; i++) tick(w);
    expect(car.flats).toBeUndefined();
    expect(types(w)).toContain('tyresFixed');
  });

  test('both players agree: the same inputs give the same world, and a snapshot keeps the strip', () => {
    const go = () => {
      const w = patrol(true);
      const car = w.cars[0]!;
      w.officer.pos = carPoint(car, TRUNK);
      press(w);
      w.officer.pos = { x: car.pos.x + 6, y: 0, z: car.pos.z + 6 };
      press(w, 0, { yaw: 1 });
      tick(w, {}, 60);
      return w;
    };
    const a = go();
    const b = go();
    expect(a.strips).toHaveLength(1);
    expect(stateHash(a)).toBe(stateHash(b));
    const back = restore(hood, a.incident, snapshot(a));
    expect(back.strips).toEqual(a.strips);
    tick(a, {}, 30);
    tick(back, {}, 30);
    expect(stateHash(back)).toBe(stateHash(a));
  });
});

describe('the trunk (plan 08, step K1)', () => {
  test('the lid comes up when a strip is taken, and goes down again on its own', () => {
    const w = patrol();
    const car = w.cars[0]!;
    w.officer.pos = carPoint(car, TRUNK);
    expect(trunkOpen(w, car)).toBe(false);
    press(w);
    expect(trunkOpen(w, car)).toBe(true);
    tick(w, {}, Math.ceil(TRUNK_OPEN_S * 30) + 2);
    expect(trunkOpen(w, car)).toBe(false);
    // The recording carries it, so the other player and the incident video see the lid move.
    recordFrame(w);
    const f = w.frames.at(-1)!;
    expect(f.cars?.[0]?.trunkAt).toBe(car.trunkAt);
    expect(f.cars?.[0]?.strips).toBe(1);
  });

  test('an empty trunk still opens, and says why there is nothing to take', () => {
    const w = patrol();
    const car = w.cars[0]!;
    car.strips = 0;
    w.officer.pos = carPoint(car, TRUNK);
    expect(useHint(w)).toMatch(/Open the trunk \(no strips left\)/);
    press(w);
    expect(trunkOpen(w, car)).toBe(true);
    expect(w.officer.strip).toBeUndefined();
    expect(types(w)).toContain('trunkOpened');
  });

  test('the trunk cannot be opened while the car is moving', () => {
    const w = patrol();
    const car = w.cars[0]!;
    w.officer.pos = carPoint(car, TRUNK);
    car.speed = 3;
    expect(trunkCar(w)).toBeNull();
    press(w);
    expect(car.trunkAt).toBeUndefined();
  });
});
