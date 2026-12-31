import * as THREE from 'three';
import { elsewhere } from './elsewhere';
import { hits as host } from './hitPass';

/** Where a car was hit, in its own space (left, front), and how deep (0 to 1). */
export type Dent = { x: number; z: number; deep: number };

const v = new THREE.Vector3();
const FRONT = 2.4;
/** The big ones (ambulance, fire engine): how high up the middle of a hit is, and how far it reaches (m). */
const TALL = { y: 0.95, up: 0.45, side: 0.95 };
/**
 * Their creases are wide and the same through every layer: glass, frame and paint lie a finger apart
 * there, and with a finer crumple the paint came out through the windscreen.
 */
const fold = (y: number, along: number) =>
  0.8 + 0.2 * Math.sin(y * 6 + along * 3) * Math.sin(along * 6 + 1.3);

/** The same wobble for the same spot, so the metal creases instead of bulging. */
const crease = (y: number, x: number, z: number) =>
  0.72 + 0.28 * Math.sin(y * 23 + x * 9) * Math.sin(x * 17 + z * 21 + 1.3);

/**
 * Pushes a car's panels in where it was hit. A hit on either end crumples that whole end, deepest at
 * the spot, and shoves the bonnet up; one on a side leaves a bowl. Every mesh keeps its own copy of
 * its shape, so other cars built from the same parts stay straight.
 */
export function dentCar(car: THREE.Object3D, dents: readonly Dent[], big?: { x: number; z: number }): void {
  if (big && elsewhere.dent?.(car, dents, big)) return;
  car.updateMatrixWorld(true);
  const inv = car.matrixWorld.clone().invert();
  car.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || m.userData.noDent) return;
    const to = inv.clone().multiply(m.matrixWorld);
    const geo = bend(m.geometry, to, dents, big);
    if (!geo) return;
    geo.computeBoundingSphere();
    m.geometry = geo;
  });
}

/**
 * One shape of a car, bent: `to` is where it sits on the car. A new shape, or null when none of it was hit. (Unity's own is
 * packages/unity/Assets/Scripts/Cars/Crumple.cs: what changes here changes there. tools/unity/cars/bend.mjs compares them.)
 */
export function bend(
  shape: THREE.BufferGeometry,
  to: THREE.Matrix4,
  dents: readonly Dent[],
  big?: { x: number; z: number },
): THREE.BufferGeometry | null {
  const front = big?.z ?? FRONT;
  const back = to.clone().invert();
  // Its sides are a few large flat sheets: they need corners where the hit was before they can bend.
  const was = big ? finer(shape, to, dents, big) : shape;
  const src = was.getAttribute('position');
  if (!src) return null;
  const ix = was.index?.array;
  if (
    host &&
    !big &&
    src instanceof THREE.BufferAttribute &&
    src.array instanceof Float32Array &&
    !(ix && ix.BYTES_PER_ELEMENT < 2)
  ) {
    // The Unity version bends it in C# (HitHost.cs).
    const [at, to3] = [new Float32Array(src.array.length), new Float32Array(src.array.length)];
    const m = new Float64Array([...to.elements, ...back.elements]);
    const hits = new Float64Array(dents.flatMap((d) => [d.x, d.z, d.deep]));
    if (!host.Bend(src.array, (ix as Uint16Array | undefined) ?? null, m, hits, at, to3)) return null;
    const bent = was.clone();
    bent.setAttribute('position', new THREE.BufferAttribute(at, 3));
    bent.setAttribute('normal', new THREE.BufferAttribute(to3, 3));
    return bent;
  }
  let geo: THREE.BufferGeometry | null = null;
  for (let i = 0; i < src.count; i++) {
    v.fromBufferAttribute(src as THREE.BufferAttribute, i).applyMatrix4(to);
    const [x0, y0, z0] = [v.x, v.y, v.z];
    for (const d of dents) {
      const end = Math.abs(d.z) > front - 0.5 ? Math.sign(d.z) : 0;
      if (end) {
        // How far into the crumple zone (0 at its edge, 1 at the bumper).
        const k = Math.max(0, Math.min(1, (v.z * end - (front - 1.15)) / 1.1));
        // A tall flat front caves in around the bumper, and its top stays up.
        const high = big ? Math.max(0, 1 - (Math.max(0, y0 - TALL.y) / TALL.up) ** 2) : 1;
        if (!k || !high) continue;
        const mid = high * (1 - 0.45 * Math.min(1, Math.abs(v.x - d.x) / 1.1));
        v.z -= end * k * k * 0.52 * d.deep * mid * (big ? fold(y0, x0) : crease(y0, x0, z0));
        // The lid buckles upward, the bumper is pushed down a little.
        if (!big) v.y += k * (1 - k) * (y0 > 0.75 ? 0.75 : -0.08) * d.deep * mid;
      } else {
        const r = big
          ? Math.hypot(v.x - d.x, (v.y - TALL.y) * 0.9, v.z - d.z) / TALL.side
          : Math.hypot(v.x - d.x, (v.y - 0.75) * 0.9, v.z - d.z) / 0.75;
        if (r < 1)
          v.x -=
            Math.sign(d.x) *
            (1 - r * r) *
            (big ? 0.26 : 0.2) *
            d.deep *
            (big ? fold(y0, z0) : crease(y0, x0, z0));
      }
    }
    if (v.x === x0 && v.y === y0 && v.z === z0) continue;
    geo ??= was.clone();
    v.applyMatrix4(back);
    geo.getAttribute('position').setXYZ(i, v.x, v.y, v.z);
  }
  geo?.computeVertexNormals();
  return geo;
}

