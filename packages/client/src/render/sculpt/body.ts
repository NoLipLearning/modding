import * as THREE from 'three';
import { setFlat, toonGradient } from '../style';
import { BODY_SCALE, type JointName } from '@ci/sim';
import { SEGMENTS, SEGMENT_BY_NAME, out, type SegmentDef, type SegmentName, type Variant } from './anatomy';
import { allocGrid, meshGrid, type Grid, type MeshData } from './mesher';
import { buildPalette, SLOT_COUNT, type SculptColors } from './palette';
import type { Build } from '@ci/shared';
import { carveGrid, probeGrid, soakColors, SOAK_SECONDS, type Soak } from './carve';

export type SculptQuality = 'high' | 'low';
/** Grid cell sizes in rig units (the rig is 1.96 m tall; the root scales it by BODY_SCALE). */
const CELLS: Record<SculptQuality, { body: number; head: number }> = {
  high: { body: 0.015, head: 0.01 },
  low: { body: 0.025, head: 0.015 },
};
let quality: SculptQuality = 'high';
/** Quality for bodies made from now on (already built bodies keep theirs). */
export function setSculptQuality(q: SculptQuality): void {
  quality = q;
}

/** One shared material: every sculpted body uses it, so no new shader programs appear. */
let material: THREE.MeshToonMaterial | null = null;
function sharedMaterial(): THREE.MeshToonMaterial {
  if (!material) {
    material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() });
    setFlat(material, false); // smooth skin and cloth: facets read as lumps on bodies this small
  }
  return material;
}

// ---- pristine segments, meshed once per (segment, variant, quality) and shared -----------------

export type Built = {
  grid: Grid;
  mesh: MeshData;
  position: THREE.BufferAttribute;
  normal: THREE.BufferAttribute;
  slots: THREE.BufferAttribute;
  index: THREE.BufferAttribute;
  sphere: THREE.Sphere;
};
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
  const cell = seg.head ? CELLS[q].head : CELLS[q].body;
  const [x0, x1, y0, y1, z0, z1] = seg.box;
  const pad = 2;
  const ox = (Math.floor(x0 / cell) - pad) * cell;
  const oy = (Math.floor(y0 / cell) - pad) * cell;
  const oz = (Math.floor(z0 / cell) - pad) * cell;
  const nx = Math.ceil(x1 / cell) + pad - Math.floor(x0 / cell) + 1;
  const ny = Math.ceil(y1 / cell) + pad - Math.floor(y0 / cell) + 1;
  const nz = Math.ceil(z1 / cell) + pad - Math.floor(z0 / cell) + 1;
  const g = allocGrid(nx, ny, nz, ox, oy, oz, cell);
  let n = 0;
  for (let j = 0; j < ny; j++)
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++, n++) {
        const x = ox + i * cell;
        const y = oy + j * cell;
        const z = oz + k * cell;
        // Outside the segment's box nothing of it exists; keeps the padding empty.
        const outside =
          x < x0 - cell || x > x1 + cell || y < y0 - cell || y > y1 + cell || z < z0 - cell || z > z1 + cell;
        if (outside) {
          g.d[n] = cell;
          continue;
        }
        g.d[n] = seg.sample(x, y, z, v);
        g.slot[n] = out.slot;
      }
  return g;
}

function toBuilt(grid: Grid): Built {
  const mesh = meshGrid(grid);
  const position = new THREE.BufferAttribute(mesh.position, 3);
  const sphere = new THREE.Sphere();
  sphere.setFromPoints(
    Array.from({ length: Math.min(mesh.vertexCount, 4000) }, (_, i) => {
      const k = Math.floor((i * mesh.vertexCount) / Math.min(mesh.vertexCount, 4000));
      return new THREE.Vector3(mesh.position[k * 3], mesh.position[k * 3 + 1], mesh.position[k * 3 + 2]);
    }),
  );
  sphere.radius += 0.02;
  return {
    grid,
    mesh,
    position,
    normal: new THREE.BufferAttribute(mesh.normal, 3),
    slots: new THREE.BufferAttribute(mesh.slots, 3),
    index: new THREE.BufferAttribute(mesh.index, 1),
    sphere,
  };
}

export function getBuilt(seg: SegmentDef, v: Variant, q: SculptQuality = quality): Built {
  const key = `${seg.name}|${seg.variantKey(v)}|${q}`;
  let b = cache.get(key);
  if (!b) cache.set(key, (b = toBuilt(buildGrid(seg, v, q))));
  return b;
}

// ---- per-person body ----------------------------------------------------------------------------

