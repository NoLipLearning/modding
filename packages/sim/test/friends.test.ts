import { expect, test } from 'vitest';
import { lifeStep, makeLife } from '../src/brain/life';
import { noteNoise, reactStep } from '../src/crowd';
import type { World, Walker } from '../src/types';

function scene(seed = 1) {
  const walkers: Walker[] = [0, 1].map((i) => ({
    walk: 'cedar',
    pos: { x: 10 + i, z: 0, y: 0 },
    yaw: 0,
    phase: 0,
    next: 1,
    speed: 1,
    life: makeLife(seed, i),
  }));
  const [a, b] = [walkers[0]!, walkers[1]!];
  Object.assign(a.life!, { mate: 1, think: 20 });
  Object.assign(b.life!, { phase: 'tag', follow: 0, think: 20 });
  const w = {
    walkers,
    seed,
    t: 3,
    tick: 1,
    cars: [],
    officers: [],
    events: [{ type: 'shot', from: { x: 0, z: 0 } }],
    level: { solids: [], colliders: [], bounds: { minX: -100, maxX: 100, minZ: -100, maxZ: 100 } },
  } as unknown as World;
  return { w, a, b };
}
test('a friend waits briefly and looks back, then moves on even if blocked', () => {
  const { w, a, b } = scene();
  b.pos.z = -4;
  expect(lifeStep(w, a, 0)).toBe(true);
  expect(a.yaw).toBeGreaterThan(0);
  for (let i = 0; i < 45; i++) {
    w.t += 1 / 30;
    lifeStep(w, a, 0);
  }
  expect(lifeStep(w, a, 0)).toBe(false);
});
test('a nearby runner breaks a friend out of a freeze, with no extra dice or reactions', () => {
  let found = 0;
  for (let i = 1; i <= 50; i++) {
    const { w, a, b } = scene(i);
    const solo = structuredClone(w);
    delete solo.walkers[0]!.life!.mate;
    delete solo.walkers[1]!.life!.follow;
    noteNoise(solo);
    noteNoise(w);
    expect(w.crowd).toEqual(solo.crowd);
    if (solo.walkers[0]!.react!.mode !== 'flee' || solo.walkers[1]!.react!.mode !== 'freeze') continue;
    found++;
    expect(b.react!.mode).toBe('freeze');
    for (let j = 0; j < 60; j++) reactStep(w, b);
    expect(b.react!.mode).toBe('flee');
    expect(b.pos.x).toBeGreaterThan(11);
    expect(a.react!.mode).toBe('flee');
  }
  expect(found).toBeGreaterThan(0);
});
test('catching up ends the pause and a downed friend cannot keep it active', () => {
  const { w, a, b } = scene();
  b.pos.z = -4;
  expect(lifeStep(w, a, 0)).toBe(true);
  b.pos.z = 0;
  expect(lifeStep(w, a, 0)).toBe(false);
  b.down = true;
  b.pos.z = -4;
  w.t += 10;
  expect(lifeStep(w, a, 0)).toBe(false);
  expect(a.life!.mate).toBeUndefined();
});
test('distant companions react independently and a snapshot repeats the same choices', () => {
  for (let i = 1; i <= 20; i++) {
    const { w, b } = scene(i);
    b.pos.z = 7;
    const copy = structuredClone(w);
    const solo = structuredClone(w);
    delete solo.walkers[0]!.life!.mate;
    noteNoise(w);
    noteNoise(copy);
    noteNoise(solo);
    expect(w.walkers).toEqual(copy.walkers);
    expect(w.walkers.map((v) => v.react)).toEqual(solo.walkers.map((v) => v.react));
  }
});
