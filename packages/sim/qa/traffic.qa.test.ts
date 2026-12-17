import { describe, expect, test } from 'vitest';
import {
  CAR_HALF,
  carPoint,
  createShift,
  emptyInput,
  newCar,
  shiftWorld,
  stepShift,
  type Shift,
  type Vehicle,
} from '../src/index';
import { HONK_GAP, RAGE_GAP, rollRage } from '../src/traffic';
import { createRng } from '../src/rng';
import { CATALOG } from '../test/content';

/** Plan 16 N7: smarter traffic. Cars yield to a siren, swerve round people, and honk when stuck. */
const hood = CATALOG.levels.neighborhood!;

const patrol = (seed: number): Shift => {
  const s = createShift(hood, { seed, incidents: CATALOG.incidents, length: 1200, time: 'night' });
  s.nextCallAt = 1e9;
  s.nextOnViewAt = 1e9;
  return s;
};
const step = (s: Shift): void =>
  void stepShift(
    s,
    shiftWorld(s).officers.map((_o, i) => emptyInput(shiftWorld(s), i)),
  );
const rightOf = (c: { yaw: number }) => ({ x: -Math.cos(c.yaw), z: Math.sin(c.yaw) });
const fwdOf = (c: { yaw: number }) => ({ x: Math.sin(c.yaw), z: Math.cos(c.yaw) });

/** A lone ambient car that is up to speed on a straight bit of road, nothing else about. */
function cruising(seed: number): { s: Shift; car: Vehicle } {
  const s = patrol(seed);
  const w = s.patrol;
  const car = w.cars.find((c) => c.ai)!;
  w.cars = w.cars.filter((c) => !c.ai || c === car);
  w.walkers = w.walkers.slice(0, 1);
  // Let it settle onto a leg: run until it is going full speed and holding a straight line.
  let straight = 0;
  let lastYaw = car.yaw;
  for (let i = 0; i < 30 * 60 && straight < 45; i++) {
    step(s);
    straight = car.speed > 7 && Math.abs(car.yaw - lastYaw) < 0.002 ? straight + 1 : 0;
    lastYaw = car.yaw;
  }
  expect(straight).toBeGreaterThanOrEqual(45);
  return { s, car };
}

