// A man on his knees on the pier looked as if he floated (Dec 27): his knees were down, but the sun's shadow only starts
// a hand's width away and at night there is none. Everybody has a dark patch where they touch the ground.
import { POSES } from '@ci/sim';
import * as THREE from 'three';
import { beforeAll, expect, it, vi } from 'vitest';
import { createHumanView } from '../src/render/humanView';
import { createUnderfoot, patchesUnder } from '../src/render/underfoot';

beforeAll(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  const el = () => ({ width: 0, height: 0, getContext: () => g });
  vi.stubGlobal('document', { createElement: el, createElementNS: el });
});

function posed(name: keyof typeof POSES, scene = new THREE.Scene(), x = 0) {
  const h = createHumanView({ skin: 0xd9a27a, top: 0x333333, bottom: 0x222222, hair: 0x111111 }, scene);
  for (let k = 0; k < 30; k++) h.applyLivePose(POSES[name], { t: k / 30, x, z: 0, yaw: 0, lookAt: null });
  h.root.position.x = x;
  h.root.updateMatrixWorld(true);
  return h;
}
const lowest = (h: ReturnType<typeof posed>, part: 'kneeL' | 'kneeR') => {
  let low = 9;
  const v = new THREE.Vector3();
  for (const m of h.bodyMeshes.filter((b) => b.parent === h.pivots[part])) {
    const n = m.geometry.attributes.position!.count;
    for (let i = 0; i < n; i += 3) low = Math.min(low, m.localToWorld(m.getVertexPosition(i, v)).y);
  }
  return low;
};

it.each(['idle', 'kneel', 'crawl', 'prone', 'down'] as const)('%s: each leg is dark underneath', (name) => {
  const h = posed(name);
  const under = patchesUnder(h.root);
  for (const part of ['kneeL', 'kneeR'] as const) {
    expect(lowest(h, part), `${part} is down`).toBeLessThan(0.03);
    const knee = h.pivots[part]!.getWorldPosition(new THREE.Vector3());
    const near = under.filter((p) => p.dark > 0.5 && Math.hypot(p.x - knee.x, p.z - knee.z) < p.long / 2);
    expect(near.length, `${part} has a patch`).toBeGreaterThan(0);
  }
});

it('somebody lying down is dark under the body as well, and nobody in the air is', () => {
  expect(patchesUnder(posed('down').root).length).toBe(3);
  const h = posed('idle');
  h.root.position.y += 0.6;
  h.root.updateMatrixWorld(true);
  expect(patchesUnder(h.root)).toEqual([]);
});

it('draws everybody near in one go, and nobody hidden or far away', () => {
  const scene = new THREE.Scene();
  const mesh = createUnderfoot(scene);
  const people = [0, 3, 80].map((x) => posed('kneel', scene, x));
  const look = () => scene.onBeforeRender(null!, scene, new THREE.PerspectiveCamera(), null!, null!, null!);
  look();
  expect(mesh.count).toBe(4);
  people[1]!.root.visible = false;
  look();
  expect(mesh.count).toBe(2);
});
