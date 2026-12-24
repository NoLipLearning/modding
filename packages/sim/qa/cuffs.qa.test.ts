import { describe, expect, test } from 'vitest';
import { emptyInput, step, type World } from '../src/index';
import { canAid } from '../src/interactions';
import { cuffTantrum } from '../src/ragdoll/control';
import { driverReady, makeWorld, run, runUntil, taseHim } from '../test/helpers';

/**
 * Eric (Dec 18): "every time I handcuff someone it's some unlimited spin", and render aid sat on the
 * same key as the cuffs. Both checked here so they never come back.
 */

/** A suspect tased to the ground and cuffed where he lies, the officer kneeling right beside him. */
function cuffedOnGround(seed: number, intent: 'fight' | 'comply'): World | null {
  const w = driverReady(intent, intent === 'fight' ? 'armed' : 'holding', { seed });
  w.officer.hp = 1e6;
  // A taser with one probe missing (Dec 19) is a different fall: this check is about the clean one.
  if (!taseHim(w)) return null;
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
      // Face down with his hands under him: he crept along the ground forever (Dec 23).
      [27, 'fight'],
      [49, 'fight'],
      [53, 'comply'],
      [142, 'comply'],
    ] as const) {
      const w = cuffedOnGround(seed, intent)!;
      expect(w, `seed ${seed} ${intent}`).not.toBeNull();
      expect(cuffTantrum(w)).toBe(false);
      // Before the fix he turned 8 to 19 radians every 2 seconds, forever, at the top speed allowed.
      // Rolling once from his side onto his front is fine: that is under a quarter turn (seed 5 does it).
      expect(turning(w, 2), `seed ${seed} ${intent}: first 2 s`).toBeLessThan(Math.PI / 2);
      turning(w, 2);
      expect(w.driver.ragdoll!.sleeping, `seed ${seed} ${intent}: at rest`).toBe(true);
      expect(turning(w, 4), `seed ${seed} ${intent}: after`).toBeLessThan(0.01);
    }
  });

  test('cuffed on his side he does not slide along the ground for good', () => {
    const w = cuffedOnGround(42, 'fight')!;
    run(w, 7);
    expect(w.driver.ragdoll!.sleeping).toBe(true);
  });

  test('the rare tantrum (about 1 in 20) spins for a few seconds, then stops for good', () => {
    let n = 0;
    for (let s = 0; s < 400; s++) if (cuffTantrum(makeWorld({ seed: s }))) n++;
    expect(n).toBeGreaterThan(8);
    expect(n).toBeLessThan(40);
    let tried = 0;
    for (let seed = 0; seed < 300 && tried < 3; seed++) {
      if (!cuffTantrum(makeWorld({ seed }))) continue;
      const w = cuffedOnGround(seed, 'fight');
      if (!w || !cuffTantrum(w)) continue;
      tried++;
      // Eric (Dec 18): keep the joke. A real spin: more than a full turn in its 4 seconds.
      expect(turning(w, 4), `seed ${seed}: spins`).toBeGreaterThan(2 * Math.PI);
      // (Three seconds to settle, not two: how long the body takes depends on where it landed.)
      turning(w, 3);
      expect(w.driver.ragdoll!.sleeping, `seed ${seed}: at rest`).toBe(true);
      expect(turning(w, 4), `seed ${seed}: after`).toBeLessThan(0.01);
    }
    expect(tried).toBeGreaterThan(0);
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
