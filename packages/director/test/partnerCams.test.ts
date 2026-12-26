import type { Level, SimEvent } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import {
  addOfficer,
  computeReview,
  emptyInput,
  stepAll,
  toRecording,
  type Recording,
  type World,
} from '@ci/sim';
import { aimAtDriver, makeWorld, run, runUntil } from '../../sim/test/helpers';
import { buildPlan, camAt, partnerCuts, viewScore } from '../src/index';

/** Partner cameras (V5): the co-op video cuts to whoever saw the moment best. */

/** A two-officer call: officer 0 stands with their back to it all, officer 1 watches and shoots. */
function twoCams(): World {
  const w = makeWorld({ driverMode: 'fight', seed: 3 });
  addOfficer(w, 'Sam');
  w.officer.hp = 10_000;
  w.officers[1]!.hp = 10_000;
  w.driver.exitAt = 0;
  runUntil(w, (x) => x.driver.state === 'standing', 5);
  const d = w.driver.pos;
  // Officer 0: a few metres off, looking the other way. Officer 1: four metres off, looking at the driver.
  w.officers[0]!.pos = { x: d.x - 5, y: 0, z: d.z + 5 };
  w.officers[0]!.yaw = Math.atan2(-(d.x - w.officers[0]!.pos.x), -(d.z - w.officers[0]!.pos.z)) + Math.PI;
  w.officers[1]!.pos = { x: d.x - 3, y: 0, z: d.z + 3 };
  const face = () => {
    const was = w.officer;
    w.officer = w.officers[1]!;
    const a = aimAtDriver(w);
    w.officer = was;
    return a;
  };
  const both = (b: object) =>
    stepAll(w, [
      { ...emptyInput(w, 0), yaw: w.officers[0]!.yaw },
      { ...emptyInput(w, 1), ...face(), ...b },
    ]);
  for (let i = 0; i < 60; i++) both({ aim: true });
  for (let k = 0; k < 8 && w.driver.state !== 'down'; k++) {
    for (let i = 0; i < 18; i++) both({ aim: true });
    both({ aim: true, fire: true });
  }
  for (let i = 0; i < 240; i++) both({});
  return w;
}

