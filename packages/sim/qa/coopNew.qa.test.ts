import { describe, expect, test } from 'vitest';
import { dist2d, type Vec3 } from '@ci/shared';
import {
  emptyInput,
  pointAt,
  sceneUse,
  setOfficerAway,
  stateHash,
  stepAll,
  stopCar,
  tripping,
  type PlayerInput,
  type World,
} from '../src/index';
import { officerFalls } from '../src/officerDown';
import { busyBot, NEW_CALLS, shadowed, twoOnCall } from './coopNew';

/** Two players on the calls that came in on Dec 23, and what goes wrong when one of them is awkward. */
const flag = (w: World, f: string) => w.mission.flags.includes(f);
const face = (w: World, oi: number, at: Vec3, y = 1): Partial<PlayerInput> => {
  const o = w.officers[oi]!.pos;
  const d = Math.max(0.3, dist2d(at, o));
  return { yaw: Math.atan2(o.x - at.x, o.z - at.z), pitch: Math.atan2(at.y + y - 1.6, d) };
};
/** One tick: each officer does what they are told, or nothing. */
const go = (w: World, a: Partial<PlayerInput> = {}, b: Partial<PlayerInput> = {}) =>
  stepAll(
    w,
    [a, b].map((x, i) => ({ ...emptyInput(w, i), ...x })),
  );
const until = (w: World, seconds: number, done: () => boolean, a = (): Partial<PlayerInput> => ({})) => {
  for (let i = 0; i < seconds * 30 && !done(); i++) go(w, a());
  return done();
};
const walk = (w: World, name: string, near: number) =>
  until(
    w,
    25,
    () => dist2d(w.officers[0]!.pos, pointAt(w, name)!) < near,
    () => ({ ...face(w, 0, pointAt(w, name)!), move: { x: 0, z: 1 } }),
  );

/** The fire is lit and officer 0 is at the wheel of the truck, which has just pulled away. */
function atTheWheel(): World {
  const w = twoOnCall('real-ten-dollars-of-regular', 1);
  walk(w, 'talkSpot', 0.5);
  go(w, { ...face(w, 0, w.driver.pos, 0.9), weapon: 2 });
  for (let i = 0; i < 40; i++) go(w, { ...face(w, 0, w.driver.pos, 0.9), aim: true });
  go(w, { ...face(w, 0, w.driver.pos, 0.9), aim: true, fire: true });
  expect(until(w, 60, () => flag(w, 'manOut'))).toBe(true);
  go(w, { weapon: 0 });
  walk(w, 'talkSpot', 0.5);
  walk(w, 'driverDoor', 0.7);
  expect(until(w, 15, () => !!sceneUse(w))).toBe(true);
  go(w, { interact: true });
  expect(until(w, 5, () => stopCar(w)!.pos.z > 1.5)).toBe(true);
  expect(w.officers[0]!.seated).toBe(true);
  return w;
}

describe('two players on the newer calls', { timeout: 120_000 }, () => {
  for (const id of NEW_CALLS)
    test(`${id}: three copies stay the same, through rebuilds, a drop-out and a late join`, () => {
      const w = twoOnCall(id, 2, undefined, id === 'real-raccoon-flood' ? ['flood'] : []);
      const r = shadowed(w, 60, busyBot(2, id !== 'real-ten-dollars-of-regular'), {
        each: (_w, tick, all) => {
          if (tick === 300) all((x) => setOfficerAway(x, 1, true));
          if (tick === 700) all((x) => setOfficerAway(x, 1, false));
          if (tick === 900) all((x) => officerFalls(x, x.officers[0]!));
        },
      });
      expect(r.rebuilt).toBeGreaterThan(10);
      if (id === 'grill-incident') expect(tripping(w)).toBe(true);
    });

  test('the hash sees the whole of the powder: his arm going back, and which officer it is for', () => {
    const w = twoOnCall('grill-incident', 1);
    until(w, 30, () => w.trip?.windAt !== undefined);
    const was = stateHash(w);
    w.trip!.oi = 1 - w.trip!.oi!;
    expect(stateHash(w)).not.toBe(was);
  });

  test.each(['dies', 'drops out'])('the officer hit by the powder %s: the other one says the rest', (how) => {
    const w = twoOnCall('grill-incident', 1);
    const near = () => ({ ...face(w, 0, w.driver.pos), move: { x: 0, z: 1 } });
    expect(until(w, 40, () => w.trip?.hitAt !== undefined, near)).toBe(true);
    const oi = w.trip!.oi!;
    if (how === 'dies') officerFalls(w, w.officers[oi]!);
    else setOfficerAway(w, oi, true);
    const from = w.events.length;
    until(w, 30, () => w.trip!.said >= w.incident.trip!.after!.length);
    const lines = w.incident.trip!.after!.filter((x) => x.say.who === 'officer').map((x) => x.say.text);
    const said = w.events.slice(from).filter((e) => e.type === 'speak' && lines.includes(e.text));
    expect(said.length).toBeGreaterThan(0);
    expect(said.map((e) => e.oi ?? 0)).toEqual(said.map(() => 1 - oi));
  });

  test('killed at the wheel of the truck: his buddy finishes the drive, and the tailgate is where the truck is', () => {
    const w = atTheWheel();
    officerFalls(w, w.officers[0]!);
    const from = w.events.length;
    go(w);
    const stopped = () => !stopCar(w)!.route;
    expect(until(w, 5, stopped)).toBe(true);
    const at = stopCar(w)!.pos.z;
    let low = at;
    until(
      w,
      200,
      () => w.mission.ended,
      () => ((low = Math.min(low, stopCar(w)!.pos.z)), {}),
    );
    expect(low, 'the truck jumped back to the pump').toBeGreaterThan(at - 0.1);
    expect(flag(w, 'arrived:clear')).toBe(true);
    expect(stopCar(w)!.pos.z).toBeGreaterThan(9);
    expect(flag(w, 'seated')).toBe(true);
    const by = w.events
      .slice(from)
      .flatMap((e) => (e.type === 'speak' && e.who === 'officer' ? [e.oi ?? 0] : []));
    expect(by.length).toBeGreaterThan(5);
    expect(
      by.slice(1).every((x) => x === 1),
      'the fallen officer keeps talking',
    ).toBe(true);
  });

  test('dropped out at the wheel: the truck still gets there and he is let out', () => {
    const w = atTheWheel();
    setOfficerAway(w, 0, true);
    until(w, 200, () => w.mission.ended);
    expect(stopCar(w)!.pos.z).toBeGreaterThan(9);
    expect(w.officers[0]!.seated).toBeFalsy();
    expect(flag(w, 'seated')).toBe(true);
  });

  test('only a taser lights the gas: a fight over the cuffs at the pump, or a faceful of spray, does not', () => {
    for (const state of ['struggling', 'tased'] as const) {
      const w = twoOnCall('real-ten-dollars-of-regular', 1);
      until(w, 3, () => false);
      expect(dist2d(w.driver.pos, pointAt(w, 'manStart')!)).toBeLessThan(3);
      w.driver.state = state;
      if (state === 'tased') w.events.push({ t: w.t, type: 'tased' });
      go(w);
      expect(flag(w, 'onFire'), state).toBe(state === 'tased');
    }
  });
});