describe('smarter traffic', () => {
  test('a car yields to a siren: slows below half and eases to the right, no stop forced', () => {
    for (const seed of [1, 2, 3]) {
      const { s, car } = cruising(seed);
      const w = s.patrol;
      const unit = w.cars.find((c) => !c.ai)!;
      unit.lights = true;
      unit.siren = true;
      const v0 = car.speed;
      const r0 = rightOf(car);
      const p0 = { ...car.pos };
      // Keep the police car 12 m behind it for 4 s, siren on (a call is ringing, so it never turns into a stop).
      let lateral = 0;
      for (let i = 0; i < 30 * 4; i++) {
        unit.pos = carPoint(car, { x: 0, z: -12 });
        unit.yaw = car.yaw;
        unit.speed = car.speed;
        w.noPullover = true;
        step(s);
        lateral = (car.pos.x - p0.x) * r0.x + (car.pos.z - p0.z) * r0.z;
      }
      expect(car.ai!.mode, `seed ${seed}`).toBe('drive');
      expect(car.speed, `seed ${seed} speed`).toBeLessThan(v0 * 0.5);
      expect(lateral, `seed ${seed} lateral`).toBeGreaterThan(0.8);
      // The siren goes away: it straightens up and speeds up again.
      unit.lights = false;
      unit.siren = false;
      unit.pos = { x: 1e4, y: 0, z: 1e4 };
      let top = 0;
      for (let i = 0; i < 30 * 12; i++) {
        step(s);
        top = Math.max(top, car.speed);
      }
      expect(top, `seed ${seed} resumes`).toBeGreaterThan(v0 * 0.6);
      expect(car.ai!.off ?? 0, `seed ${seed} lane`).toBeCloseTo(0, 1);
    }
  });

  test('a car swerves round a person lying in its lane instead of driving through', () => {
    for (const seed of [1, 2, 3]) {
      const { s, car } = cruising(seed);
      const w = s.patrol;
      const person = w.walkers[0]!;
      person.pos = carPoint(car, { x: 0, z: 40 });
      person.down = true;
      let closest = Infinity;
      let passed = false;
      for (let i = 0; i < 30 * 15 && !passed; i++) {
        step(s);
        const dx = person.pos.x - car.pos.x;
        const dz = person.pos.z - car.pos.z;
        const f = fwdOf(car);
        const r = rightOf(car);
        const ahead = dx * f.x + dz * f.z;
        const side = dx * r.x + dz * r.z;
        // Body overlap: inside the car's footprint plus a shoulder.
        if (Math.abs(ahead) < CAR_HALF.z + 0.3) closest = Math.min(closest, Math.abs(side) - CAR_HALF.x);
        if (ahead < -CAR_HALF.z - 1) passed = true;
      }
      expect(passed, `seed ${seed} got past`).toBe(true);
      expect(closest, `seed ${seed} clearance`).toBeGreaterThan(0.1);
      expect(person.down).toBe(true);
    }
  });

  test('a car boxed in behind something honks, and a free road is quiet', () => {
    const { s, car } = cruising(2);
    const w = s.patrol;
    const honks = (): number => w.events.filter((e) => e.type === 'carHonk').length;
    // A free road first: nothing to honk at.
    for (let i = 0; i < 30 * 8; i++) step(s);
    expect(honks()).toBe(0);
    // Three parked cars across the road, no way round.
    for (const [n, x] of [-2.8, 0, 2.8].entries()) {
      const b = newCar(`block${n}`, carPoint(car, { x, z: 26 }), car.yaw, false);
      w.cars.push(b);
    }
    for (let i = 0; i < 30 * 25; i++) step(s);
    expect(car.speed).toBeLessThan(0.5);
    expect(honks()).toBeGreaterThan(0);
    expect(w.events.some((e) => e.type === 'carHonk' && e.id === car.id)).toBe(true);
  });

  test('a parked police car with its lights on does not make passing cars slow down', () => {
    // The same stretch of road twice: the police car sits 12 m behind with lights and siren on, or has them off.
    const lowest = (lit: boolean): number => {
      const { s, car } = cruising(1);
      const w = s.patrol;
      const unit = w.cars.find((c) => !c.ai)!;
      unit.lights = lit;
      unit.siren = lit;
      let low = car.speed;
      for (let i = 0; i < 30 * 3; i++) {
        unit.pos = carPoint(car, { x: 0, z: -12 });
        unit.yaw = car.yaw;
        unit.speed = 0;
        w.noPullover = true;
        step(s);
        low = Math.min(low, car.speed);
      }
      return low;
    };
    expect(lowest(true)).toBeGreaterThan(lowest(false) - 0.3);
  });

  test('horns are spaced out across the whole map, so a jam is not a chorus', () => {
    const { s, car } = cruising(2);
    const w = s.patrol;
    for (const [n, x] of [-2.8, 0, 2.8].entries())
      w.cars.push(newCar(`block${n}`, carPoint(car, { x, z: 26 }), car.yaw, false));
    // Someone else leans on a horn every tick: this car must hold its tongue.
    for (let i = 0; i < 30 * 15; i++) {
      w.traffic = { rng: w.traffic?.rng ?? 1, ...w.traffic, lastHonk: w.t };
      step(s);
    }
    expect(car.speed).toBeLessThan(0.5);
    expect(w.events.filter((e) => e.type === 'carHonk' && e.id === car.id).length).toBe(0);
    // Quiet again: it speaks up, and no two honks anywhere are closer than the gap.
    for (let i = 0; i < 30 * 20; i++) step(s);
    // (A driver in a rage leans on it every 0.7 s for a few seconds: that is a different thing.)
    const rages = w.events.filter((e) => e.type === 'roadRage').map((e) => e.t);
    const honks = w.events.filter(
      (e) => e.type === 'carHonk' && !rages.some((r) => e.t >= r && e.t <= r + 4.5),
    );
    expect(w.events.some((e) => e.type === 'carHonk')).toBe(true);
    for (let i = 1; i < honks.length; i++)
      expect(honks[i]!.t - honks[i - 1]!.t).toBeGreaterThanOrEqual(HONK_GAP - 1e-6);
  });

  test('road rage is rare, at most one outburst per 5 minutes, and uses its own dice', () => {
    const s = patrol(5);
    const w = s.patrol;
    const rng = createRng(123);
    const before = w.rng.state();
    let rages = 0;
    for (let i = 0; i < 2000; i++) if (rollRage(w, rng)) rages++;
    expect(rages).toBe(1);
    w.t += RAGE_GAP + 1;
    let more = 0;
    for (let i = 0; i < 2000; i++) if (rollRage(w, rng)) more++;
    expect(more).toBe(1);
    expect(w.rng.state()).toBe(before);
  });

  test('honking, yielding and swerving never touch the main dice or break the lane side', () => {
    // Same seed, same inputs: two runs match exactly (the sim stays in step for co-op).
    const run = (): string => {
      const { s, car } = cruising(3);
      const w = s.patrol;
      w.walkers[0]!.pos = carPoint(car, { x: 0.3, z: 30 });
      w.walkers[0]!.down = true;
      for (let i = 0; i < 30 * 20; i++) step(s);
      return JSON.stringify([w.cars.map((c) => [c.pos, c.speed, c.ai?.off]), w.rng.state(), w.traffic]);
    };
    expect(run()).toBe(run());
  });
});
