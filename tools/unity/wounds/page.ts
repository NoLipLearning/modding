/** What compare.mjs runs beside the C#: the browser's own blood and wounds, with the Unity version's flying things under it. */
import { Canvas, ORDERS, words } from '../../../packages/unity/bridge/page';
import * as THREE from 'three';
import { createGore, type Gore } from '../../../packages/client/src/render/gore';
import { setTerrain } from '../../../packages/client/src/render/terrain';
import { flecks } from '../../../packages/unity/bridge/flecks';

type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const g = globalThis as Any;
// The dice of Town/Js.cs.
let dice = 1;
g.seed = (s: number) => void (dice = s >>> 0);
Math.random = () => {
  dice = (dice + 0x6d2b79f5) >>> 0;
  let t = dice;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

let gore: Gore;
let scene: THREE.Scene;
let level: THREE.Object3D;
let much = 1;
let eye: THREE.Vector3 | null = null;
let boxes: Any[] = [];
const people = new Map<string, Any>();
const told: string[] = [];
const n4 = (...a: number[]) => a.map((x) => (Math.round(x * 1e4) / 1e4 + 0).toFixed(4)).join(' ');

g.start = (json: string): void => {
  const s = JSON.parse(json) as Any;
  setTerrain(s.level);
  flecks();
  scene = new THREE.Scene();
  level = new THREE.Group();
  boxes = s.boxes;
  for (const m of s.meshes as Any[]) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.at), 3));
    if (m.corners) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m.corners), 3));
    const mat = new THREE.MeshToonMaterial({
      color: m.color,
      vertexColors: !!m.corners,
      transparent: !!m.see,
    });
    const mesh = m.copies ? new THREE.InstancedMesh(geo, mat, m.copies.length) : new THREE.Mesh(geo, mat);
    if (m.copies)
      (m.copies as Any[]).forEach((c, i) => {
        (mesh as THREE.InstancedMesh).setMatrixAt(i, new THREE.Matrix4().makeTranslation(c.x, c.y, c.z));
        (mesh as THREE.InstancedMesh).setColorAt(i, new THREE.Color(c.color));
      });
    if (m.part) mesh.userData.part = m.part;
    mesh.name = m.name;
    if (m.car !== undefined) {
      const car = new THREE.Group();
      car.userData.car = { paint: m.car };
      car.position.set(4, 0, 0);
      car.rotation.y = 0.4;
      car.add(mesh);
      level.add(car);
    } else level.add(mesh);
  }
  scene.add(level);
  for (const p of s.people as Any[]) {
    const pivots: Record<string, THREE.Object3D> = {};
    for (const j of p.joints as Any[]) {
      const o = new THREE.Group();
      o.position.fromArray(j.at);
      o.quaternion.fromArray(j.turn);
      o.scale.fromArray(j.scale);
      (j.parent ? pivots[j.parent]! : scene).add(o);
      pivots[j.name] = o;
    }
    const say = (...a: unknown[]) => void told.push([p.name, ...a].join(' '));
    people.set(p.name, {
      root: pivots.root,
      pivots,
      look: () => p.look,
      sculptShown: () => true,
      partHit: (n: string) => (n === 'elbowR' ? 'handR' : n),
      setClock: (t: number) => say('clock', n4(t)),
      probe: (n: string, from: THREE.Vector3, d: THREE.Vector3) =>
        n === 'hipL'
          ? { enter: null, exit: null }
          : { enter: from.clone().addScaledVector(d, 0.1), exit: from.clone().addScaledVector(d, 0.4) },
      carve: (n: string, at: THREE.Vector3, r: number, seed: number, later: boolean) =>
        say('carve', n, n4(at.x, at.y, at.z, r), seed >>> 0, !!later),
      pierce: (at: Any, d: Any, a: number, b: number) =>
        say('pierce', n4(at.x, at.y, at.z, d.x, d.y, d.z, a, b)),
      shotHand: (s: string, at: THREE.Vector3, d: THREE.Vector3) =>
        say('hand', s, n4(at.x, at.y, at.z, d.x, d.y, d.z)),
      colorAt: (n: string) => (n === 'neck' ? 0x123456 : undefined),
      heal: () => say('heal'),
      bent: (_o: unknown, at: THREE.Vector3) => at.clone(),
    });
  }
  scene.updateMatrixWorld(true);
  gore = createGore(scene, () => much, () => level, () => boxes as never, () => eye); // prettier-ignore
};
g.set = (amount: number, x: number, y: number, z: number) => {
  much = amount;
  eye = new THREE.Vector3(x, y, z);
};
g.event = (json: string, who: string, particles: boolean) =>
  gore.applyEvent(JSON.parse(json), people.get(who) as never, particles);
g.update = (dt: number) => gore.update(dt);
g.reset = () => gore.reset();
g.mend = (who: string) => gore.mend(people.get(who) as never);

const WORDY = new Set(['fillStyle', 'strokeStyle', 'lineCap', 'lineJoin']);
function orders(c: Canvas): (number | string)[] {
  const out: (number | string)[] = [];
  const o = c.orders;
  for (let i = 0; i < o.length;) {
    const name = ORDERS[o[i]!]!;
    const n = o[i + 1]!;
    const a: (number | string)[] = o.slice(i + 2, i + 2 + n);
    if (WORDY.has(name) && n) {
      if ((a[0] as number) >= 0) a[0] = words[a[0] as number]!;
      else for (let k = 2 - (a[0] as number); k < n; k += 2) a[k] = words[a[k] as number]!;
    }
    out.push(name, ...a);
    i += 2 + n;
  }
  return out;
}

/** Everything seen in the scene, a line for each thing, and its numbers. */
g.picture = (): string => {
  scene.updateMatrixWorld(true);
  const things: Any[] = [];
  const walk = (o: Any) => {
    if (o.name === 'lumps' || !o.visible) return;
    if (o.isMesh || o.isLine) {
      const m = o.material;
      const many = o.isInstancedMesh ? Math.min(o.count, o.instanceMatrix.count) : -1;
      things.push({
        many,
        at: [...o.matrixWorld.elements],
        all: many < 0 ? null : [...o.instanceMatrix.array.slice(0, many * 16)],
        colors: many < 0 || !o.instanceColor ? null : [...o.instanceColor.array.slice(0, many * 3)],
        shape: [...o.geometry.attributes.position.array],
        mat: [m.color.r, m.color.g, m.color.b, m.emissive?.r ?? 0, m.emissiveIntensity ?? 1, m.opacity, +m.transparent, +m.depthWrite, +m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits, m.side, +(m.fog !== false), o.renderOrder, +o.castShadow, +o.receiveShadow], // prettier-ignore
        map: m.map ? orders(m.map.image as Canvas) : null,
      });
    }
    for (const c of o.children) walk(c);
  };
  scene.children.forEach(walk);
  return JSON.stringify({
    things,
    told: told.splice(0),
    lens: [...gore.lens],
    count: gore.count(),
    aiding: gore.aiding(),
  });
};
