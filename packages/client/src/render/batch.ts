import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toonGradient, toonUnique } from './style';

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
    // Plain one-colour toon piles share one material and carry their colour per vertex, so the
    // whole town's solid colours cost one draw call (two with smooth parts) instead of one each.
    const plain = new Map<boolean, THREE.BufferGeometry[]>();
    for (const [mat, geos] of this.piles) {
      const flat = plainFlat(mat);
      if (flat === null) continue;
      const c = (mat as THREE.MeshToonMaterial).color;
      for (const g of geos) {
        const n = g.attributes.position!.count;
        const col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      const list = plain.get(flat);
      if (list) list.push(...geos);
      else plain.set(flat, [...geos]);
      this.piles.delete(mat);
    }
    const out: [THREE.Material, THREE.BufferGeometry[]][] = [...this.piles];
    // The shared-colour piles hold most of the town, so each is cut into map tiles: a view only
    // pays for the tiles in front of it (one merged pile spanning the town was always "in view",
    // and every new building anywhere added to every view's triangles).
    for (const [flat, geos] of plain) for (const tile of tiles(geos)) out.push([paletteMaterial(flat), tile]);
    for (const [mat, geos] of out) {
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

/** Size of a map tile for the shared-colour piles, in metres. */
export const TILE = 48;
/** Groups geometries by the map tile their middle is in (only piles over a few thousand triangles are cut). */
function tiles(geos: THREE.BufferGeometry[]): THREE.BufferGeometry[][] {
  let tris = 0;
  for (const g of geos) tris += g.attributes.position!.count / 3;
  if (tris < 20_000) return [geos];
  const by = new Map<string, THREE.BufferGeometry[]>();
  const c = new THREE.Vector3();
  for (const g of geos) {
    if (!g.boundingBox) g.computeBoundingBox();
    g.boundingBox!.getCenter(c);
    const k = `${Math.floor(c.x / TILE)},${Math.floor(c.z / TILE)}`;
    const list = by.get(k);
    if (list) list.push(g);
    else by.set(k, [g]);
  }
  return [...by.values()];
}

const palettes = new Map<boolean, THREE.MeshToonMaterial>();
/** The shared white toon material that takes its colour from the vertices. */
function paletteMaterial(flat: boolean): THREE.MeshToonMaterial {
  let m = palettes.get(flat);
  if (!m) {
    m = toonUnique({ color: 0xffffff, raw: true, smooth: !flat });
    m.vertexColors = true;
    palettes.set(flat, m);
  }
  return m;
}

/**
 * Whether a material is nothing but a colour on the toon ramp (so it can become vertex colour),
 * and if so whether it is faceted. null when it has a texture, glows, blends or draws specially.
 */
function plainFlat(mat: THREE.Material): boolean | null {
  const t = mat as THREE.MeshToonMaterial;
  if (!t.isMeshToonMaterial || mat.constructor !== THREE.MeshToonMaterial) return null;
  if (t.map || t.alphaMap || t.normalMap || t.bumpMap || t.lightMap || t.aoMap || t.emissiveMap) return null;
  if (t.displacementMap || t.vertexColors || t.wireframe) return null;
  if (t.transparent || t.opacity !== 1 || t.alphaTest !== 0 || t.side !== THREE.FrontSide) return null;
  if (!t.depthWrite || !t.depthTest || !t.colorWrite || t.polygonOffset) return null;
  if (t.emissive.r + t.emissive.g + t.emissive.b > 0) return null;
  if (t.gradientMap !== toonGradient() || !t.fog || !t.toneMapped) return null;
  if (t.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return null;
  return (t as THREE.MeshToonMaterial & { flatShading: boolean }).flatShading;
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
