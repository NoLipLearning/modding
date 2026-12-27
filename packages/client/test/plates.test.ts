// Every car that drove past left a new picture of its licence plate on the graphics card (Dec 27).
import * as THREE from 'three';
import { beforeAll, expect, it, vi } from 'vitest';
import { buildCar } from '../src/render/car';

beforeAll(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => g }) });
});

const pictures = () => {
  const out = new Set<THREE.Texture>();
  const car = buildCar({ x: 0, y: 0, z: 0 }, { color: 0x334455, plate: 'KX-1234' }, new THREE.Group());
  car.group.traverse((o) => {
    for (const m of [(o as THREE.Mesh).material ?? []].flat()) {
      const { map } = m as THREE.MeshToonMaterial;
      if (map) out.add(map);
    }
  });
  return out;
};

it('the same car driving by again makes no new pictures', () => {
  const first = pictures();
  expect(first.size).toBeGreaterThan(0);
  expect([...pictures()].filter((t) => !first.has(t))).toEqual([]);
});
