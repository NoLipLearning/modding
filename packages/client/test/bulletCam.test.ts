import { expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { bulletAt, bulletProps, takeImpact, LAUNCH, CONTACT } from '../src/video/bulletCam';

type Shot = Extract<SimEvent, { type: 'shot' }>;
const shot = (kind = 'driver', z = 8, gun = 'pistol') =>
  ({
    by: 'officer',
    type: 'shot',
    t: 4,
    gun,
    from: { x: 0, y: 1.35, z: 0 },
    hit: { kind, p: { x: 0, y: 1, z } },
  }) as Shot;
const hold = 5.5;
const hit = LAUNCH + (hold - LAUNCH) * CONTACT;
test('no invented trajectory for misses, scenery, animals or point blank shots', () => {
  for (const s of [
    undefined,
    shot('wall'),
    shot('driver', 0.6),
    { ...shot(), critter: true },
    { ...shot(), hit: undefined },
  ]) {
    expect(bulletAt(s as Shot, 2, hold)).toBeNull();
  }
  expect(bulletAt(shot(), 0, hold)).toBeNull();
});
test('orbit crosses sides, follows the shot and stops at the recorded point', () => {
  for (const kind of ['driver', 'civilian']) {
    const s = shot(kind);
    expect(bulletAt(s, LAUNCH, hold)!.eye.x).toBeLessThan(0);
    expect(bulletAt(s, hit, hold)!.eye.x).toBeGreaterThan(0);
    for (const fps of [30, 120]) {
      let last = 0;
      for (let i = Math.ceil(LAUNCH * fps); i <= hold * fps; i++) {
        const p = bulletAt(s, i / fps, hold)!;
        expect(p.tip.z).toBeGreaterThanOrEqual(last);
        expect(p.tip.z).toBeLessThanOrEqual(8);
        expect(p.tip.clone().sub(p.end).cross(p.forward).length()).toBeLessThan(1e-6);
        last = p.tip.z;
      }
      expect(last).toBe(8);
    }
  }
});
test('the round and wake disappear together, with no substitute wound in the bullet model', () => {
  const model = bulletProps();
  for (const gun of ['pistol', 'rifle', 'shotgun']) {
    model.update(bulletAt(shot('driver', 8, gun), hit - 0.01, hold)!);
    expect(model.root.children.every((c) => c.visible)).toBe(true);
    model.update(bulletAt(shot('driver', 8, gun), hit + 0.01, hold)!);
    expect(model.root.children.every((c) => !c.visible)).toBe(true);
  }
});

test('contact forwards the original hit only once and preserves simultaneous events', () => {
  const s = shot();
  const other = { ...shot(), oi: 1 };
  const fall = { type: 'fall', t: s.t } as SimEvent;
  const queue = [other, fall, s];
  const take = (time: number) => takeImpact(queue, { ...s }, bulletAt(s, time, hold)!);
  expect(take(hit - 0.01)).toBeUndefined();
  expect(queue).toHaveLength(3);
  expect(take(hit + 0.001)).toBe(s);
  expect(take(hit + 0.001)).toBeUndefined();
  expect(take(hold)).toBeUndefined();
  expect(queue).toEqual([other, fall]);
});
