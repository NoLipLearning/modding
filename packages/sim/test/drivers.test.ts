import { describe, expect, test } from 'vitest';
import {
  computeReview,
  createWorld,
  emptyInput,
  PERSONALITIES,
  sceneChoices,
  step,
  toRecording,
  type World,
  type WorldOpts,
} from '../src/index';
import { driveOff, geometryNow, stopCar } from '../src/stopCar';
import { level, run, runUntil, stopWithScenes } from './helpers';

const RECORD: Record<string, string> = { drunk: 'dui', wanted: 'warrant', stolencar: 'stolen' };
const stop = (personality: string, opts: Partial<WorldOpts> = {}): World =>
  createWorld(level, stopWithScenes, {
    seed: 3,
    driverMode: 'comply',
    personality,
    record: RECORD[personality] ?? 'clean',
    ...opts,
  });
const atWindow = (w: World) => {
  w.officer.pos = { x: w.driver.pos.x + 1.6, y: 0, z: w.driver.pos.z };
  w.officer.yaw = -Math.PI / 2;
};
const driverSaid = (w: World) =>
  w.events.flatMap((e) => (e.type === 'speak' && e.who === 'driver' ? [e.text] : []));

describe('who the driver is', () => {
  for (const { id } of PERSONALITIES)
    test(`${id}: talks at the window, and was stopped for something of his own`, () => {
      const w = stop(id);
      expect(w.driver.story!.vars.reason).toBe(stopWithScenes.story!.byType![id]!.reason![0]);
      atWindow(w);
      // He answers what the player says to him, and says nothing more until the player does.
      for (let i = 0; i < 20 * 30; i++) {
        const open = sceneChoices(w);
        step(w, { ...emptyInput(w), ...(open.length ? { ask: open[0]!.id } : {}) });
      }
      expect(driverSaid(w).length).toBeGreaterThan(1);
    });
  test('one you lit up yourself was speeding, whoever he is', () => {
    for (const { id } of PERSONALITIES) {
      const w = stop(id, { storyVars: { reason: 'doing 58 in a 35', stop: 'patrol' } });
      expect(w.driver.story!.vars).toMatchObject({ reason: 'doing 58 in a 35', stop: 'patrol' });
    }
  });
});

describe('the car can go', () => {
  test('a creep: about a metre, with its driver and its solid sides', () => {
    const w = stop('drunk');
    const z = w.driver.pos.z;
    const was = geometryNow(w)
      .colliders.filter((c) => c.tag === 'car')
      .map((c) => c.center.z);
    driveOff(w, 'creep');
    run(w, 4);
    expect(w.driver.pos.z - z).toBeCloseTo(1.1, 1);
    const now = geometryNow(w)
      .colliders.filter((c) => c.tag === 'car')
      .map((c) => c.center.z);
    expect(now.filter((v, i) => Math.abs(v - was[i]! - 1.1) < 0.05).length).toBeGreaterThan(0);
    expect(w.driver.escaped).toBe(false);
    expect(w.mission.flags).toContain('arrived:creep');
  });
  test('away for good: he is gone, and nothing says he was on foot', () => {
    const w = stop('wanted');
    atWindow(w);
    driveOff(w, 'off');
    expect(runUntil(w, (x) => x.mission.ended, 30)).toBe(true);
    expect(w.driver.escaped).toBe(true);
    const words = JSON.stringify([computeReview(toRecording(w)), w.events.filter((e) => e.type === 'radio')]);
    expect(words).toContain('drove');
    expect(words).not.toMatch(/on foot/);
  });
  test('it stands there while somebody stands in front of it', () => {
    const w = stop('wanted');
    w.officer.pos = { x: w.driver.pos.x - 0.4, y: 0, z: w.driver.pos.z + 5 };
    driveOff(w, 'off');
    run(w, 5);
    expect(w.driver.escaped).toBe(false);
    expect(w.officer.hp).toBe(100);
    expect(stopCar(w)!.speed).toBe(0);
    expect(w.mission.flags).toContain('boxedIn');
  });
  test('nobody drives after he is shot', () => {
    const w = stop('wanted');
    atWindow(w);
    driveOff(w, 'off');
    run(w, 1);
    w.driver.hp = 0;
    run(w, 5);
    expect(stopCar(w)!.speed).toBe(0);
    expect(stopCar(w)!.rail!).toBeLessThan(20);
  });
});

/** Has the whole conversation, taking the choice that does `want` (or whose label says it) when it comes. */
function talk(w: World, want: string): void {
  atWindow(w);
  runUntil(
    w,
    (x) => {
      const open = sceneChoices(x);
      if (open.length) {
        const c = open.find((o) => o.choice.cmd === want || o.choice.label === want) ?? open[0]!;
        step(x, { ...emptyInput(x), ask: c.id });
      }
      return x.scene!.done.length > 0 || x.mission.ended;
    },
    240,
  );
}

describe('how a stop ends', () => {
  const ends = (id: string, want: string) =>
    stopWithScenes
      .scenes!.find((s) => s.id === id)!
      .nodes.some((n) => n.fork?.choices.some((c) => c.cmd === want));
  for (const { id } of PERSONALITIES) {
    for (const [want, reason] of [
      ['ticket', 'ticketed'],
      ['warn', 'warned'],
    ] as const)
      // The careful drunk isn't sent off with a warning: that choice ends on the walking test.
      if (ends(id, want) && !(id === 'drunk' && want === 'warn'))
        test(`${id}: ${reason}`, () => {
          const w = stop(id);
          talk(w, want);
          runUntil(w, (x) => x.mission.ended, 10);
          expect(w.mission.endReason).toBe(reason);
        });
    if (ends(id, 'out'))
      test(`${id}: out of the car, and can be cuffed`, () => {
        const w = stop(id);
        talk(w, 'out');
        expect(w.driver.state).not.toBe('in_car');
      });
  }
  for (const id of ['wanted', 'stolencar'])
    test(`${id}: one who means to run takes the car, if he is still in it`, () => {
      const w = stop(id, { driverMode: 'flee' });
      talk(w, 'nothing in particular');
      expect(runUntil(w, (x) => x.mission.ended, 40)).toBe(true);
      expect(w.events.some((e) => e.type === 'escaped' && e.car)).toBe(true);
      // Nobody at the window talks to a man half a street away.
      const gone = w.events.find((e) => e.type === 'flee')!.t;
      expect(w.events.filter((e) => e.type === 'speak' && e.who === 'driver' && e.t > gone + 1)).toEqual([]);
    });
});
