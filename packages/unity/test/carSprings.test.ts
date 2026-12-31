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
/** What came off the first car besides (part, state), what the C# says of it to a friend, and what it was told by one. */
let off: [number, number][] = [];
let kept: number[] = [];
/** The first car's wheels, four numbers each, and the rubber on the road. */
let wheels: number[] = [];
/** Its lamps: broken ones, how far the windscreen is cracked and where from, 1 when it brakes. */
let lamps: number[] = [];
const strips: number[] = [];
const put: number[][] = [];
/** What the C# was told about where each car's parts are. */
const shapes: number[][] = [];
/** The first car that came in: the one that crashes. */
let first = -1;

/** Numbers a car (`Cars.Size`), the cars of the last tick, and how often the C# was asked how they sit. */
const SIZE = 103;
let these: number[] = [];
let pictures = 0;
/** What lies on the dash (x, height, turn, tip). */
let slid: number[] = [];
function sits(id: number, to: Float32Array): void {
  to.fill(0);
  to.set(lean);
  to.set([id === first ? bumper : 0, 1, 0.1, 9, 0, 0, 0, 1], 3);
  if (id === first) to.set(wheels, 67);
  if (id === first) to.set(lamps, 83);
  to.set(slid, 87);
  if (id === first) for (const [e, state] of off) to.set([state, 1, 0.1, 9, 0, 0, 0, 1], 3 + e * 8);
}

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
      Shape: (id: number, n: Float32Array) => void (shapes[id] = [...n]),
      Go: (id: number) => void told.push(`go ${id}`),
      Hurt: (id: number, x: number, z: number, deep: number, old: boolean) =>
        void told.push(`hurt ${id} ${x} ${z} ${deep} ${old}`),
      Next(ids: Float32Array, at: Float32Array) {
        these = [...ids];
        told.push(`${ids.join()}: ${at.join()}`);
        return false;
      },
      Picture(_: number, all: Float32Array) {
        pictures++;
        all[0] = strips.length ? 1 : 0;
        these.forEach((id, i) => sits(id, all.subarray(1 + i * SIZE, 1 + (i + 1) * SIZE)));
      },
      Seat: () => 2.1,
      Loose: () => 0,
      Under: () => {},
      Keep: (id: number, to: Float32Array) => void to.fill(0).set(id === first ? kept : []),
      Kerbs: () => {},
      Tyres: (id: number, flats: number, slides: number) => void told.push(`tyres ${id} ${flats} ${slides}`),
      Marks(to: Float32Array) {
        const n = strips.length / 6;
        to.set(strips.splice(0));
        return n;
      },
      Put: (id: number, from: Float32Array) => void put.push([id, ...from]),
    },
  };
});
afterEach(() => {
  elsewhere.cars?.clear();
  told.length = 0;
  lean = [0, 0, 0];
  bumper = 0;
  first = -1;
  off = [];
  kept = [];
  wheels = [];
  lamps = [];
  strips.length = 0;
  put.length = 0;
  elsewhere.room = undefined;
});

const make = (x: number, more: object = {}) =>
  ({ pos: { x, y: 0, z: 0 }, yaw: 0, speed: 0, lights: false, siren: false, police: false, color: 0x6e7378, ...more }) as unknown as Car; // prettier-ignore

