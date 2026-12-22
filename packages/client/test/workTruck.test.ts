import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { CAR_TYPES, carGeometry, doorPivot } from '../src/render/carShapes';

const box = (geos: Record<string, THREE.BufferGeometry>) => {
  const b = new THREE.Box3();
  for (const g of Object.values(geos))
    b.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute));
  return b;
};

describe('the work truck of the $80 ticket stop', () => {
  test('is the agreed size and stands on the ground', () => {
    const b = box(carGeometry('workTruck', false).body);
    const s = b.getSize(new THREE.Vector3());
    expect(b.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(b.max.y).toBeCloseTo(1.95, 1);
    expect(s.z).toBeGreaterThan(5.7);
    expect(s.z).toBeLessThan(6.3);
  });

  test('has a door with its own glass, hinged at the front edge', () => {
    const { door } = carGeometry('workTruck', false);
    expect(door.glassDoor).toBeDefined();
    const b = box({ door: door.door! });
    expect(b.max.z).toBeLessThan(0.05);
    expect(b.min.z).toBeLessThan(-1.2);
    expect(doorPivot('workTruck').z).toBeCloseTo(1.1);
  });

  test('is never picked for ordinary traffic, and stays light', () => {
    expect(CAR_TYPES).not.toContain('workTruck');
    const { body } = carGeometry('workTruck', false);
    const tris = Object.values(body).reduce((n, g) => n + g.attributes.position!.count / 3, 0);
    expect(tris).toBeLessThan(6000);
  });
});
