import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toonGradient, toonUnique } from './style';

/** A spot in the world plus a turn about Y: parts are authored in its local space (x forward, z across). */
export type Frame = { x: number; y: number; z: number; ry: number };

/** Collects geometry per material and turns each pile into one mesh. */
export class Batch {
  private piles = new Map<THREE.Material, THREE.BufferGeometry[]>();
  /** What is drawn from a distance instead: a rounded box's square-edged twin, or null for nothing at all. */
  private square = new Map<THREE.BufferGeometry, THREE.BufferGeometry | null>();
  /**
   * Adds `geo` at (x, y, z) in `frame`'s space (or the world), turned `ry` about Y after `rx` and `rz`.
   * `small`: a detail too small to see past FAR, left out from there. `far`: a simpler shape
   * standing in for it from there.
   */
  add(
    mat: THREE.Material,
    geo: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    o: {
      ry?: number;
      rx?: number;
      rz?: number;
      frame?: Frame;
      small?: boolean;
      far?: THREE.BufferGeometry;
    } = {},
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
    const g = plainCopy(geo).applyMatrix4(m);
    if (o.small) this.square.set(g, null);
    else if (o.far) this.square.set(g, plainCopy(o.far).applyMatrix4(m));
    else if (geo.userData.rounded || geo.type === 'RoundedBoxGeometry')
      this.square.set(g, plainCopy(squareOf(geo)).applyMatrix4(m));
    else if (thinRod(geo)) this.square.set(g, plainCopy(squareOf(geo, 0.9)).applyMatrix4(m));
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
    small = false,
  ) {
    this.add(mat, plainBox(w, h, d), x, y, z, { frame, ry, small });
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
      for (const g of geos) {
        g.applyMatrix4(m);
        const sq = this.square.get(g);
        if (sq !== undefined) to.square.set(g, sq && sq.applyMatrix4(m));
      }
      const pile = to.piles.get(mat);
      if (pile) pile.push(...geos);
      else to.piles.set(mat, [...geos]);
    }
    this.piles.clear();
    this.square.clear();
  }
  /** `least`: how many triangles of plain colour it takes before they are cut into map tiles. */
  flush(root: THREE.Object3D, cast: boolean, least = 20_000): void {
    // Plain one-colour toon piles share one material and carry their colour per vertex, so the
    // whole town's solid colours cost one draw call (two with smooth parts) instead of one each.
    const plain = new Map<boolean, THREE.BufferGeometry[]>();
    for (const [mat, geos] of this.piles) {
      const flat = plainFlat(mat);
      if (flat === null) continue;
      const c = (mat as THREE.MeshToonMaterial).color;
      for (const g of geos) {
        paint(g, c);
        const sq = this.square.get(g);
        if (sq) paint(sq, c);
      }
      const list = plain.get(flat);
      if (list) list.push(...geos);
      else plain.set(flat, [...geos]);
      this.piles.delete(mat);
    }
    const mesh = (mat: THREE.Material, geos: THREE.BufferGeometry[]): THREE.Mesh | null => {
      const merged = geos.length === 1 ? geos[0]! : mergeGeometries(geos, false);
      for (const g of geos) if (g !== merged) g.dispose();
      if (!merged) return null;
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = cast && !mat.transparent;
      m.receiveShadow = !mat.transparent;
      m.renderOrder = (mat.userData.order as number | undefined) ?? 0;
      return m;
    };
    // The shared-colour piles hold most of the town, so each is cut into map tiles: a view only
    // pays for the tiles in front of it (one merged pile spanning the town was always "in view",
    // and every new building anywhere added to every view's triangles). So are the other
    // big piles: the goods on shop shelves are thousands of small parts in a handful of shops.
    const cuts: [THREE.Material, THREE.BufferGeometry[][]][] = [];
    for (const [flat, geos] of plain) cuts.push([paletteMaterial(flat), tiles(geos, least)]);
    for (const [mat, geos] of this.piles) cuts.push([mat, mat.transparent ? [geos] : tiles(geos, 5000)]);
    for (const [mat, cut] of cuts)
      for (const tile of cut) {
        // A tile with rounded boxes (108 triangles each) also gets a far copy with square ones (12).
        // Past FAR the bevels are thinner than a pixel, and they were three quarters of the town.
        const far = cut.length > 1 && tile.some((g) => this.square.has(g));
        const farGeos = far
          ? tile.flatMap((g) => {
              const sq = this.square.get(g);
              return sq === null ? [] : [sq ?? g.clone()];
            })
          : null;
        const near = mesh(mat, tile);
        if (!near) continue;
        const back = farGeos?.length ? mesh(mat, farGeos) : null;
        root.add(farGeos ? twoDetail(near, back) : near);
      }
    this.piles.clear();
    this.square.clear();
  }
}

/** A loose copy of `geo` as a plain triangle list with only position, normal and uv. */
export function plainCopy(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  // Read straight across: `geo.clone()` would build a ready-made shape from scratch before copying it.
  const index = geo.index?.array;
  const g = new THREE.BufferGeometry();
  const n = index ? index.length : geo.attributes.position!.count;
  for (const name of ['position', 'normal', 'uv'] as const) {
    const from = geo.attributes[name] as THREE.BufferAttribute | undefined;
    const size = from?.itemSize ?? 2;
    if (!from && name !== 'uv') continue;
    const to = new Float32Array(n * size);
    if (from && !index) to.set(from.array as Float32Array);
    else if (from)
      for (let i = 0, o = 0; i < n; i++)
        for (let k = 0, at = index![i]! * size; k < size; k++) to[o++] = from.array[at++]!;
    g.setAttribute(name, new THREE.BufferAttribute(to, size));
  }
  return g;
}

