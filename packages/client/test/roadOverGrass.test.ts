import * as THREE from 'three';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { CATALOG } from '../../sim/test/content';
import { createWorldViews } from '../src/views';

/**
 * The road came out grass-green in big blocks at the Low setting's size (found on the contact sheets): the
 * grass lies a centimetre under it, on one square as wide as the town, and won the depth test in places.
 */
beforeAll(() => {
  const ctx = new Proxy(
    {},
    { get: () => () => ({ addColorStop() {}, data: [], width: 1 }), set: () => true },
  );
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }),
  });
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no models here')));
});
afterAll(() => vi.unstubAllGlobals());

it.each(['neighborhood', 'route9'])('%s: the grass under the road is drawn behind it', (id) => {
  const views = createWorldViews(CATALOG.levels[id]!, 1);
  const under: THREE.Mesh[] = [];
  views.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    // (Not a plain square everywhere: the town's grass has a hole where the sea is.)
    if (!m.isMesh || m.name === 'water' || m.position.y >= 0) return;
    m.geometry.computeBoundingBox();
    const size = m.geometry.boundingBox!.getSize(new THREE.Vector3());
    if (Math.min(size.x, size.y) >= 200 && size.z < 0.01) under.push(m);
  });
  expect(under).toHaveLength(1);
  const mat = under[0]!.material as THREE.Material;
  expect(mat.polygonOffset).toBe(true);
  expect(mat.polygonOffsetFactor).toBeGreaterThanOrEqual(1);
});