type PivotName = Exclude<JointName, 'footL' | 'footR'>;
export type SculptBody = {
  meshes: THREE.Mesh[];
  /** The neck-and-head mesh. */
  head: THREE.Mesh;
  /** The head and the material slots of its vertices as they stand, for the drawn face. */
  faceHead(): { mesh: THREE.Mesh; slots: Float32Array };
  setLook(c: SculptColors): void;
  /**
   * Tears a ragged crater out of the segment on `pivot`: `local` is in that pivot's space (rig
   * units, as `pivots[...]` use), `radius` in metres. The same seed always digs the same hole.
   * With `later` the mesh is rebuilt on the next carve without it (or the next `update`), so a shot's
   * several craters cost one rebuild instead of five.
   */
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
  /** Carved but not rebuilt yet (see `carve`'s `later`). */
  stale: boolean;
};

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

/** Outfits with long sleeves, the belly each build gets, and how wide its torso is drawn (plan C8). */
const LONG_SLEEVES = new Set(['hoodie', 'suit', 'cardigan', 'robe', 'jogger']);
const BELLY: Record<Build, 0 | 1 | 2> = { slim: 0, average: 1, heavy: 2, stocky: 1 };
export const BUILD_WIDTH: Record<Build, number> = { slim: 0.9, average: 1, heavy: 1.06, stocky: 1.12 };
/**
 * PREVIEW (not in the game yet): the chunky body. Thicker trunk and limbs on the same skeleton; the
 * big head and hands are scaled on their pivots in `humanView.ts`. Each factor widens x and z alike,
 * which is what `carve` and `probe` already undo for a widened part, so wounds land where they hit.
 */
export const bodyStyle = {
  chunky: typeof location !== 'undefined' && new URLSearchParams(location.search).get('chunky') === '1',
};
/** How far the hips sit lower on the chunky body's short legs (rig units). */
export const chunkyDrop = (): number =>
  bodyStyle.chunky ? 0.45 * (1 - CHUNK.hipL![1]) + 0.501 * (1 - CHUNK.kneeL![1]) : 0;
/** How much wider (x and z) and how much shorter (y) each part is drawn. */
export const CHUNK: Partial<Record<SegmentName, readonly [number, number]>> = {
  spine: [1.36, 0.9],
  hips: [1.5, 1],
  shoulderL: [1.5, 0.72],
  shoulderR: [1.5, 0.72],
  elbowL: [1.6, 0.72],
  elbowR: [1.6, 0.72],
  hipL: [1.5, 0.52],
  hipR: [1.5, 0.52],
  kneeL: [1.85, 0.58],
  kneeR: [1.85, 0.58],
};
/** The segments a build widens. */
const WIDENED = new Set<SegmentName>(['spine', 'hips']);

/** Same seed logic as the old blocky details: one look always gets the same hair and beard. */
export function lookSeed(c: SculptColors): number {
  let h = 2166136261;
  for (const v of [c.skin, c.top, c.bottom, c.hair]) h = Math.imul(h ^ v, 16777619);
  return h >>> 0;
}
export function variantFor(c: SculptColors): Variant {
  const seed = lookSeed(c);
  const officer = !!c.vest;
  const pick = <T>(list: readonly T[], salt: number): T =>
    list[(((seed >>> salt) ^ (seed >>> 3)) >>> 0) % list.length]!;
  const hair = officer
    ? pick(['buzz', 'buzz', 'short', 'cap', 'cap'] as const, 5)
    : pick(['short', 'long', 'buzz', 'cap', 'bald', 'bun', 'curly', 'short'] as const, 2);
  const beard = !officer && (seed >> 3) % 3 === 0 && hair !== 'cap';
  const outfit = c.outfit ?? 'tee';
  return {
    vest: officer,
    longSleeves: officer || LONG_SLEEVES.has(outfit),
    // A worn hat sits on real hair, not on the sculpted cap.
    hair: c.hat && hair === 'cap' ? 'short' : hair,
    beard,
    stache: !beard && (seed >> 7) % (officer ? 3 : 6) === 0,
    belly: c.build ? BELLY[c.build] : pick([0, 1, 1, 2] as const, 9),
    shirt: officer
      ? 0
      : outfit === 'hoodie' || outfit === 'jogger'
        ? 2
        : outfit === 'tee'
          ? pick([0, 0, 1, 2] as const, 11)
          : 0,
  };
}

const _down = new THREE.Vector3();
const _q = new THREE.Quaternion();

