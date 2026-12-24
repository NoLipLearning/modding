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
