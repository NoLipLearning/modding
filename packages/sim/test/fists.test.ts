import { describe, expect, test } from 'vitest';
import { step, emptyInput, type World } from '../src/index';
import { HOOK } from '../src/fists';
import { computeReview } from '../src/review';
import { toRecording } from '../src/recorder';
import { aimAtDriver, makeWorld, run, runUntil } from './helpers';

/** Plan 13, step 1: the shove, the officer's hook, and suspects who punch back. */

/** A world with the suspect out and standing `m` in front of the officer, who looks at him. */
function faceOff(m: number, mode: 'fight' | 'comply' = 'fight', seed = 3): World {
  const w = makeWorld({ driverMode: mode, seed });
  w.officer.hp = 10_000;
  w.driver.exitAt = 0;
  runUntil(w, (x) => x.driver.state === 'standing', 5);
  const o = w.officer;
  // Put him `m` straight ahead of the officer.
  const fx = -Math.sin(o.yaw);
  const fz = -Math.cos(o.yaw);
  w.driver.pos = { x: o.pos.x + fx * m, y: 0, z: o.pos.z + fz * m };
  w.driver.beatAt = 1e9;
  return w;
}

const look = (w: World) => ({ ...emptyInput(w), ...aimAtDriver(w) });

describe('fists (plan 13)', () => {
  test('a shove staggers a charging knife man and delays his swing', () => {
    const w = faceOff(1.1);
    w.driver.state = 'armed';
    w.driver.knifeOut = true;
    w.driver.fireCd = 0.2;
    step(w, { ...look(w), shove: true });
    expect(w.events.some((e) => e.type === 'shove' && e.hit === 1)).toBe(true);
    const shovedAt = w.t;
    expect(w.driver.fist?.stagger ?? 0).toBeGreaterThan(0);
    // No stab while he is reeling (he would have swung within 0.2 s).
    for (let i = 0; i < 18; i++) step(w, look(w));
    expect(w.events.some((e) => e.type === 'stab' && e.t > shovedAt)).toBe(false);
  });

  test("a suspect's hook never lands before its wind-up ends, and stepping back dodges it", () => {
    let windups = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const w = faceOff(2.5, 'fight', seed);
      w.driver.mood.anger = 95;
      run(w, 6, aimAtDriver(w));
      const ev = w.events.filter((e) => e.type === 'punch' && e.by === 'driver');
      for (let i = 0; i < ev.length; i++) {
        const e = ev[i]!;
        if (e.type !== 'punch' || e.phase !== 'land') continue;
        const wind = ev
          .slice(0, i)
          .reverse()
          .find((x) => x.type === 'punch' && x.phase === 'windup');
        expect(wind).toBeDefined();
        expect(e.t - wind!.t).toBeGreaterThanOrEqual(HOOK.windup - 1e-6);
        windups++;
      }
      expect(w.events.some((e) => e.type === 'officerHit' && e.by === 'fist')).toBe(true);
    }
    expect(windups).toBeGreaterThan(3);

    // Backing off during the wind-up: it whiffs.
    const w = faceOff(0.9);
    w.driver.mood.anger = 95;
    runUntil(w, (x) => x.events.some((e) => e.type === 'punch' && e.phase === 'windup'), 4, look);
    run(w, 0.5, { move: { x: 0, z: -1 }, ...aimAtDriver(w) });
    const land = w.events.find((e) => e.type === 'punch' && e.by === 'driver' && e.phase === 'land');
    expect(land?.type === 'punch' && land.hit).toBe(false);
  });

  test('the first two fist hits of a call cannot put the officer down', () => {
    const w = faceOff(0.9);
    w.officer.hp = 5;
    w.driver.mood.anger = 95;
    run(w, 4, aimAtDriver(w));
    const hits = w.events.filter((e) => e.type === 'officerHit' && e.by === 'fist').length;
    expect(hits).toBeGreaterThan(0);
    if (hits <= 2) expect(w.officer.alive).toBe(true);
  });

  test('the officer punches with nothing drawn; hitting a kneeling suspect costs points', () => {
    const w = faceOff(1.0, 'comply');
    w.driver.state = 'kneeling';
    w.driver.stayKneel = true;
    expect(w.officer.weapon).toBe(0);
    step(w, { ...look(w), fire: true });
    expect(w.events.some((e) => e.type === 'punch' && e.by === 'officer' && e.phase === 'windup')).toBe(true);
    run(w, 0.4, aimAtDriver(w));
    const land = w.events.find((e) => e.type === 'punch' && e.by === 'officer' && e.phase === 'land');
    expect(land?.type === 'punch' && land.hit && land.compliant).toBe(true);
    const review = computeReview(toRecording(w));
    expect(review.items.some(([text, pts]) => /complying/.test(text) && pts === -10)).toBe(true);
  });
});
