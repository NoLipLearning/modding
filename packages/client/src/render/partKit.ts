import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from './style';

/**
 * A few shapes glued into one small model: parts are merged per material, so a thing in a hand or a
 * piece of a scene costs a couple of draws. Used by `carryKit.ts` and `setKit.ts`.
 */
export class PartKit {
  private readonly by = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(
    mat: THREE.Material,
    geo: THREE.BufferGeometry,
    [x, y, z]: readonly [number, number, number],
    [rx, ry, rz]: readonly [number, number, number] = [0, 0, 0],
  ): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(
      new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z),
    );
    const list = this.by.get(mat);
    if (list) list.push(g);
    else this.by.set(mat, [g]);
    return this;
  }
  box(
    hex: number,
    [w, h, d]: readonly [number, number, number],
    at: readonly [number, number, number],
    rot?: readonly [number, number, number],
  ): this {
    return this.add(paint(hex), new THREE.BoxGeometry(w, h, d), at, rot);
  }
  /** A cylinder or cone standing on its middle: radius at the top, at the bottom, height. */
  tube(
    hex: number,
    [top, bottom, h]: readonly [number, number, number],
    at: readonly [number, number, number],
    rot?: readonly [number, number, number],
    seg = 10,
  ): this {
    return this.add(paint(hex), new THREE.CylinderGeometry(top, bottom, h, seg), at, rot);
  }
  build(name: string, shadows = true): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    for (const [mat, geos] of this.by) {
      const g = geos.length === 1 ? geos[0]! : mergeGeometries(geos, false);
      if (!g) continue;
      const m = new THREE.Mesh(g, mat);
      m.castShadow = shadows && !mat.transparent;
      m.receiveShadow = !mat.transparent;
      group.add(m);
    }
    return group;
  }
}

/** A flat colour with a little light of its own, so small dark things still read at night. */
export const paint = (hex: number, glow = 0.18): THREE.Material =>
  toon(hex, { raw: false, emissive: hex, emissiveIntensity: glow });
/** Something that shines: a lamp, a screen, a lit panel. */
export const shine = (hex: number, k = 1.5): THREE.Material =>
  toon(0x111111, { raw: true, emissive: hex, emissiveIntensity: k });

/** Frees a small model's shapes (the materials are shared and stay). */
export function dropModel(o: THREE.Object3D): void {
  o.removeFromParent();
  o.traverse((x) => (x as THREE.Mesh).geometry?.dispose());
}
