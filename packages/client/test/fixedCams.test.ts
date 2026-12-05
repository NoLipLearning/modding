import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { fallShot, placeSecurityCam, securityTag } from '../src/video/fixedCams';

const people = [new THREE.Vector3(0, 1.2, 0), new THREE.Vector3(0, 1.7, 0), new THREE.Vector3(2, 1.2, 1)];
const box = (x: number, z: number, w: number, d: number, h = 4) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
  m.position.set(x, h / 2, z);
  return m;
};

describe('fixed cameras (plan V6)', () => {
  test('the shops have security cameras; a house does not', () => {
    expect(securityTag({ id: 'gas-station', address: 'Quik Fuel, 4100 Main St' }, 'neighborhood')).toBe(
      'QUIK FUEL',
    );
    expect(securityTag(null, 'donut-shop')).toBe('PROBABLE CAUSE DONUTS');
    expect(securityTag({ id: 'motel-room', address: 'Alibi Inn, Elm St' }, 'motel-room')).toBe(
      'ALIBI INN OFFICE',
    );
    expect(securityTag({ id: 'alder-court', address: '12 Alder Court' }, 'neighborhood')).toBeNull();
  });

  test('an open lot: the camera is up high and sees everyone', () => {
    const shot = placeSecurityCam(new THREE.Group(), people)!;
    expect(shot).toBeTruthy();
    expect(shot.pos.y).toBeGreaterThan(2.5);
    expect(shot.pos.distanceTo(shot.look)).toBeGreaterThan(3);
  });

  test('walls in the way: it picks a spot with a clear view, never one looking at a wall', () => {
    const g = new THREE.Group();
    // A wall on three sides of the people; only the -x side is open.
    g.add(box(0, 4, 14, 0.3), box(0, -4, 14, 0.3), box(5, 0, 0.3, 14));
    const shot = placeSecurityCam(g, people)!;
    expect(shot).toBeTruthy();
    const ray = new THREE.Raycaster();
    g.updateMatrixWorld();
    for (const p of people) {
      const dir = p.clone().sub(shot.pos);
      ray.set(shot.pos, dir.clone().normalize());
      ray.far = dir.length() - 0.3;
      expect(ray.intersectObject(g, true)).toHaveLength(0);
    }
  });

  test('shut in a closet: no security shot at all (the video stays on the bodycam)', () => {
    const g = new THREE.Group();
    g.add(box(1, 2, 6, 0.3, 8), box(1, -1, 6, 0.3, 8), box(3, 0.5, 0.3, 6, 8), box(-1, 0.5, 0.3, 6, 8));
    g.add(box(1, 0.5, 6, 6, 0.2).translateY(2.6));
    expect(placeSecurityCam(g, people)).toBeNull();
  });

  test('the fall cam lies on the ground, on its side', () => {
    const f = fallShot({ x: 3, z: 4 }, 1);
    expect(f.pos.y).toBeLessThan(0.4);
    expect(Math.abs(f.rot.z)).toBeGreaterThan(1);
  });
});
