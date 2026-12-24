import { POSES } from '@ci/sim';
import { expect, test } from 'vitest';
import { createLife, type LifeInput } from '../src/render/life';

/** Both upper arms, after two seconds of standing with them raised. */
function arms(extra: Partial<LifeInput>): [number, number] {
  const life = createLife(3);
  const raised = POSES.idle.slice();
  raised[6] = raised[9] = -1.4;
  let out: readonly number[] = [];
  for (let i = 0; i < 60; i++)
    out = life.apply(raised, { t: i / 30, x: 0, z: 0, yaw: 0, lookAt: null, ...extra });
  return [out[6]!, out[9]!];
}

test('a hurt arm hangs while the other one does as it is told', () => {
  const [l, r] = arms({ hurtArms: 'L' });
  expect(Math.abs(l)).toBeLessThan(0.2);
  expect(r).toBeLessThan(-1.2);
});
test('hands with a job keep doing it', () => {
  const [l, r] = arms({ hurtArms: 'LR', armsHeld: true });
  expect(Math.max(l, r)).toBeLessThan(-1.2);
});

/** Stood still, then off at a jog, then stopped dead. */
function jog(extra: Partial<LifeInput>): (readonly number[])[] {
  const life = createLife(3);
  let z = 0;
  return Array.from({ length: 150 }, (_, i) => {
    if (i > 40 && i < 90) z += 3 / 30;
    const f = { t: i / 30, x: 0, z, yaw: 0, lookAt: null, hurtArms: 'L' as const, ...extra };
    return life.apply(POSES.idle.slice(), f).slice();
  });
}
test('a hurt arm is thrown about by the body, and comes to rest', () => {
  const l = jog({ handsFull: true }).map((p) => p[6]!);
  const span = (a: number[]) => Math.max(...a) - Math.min(...a);
  expect(span(l.slice(40, 110))).toBeGreaterThan(0.5);
  expect(span(l.slice(-10))).toBeLessThan(0.25);
  expect(l.every((v) => Math.abs(v) < 1.6)).toBe(true);
});
test('the good hand holds the hurt arm, unless it has something else to do', () => {
  const held = (extra: Partial<LifeInput>, pose = POSES.idle.slice()) => {
    const life = createLife(3);
    // At a run too.
    for (let i = 0; i < 60; i++)
      life.apply(pose, { t: i / 30, x: 0, z: i / 8, yaw: 0, lookAt: null, hurtArms: 'L', ...extra });
    return life.clutch;
  };
  expect(held({})).toBe('holdL');
  expect(held({ hurtArms: 'R' })).toBe('holdR');
  expect(held({ hurtArms: 'LR' })).toBeUndefined();
  expect(held({ handsFull: true })).toBeUndefined();
  const pointing = POSES.idle.slice();
  pointing[9] = -1.5;
  expect(held({}, pointing)).toBeUndefined();
});
