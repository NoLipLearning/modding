import { expect, test } from 'vitest';
import { addOfficer, createWorld, emptyInput, step, type World } from '../src/index';
import { restore, snapshot } from '../src/snapshot';
import { newCar } from '../src/vehicle';
import { CATALOG } from './content';

const inc = { ...CATALOG.incidents.find((i) => i.id === 'bar-fight')!, scenes: undefined };
const LEVEL = CATALOG.levels[inc.level]!;
/** The middle of the ball field: nothing to run into. */
const SPOT = { x: -86, y: 0, z: -56 };

function field(seed: number): World {
  const w = createWorld(LEVEL, inc, { seed, driverMode: 'comply', twists: 'none' } as never);
  addOfficer(w, 'B');
  for (let i = 0; i < 30; i++) step(w, emptyInput(w));
  return w;
}
/** A patrol car at `speed`, bumper to shins with them. */
function drive(w: World, pos: { x: number; y: number; z: number }, speed: number): void {
  Object.assign(pos, SPOT);
  const car = newCar('unit', { ...SPOT, z: SPOT.z - 2.7 - speed / 30 }, 0);
  car.speed = speed;
  car.seats[0] = 0;
  w.officers[0]!.seated = true;
  w.cars = [car];
}

test('thirty hits on the same person: always a real throw, never into orbit, nothing left behind', () => {
  const w = field(1);
  const mate = w.officers[1]!;
  for (let n = 0; n < 30; n++) {
    const was = w.events.length;
    drive(w, mate.pos, 6 + (n % 6) * 2);
    let high = 0;
    for (let i = 0; i < 300; i++) {
      step(w, emptyInput(w));
      const b = w.bodies?.['officer:1']?.rd.pos;
      for (let o = 1; b && o < b.length; o += 3) high = Math.max(high, b[o]!);
      expect(Number.isFinite(mate.pos.x + mate.pos.z)).toBe(true);
    }
    expect(w.events.slice(was).some((e) => e.type === 'carHit' && e.kind === 'hit')).toBe(true);
    expect(high).toBeGreaterThan(1);
    expect(high).toBeLessThan(5);
    expect(mate.alive && !mate.down).toBe(true);
    expect(mate.hp).toBeGreaterThan(0);
  }
  expect(w.bodies ?? {}).toEqual({});
  expect(w.reels ?? {}).toEqual({});
});

test('two hits from different seeds do not look the same', () => {
  const end = (seed: number) => {
    const w = field(seed);
    drive(w, w.driver.pos, 9);
    for (let i = 0; i < 20; i++) step(w, emptyInput(w));
    return w.driver.ragdoll!.pos.slice(0, 9).join();
  };
  expect(end(1)).not.toBe(end(2));
});

test('co-op: joined in mid-air, both see the same fall', () => {
  const w = field(2);
  drive(w, w.driver.pos, 9);
  for (let i = 0; i < 8; i++) step(w, emptyInput(w));
  const civ = w.civilians.find((c) => c.state === 'idle')!;
  drive(w, civ.pos, 10);
  for (let i = 0; i < 6; i++) step(w, emptyInput(w));
  const other = restore(LEVEL, inc, JSON.parse(JSON.stringify(snapshot(w))));
  for (let i = 0; i < 90; i++) {
    step(w, emptyInput(w));
    step(other, emptyInput(other));
  }
  expect(w.bodies?.[civ.id]).toBeDefined();
  expect(other.frames.at(-1)!.civilians).toEqual(w.frames.at(-1)!.civilians);
  expect(other.frames.at(-1)!.driver).toEqual(w.frames.at(-1)!.driver);
});
