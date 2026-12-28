import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import type { World } from '@ci/sim';
import { createCarViews } from '../../client/src/render/carViews';
import { elsewhere } from '../../client/src/render/elsewhere';

// The Unity version's cars (packages/unity/bridge/cars.ts), with a stand-in for the C# (which has its own check:
// tools/unity/cars): what it is told, and what is done with what it says.
type Car = World['cars'][number];
const told: string[] = [];
let lean = [0, 0, 0];
let bumper = 0;
/** The first car that came in: the one that crashes. */
let first = -1;

beforeAll(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  const canvas = () => ({ width: 0, height: 0, getContext: () => g });
  vi.stubGlobal('document', { createElement: canvas, createElementNS: canvas });
  (globalThis as unknown as { hosts: unknown }).hosts = {
    cars: {
      Room: () => void told.push('room'),
      Come(id: number) {
        if (first < 0) first = id;
        told.push(`come ${id}`);
      },
      Go: (id: number) => void told.push(`go ${id}`),
      Hurt: (id: number, x: number, z: number, deep: number, old: boolean) =>
        void told.push(`hurt ${id} ${x} ${z} ${deep} ${old}`),
      Next: (ids: Float32Array, at: Float32Array) => void told.push(`${ids.join()}: ${at.join()}`),
      Sits(id: number, __: number, to: Float32Array) {
        to.fill(0);
        to.set(lean);
        to.set([id === first ? bumper : 0, 1, 0.1, 9, 0, 0, 0, 1], 3);
      },
      Seat: () => 2.1,
    },
  };
});
afterEach(() => {
  elsewhere.cars?.clear();
  told.length = 0;
  lean = [0, 0, 0];
  bumper = 0;
  first = -1;
});

const make = (x: number, more: object = {}) =>
  ({ pos: { x, y: 0, z: 0 }, yaw: 0, speed: 0, lights: false, siren: false, police: false, color: 0x6e7378, ...more }) as unknown as Car; // prettier-ignore

/** Two cars that drive for `s` seconds, the first into something at 1 s; a picture every `dt()` seconds. */
async function drive(s: number, dt: () => number) {
  const { springs } = await import('../bridge/cars');
  const world = { t: 0, tick: 0, level: { id: 'none', solids: [], pieces: [] }, frames: [] as unknown[] };
  springs(() => (world.frames.length ? (world as unknown as World) : null));
  const scene = new THREE.Scene();
  const views = createCarViews(scene);
  const at = (t: number) => [
    make(0, { pos: { x: 0, y: 0, z: Math.min(t, 1) * 12 }, ...(t > 1 ? { dents: [{ x: 0.5, z: 2.4, deep: 0.5 }] } : {}) }), // prettier-ignore
    make(5, { pos: { x: 5, y: 0, z: t * 8 }, color: 1 }),
  ];
  let n = 0;
  for (let now = 0; now < s; now += dt()) {
    while (n / 30 < now + 1 / 30) {
      world.t = n / 30;
      world.frames.push({ t: n / 30, cars: at(n / 30) });
      if (world.frames.length > 8) world.frames.shift();
      n++;
    }
    views.apply(at(now) as never, now);
  }
  const root = scene.children[0]!;
  return { views, root, cars: root.children.filter((o) => o.getObjectByName('road:F')) };
}
vi.mock('@ci/shared', async (real) => ({
  ...(await real<object>()),
  levelGeometry: () => ({ colliders: [] }),
}));

describe('cars on the C# springs of the Unity version', () => {
  test('two players whose computers draw at a different pace tell it exactly the same', async () => {
    await drive(3, () => 1 / 144);
    const fast = told.filter((l) => l !== 'room').map((l) => l.replace(/^go.*/, ''));
    elsewhere.cars!.clear();
    told.length = 0;
    let i = 0;
    await drive(3, () => [0.011, 0.05, 0.03, 0.12][i++ % 4]!);
    // (A car's number goes on counting from one call to the next.)
    const plain = (l: string[]) =>
      l.filter((x) => /:|hurt/.test(x)).map((x) => x.replace(/^(hurt )?[\d,]+/, '$1'));
    const [a, b] = [plain(fast), plain(told)];
    const same = Math.min(a.length, b.length);
    expect(same).toBeGreaterThan(80);
    expect(b.slice(0, same)).toEqual(a.slice(0, same));
    expect(a.filter((l) => l.startsWith('hurt'))).toHaveLength(1);
  });

  test('the body rocks, the wheels and the shadow stay on the road, and only a thrown up tail lifts its wheels', async () => {
    lean = [0, 0.05, 0.03];
    const car = (await drive(0.5, () => 1 / 60)).cars[0]!;
    car.updateMatrixWorld(true);
    for (const k of ['road:F', 'road:B']) {
      const road = car.getObjectByName(k)!;
      const up = new THREE.Vector3(0, 1, 0).transformDirection(road.matrixWorld);
      expect(up.y).toBeCloseTo(1, 6);
      expect(new THREE.Vector3().setFromMatrixPosition(road.children[0]!.matrixWorld).y).toBeCloseTo(0.34, 2);
    }
    expect(new THREE.Vector3(0, 0, 0).setFromMatrixPosition(car.getObjectByName('shade')!.matrixWorld).y).toBeCloseTo(0.015, 4); // prettier-ignore
    expect(car.rotation.x).toBeCloseTo(0.05, 6);
  });

  test('a bumper that tears is one thing: it goes from the car, and other cars of that shape keep theirs', async () => {
    bumper = 1;
    const { views, root, cars } = await drive(1.5, () => 1 / 60);
    const front = (g: THREE.Object3D) => {
      let most = -9;
      for (const m of g.children as THREE.Mesh[])
        if (m.userData.part === 'bumper') {
          m.geometry.computeBoundingBox();
          most = Math.max(most, m.geometry.boundingBox!.max.z);
        }
      return most;
    };
    expect(front(cars[0]!)).toBeLessThan(0);
    expect(front(cars[1]!)).toBeGreaterThan(2);
    const loose = root.children.filter((o) => o.name === 'loose bumper');
    expect(loose).toHaveLength(1);
    expect(loose[0]!.children.length).toBeGreaterThan(0);
    // Not there any more once the cars are cleared.
    views.clear();
    expect(root.children.some((o) => o.name === 'loose bumper')).toBe(false);
  });
});
