import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Batch } from '../src/render/batch';
import { stillCar } from '../src/render/stillCars';

const built = (o: Partial<Parameters<typeof stillCar>[2]> = {}) => {
  const b = new Batch();
  stillCar(b, { x: 0, y: 0, z: 0, ry: 0 }, { color: 0x2456a8, ...o });
  const root = new THREE.Group();
  b.flush(root, true);
  return root;
};

describe('cars that never drive', () => {
  it.each(['sedan', 'hatch', 'pickup'] as const)(
    'a %s has the traffic body and stands on its wheels',
    (type) => {
      const root = built({ type });
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      expect(Math.abs(box.min.y)).toBeLessThan(0.02);
      // The room the level keeps for it, mirrors apart.
      expect(size.z).toBeLessThan(5);
      expect(size.x).toBeLessThan(2.3);
      // More than the plain boxes it used to be, and still only a handful of draws.
      let corners = 0;
      let draws = 0;
      root.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        draws++;
        corners += o.geometry.attributes.position.count;
      });
      expect(corners).toBeGreaterThan(3000);
      expect(draws).toBeLessThan(16);
    },
  );

  it('a wreck stands on blocks, not in the air', () => {
    expect(Math.abs(new THREE.Box3().setFromObject(built({ wreck: true })).min.y)).toBeLessThan(0.02);
  });
});
