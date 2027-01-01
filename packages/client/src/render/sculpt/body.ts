import { coverOf } from './hatLine';
import { createDetail, fabricMask, supportsDetail } from './clothDetail';
import * as THREE from 'three';
import { bodyLit } from '../bodyLight';
import { clothed, dress } from './fabric';
import { createDots, type Dots } from './dots';
import { edgeAttribute, edgeOf, setEdge, sharpEdges } from './edges';
import { bakeTile, paintPicture, PARTS } from './paint';
import type { FaceHead } from '../faceKit';
import { setFlat, toonGradient } from '../style';
import { BODY_SCALE, HAND_SIZE, type JointName } from '@ci/sim';
import {
  SEGMENTS,
  SEGMENT_BY_NAME,
  out,
  type SegmentDef,
  type Neckline,
  type SegmentName,
  type Shoe,
  type Variant,
} from './anatomy';
import { bigScale, type BigKind } from './bigHead';
import { made, type Bones, type Hurt, type Ready, type Worn } from './host';
import { allocGrid, meshGrid, type Grid, type MeshData } from './mesher';
import { buildPalette, Slot, SLOT_COUNT, type SculptColors } from './palette';
import type { Build, Outfit } from '@ci/shared';
import { carveGrid, probeGrid, sampleGrid, soakColors, SOAK_SECONDS, type Soak } from './carve';

export type SculptQuality = 'high' | 'low';
/** Grid cell sizes in rig units (the rig is 1.96 m tall; the root scales it by BODY_SCALE). */
const CELLS: Record<SculptQuality, { body: number; head: number; cut: number; foot: number; big: number }> = {
  high: { body: 0.015, head: 0.01, cut: 0.011, foot: 0.0095, big: 0.0085 },
  low: { body: 0.025, head: 0.015, cut: 0.02, foot: 0.016, big: 0.013 },
};
let quality: SculptQuality = 'high';
/** Quality for bodies made from now on (already built bodies keep theirs). */
export function setSculptQuality(q: SculptQuality): void {
  quality = q;
}

/** A person's own two materials (the picture of their clothes is theirs); all share the same shader programs. */
type Picture = { value: THREE.DataTexture | null };
function bodyMaterial(picture: Picture): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() });
  setFlat(m, false); // smooth skin and cloth: facets read as lumps on bodies this small
  return sharpEdges(clothed(bodyLit(m), picture));
}

/**
 * The same for the lower legs, which bend. A material of their own: three.js looks its shader up again each
 * time one material goes from a mesh that bends to one that doesn't, four times a body in every picture.
 */
function legMaterial(picture: Picture): THREE.MeshToonMaterial {
  const seen = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() });
  seen.onBeforeCompile = (s) => {
    // three.js turns a normal as if it were a spot on the skin. The leg is drawn much wider than high, so
    // that lit a shoe bent by 6 degrees as if it were bent by 45.
    s.vertexShader = s.vertexShader.replace(
      '#include <skinnormal_vertex>',
      `#include <skinnormal_vertex>
#ifdef USE_SKINNING
  objectNormal = transpose( inverse( mat3( skinMatrix ) ) ) * vec3( normal );
#endif`,
    );
  };
  seen.customProgramCacheKey = () => 'pd-leg';
  setFlat(seen, false);
  return sharpEdges(clothed(bodyLit(seen), picture));
}
/** Heads and hands wear no cloth: one plain material for everybody's. */
let bare: THREE.MeshToonMaterial | null = null;
function bareMaterial(): THREE.MeshToonMaterial {
  if (!bare) {
    bare = bodyLit(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() }));
    setFlat(bare, false);
  }
  return bare;
}
/** Heads: the same with a sharp hairline. */
let headMat: THREE.MeshToonMaterial | null = null;
function headMaterial(): THREE.MeshToonMaterial {
  if (!headMat) {
    headMat = sharpEdges(
      bodyLit(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() })),
    );
    setFlat(headMat, false);
  }
  return headMat;
}
let legShadow: THREE.MeshDepthMaterial | null = null;

// ---- pristine segments, meshed once per (segment, variant, quality) and shared -----------------

export type Built = {
  grid: Grid;
  mesh: MeshData;
  position: THREE.BufferAttribute;
  normal: THREE.BufferAttribute;
  slots: THREE.BufferAttribute;
  index: THREE.BufferAttribute;
  sphere: THREE.Sphere;
  /** Lower legs: which bone moves each vertex, and how much (see "the ankle" below). */
  skin?: [THREE.BufferAttribute, THREE.BufferAttribute];
};

// ---- the ankle ----------------------------------------------------------------------------------
// The shin and the shoe are one shape. The shoe turns on the ankle; the trouser leg between them bends.

/** Knee to ankle, as drawn (rig units): `SHIN` in steps.ts. */
const ANKLE_Y = -0.205;
/** As drawn, below the knee: all shoe under the first, all shin over the second. */
const SHOE_TOP = -0.222;
const SHIN_END = -0.15;
/** How far a spot `y` below the knee (as drawn) goes with the shoe: 0 to 1. */
const withFoot = (y: number): number => {
  const k = Math.max(0, Math.min(1, (SHIN_END - y) / (SHIN_END - SHOE_TOP)));
  return k * k * (3 - 2 * k);
};
/**
 * The toes of a chunky shoe come up as high as the ankle but are all shoe: the further in front of the leg, the
 * lower a spot counts. (They used to stay behind with the shin, straight through the floor, when a foot pointed.)
 */
const asHigh = (y: number, z: number): number => y - 0.7 * Math.max(0, z - 0.13);
function skinOf(position: Float32Array, side: 'L' | 'R', high: number, wide: number): Built['skin'] {
  const n = position.length / 3;
  const index = new Uint8Array(n * 4);
  const weight = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const w = withFoot(asHigh(position[i * 3 + 1]! * high, position[i * 3 + 2]! * wide));
    index[i * 4 + 1] = side === 'L' ? 1 : 2;
    weight[i * 4] = 1 - w;
    weight[i * 4 + 1] = w;
  }
  return [new THREE.BufferAttribute(index, 4), new THREE.BufferAttribute(weight, 4)];
}
const ankleSide = (name: SegmentName) => (name === 'kneeL' ? 'L' : name === 'kneeR' ? 'R' : null);

const cache = new Map<string, Built>();

/** Running cost of carving wounds since the page loaded (for the character sheet's measurements). */
const carveCost = { carves: 0, lastMs: 0, maxMs: 0, totalMs: 0 };
/** How many pristine segments are cached, and what carving (dig plus re-mesh) has cost so far. */
export function sculptStats(): {
  cached: number;
  carves: number;
  lastMs: number;
  maxMs: number;
  avgMs: number;
} {
  const { carves, lastMs, maxMs, totalMs } = carveCost;
  return { cached: cache.size, carves, lastMs, maxMs, avgMs: carves ? totalMs / carves : 0 };
}

