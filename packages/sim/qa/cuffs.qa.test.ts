import { describe, expect, test } from 'vitest';
import { emptyInput, step, type World } from '../src/index';
import { canAid } from '../src/interactions';
import { aimAndFire, driverReady, run, runUntil } from '../test/helpers';

/**
 * Eric (Dec 18): "every time I handcuff someone it's some unlimited spin", and render aid sat on the
 * same key as the cuffs. Both checked here so they never come back.
 */

/** A suspect tased to the ground and cuffed where he lies, the officer kneeling right beside him. */
function cuffedOnGround(seed: number, intent: 'fight' | 'comply'): World {
  const w = driverReady(intent, intent === 'fight' ? 'armed' : 'holding', { seed });
  w.officer.hp = 1e6;
  aimAndFire(w, 2);
  w.groundGun.visible = false;
  if (intent === 'fight') runUntil(w, (x) => x.driver.state === 'struggling', 7);
  w.officer.pos = { x: w.driver.pos.x + 0.9, y: 0, z: w.driver.pos.z };
  expect(
    runUntil(
      w,
      (x) => x.driver.state === 'cuffed',
      8,
      () => ({ interact: true }),
    ),
  ).toBe(true);
  expect(w.driver.ragdoll).not.toBeNull();
  return w;
}

/** Total turn of the body (radians) over `s` seconds. */
function turning(w: World, s: number): number {
  let last = w.driver.yaw;
  let turn = 0;
  for (let i = 0; i < s * 30; i++) {
    step(w, emptyInput(w));
    const d = w.driver.yaw - last;
    turn += Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    last = w.driver.yaw;
  }
  return turn;
}

describe('cuffs', () => {
  test('a cuffed suspect on the ground comes to rest and never spins', () => {
    for (const [seed, intent] of [
      [1, 'fight'],
      [2, 'fight'],
      [3, 'fight'],
      [5, 'fight'],
      [1, 'comply'],
      [2, 'comply'],
    ] as const) {
      const w = cuffedOnGround(seed, intent);
      // Before the fix he turned 8 to 19 radians every 2 seconds, forever, at the top speed allowed.
      expect(turning(w, 2), `seed ${seed} ${intent}: first 2 s`).toBeLessThan(1);
      turning(w, 2);
      expect(w.driver.ragdoll!.sleeping, `seed ${seed} ${intent}: at rest`).toBe(true);
      expect(turning(w, 4), `seed ${seed} ${intent}: after`).toBeLessThan(0.01);
    }
  });

  test('the use key cuffs a bleeding suspect without giving aid; the aid key gives it', () => {
    const w = driverReady('fight', 'armed', { seed: 2 });
    w.officer.hp = 1e6;
    w.driver.state = 'prone';
    w.driver.wounded = true;
    w.driver.bleed = 1;
    w.officer.pos = { x: w.driver.pos.x + 0.9, y: 0, z: w.driver.pos.z };
    expect(canAid(w)).toBe(true);
    runUntil(
      w,
      (x) => x.driver.state === 'cuffed',
      4,
      () => ({ interact: true }),
    );
    // Let go and press the use key again on the cuffed, bleeding suspect: it used to give aid.
    step(w, emptyInput(w));
    run(w, 0.5, { interact: true });
    expect(w.driver.aided).toBe(false);
    expect(w.events.some((e) => e.type === 'aid')).toBe(false);
    step(w, { ...emptyInput(w), aid: true });
    expect(w.driver.aided).toBe(true);
  });
});