export function createSculptBody(
  c: SculptColors,
  pivots: Partial<Record<PivotName, THREE.Object3D>>,
): SculptBody {
  const variant = variantFor(c);
  const width = BUILD_WIDTH[c.build ?? 'average'];
  const q = quality;
  const palette = buildPalette(c);
  const parts = new Map<SegmentName, Part>();
  const meshes: THREE.Mesh[] = [];
  for (const seg of SEGMENTS) {
    const pivot = pivots[seg.name];
    if (!pivot) continue;
    const built = getBuilt(seg, variant, q);
    const base = new THREE.BufferGeometry();
    base.setAttribute('position', built.position);
    base.setAttribute('normal', built.normal);
    base.setIndex(built.index);
    const baseColor = new THREE.BufferAttribute(new Float32Array(built.mesh.vertexCount * 3), 3);
    paint(baseColor.array as Float32Array, built.mesh.slots, palette);
    base.setAttribute('color', baseColor);
    base.boundingSphere = built.sphere.clone();
    const mesh = new THREE.Mesh(base, sharedMaterial());
    const chunk = bodyStyle.chunky ? CHUNK[seg.name] : undefined;
    const wide = (WIDENED.has(seg.name) ? width : 1) * (chunk?.[0] ?? 1);
    mesh.scale.set(wide, chunk?.[1] ?? 1, wide);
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
  const headPart = parts.get('neck')!;

  const remesh = (p: Part) => {
    p.stale = false;
    const data = meshGrid(p.grid!);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.normal, 3));
    geo.setIndex(new THREE.BufferAttribute(data.index, 1));
    const color = new THREE.BufferAttribute(new Float32Array(data.vertexCount * 3), 3);
    paint(color.array as Float32Array, data.slots, palette);
    geo.setAttribute('color', color);
    geo.boundingSphere = p.built.sphere.clone();
    p.wound?.geo.dispose();
    p.wound = { geo, slots: new THREE.BufferAttribute(data.slots, 3), color };
    p.mesh.geometry = geo;
    stain(p);
  };
  let clock = 0;
  /** Paints the spreading stains onto a wounded part's colours as they stand at `clock`. */
  const stain = (p: Part) => {
    if (!p.wound || !p.soaks.length) return;
    const pos = p.wound.geo.getAttribute('position').array as Float32Array;
    soakColors(
      p.wound.color.array as Float32Array,
      pos,
      p.wound.slots.array as Float32Array,
      p.soaks,
      palette,
      clock,
      _down.set(0, -1, 0).applyQuaternion(p.mesh.getWorldQuaternion(_q).invert()),
    );
    p.wound.color.needsUpdate = true;
    p.soakedAt = clock;
  };

  return {
    meshes,
    head: headPart.mesh,
    faceHead: () => ({
      mesh: headPart.mesh,
      slots: (headPart.wound?.slots.array ?? headPart.built.mesh.slots) as Float32Array,
    }),
    setLook(look) {
      buildPalette(look, palette);
      for (const p of parts.values()) {
        paint(p.baseColor.array as Float32Array, p.built.mesh.slots, palette);
        p.baseColor.needsUpdate = true;
        if (p.wound) {
          paint(
            p.wound.color.array as Float32Array,
            p.wound.slots.array as Float32Array<ArrayBuffer>,
            palette,
          );
          p.wound.color.needsUpdate = true;
          stain(p);
        }
      }
    },
    update(t) {
      clock = t;
      for (const p of parts.values()) if (p.stale) remesh(p);
      for (const p of parts.values()) {
        if (!p.wound || !p.soaks.length) continue;
        const newest = p.soaks[p.soaks.length - 1]!.t0;
        // Repaint twice a second while a stain is still spreading, and once more when it is done.
        const spreading = t - newest < SOAK_SECONDS + 0.6;
        if (!(spreading && Math.abs(t - p.soakedAt) >= 0.5)) continue;
        paint(p.wound.color.array as Float32Array, p.wound.slots.array as Float32Array<ArrayBuffer>, palette);
        stain(p);
      }
    },
    carve(pivot, at, radius, seed, later) {
      const p = parts.get(segmentOf(pivot));
      if (!p) return;
      // A widened segment's mesh is scaled: dig where the hit is in the mesh's own space.
      const sx = p.mesh.scale.x;
      const sy = p.mesh.scale.y;
      const local = sx === 1 && sy === 1 ? at : { x: at.x / sx, y: at.y / sy, z: at.z / sx };
      if (!p.grid) {
        const g = p.built.grid;
        p.grid = { ...g, d: g.d.slice(), slot: g.slot.slice() };
      }
      if (!p.soaks.some((k) => Math.hypot(k.x - local.x, k.y - local.y, k.z - local.z) < 0.05))
        p.soaks.push({ x: local.x, y: local.y, z: local.z, t0: clock });
      const t0 = performance.now();
      carveGrid(p.grid, local.x, local.y, local.z, radius / BODY_SCALE, seed, {
        d0: p.built.grid.d,
        slot0: p.built.grid.slot,
        bone: p.seg.bone,
        ribs: p.seg.name === 'spine',
      });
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
      for (const p of parts.values()) {
        if (!p.wound) continue;
        p.mesh.geometry = p.base;
        p.wound.geo.dispose();
        p.wound = null;
        p.grid = null;
        p.stale = false;
        p.soaks.length = 0;
      }
    },
    carved() {
      let n = 0;
      for (const p of parts.values()) if (p.wound) n++;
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
