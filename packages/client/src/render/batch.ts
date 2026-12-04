import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A spot in the world plus a turn about Y: parts are authored in its local space (x forward, z across). */
export type Frame = { x: number; y: number; z: number; ry: number };

/** Collects geometry per material and turns each pile into one mesh. */
export class Batch {
  private piles = new Map<THREE.Material, THREE.BufferGeometry[]>();
  /** Adds `geo` at (x, y, z) in `frame`'s space (or the world), turned `ry` about Y after `rx` and `rz`. */
  add(
    mat: THREE.Material,
    geo: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    o: { ry?: number; rx?: number; rz?: number; frame?: Frame } = {},
  ): void {
    const f = o.frame;
    const c = f ? Math.cos(f.ry) : 1;
    const s = f ? Math.sin(f.ry) : 0;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(f ? f.x + x * c + z * s : x, f ? f.y + y : y, f ? f.z - x * s + z * c : z),
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(o.rx ?? 0, (o.ry ?? 0) + (f?.ry ?? 0), o.rz ?? 0, 'YXZ'),
      ),
      new THREE.Vector3(1, 1, 1),
    );
    // Everything merges as a plain triangle list carrying only what the toon material reads.
    // A copy, so a shared (cached) geometry passed in is never moved.
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv)
      g.setAttribute(
        'uv',
        new THREE.Float32BufferAttribute(new Array(g.attributes.position!.count * 2).fill(0), 2),
      );
    g.applyMatrix4(m);
    const pile = this.piles.get(mat);
    if (pile) pile.push(g);
    else this.piles.set(mat, [g]);
  }
  box(
    mat: THREE.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    frame?: Frame,
    ry = 0,
  ) {
    this.add(mat, new THREE.BoxGeometry(w, h, d), x, y, z, { frame, ry });
  }
  /** A box whose faces carry texture coordinates in metres (for repeating siding and slab textures). */
  mbox(
    mat: THREE.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    frame?: Frame,
    ry = 0,
  ) {
    this.add(mat, metreBox(w, h, d), x, y, z, { frame, ry });
  }
  /** Moves everything collected so far into `to`, transformed by `m` (build at the origin, then place). */
  moveInto(to: Batch, m: THREE.Matrix4): void {
    for (const [mat, geos] of this.piles) {
      for (const g of geos) g.applyMatrix4(m);
      const pile = to.piles.get(mat);
      if (pile) pile.push(...geos);
      else to.piles.set(mat, [...geos]);
    }
    this.piles.clear();
  }
  flush(root: THREE.Object3D, cast: boolean): void {
    for (const [mat, geos] of this.piles) {
      const merged = geos.length === 1 ? geos[0]! : mergeGeometries(geos, false);
      for (const g of geos) if (g !== merged) g.dispose();
      if (!merged) continue;
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = cast && !mat.transparent;
      m.receiveShadow = !mat.transparent;
      root.add(m);
    }
    this.piles.clear();
  }
}

/** BoxGeometry with uv in metres: side faces run u along the wall and v up it. */
export function metreBox(w: number, h: number, d: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // Face order: +x, -x, +y, -y, +z, -z; four vertices each.
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  dims.forEach(([u, v], f) => {
    for (let i = 0; i < 4; i++) uv.setXY(f * 4 + i, uv.getX(f * 4 + i) * u, uv.getY(f * 4 + i) * v);
  });
  return g;
}

/**
 * One flat four-sided face a-b-c-d (counter-clockwise seen from the front), facing the way `out`
 * points regardless of the order given. uv runs in metres: u along a-b, v along a-d.
 */
export function quadGeo(
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  d: THREE.Vector3,
  out: THREE.Vector3,
): THREE.BufferGeometry {
  const flip = b.clone().sub(a).cross(c.clone().sub(a)).dot(out) < 0;
  const u = b.distanceTo(a);
  const v = d.distanceTo(a);
  const pts = flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d];
  const uvs = (
    flip
      ? [
          [0, 0],
          [u, v],
          [u, 0],
          [0, 0],
          [0, v],
          [u, v],
        ]
      : [
          [0, 0],
          [u, 0],
          [u, v],
          [0, 0],
          [u, v],
          [0, v],
        ]
  ).flat();
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      pts.flatMap((p) => [p.x, p.y, p.z]),
      3,
    ),
  );
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

/** A flat triangle facing `out`; uv in metres from the first corner. */
export function triGeo(
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  out: THREE.Vector3,
  uAxis = new THREE.Vector3(1, 0, 0),
  vAxis = new THREE.Vector3(0, 1, 0),
): THREE.BufferGeometry {
  const flip = b.clone().sub(a).cross(c.clone().sub(a)).dot(out) < 0;
  const pts = flip ? [a, c, b] : [a, b, c];
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      pts.flatMap((p) => [p.x, p.y, p.z]),
      3,
    ),
  );
  g.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(
      pts.flatMap((p) => [p.dot(uAxis), p.dot(vAxis)]),
      2,
    ),
  );
  g.computeVertexNormals();
  return g;
}
