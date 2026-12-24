import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { CAR_TYPES, carGeometry, doorPivot } from '../src/render/carShapes';
import { SUV_BENCH } from '../src/render/suvShape';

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

describe('the dark patrol SUV of the $80 ticket stop', () => {
  test('keeps the patrol car footprint, so driving and collisions do not change', () => {
    const a = box(carGeometry('sedan', true).body);
    const b = box(carGeometry('patrolSuv', true).body);
    for (const k of ['x', 'z'] as const) {
      expect(Math.abs(b.max[k] - a.max[k])).toBeLessThan(0.05);
      expect(Math.abs(b.min[k] - a.min[k])).toBeLessThan(0.05);
    }
    expect(CAR_TYPES).not.toContain('patrolSuv');
  });

  test('opens at the right rear, onto a bench with room for a head', () => {
    const { rearDoor, body } = carGeometry('patrolSuv', true);
    const d = box({ door: rearDoor!.door! });
    expect(d.max.z).toBeLessThan(0.05);
    expect(d.min.z).toBeLessThan(-0.9);
    expect(carGeometry('sedan', true).rearDoor).toBeUndefined();
    // Nothing of the painted body fills the space over the bench, nor the doorway on that side.
    const rooms = [
      new THREE.Box3(new THREE.Vector3(-0.64, SUV_BENCH.y + 0.06, -1.25), new THREE.Vector3(0.6, 1.7, -0.75)),
      new THREE.Box3(new THREE.Vector3(-1, 0.98, -1.25), new THREE.Vector3(0.6, 1.7, -0.75)),
    ];
    const p = body.paint!.attributes.position!;
    const tri = new THREE.Triangle();
    let hits = 0;
    for (let i = 0; i < p.count; i += 3) {
      tri.setFromAttributeAndIndices(p as THREE.BufferAttribute, i, i + 1, i + 2);
      if (rooms.some((room) => room.intersectsTriangle(tri))) hits++;
    }
    expect(hits).toBe(0);
  });

  test('has no see-through gaps in its glass or pillars, from outside or from the bench', () => {
    const { body } = carGeometry('patrolSuv', true);
    const g = new THREE.Group();
    for (const geo of Object.values(body)) g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial()));
    const hits = (from: THREE.Vector3, to: THREE.Vector3) => {
      const ray = new THREE.Raycaster(from, to.clone().sub(from).normalize(), 0, from.distanceTo(to));
      return ray.intersectObject(g, true).length;
    };
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    // Out of the back window between the head rests, and out of the left rear window.
    expect(hits(V(0, 1.5, -1.3), V(0, 1.5, -3))).toBeGreaterThan(0);
    expect(hits(V(0.4, 1.35, -0.85), V(1.6, 1.35, -0.85))).toBeGreaterThan(0);
    // The wedge ahead of each front door's window, from both faces.
    for (const s of [-1, 1]) {
      expect(hits(V(s * 1.6, 1.12, 1.1), V(s * 0.5, 1.12, 1.1))).toBeGreaterThan(0);
      expect(hits(V(s * 0.5, 1.12, 1.1), V(s * 1.6, 1.12, 1.1))).toBeGreaterThan(0);
    }
  });
});
