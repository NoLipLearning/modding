// Hands stay on their own side of a shop window (Dec 26: they went through the glass). Measured on the drawn arms.
import { levelGeometry, type Level } from '@ci/shared';
import { POSES } from '@ci/sim';
import * as THREE from 'three';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { CATALOG } from '../../sim/test/content';
import { createHumanView } from '../src/render/humanView';
import { setCarsAt, setWalls, wallsBy } from '../src/render/offWalls';

/** Probable Cause Donuts: its front is along z = 0, a window from x = 1.4 to 4 and the door at x = 7.9 to 8.9. */
const shop = CATALOG.levels['donut-shop'] as Level;
const WINDOW = 2.7;
const DOOR = 8.4;
/** As near to the wall as anybody gets (m). */
const CLOSE = 0.38;

const POSED = {
  aim: POSES.aim,
  handsUp: POSES.handsUp,
  // Both arms straight out in front, and out to the sides.
  reach: POSES.idle.map((v, i) => (i === 6 || i === 9 ? -1.5 : i === 8 || i === 11 ? -0.1 : v)),
  wide: POSES.idle.map((v, i) => (i === 7 ? 1.4 : i === 10 ? -1.4 : i === 8 || i === 11 ? -0.1 : v)),
};

/** How far a hand or a forearm is past the middle of the glass (m), after a second and a half standing there. */
const past = (pose: readonly number[], x: number, side: 1 | -1, turn = 0): number => {
  const h = createHumanView(
    { skin: 0xd9a27a, top: 0x333333, bottom: 0x222222, hair: 0x111111 },
    new THREE.Group(),
  );
  const [z, yaw] = [side * CLOSE, (side > 0 ? Math.PI : 0) + turn];
  h.root.position.set(x, 0, z);
  h.root.rotation.y = yaw;
  for (let k = 0; k < 45; k++) h.applyLivePose(pose, { t: k / 30, x, z, yaw, lookAt: null });
  h.root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let deep = -Infinity;
  for (const arm of [h.pivots.elbowL!, h.pivots.elbowR!])
    arm.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const n = m.geometry.attributes.position!.count;
      for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 300)))
        deep = Math.max(deep, -side * m.localToWorld(m.getVertexPosition(i, v)).z);
    });
  return deep;
};

beforeAll(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  const el = () => ({ width: 0, height: 0, getContext: () => g });
  vi.stubGlobal('document', { createElement: el, createElementNS: el });
  setCarsAt(undefined);
  setWalls(shop);
});
afterAll(() => setCarsAt(undefined));

it.each(Object.keys(POSED) as (keyof typeof POSED)[])('%s, close to the shop window', (name) => {
  const turns = name === 'wide' ? [Math.PI / 2, -Math.PI / 2] : [0, 0.6];
  for (const side of [1, -1] as const)
    for (const turn of turns)
      expect(past(POSED[name], WINDOW, side, turn), `side ${side}, turned ${turn}`).toBeLessThan(0.02);
});

it('an arm still goes out through the doorway', () => {
  expect(past(POSED.reach, DOOR, 1)).toBeGreaterThan(0.1);
});

it('a fallen animal meets the walls it always did, not the glass', () => {
  expect(levelGeometry(shop).glass.length).toBeGreaterThan(0);
  expect(wallsBy(WINDOW, 0.3).some((s) => s.glass)).toBe(false);
});
