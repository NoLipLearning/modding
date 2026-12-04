import * as THREE from 'three';
import { setFlat, toonGradient } from '../style';
import { BODY_SCALE, type JointName } from '@ci/sim';
import { SEGMENTS, SEGMENT_BY_NAME, out, type SegmentDef, type SegmentName, type Variant } from './anatomy';
import { allocGrid, meshGrid, type Grid, type MeshData } from './mesher';
import { buildPalette, Slot, SLOT_COUNT, type SculptColors } from './palette';
import { hash32, rng, rnd, vnoise } from './sdf';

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
    setFlat(material, true);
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
  setLook(c: SculptColors): void;
  /**
   * Tears a ragged crater out of the segment on `pivot`: `local` is in that pivot's space (rig
   * units, as `pivots[...]` use), `radius` in metres. The same seed always digs the same hole.
   */
  carve(pivot: JointName, local: THREE.Vector3Like, radius: number, seed: number): void;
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
};

const segmentOf = (pivot: JointName) =>
  (pivot === 'footL' ? 'kneeL' : pivot === 'footR' ? 'kneeR' : pivot) as SegmentName;

/** Trilinear signed distance at a point (outside the grid counts as empty). */
function sampleGrid(g: Grid, x: number, y: number, z: number): number {
  const fx = (x - g.ox) / g.cell;
  const fy = (y - g.oy) / g.cell;
  const fz = (z - g.oz) / g.cell;
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const k = Math.floor(fz);
  if (i < 0 || j < 0 || k < 0 || i >= g.nx - 1 || j >= g.ny - 1 || k >= g.nz - 1) return 1;
  const tx = fx - i;
  const ty = fy - j;
  const tz = fz - k;
  const at = (a: number, b: number, c: number) => g.d[((j + b) * g.nz + (k + c)) * g.nx + i + a]!;
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(at(0, 0, 0), at(1, 0, 0), tx), l(at(0, 0, 1), at(1, 0, 1), tx), tz),
    l(l(at(0, 1, 0), at(1, 1, 0), tx), l(at(0, 1, 1), at(1, 1, 1), tx), tz),
    ty,
  );
}

function probeGrid(
  g: Grid,
  from: THREE.Vector3Like,
  dir: THREE.Vector3Like,
  maxDist: number,
): { enter: THREE.Vector3 | null; exit: THREE.Vector3 | null } {
  const step = g.cell * 0.5;
  const at = (t: number) => sampleGrid(g, from.x + dir.x * t, from.y + dir.y * t, from.z + dir.z * t);
  const refine = (lo: number, hi: number) => {
    for (let n = 0; n < 5; n++) {
      const mid = (lo + hi) / 2;
      if (at(mid) < 0 === at(hi) < 0) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  };
  const point = (t: number) => new THREE.Vector3(from.x + dir.x * t, from.y + dir.y * t, from.z + dir.z * t);
  let enter: number | null = null;
  let prev = at(0);
  if (prev < 0) enter = 0;
  for (let t = step; t <= maxDist; t += step) {
    const d = at(t);
    if (enter === null && d < 0 && prev >= 0) enter = refine(t - step, t);
    else if (enter !== null && d >= 0 && prev < 0)
      return { enter: point(enter), exit: point(refine(t - step, t)) };
    prev = d;
  }
  return { enter: enter === null ? null : point(enter), exit: null };
}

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
  return {
    vest: officer,
    longSleeves: officer,
    hair,
    beard,
    stache: !beard && (seed >> 7) % (officer ? 3 : 6) === 0,
    belly: pick([0, 1, 1, 2] as const, 9),
    shirt: officer ? 0 : pick([0, 0, 1, 2] as const, 11),
  };
}

