import { describe, expect, test } from 'vitest';
import { addOfficer, computeReview, emptyInput, stepAll, toRecording, type World } from '@ci/sim';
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
    expect(plan.camCuts!.length).toBeGreaterThan(0);
    const cut = plan.camCuts!.find((c) => shot.t >= c.from && shot.t < c.to)!;
    expect(cut.cam).toBe(1);
    // Officer 0 watches the video: it cuts to Sam for the shooting and comes back afterwards.
    expect(camAt(plan.camCuts, rec, shot.t, 0)).toBe(1);
    const quiet = plan.camCuts![0]!.from - 0.5;
    if (quiet > 0) expect(camAt(plan.camCuts, rec, quiet, 0)).toBe(0);
    expect(camAt(plan.camCuts, rec, rec.duration + 5, 0)).toBe(0);
    // Sam's own video stays on Sam's camera for it.
    expect(camAt(plan.camCuts, rec, shot.t, 1)).toBe(1);
    // Cuts are in order, do not overlap and are long enough to read.
    plan.camCuts!.forEach((c, i) => {
      expect(c.to - c.from).toBeGreaterThanOrEqual(2);
      if (i) expect(c.from).toBeGreaterThan(plan.camCuts![i - 1]!.to);
    });
  });

  test('a solo video has no partner cuts at all', () => {
    const w = makeWorld({ driverMode: 'comply', seed: 3 });
    run(w, 20);
    const rec = toRecording(w);
    expect(partnerCuts(rec)).toEqual([]);
    expect(buildPlan(rec, computeReview(rec), 'intro').camCuts).toBeUndefined();
    expect(camAt(undefined, rec, 5, 0)).toBe(0);
  });
});
