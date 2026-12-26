// Medics, firefighters and the K9 pair, and their stretcher, stay out of the cars, the furniture and each other (Eric, Dec 24).
import { heightAt } from '@ci/shared';
import { expect, it } from 'vitest';
import { chaosBot } from '../src/chaos';
import { crewPose } from '../src/fireCrewPose';
import {
  createWorld,
  emptyInput,
  forwardKinematics,
  issueCommand,
  lightFire,
  step,
  type World,
} from '../src/index';
import { geometryNow } from '../src/stopCar';
import type { Vehicle } from '../src/types';
import { carPoint } from '../src/vehicle';
import { CATALOG } from '../test/content';

type P = { x: number; z: number };
const start = (id: string, seed = 77): World => {
  const inc = CATALOG.incidents.find((i) => i.id === id)!;
  return createWorld(CATALOG.levels[inc.level]!, inc, { seed, driverMode: 'random', twists: 'random' });
};
/** How deep a spot is in a car, and in anything solid (m). */
const inCar = (c: Vehicle, p: P): number => {
  const [s, k] = [Math.sin(c.yaw), Math.cos(c.yaw)];
  const [dx, dz] = [p.x - c.pos.x, p.z - c.pos.z];
  const half = c.half ?? { x: 0.95, z: 2.4 };
  return Math.min(half.x - Math.abs(dx * k - dz * s), half.z - Math.abs(dx * s + dz * k));
};
const inSolid = (w: World, p: P): number =>
  Math.max(
    ...geometryNow(w).solids.map((b) => Math.min(p.x - b.minX, b.maxX - p.x, p.z - b.minZ, b.maxZ - p.z)),
  );
const inCars = (w: World, p: P): number => Math.max(-9, ...w.cars.map((c) => inCar(c, p)));

/** Plays a call and adds up the seconds of each fault. */
function watch(w: World, secs: number, before?: (i: number) => void, seed = 77): Record<string, number> {
  const bad = { stretcher: 0, k9: 0, together: 0 };
  const bot = chaosBot(seed);
  for (let i = 0; i < secs * 30; i++) {
    before?.(i);
    step(w, bot(w, 0));
    if (i % 3) continue;
    const e = w.ems;
    if (e?.gurney.visible && e.out && e.phase !== 'board' && !e.gurney.up) {
      const g = e.gurney;
      const [s, c] = [Math.sin(g.yaw), Math.cos(g.yaw)];
      const deep = [-0.9, -0.45, 0, 0.45, 0.9].map((z) => {
        const p = { x: g.pos.x + z * s, z: g.pos.z + z * c };
        return Math.max(inCars(w, p), inSolid(w, p));
      });
      if (Math.max(...deep) > 0.15) bad.stretcher += 0.1;
    }
    const k = w.k9;
    if (k && k.phase !== 'waiting' && k.phase !== 'gone')
      for (const p of [k.dog.pos, k.handler.pos])
        if (!k.handler.down && Math.max(inCars(w, p), inSolid(w, p)) > 0.05) bad.k9 += 0.1;
    const men = (w.fireCrew?.men ?? []).filter((m) => !m.gone && !m.up && m.act !== 'down');
    men.forEach((m, n) => {
      for (const o of men.slice(n + 1))
        if (
          m.act !== 'fallen' &&
          o.act !== 'fallen' &&
          Math.hypot(o.pos.x - m.pos.x, o.pos.z - m.pos.z) < 0.2
        )
          bad.together += 0.1;
    });
  }
  return bad;
}

it('the stretcher keeps out of the ambulance, and the dog and his handler out of the cars', () => {
  const w = start('traffic-stop');
  const bad = watch(w, 85, (i) => i === 90 && issueCommand(w, 'ems'));
  // The bot may have asked for a second ambulance by now, so not `phase`: the first one did its whole job.
  expect(w.events.some((e) => e.type === 'emsLeft')).toBe(true);
  expect(bad.stretcher, 'seconds with the stretcher in something').toBeLessThan(3);
  expect(bad.k9, 'seconds with the K9 pair in a car').toBeLessThan(0.3);
});

it('the stretcher keeps out of the sofa', () => {
  // A run in which the bot does not shoot the medic.
  const w = start('domestic-3b', 82);
  // Asked for here, so it never hangs on whether the bot happens to call one in time.
  const bad = watch(w, 95, (i) => i === 90 && issueCommand(w, 'ems'), 82);
  expect(w.ems?.seen.length).toBeGreaterThan(0);
  expect(bad.stretcher, 'seconds with the stretcher in something').toBeLessThan(3);
});

