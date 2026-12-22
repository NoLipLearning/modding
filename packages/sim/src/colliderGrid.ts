import type { Aabb2, Vec3 } from '@ci/shared';

/**
 * Which of a level's solid boxes could a ray possibly touch? Since every building in town became
 * enterable there are thousands of boxes, and testing each one for every sight line took half of
 * every tick. This sorts them once into squares on the ground, so a ray only looks at the boxes in
 * the squares it crosses. It only narrows the list: the exact test in raycast.ts still decides.
 */
type Box = { center: Vec3; half: Vec3 };
type Grid = {
  /** Boxes too big to be worth filing (a ground slab): always looked at. */
  big: number[];
  cells: Map<number, number[]>;
  minX: number;
  minZ: number;
  nx: number;
  nz: number;
};

const CELL = 6;
const BIG = 400;
/** Slack around every square, far more than rounding error can move a ray. */
const PAD = 0.01;
const cache = new WeakMap<readonly Box[], Grid>();

function gridOf(boxes: readonly Box[]): Grid {
  const hit = cache.get(boxes);
  if (hit) return hit;
  const span = (h: number) => Math.ceil((2 * h) / CELL) + 1;
  const big: number[] = [];
  const small: number[] = [];
  boxes.forEach((b, i) => (span(b.half.x) * span(b.half.z) > BIG ? big : small).push(i));
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const i of small) {
    const { center: c, half: h } = boxes[i]!;
    minX = Math.min(minX, c.x - h.x - PAD);
    maxX = Math.max(maxX, c.x + h.x + PAD);
    minZ = Math.min(minZ, c.z - h.z - PAD);
    maxZ = Math.max(maxZ, c.z + h.z + PAD);
  }
  const nx = small.length ? Math.floor((maxX - minX) / CELL) + 1 : 0;
  const nz = small.length ? Math.floor((maxZ - minZ) / CELL) + 1 : 0;
  const cells = new Map<number, number[]>();
  for (const i of small) {
    const { center: c, half: h } = boxes[i]!;
    const x1 = Math.floor((c.x + h.x + PAD - minX) / CELL);
    const z1 = Math.floor((c.z + h.z + PAD - minZ) / CELL);
    for (let ix = Math.floor((c.x - h.x - PAD - minX) / CELL); ix <= x1; ix++)
      for (let iz = Math.floor((c.z - h.z - PAD - minZ) / CELL); iz <= z1; iz++) {
        const list = cells.get(ix * nz + iz);
        if (list) list.push(i);
        else cells.set(ix * nz + iz, [i]);
      }
  }
  const grid = { big, cells, minX, minZ, nx, nz };
  cache.set(boxes, grid);
  return grid;
}

/**
 * The boxes a ray of length `maxDist` might touch, as places in `boxes`, in their original order
 * (when two are hit at the same distance, the first one listed must still win).
 */
export function boxesNearRay(boxes: readonly Box[], ro: Vec3, rd: Vec3, maxDist: number): number[] {
  const g = gridOf(boxes);
  const found = new Set(g.big);
  // The stretch of the ray inside [lo, hi] on one axis, as distances along it.
  const clip = (o: number, d: number, lo: number, hi: number): [number, number] => {
    if (Math.abs(d) < 1e-12) return o >= lo && o <= hi ? [0, maxDist] : [1, 0];
    const a = (lo - o) / d;
    const b = (hi - o) / d;
    return [Math.max(0, Math.min(a, b)), Math.min(maxDist, Math.max(a, b))];
  };
  const cell = (v: number, min: number, n: number) =>
    Math.max(0, Math.min(n - 1, Math.floor((v - min) / CELL)));
  const [t0, t1] = clip(ro.x, rd.x, g.minX - PAD, g.minX + g.nx * CELL + PAD);
  const [u0, u1] = clip(ro.z, rd.z, g.minZ - PAD, g.minZ + g.nz * CELL + PAD);
  const from = Math.max(t0, u0);
  const to = Math.min(t1, u1);
  if (g.nx && from <= to) {
    const xa = ro.x + rd.x * from;
    const xb = ro.x + rd.x * to;
    const last = cell(Math.max(xa, xb) + PAD, g.minX, g.nx);
    for (let ix = cell(Math.min(xa, xb) - PAD, g.minX, g.nx); ix <= last; ix++) {
      const lo = g.minX + ix * CELL;
      const [s0, s1] = clip(ro.x, rd.x, lo - PAD, lo + CELL + PAD);
      const a = Math.max(from, s0);
      const b = Math.min(to, s1);
      if (a > b) continue;
      const za = ro.z + rd.z * a;
      const zb = ro.z + rd.z * b;
      const end = cell(Math.max(za, zb) + PAD, g.minZ, g.nz);
      for (let iz = cell(Math.min(za, zb) - PAD, g.minZ, g.nz); iz <= end; iz++)
        for (const i of g.cells.get(ix * g.nz + iz) ?? []) found.add(i);
    }
  }
  return [...found].sort((a, b) => a - b);
}

const pointCache = new WeakMap<readonly Aabb2[], Map<string, Aabb2[]>>();

/** The solid footprints that could be within `reach` of a point: all of them that are, and few that aren't. */
export function solidsNearPoint(
  solids: readonly Aabb2[],
  x: number,
  z: number,
  reach: number,
): readonly Aabb2[] {
  let cells = pointCache.get(solids);
  if (!cells) {
    cells = new Map();
    pointCache.set(solids, cells);
  }
  const ix = Math.floor(x / CELL);
  const iz = Math.floor(z / CELL);
  const key = `${ix},${iz},${reach}`;
  let near = cells.get(key);
  if (!near) {
    // Worked out the first time anything stands in this square, then kept.
    const pad = reach + PAD;
    near = solids.filter(
      (s) =>
        s.maxX + pad >= ix * CELL &&
        s.minX - pad <= (ix + 1) * CELL &&
        s.maxZ + pad >= iz * CELL &&
        s.minZ - pad <= (iz + 1) * CELL,
    );
    cells.set(key, near);
  }
  return near;
}
