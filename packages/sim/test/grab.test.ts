import { describe, expect, test } from 'vitest';
import { step, emptyInput, startRagdoll, type World } from '../src/index';
import type { Vec3 } from '@ci/shared';
import { GRAB } from '../src/grab';
import { computeReview } from '../src/review';
import { toRecording } from '../src/recorder';
import { aimAtDriver, makeWorld, runUntil } from './helpers';

/** Plan 13 step 9: the gun grab. */

function closeUp(seed: number): World {
  for (let s = seed; s < seed + 40; s++) {
    const w = makeWorld({ driverMode: 'fight', seed: s });
    w.officer.hp = 10_000;
    w.driver.exitAt = 0;
    runUntil(w, (x) => x.driver.state === 'standing', 5);
    w.driver.beatAt = 1e9;
    const o = w.officer;
    w.driver.pos = { x: o.pos.x - Math.sin(o.yaw) * 0.9, y: 0, z: o.pos.z - Math.cos(o.yaw) * 0.9 };
    for (let i = 0; i < 30 * 3 && !w.grab; i++) {
      w.driver.pos = { x: o.pos.x - Math.sin(o.yaw) * 0.9, y: 0, z: o.pos.z - Math.cos(o.yaw) * 0.9 };
      step(w, { ...emptyInput(w), ...aimAtDriver(w), weapon: 1 });
    }
    if (w.grab) return w;
  }
  throw new Error('no grab');
}

const look = (w: World) => ({ ...emptyInput(w), ...aimAtDriver(w), weapon: 1 as const });
const ended = (w: World) =>
  w.events.find((e) => e.type === 'grab' && ['win', 'lose', 'cancel', 'freed'].includes(e.phase)) as
    { t: number; type: 'grab'; phase: string } | undefined;

describe('gun grab (plan 13)', () => {
  test('tap the use key and you win: he is shoved back and staggered', () => {
    const w = closeUp(1);
    for (let i = 0; i < 30 * 5 && !ended(w); i++) step(w, { ...look(w), interact: i % 3 === 0 });
    expect(ended(w)?.phase).toBe('win');
    expect(w.officer.weapon).toBe(1);
    expect(w.driver.fist?.stagger ?? 0).toBeGreaterThan(0);
    expect(computeReview(toRecording(w)).items.some(([t]) => /Won the struggle/.test(t))).toBe(true);
  });

  test('do nothing and you lose the pistol; he still has to aim before he fires', () => {
    const w = closeUp(1);
    for (let i = 0; i < 30 * 6 && !ended(w); i++) step(w, look(w));
    const end = ended(w)!;
    expect(end.phase).toBe('lose');
    expect(w.officer.weapon).toBe(0);
    expect(w.driver.gunOut).toBe(true);
    const fired = w.events.find((e) => e.type === 'shot' && e.by === 'driver' && e.t > end.t);
    if (fired) expect(fired.t - end.t).toBeGreaterThanOrEqual(0.6);
    // Can't draw it again.
    step(w, { ...look(w), weapon: 1 });
    expect(w.officer.weapon).not.toBe(1);
  });

  test('a shove during the lunge cancels it', () => {
    const w = closeUp(1);
    expect(w.grab?.phase).toBe('tell');
    step(w, { ...look(w), shove: true });
    expect(ended(w)?.phase).toBe('cancel');
    expect(w.grab).toBeUndefined();
    expect(GRAB.tell).toBeGreaterThanOrEqual(0.6);
  });

  test("a dropped player's idle officer is never grabbed, and the dwell clock lives on the world", () => {
    const w = closeUp(1);
    // Back before the grab, as if freshly set up near a fighty suspect.
    const clean = makeWorld({ driverMode: 'fight', seed: 1 });
    clean.driver.exitAt = 0;
    runUntil(clean, (x) => x.driver.state === 'standing', 5);
    clean.driver.beatAt = 1e9;
    clean.officer.away = true;
    clean.officer.hp = 10_000;
    const o = clean.officer;
    for (let i = 0; i < 30 * 6; i++) {
      clean.driver.pos = { x: o.pos.x - Math.sin(o.yaw) * 0.9, y: 0, z: o.pos.z - Math.cos(o.yaw) * 0.9 };
      step(clean, { ...emptyInput(clean), weapon: 1 });
    }
    expect(clean.grab).toBeUndefined();
    expect(w.grabClose).toBeDefined();
    expect(JSON.parse(JSON.stringify(w)).grabClose).toEqual(w.grabClose);
  });
});