describe('partner cameras', () => {
  test('a view scores by facing and distance; a camera on the ground scores nothing', () => {
    const o = { pos: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0 } as Parameters<typeof viewScore>[0];
    // Yaw 0 looks down -z.
    expect(viewScore(o, { x: 0, z: -5 })).toBeCloseTo(1);
    expect(viewScore(o, { x: 0, z: 5 })).toBe(0);
    expect(viewScore(o, { x: 0, z: -30 })).toBe(0);
    expect(viewScore(o, { x: 0, z: -1 })).toBeLessThan(viewScore(o, { x: 0, z: -4 }));
    expect(viewScore({ ...o, lying: true }, { x: 0, z: -5 })).toBe(0);
  });

  test("a two-officer call's video uses both views: the shooting is shown from the partner who saw it", () => {
    const w = twoCams();
    const rec = toRecording(w);
    const shot = rec.events.find((e) => e.type === 'shot' && e.by === 'officer')!;
    expect(shot).toBeDefined();
    const plan = buildPlan(rec, computeReview(rec), 'intro');
    const mine = plan.camCuts![0]!;
    expect(mine.length).toBeGreaterThan(0);
    const cut = mine.find((c) => shot.t >= c.from && shot.t < c.to)!;
    expect(cut.cam).toBe(1);
    // Officer 0 watches the video: it cuts to Sam for the shooting and comes back afterwards.
    expect(camAt(plan.camCuts, shot.t, 0)).toBe(1);
    const quiet = mine[0]!.from - 0.5;
    if (quiet > 0) expect(camAt(plan.camCuts, quiet, 0)).toBe(0);
    expect(camAt(plan.camCuts, rec.duration + 5, 0)).toBe(0);
    // Sam's own video stays on Sam's camera for it.
    expect(camAt(plan.camCuts, shot.t, 1)).toBe(1);
    // Cuts are in order, do not overlap and are long enough to read.
    mine.forEach((c, i) => {
      expect(c.to - c.from).toBeGreaterThanOrEqual(2);
      if (i) expect(c.from).toBeGreaterThan(mine[i - 1]!.to);
    });
  });

  /** Twenty quiet seconds: officer 0 looks north, officer 1 south, from the same spot; the suspect stands north. */
  function backToBack(events: object[]): Recording {
    const w = makeWorld({ driverMode: 'comply', seed: 3 });
    addOfficer(w, 'Sam');
    run(w, 1);
    const rec = toRecording(w);
    const f = rec.frames.at(-1)!;
    const o = { ...f.officer, pos: { x: 100, y: 0, z: 100 }, pitch: 0, seated: false, crouch: false };
    const frames = Array.from({ length: 200 }, (_, i) => ({
      ...f,
      t: i / 10,
      officer: { ...o, yaw: 0 },
      others: [{ ...o, yaw: Math.PI }],
      driver: { ...f.driver, pos: { x: 100, y: 0, z: 95 }, ragdoll: null },
      civilians: [{ pos: { x: 100, y: 0, z: 105 }, yaw: 0, pose: [], phone: false, gone: false }],
      cars: [],
    }));
    return {
      ...rec,
      frames,
      duration: 20,
      civilians: [{ id: 'bob', name: 'Bob' }],
      events: events as SimEvent[],
    } as Recording;
  }

  test('the camera goes to whoever sees the one it happens to, not only the main suspect', () => {
    const hit = { t: 10, type: 'carHit', who: 'bob', car: 'car0', kind: 'hit', speed: 9 };
    const cuts = partnerCuts(backToBack([{ ...hit, at: { x: 100, y: 0, z: 105 }, dir: { x: 1, z: 0 } }]));
    // Bob is behind officer 0 and in front of Sam.
    expect(camAt(cuts, 10, 0)).toBe(1);
    expect(camAt(cuts, 13, 0)).toBe(1);
    expect(camAt(cuts, 2, 0)).toBe(0);
    expect(camAt(cuts, 18, 0)).toBe(0);
    expect(cuts[1]).toEqual([]);
  });

  test('a long talk is shown by the officer who faces the talker; one short word is not worth a cut', () => {
    const say = (t: number, dur: number) => ({
      t,
      type: 'speak',
      who: 'civilian',
      civ: 'bob',
      text: 'x',
      dur,
    });
    const long = partnerCuts(backToBack([say(4, 4), say(8.2, 4), say(12.4, 4)]));
    expect(camAt(long, 10, 0)).toBe(1);
    expect(partnerCuts(backToBack([say(4, 0.6)]))[0]).toEqual([]);
  });

  test('a camera with a wall in front of it does not get the shot', () => {
    const rec = backToBack([{ t: 10, type: 'tased' }]);
    // Both face him now, Sam from much nearer; the wall stands in front of Sam only.
    for (const f of rec.frames) {
      f.officer = { ...f.officer, pos: { x: 100, y: 0, z: 112 }, yaw: 0 };
      f.others = [{ ...f.others![0]!, pos: { x: 98, y: 0, z: 100 }, yaw: -0.38 }];
    }
    const wall = {
      id: 'wall',
      colliders: [{ center: { x: 98.2, y: 1.5, z: 98.2 }, half: { x: 1.2, y: 1.5, z: 0.2 }, tag: 'wall' }],
      props: [],
      solids: [],
    } as unknown as Level;
    const open = { ...wall, colliders: [] } as unknown as Level;
    expect(camAt(partnerCuts(rec, open), 10, 0)).toBe(1);
    expect(camAt(partnerCuts(rec, wall), 10, 0)).toBe(0);
  });

  test('an officer on the floor is shown by the partner looking at them', () => {
    const rec = backToBack([{ t: 10, type: 'officerFell', oi: 0 }]);
    for (const f of rec.frames) f.others = [{ ...f.others![0]!, pos: { x: 100, y: 0, z: 104 }, yaw: 0 }];
    expect(camAt(partnerCuts(rec), 11, 0)).toBe(1);
    expect(camAt(partnerCuts(rec), 11, 1)).toBe(1);
  });

  test('a solo video has no partner cuts at all', () => {
    const w = makeWorld({ driverMode: 'comply', seed: 3 });
    run(w, 20);
    const rec = toRecording(w);
    expect(partnerCuts(rec)).toEqual([]);
    expect(buildPlan(rec, computeReview(rec), 'intro').camCuts).toBeUndefined();
    expect(camAt(undefined, 5, 0)).toBe(0);
  });
});
