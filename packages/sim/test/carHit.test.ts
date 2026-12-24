import { expect, test } from 'vitest';
import { addOfficer, createWorld, emptyInput, step, type World } from '../src/index';
import { restore, snapshot } from '../src/snapshot';
import { PARTICLE_RADIUS } from '../src/ragdoll/body';
import { carGap, carSolid } from '../src/ragdoll/carSolid';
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

// Seed 3 once left them draped over the nose of the car for half a minute.
test.each([1, 3])(
  'thirty hits on the same person: always a real throw, never into orbit, nothing left behind (%i)',
  (seed) => {
    const w = field(seed);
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
  },
);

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

/** Eric, Dec 23: "make sure when the car is hitting them they aren't levitating", and that the body meets the car. */
test('nobody floats: they land on the car, and in the air they only ever fall', () => {
  let hits = 0;
  let met = 0;
  let held = 0;
  let flung = 0;
  for (const gas of [1, 0, -1])
    for (const speed of [6, 9, 12, 16])
      for (let seed = 1; seed <= 6; seed++) {
        const w = field(seed);
        const mate = w.officers[1]!;
        drive(w, mate.pos, speed);
        const car = w.cars[0]!;
        let touched = false;
        let high = 0;
        let was: { y: number; vy: number } | undefined;
        for (let i = 0; i < 75; i++) {
          step(w, { ...emptyInput(w), move: { x: 0, z: i > 4 ? gas : 0 } });
          const p = w.bodies?.['officer:1']?.rd.pos;
          if (!p) continue;
          const gap = carGap(carSolid(car), p);
          const low = Math.min(...PARTICLE_RADIUS.map((r, k) => p[k * 3 + 1]! - r));
          const y = p.reduce((n, v, o) => (o % 3 === 1 ? n + v / PARTICLE_RADIUS.length : n), 0);
          const vy = was ? (y - was.y) * 30 : 0;
          if (gap < 0.03) touched = true;
          // Nothing under them and nothing touching them: whatever is not falling is floating.
          if (was && i > 6 && low > 0.06 && gap > 0.06 && vy - was.vy > -0.1) held++;
          was = { y, vy };
          high = Math.max(high, y);
        }
        hits++;
        if (touched) met++;
        if (high > 1.9) flung++;
      }
  // Before this, a car that braked never touched them at all: they flew along in front of it.
  expect(met / hits).toBeGreaterThan(0.8);
  expect(held / hits).toBeLessThan(0.5);
  // Now and then somebody is launched right off the car, and most are not.
  expect(flung / hits).toBeGreaterThan(0.1);
  expect(flung / hits).toBeLessThan(0.7);
});

test('nobody ends up lying on a parked car, or gets to their feet on one', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const w = field(seed);
    const mate = w.officers[1]!;
    drive(w, mate.pos, 9);
    for (let i = 0; i < 330; i++) step(w, { ...emptyInput(w), move: { x: 0, z: i < 75 ? -1 : 0 } });
    expect(mate.down ?? false).toBe(false);
    const car = w.cars[0]!;
    expect(Math.abs(mate.pos.x - car.pos.x) > 0.9 || Math.abs(mate.pos.z - car.pos.z) > 2.3).toBe(true);
    expect(w.limps?.['officer:1']).toBeDefined();
  }
});
