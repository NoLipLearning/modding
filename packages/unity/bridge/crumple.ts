/**
 * The metal of an ambulance or a fire engine, pushed in where it was hit, in C# (Assets/Scripts/Cars/Crumple.cs,
 * `globalThis.hosts.crumple`): the same sums as `bend` in render/dents.ts, on a thread of its own. In the engine's
 * JavaScript a crash of theirs held the picture up. Without `hosts.crumple` dents.ts does it. Ordinary cars stay with
 * dents.ts: they are so small that handing them over takes longer than bending them.
 */
import * as THREE from 'three';
import { bend, type Dent } from '../../client/src/render/dents';
import { elsewhere } from '../../client/src/render/elsewhere';

type Crash = {
  Add(
    places: Float32Array,
    triangles: Uint16Array | Uint32Array | null,
    at: Float64Array,
    back: Float64Array,
    dents: Float32Array,
    halfZ: number,
  ): void;
  Has(all: Float32Array, size: number): void;
  Go(): void;
  Wait(): boolean;
  Corners(shape: number): number;
  Take(shape: number, which: number, to: Float32Array): void;
};
type List = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
type Big = { x: number; z: number };
type Part = { mesh: THREE.Mesh; was: THREE.BufferGeometry; to: THREE.Matrix4; names: string[] };
type Job = {
  car: THREE.Object3D;
  crash: Crash;
  parts: Part[];
  dents: readonly Dent[];
  big: Big;
  left: number;
};

/** So many pictures after the hit the new metal is there: always as many, so that a film of it comes out the same. */
const LATER = 4;
let jobs: Job[] = [];

/** All of it as plain numbers, whatever it is kept as. */
function plain(a: List): Float32Array {
  if (a instanceof THREE.BufferAttribute && a.array instanceof Float32Array) return a.array;
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < out.length; i++) out[i] = a.getComponent(Math.floor(i / a.itemSize), i % a.itemSize);
  return out;
}

const box = new THREE.Box3();
/** Could a hit reach it? Its box on the car against where dents.ts bends and cuts, with a little to spare. */
function near(shape: THREE.BufferGeometry, to: THREE.Matrix4, dents: readonly Dent[], big: Big): boolean {
  if (!shape.boundingBox) shape.computeBoundingBox();
  box.copy(shape.boundingBox!).applyMatrix4(to);
  return dents.some((d) => {
    if (Math.abs(d.z) > big.z - 0.5) return (d.z > 0 ? box.max.z : -box.min.z) > big.z - 1.3;
    return box.distanceToPoint(new THREE.Vector3(d.x, 0.95, d.z)) < 1.2;
  });
}

function begin(crash: Crash, car: THREE.Object3D, dents: readonly Dent[], big: Big): Job {
  car.updateMatrixWorld(true);
  const inv = car.matrixWorld.clone().invert();
  const hits = new Float32Array(dents.flatMap((d) => [d.x, d.z, d.deep]));
  const parts: Part[] = [];
  car.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (o as THREE.InstancedMesh).isInstancedMesh || mesh.userData.noDent) return;
    const was = mesh.geometry;
    const to = inv.clone().multiply(mesh.matrixWorld);
    if (!was.getAttribute('position') || !near(was, to, dents, big)) return;
    const names = Object.keys(was.attributes).filter((n) => n !== 'position');
    crash.Add(
      plain(was.getAttribute('position') as List),
      (was.index?.array ?? null) as Uint16Array | Uint32Array | null,
      new Float64Array(to.elements),
      new Float64Array(to.clone().invert().elements),
      hits,
      big.z,
    );
    for (const n of names) crash.Has(plain(was.getAttribute(n) as List), was.getAttribute(n).itemSize);
    parts.push({ mesh, was, to, names });
  });
  crash.Go();
  return { car, crash, parts, dents, big, left: LATER };
}

function finish(j: Job): void {
  const well = j.crash.Wait();
  j.parts.forEach(({ mesh, was, to, names }, i) => {
    let geo: THREE.BufferGeometry | null = null;
    if (!well || mesh.geometry !== was) geo = bend(mesh.geometry, to, j.dents, j.big);
    else {
      const n = j.crash.Corners(i);
      if (!n) return;
      const take = (which: number, size: number) => {
        const all = new Float32Array(Math.abs(n) * size);
        j.crash.Take(i, which, all);
        return new THREE.BufferAttribute(all, size);
      };
      // Cut finer it has other corners, all of it new; otherwise only its places and normals are.
      geo = n < 0 ? new THREE.BufferGeometry() : was.clone();
      geo.setAttribute('position', take(0, 3));
      if (n < 0)
        names.forEach((name, k) => geo!.setAttribute(name, take(k + 1, was.getAttribute(name).itemSize)));
      geo.setAttribute('normal', take(n < 0 ? names.length + 1 : 1, 3));
      geo.boundingBox = null;
    }
    if (!geo) return;
    geo.computeBoundingSphere();
    mesh.geometry = geo;
  });
}

/** Another picture: puts on what is due. `all` puts on everything at once. */
export function crumpled(all = false): void {
  if (!jobs.length) return;
  const due = jobs.filter((j) => all || --j.left <= 0);
  jobs = jobs.filter((j) => !due.includes(j));
  due.forEach(finish);
}

/** Is this one's new metal still on its way? */
export const crumpling = (car: THREE.Object3D): boolean => jobs.some((j) => j.car === car);

export function crumples(): void {
  const host = (globalThis as { hosts?: { crumple?: { Crash(): Crash } } }).hosts?.crumple;
  if (!host) return;
  elsewhere.dent = (car, dents, big) => {
    // Hit again before the last hit shows: that one first.
    const before = jobs.filter((j) => j.car === car);
    jobs = jobs.filter((j) => j.car !== car);
    before.forEach(finish);
    jobs.push(begin(host.Crash(), car, dents, big));
    return true;
  };
  // One hit on a box that nobody sees, so that the engine has all of this ready before the first real one.
  const box = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 6)));
  elsewhere.dent(box, [{ x: 0, z: 3, deep: 1 }], { x: 1, z: 3 });
}
