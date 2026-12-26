import * as THREE from 'three';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { buildAmbulance } from '../src/render/ambulance';
import { buildCar, type CarView } from '../src/render/car';
import { createCarViews } from '../src/render/carViews';
import { buildFireEngine } from '../src/render/fireEngine';
import { buildRailTruck } from '../src/render/railKit';
import { dentCar } from '../src/render/dents';
import { drove } from '../src/render/wheels';

const car = (p: object) => (root: THREE.Group) =>
  buildCar(
    { x: 0, y: 0, z: 0 },
    { color: 0x6f7478, police: false, ...p } as Parameters<typeof buildCar>[1],
    root,
  );
const CARS: Record<string, (root: THREE.Group) => CarView> = {
  sedan: car({ type: 'sedan' }),
  hatch: car({ type: 'hatch' }),
  pickup: car({ type: 'pickup' }),
  'work truck': car({ type: 'workTruck' }),
  'patrol car': car({ police: true }),
  'patrol SUV': car({ police: true, type: 'patrolSuv' }),
  ambulance: (r) => buildAmbulance(r),
  'fire engine': buildFireEngine,
  'rail truck': buildRailTruck,
};
beforeAll(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  const canvas = () => ({ width: 0, height: 0, getContext: () => g });
  vi.stubGlobal('document', { createElement: canvas, createElementNS: canvas });
});
afterAll(() => vi.unstubAllGlobals());
const axles = (g: THREE.Object3D) => {
  const out: THREE.Object3D[] = [];
  g.traverse((o) => void (o.name.startsWith('axle:') && out.push(o)));
  return out;
};

test.each(Object.entries(CARS))('Eric: the wheels of the %s turn when it moves', (_name, build) => {
  const view = build(new THREE.Group());
  const both = axles(view.group);
  expect(both).toHaveLength(2);
  view.group.updateMatrixWorld(true);
  for (const a of both) {
    // Four round wheels on the road, turning about their own middle.
    const b = new THREE.Box3().setFromObject(a);
    const r = a.position.y;
    expect(b.min.y).toBeGreaterThan(-0.02);
    expect(b.min.y).toBeLessThan(0.02);
    expect((b.min.z + b.max.z) / 2).toBeCloseTo(a.position.z, 2);
    expect(b.max.y).toBeCloseTo(r * 2, 1);
    expect(b.max.x - b.min.x).toBeGreaterThan(1.6);
  }
  view.roll!(0.1);
  for (const a of both) expect(a.rotation.x).toBeCloseTo(0.1 / a.position.y);
  // Forwards: the top of the wheel goes the way the car goes.
  const top = new THREE.Vector3(0, 1, 0).applyEuler(both[0]!.rotation);
  expect(top.z).toBeGreaterThan(0);
  view.roll!(-0.1);
  for (const a of both) expect(a.rotation.x).toBeCloseTo(0);
});

test('wheels turn by what the car drove: backwards in reverse, not at all when it is put elsewhere', () => {
  expect(drove(undefined, { x: 1, z: 1 }, 0)).toBe(0);
  expect(drove({ x: 0, z: 0 }, { x: 0, z: 0.5 }, 0)).toBeCloseTo(0.5);
  expect(drove({ x: 0, z: 0 }, { x: 0.5, z: 0 }, Math.PI / 2)).toBeCloseTo(0.5);
  expect(drove({ x: 0, z: 0 }, { x: 0, z: -0.5 }, 0)).toBeCloseTo(-0.5);
  expect(drove({ x: 0, z: 0 }, { x: 0, z: 40 }, 0)).toBe(0);
});

test('a car that drives in the game has turning wheels, and one that stands has still ones', () => {
  const root = new THREE.Scene();
  const views = createCarViews(root);
  const at = (z: number) => [{ pos: { x: 0, y: 0, z }, yaw: 0, speed: 9 }] as never;
  views.apply(at(0), 0);
  views.apply(at(0.3), 1 / 30);
  const [a] = axles(root);
  const turned = a!.rotation.x;
  expect(turned).toBeCloseTo(0.3 / a!.position.y);
  views.apply(at(0.3), 2 / 30);
  expect(a!.rotation.x).toBe(turned);
});

test('a crash leaves the wheels round', () => {
  const view = CARS.sedan!(new THREE.Group());
  const wheel = () => new THREE.Box3().setFromObject(axles(view.group)[0]!);
  const before = wheel();
  dentCar(view.group, [{ x: 0, z: 2.4, deep: 1 }]);
  expect(wheel().equals(before)).toBe(true);
});