/** Eric (Dec 18): "the fight for the gun needs to be better". */
describe('the tug (Dec 18)', () => {
  const tug = (seed = 1): World => {
    const w = closeUp(seed);
    while (w.grab?.phase === 'tell') step(w, look(w));
    expect(w.grab?.phase).toBe('struggle');
    return w;
  };
  const grabs = (w: World, phase: string) =>
    w.events.filter((e) => e.type === 'grab' && e.phase === phase) as {
      t: number;
      phase: string;
      dir?: Vec3;
    }[];

  test('he yanks in surges, not a steady drain, and doing nothing loses in about two seconds', () => {
    const w = tug();
    const start = w.t;
    for (let i = 0; i < 30 * 6 && !ended(w); i++) step(w, look(w));
    const yanks = grabs(w, 'yank');
    expect(yanks.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < yanks.length; i++) {
      const gap = yanks[i]!.t - yanks[i - 1]!.t;
      expect(gap).toBeGreaterThanOrEqual(GRAB.yankEvery[0] - 1e-6);
      expect(gap).toBeLessThanOrEqual(GRAB.yankEvery[1] + 1e-6);
    }
    expect(ended(w)?.phase).toBe('lose');
    const took = ended(w)!.t - start;
    expect(took).toBeGreaterThan(1.4);
    expect(took).toBeLessThan(3.5);
  });

  test('a normal player tapping six times a second wins in a few seconds; bracing after each yank wins faster', () => {
    const steady = tug();
    const t0 = steady.t;
    for (let i = 0; i < 30 * 8 && !ended(steady); i++)
      step(steady, { ...look(steady), interact: i % 5 === 0 });
    expect(ended(steady)?.phase).toBe('win');
    const steadyTook = ended(steady)!.t - t0;
    expect(steadyTook).toBeGreaterThan(1);
    expect(steadyTook).toBeLessThan(5);

    // Same tapping, plus an extra tap the moment he yanks.
    const braced = tug();
    const t1 = braced.t;
    let yanks = 0;
    for (let i = 0; i < 30 * 8 && !ended(braced); i++) {
      const n = grabs(braced, 'yank').length;
      const answer = n > yanks;
      yanks = n;
      step(braced, { ...look(braced), interact: i % 5 === 0 || (answer && i % 5 !== 1) });
    }
    expect(ended(braced)?.phase).toBe('win');
    expect(ended(braced)!.t - t1).toBeLessThan(steadyTook);
  });

  test('a shove mid-tug wins a big chunk back, once per cooldown', () => {
    const w = tug();
    const before = w.grab!.bar;
    step(w, { ...look(w), shove: true });
    const after = w.grab!.bar;
    expect(after - before).toBeGreaterThan(GRAB.shove * 0.8);
    step(w, look(w));
    const b2 = w.grab!.bar;
    step(w, { ...look(w), shove: true });
    expect(w.grab!.bar).toBeLessThan(b2 + 0.01);
    // The shove never turned into a real shove (no push, no force on the record).
    expect(w.events.some((e) => e.type === 'shove')).toBe(false);
  });

  test('if he goes down mid-tug (a partner, a dog), you keep the gun', () => {
    const w = tug();
    startRagdoll(w, 'takedown');
    step(w, look(w));
    expect(ended(w)?.phase).toBe('freed');
    expect(w.grab).toBeUndefined();
    expect(w.officer.weapon).toBe(1);
    expect(computeReview(toRecording(w)).items.some(([t]) => /Kept your gun/.test(t))).toBe(true);
  });

  test('the pistol can go off into the ground: a round used, no bullet hits anyone, at most twice', () => {
    let bangs = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = tug(seed);
      const ammo = w.officer.ammo;
      for (let i = 0; i < 30 * 6 && !ended(w); i++) step(w, { ...look(w), interact: i % 4 === 0 });
      const b = grabs(w, 'bang');
      expect(b.length).toBeLessThanOrEqual(GRAB.bangsMax);
      for (const e of b) expect(e.dir!.y).toBeLessThan(-0.5);
      if (ended(w)?.phase !== 'lose') expect(w.officer.ammo).toBe(ammo - b.length);
      expect(
        w.events.some(
          (e) => e.type === 'shot' && e.t <= ended(w)!.t && e.t >= w.events.find((x) => x.type === 'grab')!.t,
        ),
      ).toBe(false);
      bangs += b.length;
    }
    expect(bangs).toBeGreaterThan(0);
  });
});