/** One box as a plain triangle list, kept to size every other box from. */
let unitBox: THREE.BufferGeometry | null = null;
/** The same corners, normals and uv as `THREE.BoxGeometry(w, h, d)`, already a plain triangle list. */
export function plainBox(w: number, h: number, d: number): THREE.BufferGeometry {
  unitBox ??= plainCopy(new THREE.BoxGeometry(1, 1, 1));
  const g = plainCopy(unitBox);
  const p = g.attributes.position!.array as Float32Array;
  for (let i = 0; i < p.length; i += 3) {
    p[i]! *= w;
    p[i + 1]! *= h;
    p[i + 2]! *= d;
  }
  return g;
}

const squares = new WeakMap<THREE.BufferGeometry, { version: number; box: THREE.BufferGeometry }>();
/** The biggest side of a part of a room that nobody misses past FAR, in metres. */
export const TINY = 0.14;
/** Whether a part of a room is too small to miss past FAR: a mug, a pen, a light switch. */
export function tiny(geo: THREE.BufferGeometry): boolean {
  if (!geo.boundingBox) geo.computeBoundingBox();
  const { min, max } = geo.boundingBox!;
  return Math.max(max.x - min.x, max.y - min.y, max.z - min.z) < TINY;
}
/** A can, a bottle or a table leg: a straight cylinder thin enough to pass for a square post past FAR. */
function thinRod(geo: THREE.BufferGeometry): boolean {
  if (geo.type !== 'CylinderGeometry') return false;
  const { radiusTop: a, radiusBottom: b, openEnded } = (geo as THREE.CylinderGeometry).parameters;
  const r = Math.max(a, b);
  if (openEnded || r > 0.12 || Math.min(a, b) < r * 0.6) return false;
  geo.computeBoundingBox(); // one already laid over is left alone
  const { min, max } = geo.boundingBox!;
  return max.x - min.x < r * 2.01 && max.z - min.z < r * 2.01;
}
/** The square-edged box round a rounded one, worked out once per shape (again if it has been moved). `fat`: its width against the round one's. */
function squareOf(geo: THREE.BufferGeometry, fat = 1): THREE.BufferGeometry {
  const { version } = geo.attributes.position as THREE.BufferAttribute;
  let had = squares.get(geo);
  if (had?.version !== version) {
    geo.computeBoundingBox();
    const size = geo.boundingBox!.getSize(new THREE.Vector3());
    const at = geo.boundingBox!.getCenter(new THREE.Vector3());
    had = { version, box: plainBox(size.x * fat, size.y, size.z * fat).translate(at.x, at.y, at.z) };
    squares.set(geo, had);
  }
  return had.box;
}

export function paint(g: THREE.BufferGeometry, c: THREE.Color): void {
  const col = new Float32Array(g.attributes.position!.count * 3);
  for (let i = 0; i < col.length; i += 3) {
    col[i] = c.r;
    col[i + 1] = c.g;
    col[i + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

/** How far from a tile's middle the camera is when the tile turns square-edged, in metres. */
export const FAR = 44;
/**
 * Shows `near` close up and `far` from a distance. three.js picks per camera at draw time, so the
 * bodycam and the incident video's cameras each get the right one. The meshes sit in groups because
 * the video hides walls by switching a mesh's own `visible`, which the picker would switch back on.
 */
function twoDetail(near: THREE.Mesh, far: THREE.Mesh | null): THREE.LOD {
  near.geometry.computeBoundingSphere();
  const at = near.geometry.boundingSphere!.center;
  const lod = new THREE.LOD();
  lod.position.set(at.x, 1.4, at.z);
  for (const [m, from] of [
    [near, 0],
    [far, FAR],
  ] as const) {
    const level = new THREE.Group();
    if (m) {
      m.position.copy(lod.position).negate();
      level.add(m);
    }
    lod.addLevel(level, from, 0.06);
  }
  // Rays reach the meshes as children already; the picker's own pass would hit them twice.
  lod.raycast = () => {};
  return lod;
}

/** `least` for a town full of rooms: worth cutting early, most of it is behind you or behind a wall. */
export const BUILT_UP = 9000;
/** Size of a map tile for the shared-colour piles, in metres. */
export const TILE = 48;
/** Groups geometries by the map tile their middle is in (only piles of `least` triangles or more are cut). */
export function tiles(geos: THREE.BufferGeometry[], least: number): THREE.BufferGeometry[][] {
  let tris = 0;
  for (const g of geos) tris += g.attributes.position!.count / 3;
  if (tris < least) return [geos];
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
 * and if so whether it is faceted. null when it has a texture, glows (unless `mayGlow`), blends or draws specially.
 */
export function plainFlat(
  mat: THREE.Material,
  side: THREE.Side = THREE.FrontSide,
  mayGlow = false,
): boolean | null {
  const t = mat as THREE.MeshToonMaterial;
  if (!t.isMeshToonMaterial || mat.constructor !== THREE.MeshToonMaterial) return null;
  if (t.map || t.alphaMap || t.normalMap || t.bumpMap || t.lightMap || t.aoMap || t.emissiveMap) return null;
  if (t.displacementMap || t.vertexColors || t.wireframe) return null;
  if (t.transparent || t.opacity !== 1 || t.alphaTest !== 0 || t.side !== side) return null;
  if (
    !t.depthWrite ||
    !t.depthTest ||
    !t.colorWrite ||
    t.polygonOffset ||
    t.depthFunc !== THREE.LessEqualDepth
  )
    return null;
  if (!mayGlow && t.emissive.r + t.emissive.g + t.emissive.b > 0) return null;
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