/** Samples a segment's anatomy on its grid (pivot space; the origin is aligned to the cell size). */
export function buildGrid(seg: SegmentDef, v: Variant, q: SculptQuality): Grid {
  // A cut neckline needs a finer trunk, or its edge looks chewed.
  const big = !!v.big && !!seg.bigBox;
  const cell = big
    ? CELLS[q].big
    : seg.head
      ? CELLS[q].head
      : seg.name.startsWith('knee')
        ? CELLS[q].foot
        : (v.neckline || v.wear === 'judge') && seg.name === 'spine'
          ? CELLS[q].cut
          : CELLS[q].body;
  const [x0, x1, y0, y1, z0, z1] = big ? seg.bigBox! : seg.box;
  const pad = 2;
  const ox = (Math.floor(x0 / cell) - pad) * cell;
  const oy = (Math.floor(y0 / cell) - pad) * cell;
  const oz = (Math.floor(z0 / cell) - pad) * cell;
  const nx = Math.ceil(x1 / cell) + pad - Math.floor(x0 / cell) + 1;
  const ny = Math.ceil(y1 / cell) + pad - Math.floor(y0 / cell) + 1;
  const nz = Math.ceil(z1 / cell) + pad - Math.floor(z0 / cell) + 1;
  const g = allocGrid(nx, ny, nz, ox, oy, oz, cell);
  const [bx, bz] = [(nx >> 2) + 1, (nz >> 2) + 1];
  const blocks = big ? bx * bz * ((ny >> 2) + 1) : 0;
  const [seen, block, blockSlot] = [new Uint8Array(blocks), new Float32Array(blocks), new Uint8Array(blocks)];
  const mid = (a: number, o: number) => o + ((a >> 2) * 4 + 1.5) * cell;
  /** One row of a big head: it has a lot of room round it, so whole blocks far from the skin are sampled once. */
  const bigRow = (n: number, j: number, k: number, from: number, to: number) => {
    const row = ((j >> 2) * bz + (k >> 2)) * bx;
    for (let i = from; i < to;) {
      const b = row + (i >> 2);
      if (!seen[b]) {
        const far = seg.sample(mid(i, ox), mid(j, oy), mid(k, oz), v);
        seen[b] = 1;
        block[b] = Math.abs(far) > cell * 5 ? far : 0;
        blockSlot[b] = out.slot;
      }
      const end = Math.min(((i >> 2) + 1) * 4, to);
      const far = block[b]!;
      for (; i < end; i++) {
        g.d[n + i] = far || seg.sample(ox + i * cell, oy + j * cell, oz + k * cell, v);
        g.slot[n + i] = far ? blockSlot[b]! : out.slot;
      }
    }
  };
  // Outside the segment's box nothing of it exists; keeps the padding empty.
  const inside = (at: number, from: number, to: number) => at >= from - cell && at <= to + cell;
  let [first, last] = [0, nx];
  while (!inside(ox + first * cell, x0, x1)) first++;
  while (!inside(ox + (last - 1) * cell, x0, x1)) last--;
  g.d.fill(cell);
  for (let j = 0, n = 0; j < ny; j++)
    for (let k = 0; k < nz; k++, n += nx) {
      const [y, z] = [oy + j * cell, oz + k * cell];
      if (!inside(y, y0, y1) || !inside(z, z0, z1)) continue;
      if (big) bigRow(n, j, k, first, last);
      else
        for (let i = first; i < last; i++) {
          g.d[n + i] = seg.sample(ox + i * cell, y, z, v);
          g.slot[n + i] = out.slot;
        }
    }
  return g;
}

const skinned = (r: Bones): Built['skin'] => [
  new THREE.BufferAttribute(r.bones!, 4),
  new THREE.BufferAttribute(r.weights!, 4),
];
function toBuilt(grid: Grid, mesh: MeshData, name: SegmentName, ready?: Ready): Built {
  const position = new THREE.BufferAttribute(mesh.position, 3);
  if (ready?.ball) {
    const [x, y, z, r] = ready.ball;
    return {
      ...(ready.bones ? { skin: skinned(ready) } : {}),
      grid,
      mesh,
      position,
      normal: new THREE.BufferAttribute(mesh.normal, 3),
      slots: new THREE.BufferAttribute(mesh.slots, 3),
      index: new THREE.BufferAttribute(mesh.index, 1),
      sphere: new THREE.Sphere(new THREE.Vector3(x, y, z), r),
    };
  }
  const sphere = new THREE.Sphere();
  sphere.setFromPoints(
    Array.from({ length: Math.min(mesh.vertexCount, 4000) }, (_, i) => {
      const k = Math.floor((i * mesh.vertexCount) / Math.min(mesh.vertexCount, 4000));
      return new THREE.Vector3(mesh.position[k * 3], mesh.position[k * 3 + 1], mesh.position[k * 3 + 2]);
    }),
  );
  sphere.radius += 0.02;
  const side = ankleSide(name);
  return {
    ...(side ? { skin: skinOf(mesh.position, side, CHUNK[name]![1], CHUNK[name]![0]) } : {}),
    grid,
    mesh,
    position,
    normal: new THREE.BufferAttribute(mesh.normal, 3),
    slots: new THREE.BufferAttribute(mesh.slots, 3),
    index: new THREE.BufferAttribute(mesh.index, 1),
    sphere,
  };
}

