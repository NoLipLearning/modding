import { describe, expect, test } from 'vitest';
import { step, emptyInput, type World } from '../src/index';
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
  w.events.find((e) => e.type === 'grab' && ['win', 'lose', 'cancel'].includes(e.phase)) as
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