/** Two cars that drive for `s` seconds, the first into something at 1 s; a picture every `dt()` seconds. */
async function drive(s: number, dt: () => number, more: object = {}) {
  const { springs } = await import('../bridge/cars');
  const world = {
    t: 0,
    tick: 0,
    level: { id: 'none', solids: [], pieces: [] },
    frames: [] as unknown[],
    incident: { id: 'x' },
    seed: 1,
  };
  springs(() => (world.frames.length ? (world as unknown as World) : null));
  const scene = new THREE.Scene();
  const views = createCarViews(scene);
  const at = (t: number) => [
    make(0, { pos: { x: 0, y: 0, z: Math.min(t, 1) * 12 }, ...(t > 1 ? { dents: [{ x: 0.5, z: 2.4, deep: 0.5 }] } : {}), ...more }), // prettier-ignore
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
  test('what lies on the dash of a patrol car is where the C# says', async () => {
    slid = [0.1, 0.02, 0, 0, 0.3, 0.05, 1, 0.1, 0.45, 0, 0, 0, 0.6, 0, 0, 0];
    const { root } = await drive(1, () => 1 / 30, { police: true });
    slid = [];
    const spots: string[] = [];
    root.traverse((o) => Math.abs(o.position.z - 0.8) < 1e-6 && spots.push(`${o.position.x.toFixed(2)} ${o.position.y.toFixed(2)}`)); // prettier-ignore
    expect(spots).toEqual(['0.10 1.08', '0.30 1.11', '0.45 1.06', '0.60 1.06']);
  });

  test('the C# is asked once a picture for all cars together', async () => {
    pictures = 0;
    await drive(1, () => 1 / 60);
    expect(pictures).toBeGreaterThan(55);
    expect(pictures).toBeLessThan(62);
  });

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

  test('a hubcap and a door come off one wheel and one side only', async () => {
    off = [[2, 2], [7, 1]]; // prettier-ignore
    const { root, cars } = await drive(1.5, () => 1 / 60);
    const caps = (g: THREE.Object3D, k: string) => {
      const sides = new Set<number>();
      g.getObjectByName(k)!.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || m.userData.part !== 'details') return;
        const x = m.geometry.getAttribute('position');
        for (let i = 0; i < x.count; i++) sides.add(Math.sign(x.getX(i)));
      });
      return [...sides].sort();
    };
    expect(caps(cars[0]!, 'road:F')).toEqual([-1]);
    expect(caps(cars[0]!, 'road:B')).toEqual([-1, 1]);
    expect(caps(cars[1]!, 'road:F')).toEqual([-1, 1]);
    const doors = (g: THREE.Object3D) =>
      new Set(g.children.map((o) => o.userData.door as number).filter(Boolean));
    expect([...doors(cars[0]!)]).toEqual([1]);
    expect(doors(cars[1]!).size).toBe(2);
    // The cap is as wide as a cap and sits about its own middle, the door as long as a door and hangs on the car.
    const size = (name: string) => {
      const g = root.children.find((o) => o.name === name)!;
      g.quaternion.identity();
      g.position.set(0, 0, 0);
      return new THREE.Box3().setFromObject(g);
    };
    const door = root.children.find((o) => o.name === 'loose door')!;
    expect(door.position.distanceTo(cars[0]!.position)).toBeLessThan(2);
    const cap = size('loose hubcap');
    expect(cap.max.y).toBeCloseTo(0.22, 1);
    expect(Math.abs(cap.max.z + cap.min.z)).toBeLessThan(0.02);
    expect(Math.abs(cap.max.x) + Math.abs(cap.min.x)).toBeLessThan(0.1);
    const leaf = size('loose door');
    expect(leaf.max.z - leaf.min.z).toBeGreaterThan(1.1);
    expect(leaf.max.z - leaf.min.z).toBeLessThan(1.4);
  });

  test.each([
    ['SUV', { police: true, suv: true }, 7],
    ['ambulance', { ambulance: true, half: { x: 1.06, z: 2.95 } }, 7],
    ['fire engine', { ambulance: true, engine: true, half: { x: 1.15, z: 3.6 } }, 5],
  ])('the %s loses parts of its own size, from where it is told they are', async (_, more, last) => {
    const names = ['bumper', 'bumper', 'hubcap', 'hubcap', 'hubcap', 'hubcap', 'door', 'door'];
    for (let e = 0; e <= last; e++) {
      elsewhere.cars!.clear();
      [first, bumper, off] = [-1, e ? 0 : 2, e ? [[e, 2]] : []];
      const { root } = await drive(1.6, () => 1 / 60, more);
      const g = root.children.filter((o) => o.name === `loose ${names[e]}`);
      expect(g, `part ${e}`).toHaveLength(1);
      g[0]!.quaternion.identity();
      g[0]!.position.set(0, 0, 0);
      const box = new THREE.Box3().setFromObject(g[0]!);
      const size = box.getSize(new THREE.Vector3());
      const n = shapes[first]!;
      // Half sizes: bumpers at 8 and 14, a cap's at 2, a door's at 23.
      const at = e === 0 ? 8 : e === 1 ? 14 : 23;
      const [x, y, z] = e > 1 && e < 6 ? [0.05, n[2]!, n[2]!] : [n[at]!, n[at + 1]!, n[at + 2]!];
      const near = (is: number, half: number, by: number) => expect(Math.abs(is - half * 2), `part ${e} ${is} ${half * 2}`).toBeLessThan(by); // prettier-ignore
      near(size.z, z, 0.3);
      near(size.y, y, 0.3);
      if (e < 2) near(size.x, x, 0.3);
      // And its middle is where the C# turns it about.
      const mid = box.getCenter(new THREE.Vector3());
      expect(Math.abs(mid.y), `middle of ${e}`).toBeLessThan(0.15);
      if (e > 1) expect(Math.abs(mid.z), `middle of ${e}`).toBeLessThan(0.15);
    }
  });

  /** The rubber of one wheel as it is drawn: how low, how high, how far out to both sides. */
  const rubber = (car: THREE.Object3D) => {
    car.updateMatrixWorld(true);
    const box = new THREE.Box3();
    car.getObjectByName('road:F')!.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      const of = m.name === 'flat tyre' || m.userData.part === 'rubber' || m.name.endsWith(':rubber');
      const pos = m.geometry?.getAttribute('position');
      if (!m.isMesh || !of) return;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos!.count; i++) {
        v.fromBufferAttribute(pos!, i).applyMatrix4(m.matrixWorld);
        if (v.x > car.position.x) box.expandByPoint(v);
      }
    });
    return box;
  };
  test.each([
    ['car', {}, 0.12],
    ['SUV', { police: true, suv: true }, 0.12],
    ['ambulance', { ambulance: true, half: { x: 1.06, z: 2.95 } }, 0.13],
    ['fire engine', { ambulance: true, engine: true, half: { x: 1.15, z: 3.6 } }, 0.16],
  ])(
    'a flat tyre of the %s is squashed, then in strips, then gone, and never in the road',
    async (_, more, down) => {
      // Front left: down on it, fresh.
      wheels = [-down + 0.02, -down + 0.02, 1, 0];
      const flat = (await drive(0.6, () => 1 / 60, { flats: 1, ...more })).cars[0]!;
      expect(told.some((l) => l === `tyres ${first} 1 0`)).toBe(true);
      const box = rubber(flat);
      expect(box.min.y).toBeGreaterThan(-0.004);
      expect(box.min.y).toBeLessThan(0.03);
      elsewhere.cars!.clear();
      first = -1;
      wheels = [-down, -down, 12, 0];
      const worn = (await drive(0.6, () => 1 / 60, { flats: 1, ...more })).cars[0]!;
      expect(rubber(worn).min.y).toBeGreaterThan(-0.004);
      elsewhere.cars!.clear();
      first = -1;
      lean = [-down, 0, 0];
      wheels = [-down, -down, 40, 0];
      const gone = (await drive(0.6, () => 1 / 60, { flats: 1, ...more })).cars[0]!;
      expect(rubber(gone).isEmpty()).toBe(true);
      // The steel rim stands on the road, not in it.
      const rim = new THREE.Box3();
      gone.getObjectByName('road:F')!.children[0]!.children[0]!.children.forEach((o) => {
        const m = o as THREE.Mesh;
        if (m.name === 'bare rim') rim.expandByObject(m, true);
      });
      expect(Math.abs(rim.min.y), 'rim').toBeLessThan(0.025);
    },
  );

  test.each([
    ['car', {}],
    ['pickup', { color: 0x6b4a2f }],
    ['SUV', { police: true, suv: true }],
    ['ambulance', { ambulance: true, half: { x: 1.06, z: 2.95 } }],
    ['fire engine', { ambulance: true, engine: true, half: { x: 1.15, z: 3.6 } }],
  ])('the %s breaks one lamp, cracks its windscreen and brakes, and no other car does', async (_, more) => {
    const named = (car: THREE.Object3D, name: string) => {
      const box = new THREE.Box3();
      car.updateMatrixWorld(true);
      const back = car.matrixWorld.clone().invert();
      for (const o of car.children)
        if (o.name === name) box.union(new THREE.Box3().setFromObject(o, true).applyMatrix4(back));
      return box;
    };
    const glow = (car: THREE.Object3D) =>
      Math.max(0, ...car.children.filter((o) => /\btail$/.test(`${o.name} ${o.userData.part ?? ""}`.trim())).map((o) => ((o as THREE.Mesh).material as THREE.MeshToonMaterial).emissiveIntensity)); // prettier-ignore
    lamps = [1, 0.6, 0.3, 1];
    const [hit, other] = (await drive(0.6, () => 1 / 60, more)).cars as [THREE.Object3D, THREE.Object3D];
    const [lamp, cracks] = [named(hit, 'broken lamp'), named(hit, 'cracks')];
    expect(lamp.min.x, 'only on its left').toBeGreaterThan(0.2);
    expect(lamp.min.z, 'in front').toBeGreaterThan(2);
    expect(cracks.isEmpty()).toBe(false);
    expect(cracks.min.y).toBeGreaterThan(0.9);
    expect(cracks.min.z).toBeGreaterThan(0.2);
    expect(glow(hit)).toBeGreaterThan(5);
    expect(glow(other)).toBeLessThan(1);
    expect(named(other, 'broken lamp').isEmpty() && named(other, 'cracks').isEmpty()).toBe(true);
  });

  test('new tyres in place of flat ones are whole again', async () => {
    wheels = [-0.12, -0.12, 40, 0];
    const { views, root } = await drive(0.6, () => 1 / 60, { flats: 1 });
    wheels = [];
    views.apply([make(0), make(5, { color: 1 })], 0.7);
    const car = root.children.find((o) => o.getObjectByName('road:F'))!;
    expect(rubber(car).min.y).toBeCloseTo(0, 1);
  });

  test('a mark on the road is laid where the C# says, darker the harder a tyre slid', async () => {
    strips.push(0, 0, 0, 0.5, 0.2, 0.2, 1, 0, 1, 0.5, 1, 0.4, 2, 0, 2, 0.5, -1, 0.2);
    const { root } = await drive(0.1, () => 1 / 60);
    const count = (n: string) => (root.getObjectByName(n) as THREE.InstancedMesh).count;
    expect(count('skidMarks')).toBe(4);
    expect(count('lawnRuts')).toBe(1);
    const m = new THREE.Matrix4();
    (root.getObjectByName('skidMarks') as THREE.InstancedMesh).getMatrixAt(3, m);
    expect(new THREE.Vector3().setFromMatrixPosition(m).x).toBeCloseTo(1, 5);
    expect(new THREE.Vector3().setFromMatrixScale(m).x).toBeCloseTo(2, 5);
  });

  test('a game that stood still for a while goes on with the same cars, and with what hangs on them', async () => {
    bumper = 1;
    let i = 0;
    // One picture comes 0.9 s after the last, over the crash; one 2.5 s.
    const { root } = await drive(8, () => (++i === 40 ? 0.9 : i === 90 ? 2.5 : 1 / 60));
    expect(told.filter((l) => l.startsWith('come'))).toHaveLength(2);
    expect(told.filter((l) => l.startsWith('go'))).toHaveLength(0);
    // The dent came in as a new one: an old one takes the bumper right off.
    expect(told.filter((l) => l.startsWith('hurt')).map((l) => l.split(' ').at(-1))).toEqual(['false']);
    expect(root.children.filter((o) => o.name === 'loose bumper' && o.visible)).toHaveLength(1);
  });

  test('how far a flat tyre went is told now and then, and to whoever says less', async () => {
    kept = [...Array<number>(96).fill(0), 30, 0, 0, 0];
    wheels = [-0.12, -0.12, 30, 0];
    const sent: { at: number[][] }[] = [];
    const all = [{ id: 'a', seat: 0 }, { id: 'b', seat: 1 }]; // prettier-ignore
    elsewhere.room = () => ({ me: 0, all, tell: (_, data) => void sent.push(data as never) });
    await drive(8, () => 1 / 60, { flats: 1 });
    expect(sent).toHaveLength(2);
    expect(sent[0]!.at[0]!.slice(98)).toEqual([30, 0, 0, 0]);
    sent.length = 0;
    elsewhere.cars!.clear();
    first = -1;
    elsewhere.room = () => ({ me: 1, all, tell: (_, data) => void sent.push(data as never) });
    const from = (ran: number) => ({ cars: 'x 1', seat: 0, t: 0.5, at: [[0, 6, ...Array<number>(96).fill(0), ran, 0, 0, 0]] }); // prettier-ignore
    elsewhere.heard!(from(12));
    await drive(1, () => 1 / 60, { flats: 1 });
    expect(put).toHaveLength(0);
    expect(sent[0]!.at[0]!.slice(98)).toEqual([30, 0, 0, 0]);
    elsewhere.cars!.clear();
    first = -1;
    elsewhere.heard!(from(50));
    await drive(1, () => 1 / 60, { flats: 1 });
    expect(put[0]!.slice(97)).toEqual([50, 0, 0, 0]);
  });

  test('a friend who joins late is told what came off, and puts it there; nonsense is ignored', async () => {
    const part = (e: number, ...v: number[]) => [...Array<number>(e * 12).fill(0), ...v, ...Array<number>((8 - e) * 12 - v.length + 4).fill(0)]; // prettier-ignore
    const lies = part(2, 2, 1, 0, 0, 0, 1.5, 0.01, 9, 0, 0, 0, 1);
    kept = lies;
    const sent: [string, unknown][] = [];
    let looks = 0;
    const all = [{ id: 'a', seat: 0 }, { id: 'b', seat: 1 }]; // prettier-ignore
    elsewhere.room = () => ({
      me: 0,
      all: ++looks > 60 ? [...all, { id: 'late', seat: 2 }] : all,
      tell: (to, data) => void sent.push([to, data]),
    });
    await drive(3, () => 1 / 60);
    const [, message] = sent.find(([to]) => to === 'late')!;
    // (Whoever was there all along hears once where it came to rest.)
    expect(sent.filter(([to]) => to === 'b')).toHaveLength(1);

    elsewhere.cars!.clear();
    first = -1;
    kept = part(2, 3, 1);
    elsewhere.room = () => ({ me: 2, all: [...all, { id: 'late', seat: 2 }], tell: () => {} });
    for (const bad of [
      { cars: 1 },
      { cars: 'x' },
      { ...(message as object), at: [[1, 2], 'x', null, Array(102).fill(NaN)] },
    ])
      // prettier-ignore
      elsewhere.heard!(bad);
    expect(elsewhere.heard!({ something: 'else' })).toBe(false);
    expect(elsewhere.heard!(JSON.parse(JSON.stringify(message)))).toBe(true);
    await drive(3, () => 1 / 60);
    expect(put).toHaveLength(1);
    expect(put[0]!.slice(0, 1)).toEqual([first]);
    put[0]!.slice(1).forEach((v, i) => expect(v).toBeCloseTo(lies[i]!, 4));
  });
});
