import * as THREE from 'three';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { AMBULANCE_HALF, ENGINE_HALF } from '@ci/sim';
import { buildAmbulance } from '../src/render/ambulance';
import { buildFireEngine } from '../src/render/fireEngine';
import { createCarViews } from '../src/render/carViews';
import { steered } from '../src/render/wheels';

/** On the log's list of known problems (Dec 26): the ambulance and the fire engine never dented, and front wheels never steered. */
beforeAll(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  const canvas = () => ({ width: 0, height: 0, getContext: () => g });
  vi.stubGlobal('document', { createElement: canvas, createElementNS: canvas });
});
afterAll(() => vi.unstubAllGlobals());

/** How far a ray from outside goes before it meets the bodywork. */
function reach(root: THREE.Object3D, from: THREE.Vector3, dir: THREE.Vector3): number {
  root.updateMatrixWorld(true);
  return new THREE.Raycaster(from, dir).intersectObject(root, true)[0]?.distance ?? Infinity;
}
const drawn = (extra: object, dents?: object[]) => {
  const root = new THREE.Scene();
  const views = createCarViews(root);
  views.apply(
    [{ pos: { x: 0, y: 0, z: 0 }, yaw: 0, speed: 0, ...extra, ...(dents ? { dents } : {}) }] as never,
    0,
  );
  return root;
};
const BIG = [
  ['ambulance', { ambulance: true }, AMBULANCE_HALF, buildAmbulance],
  ['fire engine', { ambulance: true, engine: true }, ENGINE_HALF, buildFireEngine],
] as const;

test.each(BIG)('the %s caves in where it was hit, and only there', (_n, kind, half) => {
  const side = { x: half.x, z: -1, deep: 0.7 };
  const front = { x: 0.2, z: half.z, deep: 0.7 };
  const [clean, hurt] = [drawn(kind), drawn(kind, [side, front])];
  const [inX, inZ] = [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1)];
  const gone = (from: THREE.Vector3, dir: THREE.Vector3) => reach(hurt, from, dir) - reach(clean, from, dir);
  expect(gone(new THREE.Vector3(4, 1.05, -1), inX), 'the side').toBeGreaterThan(0.08);
  expect(gone(new THREE.Vector3(0.2, 0.8, 6), inZ), 'the front').toBeGreaterThan(0.1);
  // The far side and the back are as they were.
  expect(Math.abs(gone(new THREE.Vector3(-4, 1.05, -1), new THREE.Vector3(1, 0, 0)))).toBeLessThan(0.01);
  expect(Math.abs(gone(new THREE.Vector3(0.2, 1.2, -6), new THREE.Vector3(0, 0, 1)))).toBeLessThan(0.01);
});

test('front wheels turn into the bend, straighten after it, and stay put when the car stands', () => {
  let s = 0;
  for (let i = 0; i < 60; i++) s = steered(s, 0.2, 0.02);
  expect(s).toBeGreaterThan(0.2);
  const stood = steered(s, 0, 0);
  expect(stood).toBe(s);
  for (let i = 0; i < 60; i++) s = steered(s, 0.2, 0);
  expect(Math.abs(s)).toBeLessThan(0.01);
  // Backing up with the wheel held the same way swings the tail: the wheels still point that way.
  for (let i = 0; i < 60; i++) s = steered(s, -0.2, -0.02);
  expect(s).toBeGreaterThan(0.2);
});

test.each([
  ['car', {}],
  ['patrol car', { police: true }],
  ['ambulance', { ambulance: true }],
  ['fire engine', { ambulance: true, engine: true }],
])('the front wheels of the %s steer in a bend, each about itself', (_n, kind) => {
  const root = new THREE.Scene();
  const views = createCarViews(root);
  const c = { pos: { x: 0, y: 0, z: 0 }, yaw: 0, speed: 6, ...kind };
  for (let i = 0; i < 60; i++) {
    c.yaw += 0.02;
    c.pos = { x: c.pos.x + Math.sin(c.yaw) * 0.2, y: 0, z: c.pos.z + Math.cos(c.yaw) * 0.2 };
    views.apply([{ ...c }] as never, i / 30);
  }
  root.updateMatrixWorld(true);
  const wheels: THREE.Object3D[] = [];
  root.traverse((o) => void (o.name.startsWith('steer:') && wheels.push(o)));
  expect(wheels).toHaveLength(2);
  for (const w of wheels) {
    expect(w.rotation.y).toBeGreaterThan(0.15);
    // Still a round wheel standing on the road, out at the side it belongs to.
    const b = new THREE.Box3().setFromObject(w, true);
    expect(b.min.y).toBeGreaterThan(-0.06);
    expect(b.min.y).toBeLessThan(0.06);
    expect(Math.sign(w.position.x)).toBe(w.name === 'steer:1' ? 1 : -1);
  }
});
