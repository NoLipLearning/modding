import { chooseHelper } from '../src/civilians/assist';
import { expect, test } from 'vitest';
import { lifePose, makeLife } from '../src/brain/life';
import { woundPose } from '../src/driver/woundPose';
import { swing } from '../src/gait';
import { noteNoise, REACT_CAP } from '../src/crowd';
import type { World, Walker, Driver, Civilian } from '../src/types';
import { POSES } from '../src/skeleton';

test('a slow injured step shortens the hurt side without reversing it', () => {
  const d = {
    state: 'standing',
    hp: 60,
    bleed: 1,
    wounds: [0, 0, 0, 0, 0, 0, 0, 1],
    staggerUntil: 0,
  } as Driver;
  const out = POSES.idle.slice();
  // A small stride at its widest: 0.21 each way on sound legs.
  swing(out, { phase: Math.PI / 2, amt: 0.21 / 0.9, limp: 'L' });
  woundPose(d, out, 5, Math.PI / 2);
  expect(out[12]).toBeGreaterThan(0);
  expect(out[12]).toBeLessThan(0.15);
  expect(out[14]).toBeCloseTo(-0.21, 9);
});
test('walkers have distinct gestures and interruptions hide them', () => {
  const w = { life: makeLife(1, 0) } as Walker;
  Object.assign(w.life!, { phase: 'idle', t: 2, act: 'browse' });
  expect(lifePose(w)).toBe('browse');
  Object.assign(w.life!, { phase: 'chat', act: 'chat', t: 0.45 });
  expect(lifePose(w)).toBe('converse');
  w.down = true;
  expect(lifePose(w)).toBeUndefined();
});
function panic(n: number, wall = false) {
  const walkers = Array.from({ length: n }, (_, i) => ({
    pos: { x: i === 0 ? 29 : i === 1 ? 31 : 33, y: 0, z: 0 },
    yaw: 0,
  })) as Walker[];
  const w = {
    seed: 1,
    walkers,
    cars: [],
    level: { colliders: [], solids: wall ? [{ minX: 29.5, maxX: 30, minZ: -2, maxZ: 2 }] : [] },
    events: [{ type: 'shot', from: { x: 0, z: 0 } }],
  } as unknown as World;
  walkers[0]!.react = { mode: 'flee', t: 3, delay: 0, then: 3, speed: 4, from: { x: 0, z: 0 } };
  noteNoise(w);
  return walkers;
}
test('panic reaches a visible neighbor once, never chains or crosses walls', () => {
  const ws = panic(3);
  expect(ws[1]!.react?.mode).toBe('flee');
  expect(ws[2]!.react).toBeUndefined();
  expect(panic(2, true)[1]!.react).toBeUndefined();
  expect(panic(30).filter((w) => w.react).length).toBeLessThanOrEqual(REACT_CAP);
});

test('the nearest free bystander yields to danger, blocked sight, orders and EMS', () => {
  const actor = (id: string, x: number, state: string) =>
    ({ id, state, t: 4, hp: 50, pos: { x, y: 0, z: 0 }, told: {} }) as unknown as Civilian;
  const a = actor('a', 1, 'cower'),
    b = actor('b', 1.5, 'idle'),
    p = actor('p', 0, 'down');
  const world = { level: {}, civilians: [b, p, a], t: 12, events: [] } as unknown as World;
  const pick = (safe = true, visible = true) =>
    chooseHelper(
      world,
      () => safe,
      () => visible,
    );
  expect(pick()?.helper).toBe(a);
  expect(pick(false)).toBeUndefined();
  expect(pick(true, false)).toBeUndefined();
  a.told.stop = 1;
  expect(pick()?.helper).toBe(b);
  world.ems = { patient: p.id } as NonNullable<World['ems']>;
  expect(pick()).toBeUndefined();
  p.hp = 0;
  expect(
    chooseHelper(
      { ...world, ems: null } as unknown as World,
      () => true,
      () => true,
    ),
  ).toBeUndefined();
});
test('facing walkers trade gestures and drop them when interrupted', () => {
  const w = { life: makeLife(5, 0), yaw: 1 } as Walker;
  Object.assign(w.life!, { phase: 'chat', act: 'chat', t: 0.45 });
  expect(lifePose(w)).toBe('converse');
  w.yaw = -1;
  expect(lifePose(w)).toBeUndefined();
  Object.assign(w.life!, { phase: 'idle', act: 'wait', t: 1 });
  expect(lifePose(w)).toBe('checkTime');
  Object.assign(w.life!, { phase: 'wary', act: 'greet' });
  expect(lifePose(w)).toBe('greet');
  w.react = { mode: 'freeze', delay: 0, t: 1, then: 2, speed: 3, from: { x: 0, z: 0 } };
  expect(lifePose(w)).toBeUndefined();
});