/** Builds a look's shapes that aren't there yet, one a call (a big head takes a moment). True while there was one. */
export function prebuild(c: SculptColors): boolean {
  const v = variantFor(c);
  for (const seg of SEGMENTS) {
    if (!cache.has(`${seg.name}|${seg.variantKey(v)}|${quality}`)) getBuilt(seg, v);
    else if (!tiles.has(tileKey(seg, v, quality))) getTile(seg, v, quality);
    else continue;
    return true;
  }
  return false;
}
export function getBuilt(seg: SegmentDef, v: Variant, q: SculptQuality = quality): Built {
  const key = `${seg.name}|${seg.variantKey(v)}|${q}`;
  let b = cache.get(key);
  if (!b && made) {
    const a = made.part(seg.name, JSON.stringify(v), q);
    cache.set(key, (b = toBuilt(a.grid, a.mesh, seg.name, a)));
  }
  if (!b) {
    const grid = buildGrid(seg, v, q);
    const mesh = meshGrid(grid);
    setEdge(mesh, seg, v, grid.cell);
    b = toBuilt(grid, mesh, seg.name);
    cache.set(key, b);
  }
  return b;
}
/** One part as `shapeWorker` sends it: its shape, and the picture of its clothes. */
export type ShapeAnswer = {
  key: string;
  name: SegmentName;
  grid: Grid;
  mesh: MeshData;
  tileKey: string;
  tile: Uint8Array | null;
} & Ready;
/** Builds a look's parts one after another, for whoever takes them (the worker). */
export function* shapesOf(c: SculptColors, q: SculptQuality): Generator<ShapeAnswer> {
  const v = variantFor(c);
  for (const seg of SEGMENTS) {
    const { grid, mesh } = getBuilt(seg, v, q);
    const key = `${seg.name}|${seg.variantKey(v)}|${q}`;
    yield { key, name: seg.name, grid, mesh, tileKey: tileKey(seg, v, q), tile: getTile(seg, v, q) };
  }
}
/** Only the parts that wear a picture of clothes, a part of everybody in turn; a right limb wears the left one's. */
export function* clothesOf(looks: readonly SculptColors[], q: SculptQuality): Generator<ShapeAnswer> {
  const sent = new Set<string>();
  for (const seg of SEGMENTS) {
    if (!PARTS.includes(seg.name)) continue;
    for (const c of looks) {
      const v = variantFor(c);
      const worn = tileKey(seg, v, q);
      if (sent.has(worn)) continue;
      sent.add(worn);
      const { grid, mesh } = getBuilt(seg, v, q);
      const key = `${seg.name}|${seg.variantKey(v)}|${q}`;
      yield { key, name: seg.name, grid, mesh, tileKey: worn, tile: getTile(seg, v, q) };
    }
  }
}
/** Takes in a part made elsewhere, unless it has been needed and made here since. */
export function adoptShape(a: ShapeAnswer): void {
  if (!cache.has(a.key)) cache.set(a.key, toBuilt(a.grid, a.mesh, a.name, a));
  if (!tiles.has(a.tileKey)) tiles.set(a.tileKey, a.tile);
}
/** Whether every part of this look is there. */
export function hasShapes(c: SculptColors): boolean {
  const v = variantFor(c);
  return SEGMENTS.every(
    (seg) => cache.has(`${seg.name}|${seg.variantKey(v)}|${quality}`) && tiles.has(tileKey(seg, v, quality)),
  );
}
/** Whether the picture of this look's clothes can be put together. */
export function hasClothes(c: SculptColors, q = quality): boolean {
  const v = variantFor(c);
  return SEGMENTS.every((seg) => !PARTS.includes(seg.name) || tiles.has(tileKey(seg, v, q)));
}
export const sculptQuality = (): SculptQuality => quality;
const tiles = new Map<string, Uint8Array | null>();
/** When the last one was made while the game ran: they are spread out over everybody. */
let bakedAt = 0;
/** Has a look's clothes painted beside the game (ahead.ts); false when nobody can. */
let painter: ((c: SculptColors, q: SculptQuality) => boolean) | null = null;
export function setPainter(p: typeof painter): void {
  painter = p;
}
/** A right limb wears the mirror image of the left one. */
const tileKey = (seg: SegmentDef, v: Variant, q: SculptQuality) =>
  `${seg.name.replace(/R$/, 'L')}|${seg.variantKey(v)}|${v.wear ?? ''}${v.vest ? 'v' : ''}|${q}`;
/** The part's clothes pixel by pixel (paint.ts), made once for everyone dressed the same. */
function getTile(seg: SegmentDef, v: Variant, q: SculptQuality): Uint8Array | null {
  const key = tileKey(seg, v, q);
  let t = tiles.get(key);
  if (t === undefined) {
    t = made
      ? made.tile(seg.name, JSON.stringify(v), q)
      : bakeTile(seg.name, v, getBuilt(seg, v, q), q === 'low');
    tiles.set(key, t);
  }
  return t;
}

// ---- per-person body ----------------------------------------------------------------------------

type PivotName = Exclude<JointName, 'footL' | 'footR'>;
export type SculptBody = {
  meshes: THREE.Mesh[];
  /** The neck-and-head mesh. */
  head: THREE.Mesh;
  /** The head and the material slots of its vertices as they stand, for the drawn face. */
  faceHead(): FaceHead;
  setLook(c: SculptColors): void;
  /** Turns a shoe on its ankle: `turn` is the foot against the shin. */
  setAnkle(side: 'L' | 'R', turn: THREE.Quaternion): void;
  /** Where a spot on the leg as it is drawn now sits on the straight leg; other parts give it back as it is. */
  straight(pivot: JointName, local: THREE.Vector3Like): THREE.Vector3;
  /** Frees what this body alone holds on the graphics card, apart from its shapes. */
  dispose(): void;
  /** The colour at a spot on the untouched part on `pivot` (its clothes, shoe or skin), or null off the body. */
  colorAt(pivot: JointName, local: THREE.Vector3Like): THREE.Color | null;
  /** How far a spot is from the skin of the part on `pivot`, in rig units (negative inside it). */
  depth(pivot: JointName, local: THREE.Vector3Like): number;
  /** Pants round the ankles (the K9 had them), or back up. */
  setPants(down: boolean): void;
  /**
   * Tears a ragged crater out of the segment on `pivot`: `local` is in that pivot's space (rig
   * units, as `pivots[...]` use), `radius` in metres. The same seed always digs the same hole.
   * With `later` the mesh is rebuilt on the next carve without it (or the next `update`), so a shot's
   * several craters cost one rebuild instead of five.
   */
  /** How much bigger than sculpted a part is drawn (sideways, up). */
  scaleOf(pivot: JointName): readonly [number, number];
  carve(pivot: JointName, local: THREE.Vector3Like, radius: number, seed: number, later?: boolean): void;
  /**
   * Walks a ray (pivot space, rig units) through the segment on `pivot` as it stands now and returns
   * where it first enters the surface and where it leaves again (either may be null).
   */
  probe(
    pivot: JointName,
    from: THREE.Vector3Like,
    dir: THREE.Vector3Like,
    maxDist: number,
  ): { enter: THREE.Vector3 | null; exit: THREE.Vector3 | null };
  /** Call each frame with the clock (seconds): clothing round a fresh wound darkens outward. */
  update(t: number): void;
  /** Restores the pristine shared geometry everywhere. */
  heal(): void;
  /** Number of segments currently carved. */
  carved(): number;
  triangles(): number;
};

type Part = {
  seg: SegmentDef;
  built: Built;
  mesh: THREE.Mesh;
  base: THREE.BufferGeometry;
  baseColor: THREE.BufferAttribute;
  grid: Grid | null;
  wound: { geo: THREE.BufferGeometry; slots: THREE.BufferAttribute; color: THREE.BufferAttribute } | null;
  /** Where this part was wounded and when: the stain spreads from each. */
  soaks: Soak[];
  soakedAt: number;
  detail?: ReturnType<typeof createDetail>;
  /** Handgun holes too small to dig here. */
  dots?: Dots;
  /** Carved but not rebuilt yet (see `carve`'s `later`). */
  stale: boolean;
  /** Its wounds, where C# digs them. */
  hurt?: Hurt;
};

/** Handgun holes under this size (metres) are drawn, not dug, on the parts sculpted too coarsely for them. */
const DOT_MAX = 0.033;
const DOTTED = /^(hips|hip|knee|shoulder|elbow)/;
const segmentOf = (pivot: JointName) =>
  (pivot === 'footL' ? 'kneeL' : pivot === 'footR' ? 'kneeR' : pivot) as SegmentName;

function paint(color: Float32Array, slots: Float32Array, palette: Float32Array): void {
  for (let i = 0, n = slots.length / 3; i < n; i++) {
    const a = slots[i * 3]! * 3;
    const b = slots[i * 3 + 1]! * 3;
    const w = slots[i * 3 + 2]!;
    color[i * 3] = palette[a]! + (palette[b]! - palette[a]!) * w;
    color[i * 3 + 1] = palette[a + 1]! + (palette[b + 1]! - palette[a + 1]!) * w;
    color[i * 3 + 2] = palette[a + 2]! + (palette[b + 2]! - palette[a + 2]!) * w;
  }
}

