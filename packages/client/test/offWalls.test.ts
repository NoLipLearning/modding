// Arms and guns stay out of walls and counters (Eric, Dec 24). Measured on the drawn hands and guns.
import { levelGeometry, type Level } from '@ci/shared';
import { POSES } from '@ci/sim';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CATALOG } from '../../sim/test/content';
import { createHumanView, type HumanView } from '../src/render/humanView';
import { setCarsAt, setWalls } from '../src/render/offWalls';

/** One wall across z = 0.45 to 0.75, in front of somebody at the origin. */
const level = { ...Object.values(CATALOG.levels)[0]!, props: [], solids: [], doors: [] } as Level;
const wall = { center: { x: 0, y: 1.5, z: 0.6 }, half: { x: 5, y: 1.5, z: 0.15 }, tag: 'wall' };

const deepest = (h: HumanView, on: THREE.Object3D, front: number): number => {
  h.root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let deep = 0;
  on.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const n = m.geometry.attributes.position!.count;
    for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 200))) {
      m.localToWorld(m.getVertexPosition(i, v));
      deep = Math.max(deep, v.z - front);
    }
  });
  return deep;
};

const inFrontOf = (h: HumanView, k: number, z: number) => {
  h.tools.set(4, 0, k / 30, true, 'rifle');
  h.applyLivePose(POSES.aim, { t: k / 30, x: 0, z, yaw: 0, lookAt: null });
};

describe('off the walls', () => {
  beforeAll(() => {
    const g: object = new Proxy(
      {},
      { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true },
    );
    const el = () => ({ width: 0, height: 0, getContext: () => g });
    vi.stubGlobal('document', { createElement: el, createElementNS: el });
    Object.defineProperty(levelGeometry(level), 'colliders', { value: [wall] });
    setWalls(level);
  });
  afterAll(() => setCarsAt(undefined));

  it.each(['pistol', 'shotgun', 'rifle', 'lmg'] as const)('%s, aimed at a wall half a step away', (gun) => {
    const h = createHumanView(
      { skin: 0xd9a27a, top: 0x333333, bottom: 0x222222, hair: 0x111111 },
      new THREE.Group(),
    );
    h.gun.visible = true;
    for (let k = 0; k < 45; k++) {
      h.tools.set(gun === 'pistol' ? 1 : 4, 0, k / 30, true, gun === 'pistol' ? undefined : gun);
      h.applyLivePose(POSES.aim, { t: k / 30, x: 0, z: 0, yaw: 0, lookAt: null });
    }
    expect(deepest(h, h.pivots.handR!, 0.45), 'the hand and the gun').toBeLessThan(0.07);
    expect(deepest(h, h.pivots.handL!, 0.45), 'the other hand').toBeLessThan(0.07);
  });

  it('a gun swings up as you walk to a wall, it does not snap or flick', () => {
    const h = createHumanView(
      { skin: 0xd9a27a, top: 0x333333, bottom: 0x222222, hair: 0x111111 },
      new THREE.Group(),
    );
    h.gun.visible = true;
    const was = new THREE.Quaternion();
    const held = h.gun.parent!;
    let most = 0;
    let still = 0;
    for (let k = 0; k < 180; k++) {
      // Four seconds to the wall, then two standing there.
      inFrontOf(h, k, Math.min(-0.1, -1.7 + k / 75));
      const turned = held.quaternion.angleTo(was);
      was.copy(held.quaternion);
      if (k > 30) most = Math.max(most, turned);
      if (k > 150) still = Math.max(still, turned);
    }
    expect(held.quaternion.angleTo(new THREE.Quaternion()), 'it is up').toBeGreaterThan(0.3);
    expect(most, 'radians in one picture').toBeLessThan(0.25);
    expect(still, 'standing still').toBeLessThan(0.05);
  });
});
