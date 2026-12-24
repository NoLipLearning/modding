import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { forwardKinematics, POSES } from '@ci/sim';
import { buildCar, type CarType } from '../src/render/car';

/**
 * Dec 24, Eric: "People don't look correct in cars anymore". Everybody had sunk half a metre through
 * their seat: chin on the window's edge, no neck or shoulders, and the steering wheel through the face.
 */
const CARS: [CarType, boolean][] = [
  ['sedan', false],
  ['hatch', false],
  ['pickup', false],
  ['workTruck', false],
  ['patrolSuv', true],
  ['sedan', true],
];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

beforeEach(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => g }),
    createElementNS: () => ({ width: 0, height: 0, getContext: () => g }),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe.each(CARS)('somebody at the wheel of a %s (police: %s)', (type, police) => {
  const sitting = () => {
    const car = new THREE.Group();
    buildCar({ x: 0, y: 0, z: 0 }, { color: 0x8a3a30, plate: 'KX-4080', door: true, police, type }, car);
    car.updateMatrixWorld(true);
    car.traverse((o) => {
      for (const m of [(o as THREE.Mesh).material].flat()) if (m) m.side = THREE.DoubleSide;
    });
    const at = V(0.42, type === 'workTruck' ? 0.2 : 0, police ? -0.15 : 0.15);
    const hits = (from: THREE.Vector3, to: THREE.Vector3) =>
      new THREE.Raycaster(from, to.clone().sub(from).normalize(), 0, from.distanceTo(to)).intersectObject(
        car,
      );
    const body = forwardKinematics(POSES.sit, at, 0);
    const p = (j: 'hips' | 'neck' | 'shoulderL') => V(body[j].p.x, body[j].p.y, body[j].p.z);
    return { hits, p };
  };

  it('sits on the seat, not in it', () => {
    const { hits, p } = sitting();
    const hips = p('hips');
    const under = hits(V(hips.x, hips.y + 0.05, hips.z), V(hips.x, 0.2, hips.z))[0];
    expect(under, 'a seat under them').toBeDefined();
    expect(hips.y - under!.point.y).toBeGreaterThan(0);
    expect(hips.y - under!.point.y).toBeLessThan(0.14);
  });

  it('shows neck and shoulders over the edge of the window', () => {
    const { hits, p } = sitting();
    // Glass is in the way of nothing: only solid parts count.
    const solid = (h: THREE.Intersection) =>
      !(h.object as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material.transparent;
    for (const j of ['neck', 'shoulderL'] as const) {
      const to = p(j);
      expect(hits(V(1.6, to.y, to.z), to).filter(solid).length, j).toBe(0);
    }
  });

  it('leaves room for the fingers between the wheel and the dashboard', () => {
    const { hits } = sitting();
    if (type === 'workTruck' || police) return; // their wheels stand well clear of it
    for (const x of [0.26, 0.54])
      for (const y of [1.02, 1.05]) expect(hits(V(x, y, 0.57), V(x, y, 0.65)).length, `${x}, ${y}`).toBe(0);
  });

  it('has no gap in the side ahead of the front door', () => {
    const { hits } = sitting();
    if (type === 'workTruck' || type === 'patrolSuv') return; // bodies of their own
    for (const s of [1, -1])
      for (const y of [0.5, 0.65, 0.8, 0.92]) {
        const first = hits(V(s * 1.6, y, 0.885), V(0, y, 0.885))[0];
        expect(Math.abs(first?.point.x ?? 0), `${y} up`).toBeGreaterThan(0.88);
      }
  });

  it('has nothing of the car through the face or chest', () => {
    const { hits, p } = sitting();
    const neck = p('neck');
    for (const y of [-0.1, 0.05, 0.15, 0.25, 0.35])
      for (const x of [-0.1, 0, 0.1])
        expect(
          hits(V(neck.x + x, neck.y + y, neck.z - 0.08), V(neck.x + x, neck.y + y, neck.z + 0.2)).length,
          `${y} up, ${x} across`,
        ).toBe(0);
  });
});
