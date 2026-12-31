/** What compare.mjs runs in Unity's JavaScript engine: every vehicle through the real bridge, beside the browser's own. */
import * as THREE from 'three';
import { ambulanceParts, backDoor, cabDoor } from '../../../packages/client/src/render/ambulanceShape';
import { GURNEY_PARTS } from '../../../packages/client/src/render/ambulance';
import { shapesOf, type Axle, type Shapes } from '../../../packages/client/src/render/carKit';
import { buildCar } from '../../../packages/client/src/render/car';
import { carGeometry, type CarType } from '../../../packages/client/src/render/carShapes';
import { createDashStuff } from '../../../packages/client/src/render/dashStuff';
import { elsewhere } from '../../../packages/client/src/render/elsewhere';
import { engineParts } from '../../../packages/client/src/render/fireEngineShape';
import { vehicles } from '../../../packages/unity/bridge/vehicles';

const g = globalThis as unknown as { hosts?: { vehicles?: unknown; Names?: () => string }; said?: string };
vehicles();
const asked = elsewhere.vehicle;
const theirs = asked && ((name: string) => (left.delete(name), asked(name)));
elsewhere.vehicle = undefined;
const said: string[] = [];
let shapes = 0;
let corners = 0;
let wrong = 0;
const most = [0, 0, 0];
const tell = (s: string) => {
  wrong++;
  said.push(s);
};
const names = (s: Shapes) => [...Object.keys(s.parts), ...s.axles.map((a) => `axle ${a.key}`)].join();
const left = new Set(g.hosts?.vehicles ? (g.hosts.Names?.() ?? '').split('\n') : []);

function check(name: string, parts: Record<string, THREE.BufferGeometry>, axles: Axle[] = []): void {
  const t = theirs?.(name);
  if (!t) return tell(`${name}: not in C#`);
  if (names({ parts, axles }) !== names(t))
    tell(`${name}: other parts\n  TypeScript ${names({ parts, axles })}\n  C#         ${names(t)}`);
  axles.forEach((a, i) => {
    if (!(Math.abs(t.axles[i]!.r - a.r) + Math.abs(t.axles[i]!.z - a.z) < 1e-6))
      tell(`${name}: axle ${a.key}`);
  });
  for (const [key, geo] of Object.entries(parts)) {
    if (!t.parts[key]) continue;
    shapes++;
    corners += geo.getAttribute('position').count;
    ['position', 'normal', 'uv'].forEach((what, w) => {
      const { array: a, itemSize } = geo.getAttribute(what);
      const b = t.parts[key]!.getAttribute(what).array;
      if (a.length !== b.length)
        return tell(`${name}/${key}: ${b.length / itemSize} corners, not ${a.length / itemSize}`);
      let off = 0;
      let first = -1;
      for (let i = 0; i < a.length; i++) {
        const d = Math.abs(a[i]! - b[i]!);
        if (!(d <= 1e-5) && first < 0) first = i;
        off = Math.max(off, d);
      }
      most[w] = Math.max(most[w]!, off);
      if (first >= 0)
        tell(`${name}/${key}: ${what} off by ${off}, first at corner ${Math.floor(first / itemSize)}`);
    });
  }
}
const all = (name: string, s: Shapes) => check(name, s.parts, s.axles);

for (const type of ['sedan', 'hatch', 'pickup', 'workTruck', 'patrolSuv'] satisfies CarType[])
  for (const police of [false, true]) {
    const name = `${type}${police ? ' police' : ''}`;
    const c = carGeometry(type, police);
    check(`car ${name}`, c.body, c.axles);
    check(`door ${name}`, c.door);
    if (c.rearDoor && !police) check('rear door patrolSuv', c.rearDoor);
  }
all('ambulance', shapesOf('', ambulanceParts));
for (const s of [1, -1] as const) {
  all(
    `ambulance back ${s}`,
    shapesOf('', (k) => backDoor(k, s)),
  );
  all(
    `ambulance cab ${s}`,
    shapesOf('', (k) => cabDoor(k, s)),
  );
}
all('fire engine', shapesOf('', engineParts));
for (const [name, draw] of Object.entries(GURNEY_PARTS)) all(`gurney ${name}`, shapesOf('', draw));

// ---- whole cars with all that is in them, built both ways: the same triangles in the same material, in whatever order ----

