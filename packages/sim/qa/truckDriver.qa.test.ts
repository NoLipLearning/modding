import { expect, it } from 'vitest';
import { buildCatalog, dist2d, type Vec3 } from '@ci/shared';
import {
  addOfficer,
  stepAll,
  createWorld,
  emptyInput,
  pointAt,
  sceneChoices,
  sceneUse,
  stopCar,
  type PlayerInput,
  type World,
} from '../src/index';
import { contentFolder } from '../test/content';

const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-ten-dollars-of-regular')!;
const make = (seed = 1): World => {
  const w = createWorld(REAL.levels[CALL.level]!, CALL, { seed, driverMode: 'asHappened' });
  addOfficer(w, 'Partner');
  return w;
};
const flag = (w: World, f: string) => w.mission.flags.includes(f);
const face = (w: World, at: Vec3, y = 1): Partial<PlayerInput> => {
  const o = w.officer.pos;
  const d = Math.max(0.3, Math.hypot(at.x - o.x, at.z - o.z));
  return { yaw: Math.atan2(-(at.x - o.x), -(at.z - o.z)), pitch: Math.atan2(at.y + y - 1.6, d) };
};
const go = (w: World, extra: Partial<PlayerInput> = {}) =>
  stepAll(w, [{ ...emptyInput(w), ...extra }, { ...emptyInput(w) }]);
const until = (
  w: World,
  seconds: number,
  done: () => boolean,
  extra: () => Partial<PlayerInput> = () => ({}),
) => {
  for (let i = 0; i < seconds * 30 && !done(); i++) go(w, extra());
  return done();
};
const walkTo = (w: World, name: string, near = 0.6, seconds = 20) =>
  until(
    w,
    seconds,
    () => dist2d(w.officer.pos, pointAt(w, name)!) < near,
    () => ({ ...face(w, pointAt(w, name)!), move: { x: 0, z: 1 } }),
  );

/** Stands behind the truck, near the pump, making the named choices as they come up. */
function atPump(w: World, picks: string[], seconds: number, done: () => boolean): boolean {
  if (!flag(w, 'close')) walkTo(w, 'talkSpot', 0.5);
  return until(w, seconds, done, () => {
    const c = sceneChoices(w).find((x) => picks.includes(x.choice.label));
    return { ...face(w, w.driver.pos), ...(c ? { ask: c.id } : {}) };
  });
}
function tase(w: World): void {
  go(w, { ...face(w, w.driver.pos, 0.9), weapon: 2 });
  for (let i = 0; i < 40; i++) go(w, { ...face(w, w.driver.pos, 0.9), aim: true });
  go(w, { ...face(w, w.driver.pos, 0.9), aim: true, fire: true });
  until(w, 1, () => w.driver.tasedCount > 0);
}
/** The use key, once, when the choice it makes is in reach. */
const use = (w: World, seconds = 20) => {
  expect(
    until(
      w,
      seconds,
      () => !!sceneUse(w),
      () => face(w, w.driver.pos),
    ),
  ).toBe(true);
  go(w, { interact: true });
  go(w);
};

/**
 * On the log's list of known problems (Dec 26): in co-op, the officer driving the burning truck clear could
 * die at the wheel; the truck stopped short and the scene on its tailgate played in the wrong place.
 */
it('the driver of the burning truck dies half way: his buddy takes it the rest of the way', () => {
  const w = make();
  atPump(w, [], 200, () => flag(w, 'standoff'));
  tase(w);
  go(w, { weapon: 0 });
  until(w, 60, () => flag(w, 'manOut'));
  walkTo(w, 'talkSpot', 0.5);
  walkTo(w, 'driverDoor', 0.7);
  use(w);
  until(w, 1, () => false);
  const short = stopCar(w)!.pos.z;
  w.officers[0]!.hp = 0;
  w.officers[0]!.alive = false;
  expect(until(w, 200, () => w.mission.ended)).toBe(true);
  expect(flag(w, 'buddyDrove')).toBe(true);
  expect(stopCar(w)!.pos.z, 'the truck got clear').toBeGreaterThan(short + 4);
  expect(w.officers[0]!.seated).toBeFalsy();
  expect(flag(w, 'seated')).toBe(true);
  expect(dist2d(w.driver.pos, pointAt(w, 'gateFront')!)).toBeLessThan(0.8);
}, 40_000);
