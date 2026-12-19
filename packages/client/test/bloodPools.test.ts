import { expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { createGore } from '../src/render/gore';
import { startPool, TRAIL_MAX } from '../src/render/bloodTrail';
import type { HumanView } from '../src/render/humanView';
// The independent impact artwork needs a browser canvas. Exercise the real pool and trail renderers here.
vi.mock('../src/render/impacts', () => ({
  createImpacts: () => ({ count: () => 0, reset: () => {}, update: () => {} }),
}));

const pos = (x: number) => ({ x, y: 0, z: 0 });
function rig() {
  const scene = new THREE.Scene();
  let amount = 1;
  const effects = createGore(scene, () => amount);
  const base = new Set(scene.children);
  // Only identity and the root are needed by these events.
  const actor = () => ({ root: new THREE.Group() }) as HumanView;
  const a = actor(),
    b = actor();
  const down = (h: HumanView, x: number, bleed = 1, ragdoll = true) =>
    effects.applyEvent({ type: 'down', dead: false, t: 0, pos: pos(x), ragdoll, bleed }, h, false);
  const settle = (h: HumanView, x: number) =>
    effects.applyEvent({ type: 'settled', t: 1, pos: pos(x) }, h, false);
  const pools = () => scene.children.filter((m) => !base.has(m)).sort((a, b) => a.position.x - b.position.x);
  return {
    effects,
    a,
    b,
    down,
    settle,
    pools,
    set: (k: number) => {
      amount = k;
    },
  };
}
for (const order of ['AB', 'BA'])
  test('both actors retain their own pool when settling ' + order, () => {
    const { effects, a, b, down, settle, pools } = rig();
    down(a, -2, 1);
    down(b, 2, 3);
    expect(effects.count()).toBe(0);
    for (const id of order) {
      if (id === 'A') settle(a, -1);
      else settle(b, 1);
    }
    settle(a, -1);
    effects.update(2);
    expect(pools().map((m) => m.position.x)).toEqual([-1, 1]);
    expect(pools()[0]!.scale.x).toBeCloseTo(0.15);
    expect(pools()[1]!.scale.x).toBeCloseTo(0.25);
  });
test('an unrelated settle event cannot consume a pending pool', () => {
  const { effects, a, b, down, settle } = rig();
  down(a, 0);
  settle(b, 2);
  expect(effects.count()).toBe(0);
  settle(a, 1);
  expect(effects.count()).toBe(1);
});
test('mending a reused character cancels its pending mark only', () => {
  const { effects, a, b, down, settle, pools } = rig();
  down(a, 0);
  down(b, 2);
  effects.mend(a);
  settle(a, -1);
  settle(b, 1);
  expect(pools().map((m) => m.position.x)).toEqual([1]);
});
test('reset cancels pending events, hides existing marks and empties the trail', () => {
  const { effects, a, b, down, settle, pools } = rig();
  for (let i = 0; i < TRAIL_MAX + 100; i++)
    effects.applyEvent({ type: 'drip', t: i, n: i, size: 0.04, pos: pos(i) }, a);
  expect(effects.count()).toBe(TRAIL_MAX);
  down(a, 0);
  down(b, 1, 1, false);
  effects.reset();
  settle(a, 1);
  expect(pools()).toHaveLength(0);
  expect(effects.count()).toBe(0);
});
test('off stays clean even when effects are re-enabled before settlement', () => {
  const { effects, a, down, settle, set } = rig();
  set(0);
  down(a, 0);
  set(1);
  settle(a, 0);
  expect(effects.count()).toBe(0);
});
test('a long frame never grows past the cap', () => {
  const { effects, a, down, pools } = rig();
  down(a, 0, 1, false);
  effects.update(60);
  expect(pools()[0]!.scale.x).toBeCloseTo(0.8 * 0.92);
});
test('nearby candidates stay anchored to the original character position', () => {
  const scene = new THREE.Scene();
  const pivot = new THREE.Group();
  const wounds = [
    { pivot, local: new THREE.Vector3(1, 0.4, 0) },
    { pivot, local: new THREE.Vector3(2, 0.25, 0) },
  ];
  const pool = startPool(
    scene,
    new THREE.CircleGeometry(),
    new THREE.MeshBasicMaterial(),
    wounds,
    0,
    0,
    0,
    0.8,
    1,
    1,
  );
  expect(pool.m.position.x).toBe(1);
});
test('long sessions keep a bounded set of ground marks at ground level', () => {
  const { effects, a, down, pools } = rig();
  for (let i = 0; i < 500; i++) down(a, i, 1, false);
  expect(effects.count()).toBe(48);
  expect(Math.max(...pools().map((p) => p.position.y))).toBeLessThan(0.02);
  expect(pools().at(-1)!.position.x).toBe(499);
});