/** Every triangle of it in its own space: three corners with normal and picture place, by what its material looks like. */
function triangles(o: THREE.Object3D): Map<string, number[][]> {
  o.updateMatrixWorld(true);
  const all = new Map<string, number[][]>();
  const v = new THREE.Vector3();
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshToonMaterial;
    const look = [mat.color.getHexString(), mat.opacity, mat.map?.uuid, mat.emissiveMap?.uuid, mat.emissive?.getHexString(), m.castShadow].join(' '); // prettier-ignore
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    const turn = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    const [p, n, uv] = ['position', 'normal', 'uv'].map((a) => geo.getAttribute(a) as THREE.BufferAttribute);
    const list = all.get(look) ?? [];
    all.set(look, list);
    for (let i = 0; i < p!.count; i += 3)
      list.push(
        [0, 1, 2].flatMap((c) => [
          ...v.fromBufferAttribute(p!, i + c).applyMatrix4(m.matrixWorld).toArray(), // prettier-ignore
          ...v.fromBufferAttribute(n!, i + c).applyMatrix3(turn).normalize().toArray(), // prettier-ignore
          ...[uv!.getX(i + c), uv!.getY(i + c)],
        ]),
      );
  });
  return all;
}
const CELL = 0.01;
const middle = (t: number[]) => [0, 1, 2].map((a) => (t[a]! + t[a + 8]! + t[a + 16]!) / 3 / CELL);
function both(name: string, build: (into: THREE.Object3D) => void): void {
  const [a, b] = [undefined, theirs].map((how) => {
    elsewhere.vehicle = how;
    const g = new THREE.Group();
    build(g);
    let meshes = 0;
    g.traverse((o) => void (meshes += +!!(o as THREE.Mesh).isMesh));
    return { all: triangles(g), meshes };
  }) as [{ all: Map<string, number[][]>; meshes: number }, { all: Map<string, number[][]>; meshes: number }];
  elsewhere.vehicle = undefined;
  if ([...a.all.keys()].sort().join() !== [...b.all.keys()].sort().join()) tell(`${name}: other materials`);
  let n = 0;
  for (const [look, list] of a.all) {
    n += list.length;
    const cells = new Map<string, number[][]>();
    for (const t of b.all.get(look) ?? []) {
      const at = middle(t).map(Math.floor).join();
      cells.set(at, [...(cells.get(at) ?? []), t]);
    }
    let missing = Math.abs(list.length - (b.all.get(look)?.length ?? 0));
    for (const t of list) {
      const m = middle(t);
      const found = [0, 1, 2, 3, 4, 5, 6, 7].some((c) => {
        const cell = cells.get(m.map((x, i) => Math.floor(x + (c & (1 << i) ? 1e-3 : -1e-3))).join());
        const i = cell?.findIndex((o) => o.every((x, j) => Math.abs(x - t[j]!) < 1e-5)) ?? -1;
        if (i >= 0) cell!.splice(i, 1);
        return i >= 0;
      });
      if (!found) missing++;
    }
    if (missing) tell(`${name}: ${missing} of ${list.length} triangles differ in ${look}`);
  }
  said.push(`${name}: ${n} triangles, ${a.meshes} meshes before, ${b.meshes} now`);
}
if (theirs) {
  const at = { x: 0, y: 0, z: 0 };
  const show = (g: THREE.Object3D) => g.traverse((o) => void (o.visible = true));
  both(
    'patrol car',
    (g) => (buildCar(at, { color: 0xffffff, police: true, door: true, plate: 'HC-0012' }, g), show(g)),
  );
  both(
    'patrol SUV',
    (g) => void buildCar(at, { color: 0xffffff, police: true, door: true, type: 'patrolSuv' }, g),
  );
  both('things on the dash', (g) => void createDashStuff(g));
  // (What lies about in them follows from the plate: between them these have everything.)
  for (let i = 0; i < 24; i++)
    both(`car ${i}`, (g) => void buildCar(at, { color: 0x335577, plate: `AB-${i * 137}`, type: i % 3 ? 'sedan' : 'pickup' }, g)); // prettier-ignore
}
for (const name of left) tell(`${name}: only in C#`);
said.push(`${shapes} shapes, ${corners} corners; the most any is off: place ${most[0]}, normal ${most[1]}, picture ${most[2]}`); // prettier-ignore
said.push(wrong ? `${wrong} wrong` : 'All the same.');
g.said = said.join('\n');
