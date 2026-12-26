import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { HAIRDOS } from '@ci/shared';
import { POSES } from '@ci/sim';
import { buildCar, type CarType } from '../src/render/car';
import { createHumanView, SEAT_BACK, type HumanColors } from '../src/render/humanView';
// The film is staged by a page of its own, so its text is all a test can see of it.
import menuFilm from '../src/preview/menuFilm.ts?raw';

/** Dec 26, Eric: "some of the main menu previews cars look wrong and have clipping of the head". */
const LOOK: HumanColors = { skin: 0xd9a47c, top: 0x5a6a8a, bottom: 0x2a3550, hair: 0x202020, sex: 'm' };

beforeEach(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => g }),
    createElementNS: () => ({ width: 0, height: 0, getContext: () => g }),
  });
});
afterEach(() => vi.unstubAllGlobals());

/** How far back anything on the head reaches. */
function back(neck: THREE.Object3D): number {
  const p = new THREE.Vector3();
  let z = 9;
  neck.traverseVisible((o) => {
    const at = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry.attributes.position! : undefined;
    for (let i = 0; at && i < at.count; i += 2)
      z = Math.min(z, p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).z);
  });
  return -z;
}

describe('heads and the seat behind them', () => {
  // From the jaw up; lower down is the neck, which is thinner.
  it('the seat back and headrest are as far behind the driver as `SEAT_BACK` says, in every car', () => {
    for (const [type, police] of [
      ['sedan', false],
      ['hatch', false],
      ['pickup', false],
      ['workTruck', false],
      ['patrolSuv', true],
      ['sedan', true],
    ] as [CarType, boolean][]) {
      const car = new THREE.Group();
      buildCar({ x: 0, y: 0, z: 0 }, { color: 0x8a3a30, plate: 'KX-4080', police, type }, car);
      car.updateMatrixWorld(true);
      const [up, z] = [type === 'workTruck' ? 0.2 : 0, police ? -0.15 : 0.15];
      const far = [1.18, 1.22, 1.26, 1.3, 1.34].flatMap((y) =>
        new THREE.Raycaster(new THREE.Vector3(0.42, y + up, z), new THREE.Vector3(0, 0, -1), 0, 0.6)
          .intersectObject(car)
          .slice(0, 1)
          .map((h) => h.distance),
      );
      expect(far.length, type).toBeGreaterThan(2);
      expect(Math.min(...far), type).toBeGreaterThan(SEAT_BACK - 0.03);
    }
  });

  it('nobody leans their head into the seat, whatever they do and wherever they look', () => {
    const bad: string[] = [];
    const looks: Partial<HumanColors>[] = (['m', 'f'] as const).flatMap((sex) =>
      HAIRDOS.map((hairdo) => ({ sex, hairdo })),
    );
    for (const look of looks) {
      const v = createHumanView({ ...LOOK, ...look }, new THREE.Scene());
      v.gun.visible = v.phone.visible = v.knife.visible = false;
      for (const spineX of [0, -0.15, -0.3])
        for (const headX of [0, -0.2])
          for (const headY of [0, 0.7, 1.2]) {
            const with_ = { 2: spineX, 4: headX, 5: headY } as Record<number, number>;
            v.root.position.set(0, 0, 0);
            v.applyPose(POSES.sit.map((x, i) => with_[i] ?? x));
            v.fitRoof(1, true);
            v.root.updateMatrixWorld(true);
            const deep = back(v.pivots.neck!) - SEAT_BACK;
            if (deep > 0.03)
              bad.push(`${JSON.stringify(look)} ${spineX} ${headX} ${headY}: ${deep.toFixed(2)} m`);
          }
    }
    expect(bad).toEqual([]);
  });

  it('leaves someone who sits clear of it alone', () => {
    const v = createHumanView({ ...LOOK, hairdo: 'short' }, new THREE.Scene());
    v.applyPose(POSES.sit);
    v.fitRoof(1, true);
    expect(v.pivots.spine!.rotation.x).toBe(0);
    expect(v.pivots.neck!.rotation.x).toBe(0);
  });

  it('car windows do not wipe the face off whoever sits behind them', () => {
    // The eyes and mouth are a see-through picture: glass drawn first that writes depth leaves a blank head.
    const bad: string[] = [];
    for (const type of ['sedan', 'hatch', 'pickup', 'workTruck', 'patrolSuv'] as CarType[])
      for (const police of [false, true]) {
        const car = new THREE.Group();
        buildCar({ x: 0, y: 0, z: 0 }, { color: 0x8a3a30, plate: 'KX-4080', door: true, police, type }, car);
        car.traverse((o) => {
          for (const m of [(o as THREE.Mesh).material].flat())
            if (m?.transparent && m.opacity < 0.8 && m.depthWrite)
              bad.push(`${type} ${o.userData.part ?? ''}`);
        });
      }
    expect(bad).toEqual([]);
  });

  it('the menu film seats its drivers the way the game does', () => {
    // They were lifted 20 cm for a seat that had since moved, so her hair came out through the roof.
    expect(menuFilm).toContain('v.fitRoof(');
    expect(menuFilm).toContain('her.put(x0 + 0.42, z + 0.15, 0);');
  });
});
