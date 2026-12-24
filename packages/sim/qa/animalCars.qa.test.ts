import { buildCatalog } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, stateHash, step, type World } from '../src';
import { hurtDog } from '../src/k9Hurt';
import { ballOnCar, carSolid, type Loose } from '../src/ragdoll/carSolid';
import { newCar } from '../src/vehicle';
import { CATALOG, contentFolder } from '../test/content';
import { callOf } from './talkAt';

/** A car and an animal meet like a car and a person do (Eric, Dec 24: "These aren't as good"). */
const go = (w: World) => step(w, emptyInput(w));
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const FLOOD = REAL.incidents.find((i) => i.id === 'real-raccoon-flood')!;
/** Nobody near, nothing in the way: an empty piece of ground made out of the call's own. */
const clear = (w: World) => {
  w.officer.pos = { x: 60, y: 0, z: 60 };
  w.cars = [];
};
type Tested = { w: World; at: () => Loose; up: () => boolean };
const raccoon = (hp: number): Tested => {
  const w = createWorld(REAL.levels[FLOOD.level]!, FLOOD, { seed: 1, driverMode: 'asHappened' });
  for (let i = 0; i < 20; i++) go(w);
  w.mission.flags.push('flood');
  const c = w.critters!.list[0]!;
  w.critters!.list.length = 1;
  clear(w);
  Object.assign(c, { hp, size: 1, x: -0.5, y: 0, z: 12, vx: 0, vz: 0, st: 'idle', until: 1e9 });
  return { w, at: () => ({ ...c, vy: c.vy ?? 0 }), up: () => c.st !== 'down' && c.st !== 'dead' };
};
const dog = (): Tested => {
  const inc = callOf('bar-fight');
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 5, driverMode: 'comply', twists: 'none' });
  go(w);
  const pos = { x: w.officer.pos.x + 2.5, y: 0, z: w.officer.pos.z };
  w.k9 = {
    phase: 'result', at: 0, since: 0, dog: { pos: { ...pos }, yaw: 0, mode: 'stand' },
    handler: { pos: { x: pos.x, y: 0, z: pos.z - 20 }, yaw: 0 }, path: [], home: { ...pos }, hit: false, heard: w.events.length,
  }; // prettier-ignore
  clear(w);
  return {
    w,
    at: () => ({ ...w.k9!.dog.pos, y: w.k9!.down?.y ?? 0, vx: 0, vz: 0, vy: 0 }),
    up: () => !w.k9!.down,
  };
};
const drive = (t: Tested, speed: number, off: number) => {
  const p = t.at();
  const car = { ...newCar('unit', { x: p.x + off, y: 0, z: p.z - 3.4 }, 0), speed };
  car.seats[0] = -1 as never;
  t.w.cars.push(car);
  return car;
};
/** How far into the metal its middle is (m). */
const deep = (b: Loose, car: Parameters<typeof carSolid>[0]) => {
  const c = { ...b, y: b.y + 0.15 };
  const was = { ...c };
  return ballOnCar({ ...carSolid(car), y: 0 }, c, 0.05)
    ? Math.hypot(c.x - was.x, c.y - was.y, c.z - was.z)
    : 0;
};

describe.each([
  ['a raccoon', () => raccoon(40)],
  ['the K9', dog],
] as const)('%s and a car', (_n, make) => {
  test('it is thrown over the bumper and never goes through the metal, at any speed', () => {
    let rode = 0;
    for (let n = 0; n < 12; n++) {
      const t = make();
      const car = drive(t, 5 + (n % 6) * 1.6, ((n % 3) - 1) * 0.5);
      let top = 0;
      for (let i = 0; i < 90; i++) {
        // Straight on, whoever is or is not driving.
        car.speed = 5 + (n % 6) * 1.6;
        const z = car.pos.z;
        go(t.w);
        car.pos.z = z + car.speed / 30;
        const b = t.at();
        top = Math.max(top, b.y);
        if (b.y > 0.45) expect(deep(b, car), `run ${n}, tick ${i}`).toBeLessThan(0.16);
        if (b.y > 0.6 && Math.abs(b.z - car.pos.z) < 2.3 && deep({ ...b, y: b.y - 0.12 }, car)) rode++;
      }
      expect(top).toBeGreaterThan(0.4);
      expect(top).toBeLessThan(4);
    }
    // Now and then one stays on the hood for a while.
    expect(rode).toBeGreaterThan(5);
  });

  test('once the car has stopped it slides off, and finds its feet on the ground', () => {
    const t = make();
    const b = t.at();
    const car = { ...newCar('unit', { x: b.x, y: 0, z: b.z - 1.5 }, 0), speed: 0 };
    t.w.cars.push(car);
    if (t.w.k9) {
      hurtDog(t.w, 'punch', 'body', { x: 0, y: 0, z: 0 });
      Object.assign(t.w.k9.down!, { y: 1.2, vx: 0, vz: 0, vy: 0 });
    } else
      Object.assign(t.w.critters!.list[0]!, { st: 'down', at: t.w.t, until: t.w.t + 0.5, y: 1.2, vy: 0 });
    let onHood = 0;
    for (let i = 0; i < 300 && !t.up(); i++) {
      if (t.at().y > 0.6) onHood++;
      go(t.w);
    }
    expect(onHood).toBeGreaterThan(5);
    expect(t.up()).toBe(true);
    expect(t.at().y).toBeLessThan(0.05);
  });

  test('the same hit gives the same call twice', () => {
    const played = () => {
      const t = make();
      drive(t, 9, 0.2);
      for (let i = 0; i < 90; i++) go(t.w);
      return stateHash(t.w);
    };
    expect(played()).toBe(played());
  });
});
