import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Batch } from '../src/render/batch';
import { stillCar } from '../src/render/stillCars';

const triangles = (root: THREE.Object3D) => {
  let n = 0;
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) n += o.geometry.attributes.position!.count / 3;
  });
  return n;
};

/** Dec 27: some seventy parked cars with hidden cabins and full wheels pushed the town over its frame budget. */
it('a parked car is cheap across town and still has its tyres, bumpers and lamps there', () => {
  for (const type of ['sedan', 'hatch', 'pickup'] as const) {
    const batch = new Batch();
    // Two lots, so the pile is cut into map tiles and each tile gets its far copy.
    for (const x of [10, 100])
      for (let i = 0; i < 10; i++)
        stillCar(batch, { x, y: 0, z: 4 + i * 4, ry: 0 }, { color: 0x883322, type });
    const root = new THREE.Group();
    batch.flush(root, true, 5000);
    let near = 0;
    let far = 0;
    root.traverse((o) => {
      if (!(o instanceof THREE.LOD)) return;
      near += triangles(o.levels[0]!.object) / 20;
      far += triangles(o.levels[1]!.object) / 20;
    });
    expect(near, type).toBeGreaterThan(1200);
    expect(near, type).toBeLessThan(2300);
    expect(far, type).toBeGreaterThan(400);
    expect(far, type).toBeLessThan(800);
  }
});
