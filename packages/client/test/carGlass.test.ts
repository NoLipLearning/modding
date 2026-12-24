import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { createWorld, emptyInput, GLAZING, PANES, step, type BodyType } from '@ci/sim';
import { CATALOG } from '../../sim/test/content';
import { buildAmbulance } from '../src/render/ambulance';
import { buildCar } from '../src/render/car';
import { findPanes } from '../src/render/carPanes';
import { frameAt } from '../src/video/frames';

/** The rules shoot through the windows that are drawn: each one the rules know must be one you can see. */
const at = { x: 0, y: 0, z: 0 };
const CARS: Record<BodyType, () => ReturnType<typeof buildCar>> = {
  sedan: () => buildCar(at, { color: 0x334455, type: 'sedan', door: true }, new THREE.Group()),
  pickup: () => buildCar(at, { color: 0x334455, type: 'pickup' }, new THREE.Group()),
  hatch: () => buildCar(at, { color: 0x334455, type: 'hatch' }, new THREE.Group()),
  patrolSuv: () =>
    buildCar(at, { color: 0x334455, police: true, type: 'patrolSuv' } as never, new THREE.Group()),
  workTruck: () => buildCar(at, { color: 0x334455, type: 'workTruck' } as never, new THREE.Group()),
  ambulance: () => buildAmbulance(new THREE.Group()),
};

beforeAll(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  const canvas = () => ({ width: 0, height: 0, getContext: () => g });
  vi.stubGlobal('document', { createElement: canvas, createElementNS: canvas });
});
afterAll(() => vi.unstubAllGlobals());

describe('car windows', () => {
  for (const [type, build] of Object.entries(CARS) as [BodyType, (typeof CARS)[BodyType]][])
    test(type, () => {
      const view = build();
      const g = GLAZING[type];
      const panes = findPanes(view.group, type);
      const known = PANES.filter((p) => (p === 'back' ? g.back : p.startsWith('rear') ? g.rear : true));
      expect([...panes.keys()].sort()).toEqual([...known].sort());
      const area = (p: (typeof PANES)[number]) => {
        let sum = 0;
        for (const { mesh, base } of panes.get(p)!) {
          const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
          for (const i of [0, 3]) {
            const [a, b, c] = [0, 1, 2].map((k) =>
              new THREE.Vector3().fromBufferAttribute(pos, base + i + k),
            );
            sum += b!.sub(a!).cross(c!.sub(a!)).length() / 2;
          }
        }
        return sum;
      };
      // A driver who is shot opens the door as the window goes: it must go all the same.
      if (view.door) view.door.rotation.y = -0.6;
      for (const p of known) {
        expect(area(p), p).toBeGreaterThan(0.1);
        view.setGlass!(1 << PANES.indexOf(p));
        expect(area(p), p).toBeCloseTo(0);
        for (const other of known) if (other !== p) expect(area(other), other).toBeGreaterThan(0.1);
        view.setGlass!(0);
        expect(area(p), p).toBeGreaterThan(0.1);
      }
      if (view.door) view.door.rotation.y = 0;
      // The same corners, seen from the side.
      for (const [name, side] of [
        ['driver', g.door],
        ['rearLeft', g.rear],
      ] as const) {
        if (!side) continue;
        const { mesh, base } = panes.get(name)![0]!;
        const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
        const lift = mesh.position.clone();
        mesh.position.set(0, 0, 0);
        view.group.updateMatrixWorld(true);
        for (let i = 0; i < 6; i++) {
          const v = new THREE.Vector3().fromBufferAttribute(pos, base + i).applyMatrix4(mesh.matrixWorld);
          const near = Math.min(...side.map(([z, y]) => Math.hypot(z - v.z, y - v.y)));
          expect(near, `${name} ${v.toArray()}`).toBeLessThan(0.05);
        }
        mesh.position.copy(lift);
      }
    });
});

test('the broken windows of a parked car reach the picture, live and in the video', () => {
  const call = CATALOG.incidents.find((i) => i.id === 'traffic-stop')!;
  const w = createWorld(CATALOG.levels[call.level]!, call, { seed: 1, driverMode: 'comply' });
  w.glass = { 'at:1.0,2.0': 4 };
  for (let i = 0; i < 3; i++) step(w, emptyInput(w));
  expect(frameAt(w.frames, w.t - 0.02)!.glass).toEqual(w.glass);
});
