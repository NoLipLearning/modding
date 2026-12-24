import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BODY_SCALE, forwardKinematics, POSES } from '@ci/sim';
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
    const p = (j: 'hips' | 'neck' | 'shoulderL' | 'handL' | 'heel') => {
      const { p, R } = body[j === 'heel' ? 'kneeL' : j];
      // The back edge of the sole, down the shin.
      const [y, z] = j === 'heel' ? [-0.301 * BODY_SCALE, -0.03 * BODY_SCALE] : [0, 0];
      return V(p.x + R[1]! * y + R[2]! * z, p.y + R[4]! * y + R[5]! * z, p.z + R[7]! * y + R[8]! * z);
    };
    return { hits, p, at };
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

  it('has the heels on the floor and the hands well under the chin', () => {
    const { hits, p } = sitting();
    const heel = p('heel');
    const floor = hits(V(heel.x, heel.y + 0.1, heel.z), V(heel.x, 0.1, heel.z))[0];
    expect(floor, 'a floor').toBeDefined();
    expect(Math.abs(heel.y - floor!.point.y), 'heel to floor').toBeLessThan(0.035);
    expect(p('neck').y - p('handL').y, 'hands under the neck').toBeGreaterThan(0.12);
  });

  it('has the wheel where the hands are (`AT_WHEEL`)', () => {
    const { hits, at } = sitting();
    for (const s of [1, -1]) {
      const rim = V(at.x + s * 0.17, at.y + 0.89, at.z + 0.31);
      const met = hits(V(rim.x, rim.y, rim.z - 0.1), V(rim.x, rim.y, rim.z + 0.1))[0];
      expect(met, `rim ${s}`).toBeDefined();
      expect(Math.abs(met!.point.z - (rim.z - 0.019)), `rim ${s}`).toBeLessThan(0.012);
    }
  });

  it('leaves room for the fingers between the wheel and the dashboard', () => {
    const { hits } = sitting();
    if (type === 'workTruck' || police) return; // their wheels stand well clear of it
    for (const x of [0.26, 0.54])
      for (const y of [0.9, 0.95]) expect(hits(V(x, y, 0.55), V(x, y, 0.64)).length, `${x}, ${y}`).toBe(0);
  });

  it('has sides all the way down to the floor', () => {
    const { hits } = sitting();
    const up = type === 'workTruck' ? 0.2 : 0;
    for (const s of [1, -1])
      for (const z of [0.15, 0.45, 0.75])
        for (const y of [0.345, 0.4, 0.46]) {
          // Seen from inside: only a face turned this way counts (sheet metal is drawn from outside).
          const wall = hits(V(s * 0.7, y + up, z), V(s * 1.1, y + up, z)).find(
            (h) => h.face!.normal.x * s < -0.5,
          );
          expect(wall, `${s} ${y} up, ${z}`).toBeDefined();
        }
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