export function createSculptBody(
  c: SculptColors,
  pivots: Partial<Record<PivotName, THREE.Object3D>>,
): SculptBody {
  const variant = variantFor(c);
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
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    pivot.add(mesh);
    meshes.push(mesh);
    parts.set(seg.name, { seg, built, mesh, base, baseColor, grid: null, wound: null });
  }
  const headPart = parts.get('neck')!;

  const remesh = (p: Part) => {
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
  };

  return {
    meshes,
    head: headPart.mesh,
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
        }
      }
    },
    carve(pivot, local, radius, seed) {
      const p = parts.get(segmentOf(pivot));
      if (!p) return;
      if (!p.grid) {
        const g = p.built.grid;
        p.grid = { ...g, d: g.d.slice(), slot: g.slot.slice() };
      }
      const t0 = performance.now();
      carveGrid(p.grid, local.x, local.y, local.z, radius / BODY_SCALE, seed, {
        d0: p.built.grid.d,
        slot0: p.built.grid.slot,
        bone: p.seg.bone,
      });
      remesh(p);
      const ms = performance.now() - t0;
      carveCost.carves += 1;
      carveCost.lastMs = ms;
      carveCost.totalMs += ms;
      if (ms > carveCost.maxMs) carveCost.maxMs = ms;
    },
    probe(pivot, from, dir, maxDist) {
      const p = parts.get(segmentOf(pivot));
      if (!p) return { enter: null, exit: null };
      return probeGrid(p.grid ?? p.built.grid, from, dir, maxDist);
    },
    heal() {
      for (const p of parts.values()) {
        if (!p.wound) continue;
        p.mesh.geometry = p.base;
        p.wound.geo.dispose();
        p.wound = null;
        p.grid = null;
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

/** How deep the clothing goes, and the thin line of skin under it (rig units). */
const CLOTH_DEEP = 0.015;
const SKIN_DEEP = 0.007;
const CLOTH_SLOTS = new Set<number>([
  Slot.top,
  Slot.topDark,
  Slot.topRing,
  Slot.bottom,
  Slot.bottomSeam,
  Slot.bottomHem,
  Slot.vest,
  Slot.belt,
  Slot.shoe,
  Slot.sole,
  Slot.lace,
  Slot.hat,
]);
/** The untouched body under a carve: its distances and slots, and the bone that cannot be dug out. */
export type Layers = {
  d0: Float32Array;
  slot0: Uint8Array;
  bone(x: number, y: number, z: number): number;
};

/**
 * Digs a ragged sphere out of a grid: nodes inside it become outside, nodes on the new surface take
 * the colour of the layer they are in, and a band around it is blood-stained. With `layers` the body
 * comes apart in order: a frayed rim of clothing, a thin line of skin, red flesh, and a pale bone
 * core that stays whatever is dug. Everything comes from `seed`, never Math.random.
 */
export function carveGrid(
  g: Grid,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  seed: number,
  layers?: Layers,
): void {
  const r = rng(hash32(seed, 7));
  const nox = r() * 6.28;
  const noy = r() * 6.28;
  const noz = r() * 6.28;
  const reach = radius * 1.4 + 0.03;
  const { nx, ny, nz, cell } = g;
  const lo = (c: number, o: number) => Math.max(0, Math.floor((c - reach - o) / cell));
  const hi = (c: number, o: number, n: number) => Math.min(n - 1, Math.ceil((c + reach - o) / cell));
  const sd = hash32(seed, 11);
  for (let j = lo(cy, g.oy); j <= hi(cy, g.oy, ny); j++)
    for (let k = lo(cz, g.oz); k <= hi(cz, g.oz, nz); k++)
      for (let i = lo(cx, g.ox); i <= hi(cx, g.ox, nx); i++) {
        const n = (j * nz + k) * nx + i;
        const x = g.ox + i * cell;
        const y = g.oy + j * cell;
        const z = g.oz + k * cell;
        const e = Math.hypot(x - cx, y - cy, z - cz);
        const carve = e - radius * (1 + 0.38 * vnoise(x + nox, y + noy, z + noz));
        const d = g.d[n]!;
        if (-carve > d - 0.004 && d < 0.02) {
          const q = rnd(n * 0.37 + sd * 1e-5);
          const red = q < 0.55 ? Slot.flesh : q < 0.85 ? Slot.fleshB : Slot.fleshDark;
          if (!layers) g.slot[n] = red;
          else {
            const deep = -layers.d0[n]!;
            const was = layers.slot0[n]!;
            const cloth = CLOTH_SLOTS.has(was);
            if (layers.bone(x, y, z) < cell * 0.8) g.slot[n] = q < 0.8 ? Slot.bone : Slot.boneDark;
            else if (cloth && deep < CLOTH_DEEP)
              g.slot[n] = q < 0.3 ? Slot.rimDark : was; // frayed cloth, soaked in places
            else if (deep < (cloth ? CLOTH_DEEP + SKIN_DEEP : SKIN_DEEP)) g.slot[n] = cloth ? Slot.skin : was;
            else g.slot[n] = red;
          }
        } else if (carve < 0.025 && d < 0) g.slot[n] = carve < 0.012 ? Slot.rimDark : Slot.rim;
        if (-carve > d) g.d[n] = layers ? Math.min(-carve, layers.bone(x, y, z)) : -carve;
      }
}

export { SLOT_COUNT, SEGMENT_BY_NAME };