/** No side of a triangle longer than this (m) near a hit. */
const FINE = 0.24;

/**
 * The same shape with its large triangles near the hits cut into small ones. Whether a side is cut
 * depends only on that side, so two sheets that meet are cut in the same places and no gap opens.
 * Gives the shape itself back when nothing in it is near.
 */
function finer(
  geo: THREE.BufferGeometry,
  to: THREE.Matrix4,
  dents: readonly Dent[],
  big: { x: number; z: number },
): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  if (!pos) return geo;
  const names = Object.keys(geo.attributes);
  const sizes = names.map((n) => geo.getAttribute(n).itemSize);
  // One corner: where it is on the car, then everything the shape knows about it.
  const corner = (i: number): number[] => {
    v.fromBufferAttribute(pos as THREE.BufferAttribute, i).applyMatrix4(to);
    const out = [v.x, v.y, v.z];
    names.forEach((n, k) => {
      const a = geo.getAttribute(n);
      for (let c = 0; c < sizes[k]!; c++) out.push(a.getComponent(i, c));
    });
    return out;
  };
  const near = (x: number, y: number, z: number, pad: number) =>
    dents.some((d) =>
      Math.abs(d.z) > big.z - 0.5
        ? z * Math.sign(d.z) > big.z - 1.3 - pad && y < TALL.y + TALL.up + pad
        : Math.hypot(x - d.x, y - TALL.y, z - d.z) < TALL.side + 0.1 + pad,
    );
  /** How long the side is, if it is to be cut (0 if not). */
  const cut = (a: number[], b: number[]) => {
    const l = Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
    const at = (k: number) => (a[k]! + b[k]!) / 2;
    return l > FINE && near(at(0), at(1), at(2), l / 2) ? l : 0;
  };
  const out: number[][] = [];
  let any = false;
  const split = (a: number[], b: number[], c: number[]): void => {
    const [ab, bc, ca] = [cut(a, b), cut(b, c), cut(c, a)];
    const most = Math.max(ab, bc, ca);
    if (!most) return void out.push(a, b, c);
    any = true;
    // Its longest side first, turned round so that it is always a to b.
    if (most === bc && bc > ab) return split(b, c, a);
    if (most === ca && ca > ab) return split(c, a, b);
    const mid = a.map((x, i) => (x + b[i]!) / 2);
    split(a, mid, c);
    split(mid, b, c);
  };
  const n = geo.index ? geo.index.count : pos.count;
  const at = (i: number) => corner(geo.index ? geo.index.getX(i) : i);
  for (let i = 0; i + 2 < n; i += 3) split(at(i), at(i + 1), at(i + 2));
  if (!any) return geo;
  const made = new THREE.BufferGeometry();
  let from = 3;
  names.forEach((name, k) => {
    const size = sizes[k]!;
    const list = new Float32Array(out.length * size);
    out.forEach((p, i) => list.set(p.slice(from, from + size), i * size));
    made.setAttribute(name, new THREE.BufferAttribute(list, size));
    from += size;
  });
  return made;
}
