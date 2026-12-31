import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { elsewhere } from './elsewhere';
import { mesh, std } from './materials';

/** A pair of wheels that turns: its parts are kept under `key:material`, its middle is `r` up and at `z`. */
export type Axle = { key: string; r: number; z: number };

/**
 * A bag of baked parts, merged per material key: a car is built from a handful of merged meshes
 * (one per material) instead of a few hundred boxes, and the merged geometry is shared by every
 * car of the same type.
 */
export class Kit {
  readonly parts = new Map<string, THREE.BufferGeometry[]>();

  readonly axles: Axle[] = [];
  private on = '';

  /** Whatever `draw` adds belongs to a pair of wheels and turns with them (wheels.ts). */
  axle(a: Axle, draw: () => void): void {
    if (!this.axles.some((o) => o.key === a.key)) this.axles.push(a);
    this.on = `${a.key}:`;
    draw();
    this.on = '';
  }

  /** Whatever `draw` adds goes where the bumper goes, should that ever come off: kept under `N:material`. */
  bumper(draw: () => void): void {
    this.on = 'N:';
    draw();
    this.on = '';
  }

  put(key: string, geo: THREE.BufferGeometry, m?: THREE.Matrix4): void {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    if (m) g.applyMatrix4(m);
    // Only what the toon material reads, so every part merges.
    for (const name of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    g = g.clone();
    const at = this.on + key;
    let list = this.parts.get(at);
    if (!list) this.parts.set(at, (list = []));
    list.push(g);
  }

  xf(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    );
  }

  box(
    key: string,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    this.put(key, new THREE.BoxGeometry(w, h, d), this.xf(x, y, z, rx, ry, rz));
  }

  /** A cylinder whose axis runs along x (a wheel) unless `rz` says otherwise. */
  cyl(
    key: string,
    r: number,
    h: number,
    seg: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = Math.PI / 2,
  ): void {
    this.put(key, new THREE.CylinderGeometry(r, r, h, seg), this.xf(x, y, z, rx, ry, rz));
  }

  /** A box from point `a` to point `b` (pillars). */
  strut(key: string, a: THREE.Vector3, b: THREE.Vector3, w: number, d: number): void {
    const dir = b.clone().sub(a);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
    const m = new THREE.Matrix4().compose(
      a.clone().add(b).multiplyScalar(0.5),
      q,
      new THREE.Vector3(1, 1, 1),
    );
    this.put(key, new THREE.BoxGeometry(w, d, len), m);
  }

  /** A flat four-sided face, wound so it faces the way `out` points (no double-sided material needed). */
  quad(
    key: string,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    out: THREE.Vector3,
  ): void {
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const pts = n.dot(out) >= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        pts.flatMap((p) => [p.x, p.y, p.z]),
        3,
      ),
    );
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2));
    g.computeVertexNormals();
    this.put(key, g);
  }

  /** The merged geometry for each material key. */
  build(): Record<string, THREE.BufferGeometry> {
    const out: Record<string, THREE.BufferGeometry> = {};
    for (const [k, list] of this.parts) {
      const g = mergeGeometries(list, false);
      for (const p of list) p.dispose();
      if (g) out[k] = g;
    }
    this.parts.clear();
    return out;
  }
}

/** The merged shapes of a vehicle, or of a part of one, one per material key, and its wheels. */
export type Shapes = { parts: Record<string, THREE.BufferGeometry>; axles: Axle[] };

/** `name` as the Unity version makes it (Assets/Scripts/Cars/Models/Vehicles.cs has the names), or as `draw` does. */
export function shapesOf(name: string, draw: (k: Kit) => void): Shapes {
  const theirs = elsewhere.vehicle?.(name);
  if (theirs) return theirs;
  const k = new Kit();
  draw(k);
  return { parts: k.build(), axles: k.axles };
}

/**
 * Puts `name` into `into` as the Unity version makes it: one mesh a material. A key that is a colour (`#c4231c`) is a material of that
 * colour; `cast` says which of them throw a shadow. False: there is no such version, so it is still to be built.
 */
export function putTheirs(
  name: string,
  into: THREE.Object3D,
  mats: Record<string, THREE.Material> = {},
  cast: (key: string) => boolean = () => false,
): boolean {
  const theirs = elsewhere.vehicle?.(name);
  if (!theirs) return false;
  for (const [key, geo] of Object.entries(theirs.parts))
    mesh(geo, mats[key] ?? std(parseInt(key.slice(1), 16)), { x: 0, y: 0, z: 0 }, into, cast(key));
  return true;
}