/** Puts on what C# worked out for each corner; `dress` and `edgeAttribute` do it here. */
function wear(geo: THREE.BufferGeometry, w: Worn): void {
  if (w.cloth) geo.setAttribute('pdCloth4', new THREE.BufferAttribute(w.cloth, 4, true));
  if (w.paint) geo.setAttribute('pdPaint', new THREE.BufferAttribute(w.paint, 4));
  if (w.edge) geo.setAttribute('pdEdge', new THREE.BufferAttribute(w.edge, 4));
}
/** New numbers in an attribute that stays. */
function refill(to: THREE.BufferAttribute, from: ArrayLike<number>): void {
  (to.array as Float32Array).set(from);
  to.needsUpdate = true;
}

/** Outfits with long sleeves, the belly each build gets, and how wide its torso is drawn (plan C8). */
const LONG_SLEEVES = new Set([
  'hoodie',
  'suit',
  'cardigan',
  'robe',
  'jogger',
  'western',
  'workwear',
  'sweatshirt',
  'quilted',
  'turnout',
  'medic',
  'judge',
]);
/** Shirts worn tucked into a belt; the rest hang loose over the waistband. */
const TUCKED = new Set(['suit', 'polo', 'western', 'workwear', 'bartender', 'apron', 'medic']);
/** The cuts a woman's top comes in under each outfit ('crew': the plain round collar). */
const CUTS: Partial<Record<Outfit, readonly (Neckline | 'crew')[]>> = {
  tee: ['v', 'scoop', 'square', 'blouse', 'tank', 'off', 'v', 'scoop', 'crew'],
  tank: ['tank'],
  jogger: ['v', 'scoop'], // never a tank top's straps with long sleeves
  biker: ['tank', 'v', 'scoop'],
  cardigan: ['scoop', 'v', 'square'],
  hivis: ['v', 'crew', 'scoop'],
  apron: ['scoop', 'crew', 'square'],
};
const BELLY: Record<Build, 0 | 1 | 2> = { slim: 0, average: 1, heavy: 2, stocky: 1 };
export const BUILD_WIDTH: Record<Build, number> = { slim: 0.9, average: 1, heavy: 1.06, stocky: 1.12 };
/**
 * The chunky body: how much wider (x and z) and how much shorter or taller (y) each sculpted part is
 * drawn on the short-limbed skeleton (`RIG` in @ci/sim). The head and hands grow whole. `carve` and
 * `probe` undo these, so a wound lands where the round hit.
 */
export const CHUNK: Partial<Record<SegmentName, readonly [number, number]>> = {
  neck: [2, 2],
  spine: [1.36, 0.9],
  hips: [1.5, 1],
  shoulderL: [1.5, 0.72],
  shoulderR: [1.5, 0.72],
  elbowL: [1.6, 0.72],
  elbowR: [1.6, 0.72],
  handL: [2.2 * HAND_SIZE, 2.2 * HAND_SIZE],
  handR: [2.2 * HAND_SIZE, 2.2 * HAND_SIZE],
  hipL: [1.5, 0.52],
  hipR: [1.5, 0.52],
  kneeL: [1.85, 0.58],
  kneeR: [1.85, 0.58],
};
/** How a part of this body is drawn: the chunky body, or its big-head caricature. */
export function chunkOf(name: SegmentName, big?: BigKind): readonly [number, number] {
  const [w, h] = CHUNK[name] ?? [1, 1];
  if (!big) return [w, h];
  const k = bigScale(big, name);
  // Trunks and limbs only get fatter or thinner: how long they are belongs to the skeleton.
  return name === 'neck' || name.startsWith('hand') ? [w * k, h * k] : [w * k, h];
}
/** The segments a build widens. */
const WIDENED = new Set<SegmentName>(['spine', 'hips']);

/** Same seed logic as the old blocky details: one look always gets the same hair and beard. */
export function lookSeed(c: SculptColors): number {
  let h = 2166136261;
  // (The medics kept their faces when they got their white shirts, Dec 26.)
  const top = c.outfit === 'medic' ? 0x26375a : c.top;
  for (const v of [c.skin, top, c.bottom, c.hair]) h = Math.imul(h ^ v, 16777619);
  return h >>> 0;
}
/** Work boots, dress shoes, slippers: what goes with the outfit, else sneakers (or flats, now and then). */
export function shoeFor(c: SculptColors): Shoe {
  if (c.barefoot || c.bare) return 'bare';
  if (c.vest) return 'boot';
  switch (c.outfit) {
    case 'western':
    case 'workwear':
    case 'biker':
    case 'hivis':
    case 'turnout':
    case 'medic':
      return 'boot';
    case 'suit':
    case 'judge':
    case 'bartender':
      return c.sex === 'f' ? 'flat' : 'dress';
    case 'robe':
      return 'slipper';
    case 'cardigan':
      return c.sex === 'f' ? 'flat' : 'dress';
    default:
      return 'sneaker';
  }
}
/** Which caricature suits them. */
function bigKind(c: SculptColors, fem: boolean, seed: number): BigKind {
  const list: readonly BigKind[] = c.vest
    ? ['brick', 'horse']
    : c.outfit === 'apron' && !fem
      ? ['brick']
      : fem
        ? c.old
          ? ['spade', 'pear']
          : ['spade', 'moon', 'egg', 'pear']
        : c.build === 'heavy'
          ? ['pear', 'moon', 'brick']
          : ['horse', 'egg', 'pear', 'spade', 'moon'];
  return list[(((seed >>> 6) ^ (seed >>> 19)) >>> 0) % list.length]!;
}
export function variantFor(c: SculptColors): Variant {
  const seed = lookSeed(c);
  const officer = !!c.vest;
  const pick = <T>(list: readonly T[], salt: number): T =>
    list[(((seed >>> salt) ^ (seed >>> 3)) >>> 0) % list.length]!;
  const fem = !officer && c.sex === 'f';
  const hair = officer
    ? pick(['buzz', 'buzz', 'short', 'cap', 'cap'] as const, 5)
    : fem
      ? pick(['long', 'long', 'bun', 'long', 'long', 'long', 'bun', 'long'] as const, 2)
      : pick(['short', 'long', 'buzz', 'cap', 'bald', 'bun', 'curly', 'short'] as const, 2);
  const beard = !c.hairdo && !officer && !fem && (seed >> 3) % 3 === 0 && hair !== 'cap';
  const outfit = c.outfit ?? 'tee';
  const cut = fem ? pick(CUTS[outfit] ?? (['crew'] as const), 13) : 'crew';
  // Older women keep to the plainer cuts.
  const neckline = cut === 'crew' || (c.old && (cut === 'tank' || cut === 'off')) ? undefined : cut;
  const bust = pick(
    c.build === 'heavy'
      ? ([1, 2, 2] as const)
      : c.build === 'slim'
        ? ([0, 0, 1, 2] as const)
        : ([0, 1, 1, 2] as const),
    17,
  );
  const big = c.big ? bigKind(c, fem, seed) : undefined;
  const masked = c.hat === 'skiMask' && !officer;
  return {
    vest: officer,
    longSleeves: officer || LONG_SLEEVES.has(outfit),
    // A worn hat sits on real hair, not on the sculpted cap.
    // A ski mask leaves no room for any: what comes out of it is a crop.
    hair: masked
      ? c.hairdo === 'bald'
        ? 'bald'
        : 'buzz'
      : c.hairdo
        ? c.hairdo
        : c.hat && hair === 'cap'
          ? 'short'
          : hair,
    ...(c.hat ? { under: coverOf(c.hat) } : c.strapped ? { under: 'band' as const } : {}),
    beard: beard && !masked,
    stache: !masked && !c.hairdo && !fem && !beard && (seed >> 7) % (officer ? 3 : 6) === 0,
    belly: c.build ? BELLY[c.build] : pick([0, 1, 1, 2] as const, 9),
    shirt: officer
      ? 0
      : outfit === 'hoodie' || outfit === 'jogger'
        ? 2
        : outfit === 'tee'
          ? pick([0, 0, 1, 2] as const, 11)
          : 0,
    fem,
    ...(fem ? { bust } : {}),
    ...(neckline ? { neckline } : {}),
    ...(officer ||
    c.bare ||
    outfit === 'judge' ||
    (TUCKED.has(outfit) && !(fem && c.old && outfit !== 'western')) ||
    (neckline && (neckline === 'blouse' || (seed >>> 21) % 2))
      ? {}
      : { loose: true }),
    ...(c.old && !officer ? { old: true } : {}),
    wear: officer ? undefined : outfit,
    shoe: shoeFor(c),
    ...(c.feet?.L ? { shoeL: c.feet.L } : {}),
    ...(c.feet?.R ? { shoeR: c.feet.R } : {}),
    ...(big ? { big } : {}),
    ...(c.bare ? { bare: true } : c.bottom === c.skin && !officer ? { noTrousers: true } : {}),
    // The man at the grill: a bald roaring brick with a beard like a doormat.
    ...(big && outfit === 'apron' && !fem && !officer
      ? { hair: 'bald' as const, beard: true, belly: 2 as const }
      : {}),
  };
}