it('whoever is on the stretcher lies on it, on a hill too, and never above it', () => {
  const w = start('case-the-will');
  let on = 0;
  let off = 0;
  watch(w, 90, (i) => {
    if (i === 90) issueCommand(w, 'ems');
    const e = w.ems;
    if (e?.phase !== 'wheel' || !e.held || e.patient !== 'driver' || e.gurney.tilt) return;
    on++;
    const { x, y, z } = w.driver.pos;
    off = Math.max(off, Math.abs(y - heightAt(w.level, x, z) - e.gurney.up - e.gurney.deck));
  });
  expect(on, 'ticks on the stretcher').toBeGreaterThan(60);
  expect(off, 'metres off the mattress').toBeLessThan(0.05);
});

it.each(['case-pump-three', 'noise-complaint'])('no firefighter stands in another one (%s)', (id) => {
  const w = start(id);
  const at = w.driver.pos;
  let most = 0;
  const bad = watch(w, 60, (i) => {
    if (i === 60) lightFire(w, { x: at.x + 3, y: 0, z: at.z + 3, size: 1.2, cause: 'bin' });
    most = Math.max(most, w.fireCrew?.men.length ?? 0);
  });
  expect(most).toBe(12);
  expect(bad.together, 'seconds with two of them in one spot').toBeLessThan(3);
});

it('a firefighter who goes over backwards by the engine does not lie with his head in it', () => {
  const w = start('case-pump-three');
  const at = w.driver.pos;
  lightFire(w, { x: at.x + 3, y: 0, z: at.z + 3, size: 1.2, cause: 'bin' });
  for (let i = 0; i < 40 * 30 && w.fireCrew?.phase !== 'work'; i++) step(w, emptyInput(w));
  const car = w.cars.find((c) => c.engine)!;
  const m = w.fireCrew!.men[8]!;
  Object.assign(m, {
    gone: false,
    outAt: 0,
    act: 'fallen',
    since: w.t,
    path: [],
    yaw: car.yaw + Math.PI / 2,
  });
  m.pos = carPoint(car, { x: 1.43, z: 1 });
  const head = () => {
    const pose = crewPose('fallen', w.t - m.since, 8);
    return inCar(car, forwardKinematics(pose, { ...m.pos, y: 0 }, m.yaw).neck.p);
  };
  for (let i = 0; i < 40; i++) step(w, emptyInput(w));
  expect(m.act).toBe('fallen');
  expect(head(), 'metres of him in the engine').toBeLessThan(0.05);
});

it('nobody spends an age at the rail of the pier: the ambulance stops on their side of it, and they are off', () => {
  const inc = CATALOG.incidents.find((i) => i.id === 'end-of-the-pier')!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 2, driverMode: 'random', twists: 'random' });
  const bot = chaosBot(2);
  let pushing = 0;
  let off = false;
  for (let i = 0; i < 100 * 30; i++) {
    step(w, bot(w, 0));
    if (w.ems?.phase === 'wheel') pushing++;
    if (w.ems?.phase === 'gone') off = true;
  }
  // 112 s with the rail in between, then about 19 lifting it over; it parks at the foot of the pier now.
  expect(off, 'away with them').toBe(true);
  expect(pushing / 30, 'seconds on the way to the ambulance').toBeLessThan(30);
});

// Eric's yes, Dec 25: "Arms stay out of the fire truck". Some ran on the spot against its side for 25 seconds.
it.each(['case-pump-three', 'motel-noise'])(
  'the fire crew keeps an arm off its own truck (%s)',
  (id) => {
    const w = start(id);
    for (let i = 0; i < 30; i++) step(w, emptyInput(w));
    const at = w.driver.pos;
    lightFire(w, { x: at.x + 3, y: 0, z: at.z + 3, size: 1.2, cause: 'bin' });
    let [close, all] = [0, 0];
    for (let i = 0; i < 75 * 30; i++) {
      step(w, emptyInput(w));
      const car = w.cars.find((c) => c.engine);
      for (const m of (car && w.fireCrew?.men) || []) {
        if (m.gone || m.up || m.ride !== undefined) continue;
        all++;
        if (['run', 'panic', 'bucketRun'].includes(m.act) && inCar(car!, m.pos) > -0.4) close++;
      }
    }
    expect(all).toBeGreaterThan(1000);
    expect(close / 30, 'seconds against it').toBeLessThan(1.5);
  },
  60000,
);