const _down = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _off = new THREE.Vector3();
const _still = new THREE.Vector3();
const _m = new THREE.Matrix4();

type Ankle = { axis: THREE.Vector3; sin: number; cos: number };
/** The distance to the surface at the grid point nearest to a spot; outside the grid, how far outside too. */
function roughDepth(g: Grid, x: number, y: number, z: number): number {
  const near = (v: number, o: number, n: number) =>
    Math.max(0, Math.min(n - 1, Math.round((v - o) / g.cell)));
  const [i, j, k] = [near(x, g.ox, g.nx), near(y, g.oy, g.ny), near(z, g.oz, g.nz)];
  const gone = Math.hypot(x - g.ox - i * g.cell, y - g.oy - j * g.cell, z - g.oz - k * g.cell);
  return g.d[(j * g.nz + k) * g.nx + i]! + (gone > g.cell ? gone : 0);
}

/** What is under the pants. */
const BOXERS = [0xf2f0ea, 0xe87aa0, 0x5fa8e0, 0xe2c23a, 0xd84a3a];

export function createSculptBody(
  c: SculptColors,
  pivots: Partial<Record<PivotName, THREE.Object3D>>,
): SculptBody {
  /** The clothes stay those of the look it was made with; `setLook` only changes their colours. */
  const madeAs = { ...c };
  const variant = variantFor(c);
  const told = made ? JSON.stringify(variant) : '';
  const width = BUILD_WIDTH[c.build ?? 'average'];
  const q = quality;
  const palette = buildPalette(c);
  /** With the pants round the ankles (`setPants`): underwear on the hips and thighs, bare shins, cloth at the hem. */
  let down: { hips: Float32Array; shins: Float32Array } | null = null;
  /** Trousers the colour of the skin mean none: they had pockets, a fly and hems all the same. */
  const none = () => !c.bare && c.bottom === c.skin;
  const underwear = () => {
    const hips = palette.slice(),
      shins = palette.slice();
    const boxers = new THREE.Color(BOXERS[lookSeed(c) % BOXERS.length]!);
    for (const slot of [Slot.bottom, Slot.bottomSeam, Slot.bottomHem]) boxers.toArray(hips, slot * 3);
    for (const slot of [Slot.bottom, Slot.bottomSeam])
      shins.set(palette.subarray(Slot.skin * 3, Slot.skin * 3 + 3), slot * 3);
    if (none())
      for (const slot of [Slot.bottomHem, Slot.stitch])
        shins.set(palette.subarray(Slot.skin * 3, Slot.skin * 3 + 3), slot * 3);
    return { hips, shins };
  };
  if (none()) down = underwear();
  /** The colours a part is painted with. */
  const colorsOf = (seg: SegmentName) =>
    !down ? palette : /^hip/.test(seg) ? down.hips : /^knee/.test(seg) ? down.shins : palette;
  const picture: Picture = { value: null };
  const material = bodyMaterial(picture);
  const legMat = legMaterial(picture);
  const parts = new Map<SegmentName, Part>();
  const meshes: THREE.Mesh[] = [];
  // The shin and the two shoes. Their matrices are written by hand: they are in no scene.
  const bones = [0, 1, 2].map(() => new THREE.Bone());
  const skeleton = new THREE.Skeleton(
    bones,
    bones.map(() => new THREE.Matrix4()),
  );
  /** Each foot against its shin: the turn itself, and the same as an axis with its sine and cosine. */
  const ankle = {
    L: { turn: new THREE.Quaternion(), axis: new THREE.Vector3(1, 0, 0), sin: 0, cos: 1 },
    R: { turn: new THREE.Quaternion(), axis: new THREE.Vector3(1, 0, 0), sin: 0, cos: 1 },
  };
  /** The ankle a part bends at, or null while it is straight. */
  const bentAt = (p: Part) => {
    const side = ankleSide(p.seg.name);
    return side && Math.abs(ankle[side].sin) + 1 - ankle[side].cos > 1e-4 ? ankle[side] : null;
  };
  /**
   * The spots on the straight leg that the bend brings to `at`: one, or a few in the crease. The skin at a
   * height goes `w` of the way with the shoe, and for a known `w` the way back is exact, so only the height
   * has to be looked for.
   */
  const unbend = (at: THREE.Vector3Like, { axis: u, sin, cos }: Ankle): THREE.Vector3[] => {
    const p = _v.set(at.x, at.y - ANKLE_Y, at.z);
    const along = p.dot(u);
    const across = _w.crossVectors(u, p);
    const back = (w: number, out: THREE.Vector3) => {
      const a = 1 - w + w * cos;
      const b = w * sin;
      const k = 1 / (a * a + b * b);
      out.copy(p).addScaledVector(u, -along);
      out.multiplyScalar(a * k).addScaledVector(across, -b * k);
      out.addScaledVector(u, along);
      out.y += ANKLE_Y;
      return out;
    };
    const high = (v: THREE.Vector3) => asHigh(v.y, v.z);
    const found: THREE.Vector3[] = [];
    if (asHigh(at.y, at.z) >= SHIN_END) found.push(new THREE.Vector3(at.x, at.y, at.z));
    if (high(back(1, _off)) <= SHOE_TOP) found.push(_off.clone());
    const miss = (y: number) => high(back(withFoot(y), _off)) - y;
    const step = (SHIN_END - SHOE_TOP) / 20;
    let was = miss(SHOE_TOP);
    for (let i = 1; i <= 20; i++) {
      let lo = SHOE_TOP + (i - 1) * step;
      let hi = lo + step;
      const now = miss(hi);
      if (was > 0 !== now > 0) {
        for (let n = 0; n < 12; n++) {
          const mid = (lo + hi) / 2;
          if (miss(mid) > 0 === was > 0) lo = mid;
          else hi = mid;
        }
        found.push(back(withFoot(hi), _off).clone());
      }
      was = now;
    }
    return found;
  };
  /** The one of those that is deepest in the leg, or nearest to it. */
  const straighten = (p: Part, at: THREE.Vector3Like): THREE.Vector3 => {
    const bend = bentAt(p);
    const here = new THREE.Vector3(at.x, at.y, at.z);
    if (!bend) return here;
    const { x: sx, y: sy } = p.mesh.scale;
    let best = Infinity;
    for (const v of unbend(at, bend)) {
      const d = roughDepth(p.grid ?? p.built.grid, v.x / sx, v.y / sy, v.z / sx);
      if (d < best) {
        best = d;
        here.copy(v);
      }
    }
    return here;
  };
  for (const seg of SEGMENTS) {
    const pivot = pivots[seg.name];
    if (!pivot) continue;
    const built = getBuilt(seg, variant, q);
    const base = new THREE.BufferGeometry();
    base.setAttribute('position', built.position);
    base.setAttribute('normal', built.normal);
    base.setIndex(built.index);
    const worn = made?.dress(seg.name, told, q, c, palette, palette, false);
    const baseColor = new THREE.BufferAttribute(
      worn?.color ?? new Float32Array(built.mesh.vertexCount * 3),
      3,
    );
    if (!worn) paint(baseColor.array as Float32Array, built.mesh.slots, palette);
    base.setAttribute('color', baseColor);
    const clothes = PARTS.includes(seg.name);
    if (worn) wear(base, worn);
    else if (clothes) dress(base, c, seg.name, built.mesh.position, built.mesh.slots, built, false);
    const edge = edgeOf(seg, variant);
    if (edge && !worn) edgeAttribute(base, edge, built.mesh.slots, palette);
    base.boundingSphere = built.sphere.clone();
    let mesh = new THREE.Mesh(base, clothes ? material : seg.head ? headMaterial() : bareMaterial());
    if (built.skin) {
      base.setAttribute('skinIndex', built.skin[0]);
      base.setAttribute('skinWeight', built.skin[1]);
      const legMesh = new THREE.SkinnedMesh(base, legMat);
      legMesh.customDepthMaterial = legShadow ??= new THREE.MeshDepthMaterial();
      legMesh.bindMode = THREE.DetachedBindMode;
      legMesh.bind(skeleton, new THREE.Matrix4());
      legMesh.boundingSphere = built.sphere.clone();
      legMesh.boundingSphere.radius += 0.12;
      mesh = legMesh;
    }
    const chunk = chunkOf(seg.name, variant.big);
    const wide = (WIDENED.has(seg.name) ? width : 1) * chunk[0];
    mesh.scale.set(wide, chunk[1], wide);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    pivot.add(mesh);
    meshes.push(mesh);
    parts.set(seg.name, {
      seg,
      built,
      mesh,
      base,
      baseColor,
      grid: null,
      wound: null,
      soaks: [],
      soakedAt: 0,
      stale: false,
    });
  }
  /**
   * The clothes' picture in the colours they have now. A passer-by in clothes nobody has worn yet walks in with
   * the parts that are ready, and gets the others one at a time (`update`): all at once is a hitch.
   */
  let toBake: SegmentDef[] = [];
  const picturize = () => {
    const dressed = [...parts.values()].filter((p) => PARTS.includes(p.seg.name));
    const tile = (p: Part) => tiles.get(tileKey(p.seg, variant, q));
    picture.value = paintPicture(
      picture.value,
      dressed.map((p) => [p.seg.name, tile(p), colorsOf(p.seg.name)] as const),
      made
        ? (data) => {
            const ready = dressed.filter(tile).map((p) => p.seg.name);
            made!.picture(told, q, ready.join(), palette, down?.hips ?? null, down?.shins ?? null, data);
          }
        : undefined,
    );
    toBake = dressed.filter((p) => tile(p) === undefined).map((p) => p.seg);
  };
  picturize();
  const headPart = parts.get('neck')!; // missing only on a lone limb (groundLimbs.ts), which has no use for one
  const [legL, legR] = [parts.get('kneeL'), parts.get('kneeR')];

  const flows = (p: Part) => supportsDetail(p.soaks.length) && p.seg.name === 'spine';
  const redo = <K extends 0 | 1 | 2>(p: Part, what: K) => {
    const colors = colorsOf(p.seg.name);
    const flow = what ? !!p.detail : flows(p);
    return made!.remake(
      p.hurt!,
      what,
      c,
      colors,
      palette,
      !!down,
      flow,
      p.soaks,
      clock,
      p.mesh.scale,
      downOf(p),
    );
  };
  const remesh = (p: Part) => {
    p.stale = false;
    const anew = p.hurt ? redo(p, 0) : null;
    const data = anew ?? meshGrid(p.grid!);
    if (!anew) setEdge(data, p.seg, variant, p.grid!.cell);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.normal, 3));
    geo.setIndex(new THREE.BufferAttribute(data.index, 1));
    const color = new THREE.BufferAttribute(anew?.color ?? new Float32Array(data.vertexCount * 3), 3);
    if (!anew) paint(color.array as Float32Array, data.slots, colorsOf(p.seg.name));
    geo.setAttribute('color', color);
    const edge = edgeOf(p.seg, variant);
    if (anew) wear(geo, anew);
    else if (edge) edgeAttribute(geo, edge, data.slots, palette);
    if (!anew && PARTS.includes(p.seg.name))
      dress(geo, c, p.seg.name, data.position, data.slots, p.built, true, !!down);
    const side = ankleSide(p.seg.name);
    if (side) {
      const skin = anew ? skinned(anew)! : skinOf(data.position, side, p.mesh.scale.y, p.mesh.scale.x)!;
      geo.setAttribute('skinIndex', skin[0]);
      geo.setAttribute('skinWeight', skin[1]);
    }
    geo.boundingSphere = p.built.sphere.clone();
    p.wound?.geo.dispose();
    p.wound = { geo, slots: new THREE.BufferAttribute(data.slots, 3), color };
    if (flows(p)) {
      p.detail ??= createDetail(material, (m) => sharpEdges(clothed(m, picture)));
      geo.setAttribute('pdMask', new THREE.BufferAttribute(anew?.mask ?? fabricMask(data.slots), 1));
      p.mesh.material = p.detail.material;
    } else if (p.detail) {
      p.mesh.material = material; // only ever a trunk
      p.detail.material.dispose();
      delete p.detail;
    }
    p.mesh.geometry = geo;
    // C# has stained it already.
    if (anew && !p.detail) p.soakedAt = clock;
    else stain(p);
  };
  let clock = 0;
  /** Built or healed since the last `update`. */
  let fresh = true;
  /** The world's down in this part's own space. */
  const downOf = (p: Part) => _down.set(0, -1, 0).applyQuaternion(p.mesh.getWorldQuaternion(_q).invert());
  /** Paints the spreading stains onto a wounded part's colours as they stand at `clock`. */
  const stain = (p: Part) => {
    if (!p.wound || !p.soaks.length) return;
    if (p.detail) {
      p.detail.update(p.soaks, clock, downOf(p));
      p.soakedAt = clock;
      return;
    }
    if (p.hurt) {
      const w = redo(p, 2);
      const { pdPaint, pdEdge } = p.wound.geo.attributes as Record<string, THREE.BufferAttribute>;
      refill(p.wound.color, w.color);
      if (w.paint) refill(pdPaint!, w.paint);
      if (w.edge) refill(pdEdge!, w.edge);
      p.soakedAt = clock;
      return;
    }
    const pos = p.wound.geo.getAttribute('position').array as Float32Array;
    const wet = p.wound.geo.getAttribute('pdPaint') as THREE.BufferAttribute | undefined;
    const edge = edgeOf(p.seg, variant);
    const bloody = (wet?.array as Uint8Array | undefined) ?? new Uint8Array(p.wound.slots.count * 4);
    soakColors(
      p.wound.color.array as Float32Array,
      pos,
      p.wound.slots.array as Float32Array,
      p.soaks,
      colorsOf(p.seg.name),
      clock,
      downOf(p),
      p.mesh.scale.y / p.mesh.scale.x,
      bloody,
    );
    if (edge) edgeAttribute(p.wound.geo, edge, p.wound.slots.array, colorsOf(p.seg.name), bloody);
    if (wet) wet.needsUpdate = true;
    p.wound.color.needsUpdate = true;
    p.soakedAt = clock;
  };

  const repaint = () => {
    picturize();
    for (const p of parts.values()) {
      const clothes = PARTS.includes(p.seg.name);
      if (made) {
        const w = made.dress(p.seg.name, told, q, c, colorsOf(p.seg.name), palette, !!down);
        wear(p.base, w);
        refill(p.baseColor, w.color);
        if (!p.wound) continue;
        const h = redo(p, 1);
        wear(p.wound.geo, h);
        refill(p.wound.color, h.color);
        if (p.detail) stain(p);
        else if (p.soaks.length) p.soakedAt = clock;
        continue;
      }
      if (clothes)
        dress(p.base, c, p.seg.name, p.built.mesh.position, p.built.mesh.slots, p.built, false, !!down);
      paint(p.baseColor.array as Float32Array, p.built.mesh.slots, colorsOf(p.seg.name));
      p.baseColor.needsUpdate = true;
      const edge = edgeOf(p.seg, variant);
      if (edge) edgeAttribute(p.base, edge, p.built.mesh.slots, palette);
      if (p.wound) {
        paint(
          p.wound.color.array as Float32Array,
          p.wound.slots.array as Float32Array<ArrayBuffer>,
          colorsOf(p.seg.name),
        );
        p.wound.color.needsUpdate = true;
        if (edge) edgeAttribute(p.wound.geo, edge, p.wound.slots.array, palette);
        const at = p.wound.geo.getAttribute('position').array as Float32Array;
        if (clothes)
          dress(p.wound.geo, c, p.seg.name, at, p.wound.slots.array as Float32Array, p.built, true, !!down);
        stain(p);
      }
    }
  };

  return {
    meshes,
    head: headPart?.mesh,
    faceHead: () => ({
      mesh: headPart.mesh,
      slots: (headPart.wound?.slots.array ?? headPart.built.mesh.slots) as Float32Array,
      whole: { geometry: headPart.base, slots: headPart.built.mesh.slots },
    }),
    setAnkle(side, turn) {
      const a = ankle[side];
      const leg = side === 'L' ? legL : legR;
      if (!leg || a.turn.equals(turn)) return;
      a.turn.copy(turn);
      const half = Math.hypot(turn.x, turn.y, turn.z);
      if (half > 1e-9) a.axis.set(turn.x / half, turn.y / half, turn.z / half);
      a.sin = 2 * half * turn.w;
      a.cos = 1 - 2 * half * half;
      const { x, y } = leg.mesh.scale;
      // Bent as it is drawn: out of the mesh's own squashed space, round the ankle, and back into it.
      bones[side === 'L' ? 1 : 2]!.matrixWorld.makeScale(1 / x, 1 / y, 1 / x)
        .multiply(_m.makeTranslation(0, ANKLE_Y, 0))
        .multiply(_m.makeRotationFromQuaternion(turn))
        .multiply(_m.makeTranslation(0, -ANKLE_Y, 0))
        .multiply(_m.makeScale(x, y, x));
    },
    straight(pivot, local) {
      const p = parts.get(segmentOf(pivot));
      return p ? straighten(p, local) : new THREE.Vector3(local.x, local.y, local.z);
    },
    dispose() {
      skeleton.dispose();
      picture.value?.dispose();
      material.dispose();
      legMat.dispose();
      for (const p of parts.values()) p.dots?.material.dispose();
    },
    setLook(look) {
      c = look;
      buildPalette(look, palette);
      down = down || none() ? underwear() : null;
      repaint();
    },
    setPants(isDown) {
      const show = isDown || none();
      if (show === !!down) return;
      down = show ? underwear() : null;
      repaint();
    },
    update(t) {
      clock = t;
      if (toBake.length) {
        if (toBake.some((seg) => tiles.has(tileKey(seg, variant, q)))) picturize();
        else if (!painter?.(madeAs, q) && performance.now() - bakedAt > 30) {
          getTile(toBake[0]!, variant, q);
          picturize();
          bakedAt = performance.now();
        }
      }
      // One a frame: a round in the belly can reach four parts, and doing them all at once is a hitch.
      // A body just built or just healed (the video jumped to another moment) gets all its holes now.
      for (const p of parts.values())
        if (p.stale) {
          remesh(p);
          if (!fresh) break;
        }
      fresh = false;
      for (const p of parts.values()) {
        if (p.dots) p.dots.update(t, downOf(p));
        if (!p.wound || !p.soaks.length) continue;
        if (p.detail) {
          stain(p);
          continue;
        }
        const newest = p.soaks[p.soaks.length - 1]!.t0;
        // Resolve the first second more often and catch a seek past the final frame.
        const spreading = t - newest < SOAK_SECONDS + 0.6;
        const interval = t - newest < 1.2 ? 0.125 : 0.32;
        if (
          !(spreading && Math.abs(t - p.soakedAt) >= interval) &&
          !(t >= newest + SOAK_SECONDS && p.soakedAt < newest + SOAK_SECONDS)
        )
          continue;
        if (!p.hurt)
          paint(
            p.wound.color.array as Float32Array,
            p.wound.slots.array as Float32Array<ArrayBuffer>,
            colorsOf(p.seg.name),
          );
        stain(p);
      }
    },
    scaleOf(pivot) {
      const s = parts.get(segmentOf(pivot))?.mesh.scale;
      return s ? [s.x, s.y] : [1, 1];
    },
    colorAt(pivot, spot) {
      const p = parts.get(segmentOf(pivot));
      if (!p) return null;
      const at = straighten(p, spot);
      const g = p.built.grid;
      const { x: sx, y: sy } = p.mesh.scale;
      const i = Math.round((at.x / sx - g.ox) / g.cell);
      const j = Math.round((at.y / sy - g.oy) / g.cell);
      const k = Math.round((at.z / sx - g.oz) / g.cell);
      // The nearest corner just under the skin: the ones outside it carry no colour of their own.
      let best = -1;
      let near = 1e9;
      for (let b = j - 2; b <= j + 2; b++)
        for (let c = k - 2; c <= k + 2; c++)
          for (let a = i - 2; a <= i + 2; a++) {
            if (a < 0 || b < 0 || c < 0 || a >= g.nx || b >= g.ny || c >= g.nz) continue;
            const n = (b * g.nz + c) * g.nx + a;
            const far = (a - i) ** 2 + (b - j) ** 2 + (c - k) ** 2;
            if (g.d[n]! < 0 && far < near) {
              near = far;
              best = n;
            }
          }
      if (best < 0) return null;
      const s = g.slot[best]! * 3;
      const pal = colorsOf(p.seg.name);
      return new THREE.Color().setRGB(pal[s]!, pal[s + 1]!, pal[s + 2]!, THREE.LinearSRGBColorSpace);
    },
    depth(pivot, spot) {
      const p = parts.get(segmentOf(pivot));
      if (!p) return 1;
      const at = straighten(p, spot);
      const { x: sx, y: sy } = p.mesh.scale;
      return sampleGrid(p.grid ?? p.built.grid, at.x / sx, at.y / sy, at.z / sx) * Math.min(sx, sy);
    },
    carve(pivot, hit, radius, seed, later) {
      const p = parts.get(segmentOf(pivot));
      if (!p) return;
      // The hole is dug in the straight leg: a hit on a turned foot is turned back first.
      const at = bentAt(p) ? straighten(p, hit) : hit;
      // A widened segment's mesh is scaled: dig where the hit is in the mesh's own space.
      const sx = p.mesh.scale.x;
      const sy = p.mesh.scale.y;
      const local = sx === 1 && sy === 1 ? at : { x: at.x / sx, y: at.y / sy, z: at.z / sx };
      if (radius < DOT_MAX && DOTTED.test(p.seg.name) && !p.grid) {
        if (!p.dots) {
          const legs = !!p.built.skin;
          p.dots = createDots(legs ? legMaterial(picture) : bodyMaterial(picture), p.mesh.scale);
          p.mesh.material = p.dots.material;
        }
        p.dots.add(local, radius, clock);
        return;
      }
      if (!p.grid) {
        const g = p.built.grid;
        p.grid = { ...g, d: g.d.slice(), slot: g.slot.slice() };
        p.hurt = made?.wound(p.seg.name, told, q);
      }
      // A stain is as big as its hole, the same on a part that is drawn wider than the trunk.
      const size = Math.min(1, 0.3 + radius * 9) * Math.min(1, CHUNK.spine![0] / sx);
      const same = p.soaks.find((k) => Math.hypot(k.x - local.x, k.y - local.y, k.z - local.z) < 0.05);
      if (same) same.size = Math.max(same.size ?? 1, size);
      else p.soaks.push({ x: local.x, y: local.y, z: local.z, t0: clock, size });
      const t0 = performance.now();
      const thin = p.seg.name === 'neck' || p.seg.name === 'spine' ? 1 : 1 / sx;
      const wide = radius / BODY_SCALE / sx;
      if (p.hurt) p.hurt.Dig(local.x, local.y, local.z, wide, seed, sy / sx, thin, p.grid.d);
      else
        carveGrid(
          p.grid,
          local.x,
          local.y,
          local.z,
          wide,
          seed,
          {
            d0: p.built.grid.d,
            slot0: p.built.grid.slot,
            bone: p.seg.bone,
            ribs: p.seg.name === 'spine',
            thin,
          },
          sy / sx,
        );
      if (later) p.stale = true;
      else remesh(p);
      const ms = performance.now() - t0;
      carveCost.carves += 1;
      carveCost.lastMs = ms;
      carveCost.totalMs += ms;
      if (ms > carveCost.maxMs) carveCost.maxMs = ms;
    },
    probe(pivot, from, dir, maxDist) {
      const p = parts.get(segmentOf(pivot));
      if (!p) return { enter: null, exit: null };
      const sx = p.mesh.scale.x;
      const sy = p.mesh.scale.y;
      const bend = bentAt(p);
      if (bend) {
        // A straight ray is a curve through the straight leg: walk it as drawn and turn each spot back.
        const g = p.grid ?? p.built.grid;
        const spot = (t: number) =>
          new THREE.Vector3(from.x + dir.x * t, from.y + dir.y * t, from.z + dir.z * t);
        const inside = (t: number) =>
          unbend(spot(t), bend).some(
            (v) => probeGrid(g, { x: v.x / sx, y: v.y / sy, z: v.z / sx }, _still, 0).enter,
          );
        const edge = (lo: number, hi: number, inAtHi: boolean) => {
          for (let n = 0; n < 5; n++) {
            const mid = (lo + hi) / 2;
            if (inside(mid) === inAtHi) hi = mid;
            else lo = mid;
          }
          return spot((lo + hi) / 2);
        };
        const step = g.cell * 0.5;
        let enter = inside(0) ? spot(0) : null;
        for (let t = step; t <= maxDist; t += step) {
          if (inside(t) === !!enter) continue;
          const at = edge(t - step, t, !enter);
          if (enter) return { enter, exit: at };
          enter = at;
        }
        return { enter, exit: null };
      }
      if (sx === 1 && sy === 1) return probeGrid(p.grid ?? p.built.grid, from, dir, maxDist);
      const r = probeGrid(
        p.grid ?? p.built.grid,
        { x: from.x / sx, y: from.y / sy, z: from.z / sx },
        { x: dir.x / sx, y: dir.y / sy, z: dir.z / sx },
        maxDist,
      );
      for (const v of [r.enter, r.exit]) v?.set(v.x * sx, v.y * sy, v.z * sx);
      return r;
    },
    heal() {
      fresh = true;
      for (const p of parts.values()) {
        // Also when it is dug but not drawn yet, or the hole would come back on the next `update`.
        p.grid = null;
        p.hurt?.Drop();
        delete p.hurt;
        p.stale = false;
        p.soaks.length = 0;
        if (p.dots) {
          p.dots.material.dispose();
          delete p.dots;
          p.mesh.material = p.built.skin ? legMat : material;
        }
        if (!p.wound) continue;
        p.mesh.geometry = p.base;
        if (p.detail) {
          p.detail.material.dispose();
          delete p.detail;
          p.mesh.material = material; // only ever a trunk
        }
        p.wound.geo.dispose();
        p.wound = null;
      }
    },
    carved() {
      let n = 0;
      for (const p of parts.values()) if (p.wound || p.dots) n++;
      return n;
    },
    triangles() {
      let n = 0;
      for (const p of parts.values())
        n += p.wound ? p.wound.geo.index!.count / 3 : p.built.mesh.triangleCount;
      return n;
    },
  };
}

export { SLOT_COUNT, SEGMENT_BY_NAME, carveGrid };
