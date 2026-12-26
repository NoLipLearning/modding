import { levelGeometry, type Level, type Vec3 } from '@ci/shared';

/** Walkable grid for people other than the officer: cell size and body clearance (metres). */
const CELL = 0.25;
const CLEAR = 0.3;

type Grid = {
  minX: number;
  minZ: number;
  w: number;
  h: number;
  free: Uint8Array;
  /** Connected area of each free cell (0 = blocked): two cells in different areas have no path. */
  area: Int32Array;
  /** Search scratch, reused by every path on this grid (the sim is single-threaded). */
  g: Float64Array;
  came: Int32Array;
  /** `seen[k] === stamp` marks a cell touched by the current search; anything else is unvisited. */
  seen: Uint32Array;
  closed: Uint32Array;
  stamp: number;
  heap: Heap;
};
const cache = new WeakMap<Level, Grid>();

/**
 * Cells are free when a body standing there touches no solid. Doors aren't solid, so doorways are
 * open. Built once per level: each solid marks the cells it covers (not every cell testing every
 * solid, which took a tenth of a second on the patrol map).
 */
export function navGrid(level: Level): Grid {
  const hit = cache.get(level);
  if (hit) return hit;
  const b = level.bounds;
  const w = Math.ceil((b.maxX - b.minX) / CELL);
  const h = Math.ceil((b.maxZ - b.minZ) / CELL);
  const free = new Uint8Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = b.minX + (i + 0.5) * CELL;
      const z = b.minZ + (j + 0.5) * CELL;
      free[j * w + i] =
        x < b.minX + CLEAR || x > b.maxX - CLEAR || z < b.minZ + CLEAR || z > b.maxZ - CLEAR ? 0 : 1;
    }
  for (const s of levelGeometry(level).solids) {
    // Cells whose centre is strictly inside the solid grown by the body's clearance.
    const i0 = Math.max(0, Math.floor((s.minX - CLEAR - b.minX) / CELL - 0.5));
    const i1 = Math.min(w - 1, Math.ceil((s.maxX + CLEAR - b.minX) / CELL - 0.5));
    const j0 = Math.max(0, Math.floor((s.minZ - CLEAR - b.minZ) / CELL - 0.5));
    const j1 = Math.min(h - 1, Math.ceil((s.maxZ + CLEAR - b.minZ) / CELL - 0.5));
    for (let j = j0; j <= j1; j++) {
      const z = b.minZ + (j + 0.5) * CELL;
      if (!(z > s.minZ - CLEAR && z < s.maxZ + CLEAR)) continue;
      for (let i = i0; i <= i1; i++) {
        const x = b.minX + (i + 0.5) * CELL;
        if (x > s.minX - CLEAR && x < s.maxX + CLEAR) free[j * w + i] = 0;
      }
    }
  }
  const N = w * h;
  const g: Grid = {
    minX: b.minX,
    minZ: b.minZ,
    w,
    h,
    free,
    area: labelAreas(free, w, h),
    g: new Float64Array(N),
    came: new Int32Array(N),
    seen: new Uint32Array(N),
    closed: new Uint32Array(N),
    stamp: 0,
    heap: new Heap(),
  };
  cache.set(level, g);
  return g;
}

/** Flood-fills the free cells into numbered areas, moving the same way a path can (no corner cutting). */
function labelAreas(free: Uint8Array, w: number, h: number): Int32Array {
  const area = new Int32Array(w * h);
  const stack: number[] = [];
  let id = 0;
  for (let k0 = 0; k0 < w * h; k0++) {
    if (!free[k0] || area[k0]) continue;
    area[k0] = ++id;
    stack.push(k0);
    while (stack.length) {
      const k = stack.pop()!;
      const ci = k % w;
      const cj = (k - ci) / w;
      const n0 = ci ? ci - 1 : 0;
      const n1 = ci < w - 1 ? ci + 1 : ci;
      const m1 = cj < h - 1 ? cj + 1 : cj;
      for (let nj = cj ? cj - 1 : 0; nj <= m1; nj++)
        for (let ni = n0; ni <= n1; ni++) {
          const nk = nj * w + ni;
          // (The cell itself has its number already.)
          if (area[nk] || !free[nk]) continue;
          if (ni !== ci && nj !== cj && (!free[cj * w + ni] || !free[nj * w + ci])) continue;
          area[nk] = id;
          stack.push(nk);
        }
    }
  }
  return area;
}

/** A binary min-heap of cells keyed by f score; ties go to the cell pushed first, so paths are the same everywhere. */
export class Heap {
  private k: number[] = [];
  private f: number[] = [];
  private order: number[] = [];
  private n = 0;
  get size(): number {
    return this.k.length;
  }
  clear(): void {
    this.k.length = this.f.length = this.order.length = 0;
    this.n = 0;
  }
  private less(a: number, b: number): boolean {
    const fa = this.f[a]!;
    const fb = this.f[b]!;
    return fa < fb || (fa === fb && this.order[a]! < this.order[b]!);
  }
  private swap(a: number, b: number): void {
    const k = this.k[a]!;
    this.k[a] = this.k[b]!;
    this.k[b] = k;
    const f = this.f[a]!;
    this.f[a] = this.f[b]!;
    this.f[b] = f;
    const o = this.order[a]!;
    this.order[a] = this.order[b]!;
    this.order[b] = o;
  }
  push(cell: number, f: number): void {
    let i = this.k.length;
    this.k.push(cell);
    this.f.push(f);
    this.order.push(this.n++);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(i, p)) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop(): number {
    const top = this.k[0]!;
    const last = this.k.length - 1;
    this.swap(0, last);
    this.k.pop();
    this.f.pop();
    this.order.pop();
    let i = 0;
    for (;;) {
      const l = i * 2 + 1;
      const r = l + 1;
      let m = i;
      if (l < this.k.length && this.less(l, m)) m = l;
      if (r < this.k.length && this.less(r, m)) m = r;
      if (m === i) break;
      this.swap(i, m);
      i = m;
    }
    return top;
  }
}

const cellOf = (g: Grid, p: { x: number; z: number }) => ({
  i: Math.max(0, Math.min(g.w - 1, Math.floor((p.x - g.minX) / CELL))),
  j: Math.max(0, Math.min(g.h - 1, Math.floor((p.z - g.minZ) / CELL))),
});
const centre = (g: Grid, i: number, j: number): Vec3 => ({
  x: g.minX + (i + 0.5) * CELL,
  y: 0,
  z: g.minZ + (j + 0.5) * CELL,
});

/** The free cell nearest to a point (searching outwards a few metres), or null. */
function nearestFree(g: Grid, p: { x: number; z: number }): { i: number; j: number } | null {
  const c = cellOf(g, p);
  for (let r = 0; r < 12; r++)
    for (let dj = -r; dj <= r; dj++)
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const i = c.i + di;
        const j = c.j + dj;
        if (i >= 0 && j >= 0 && i < g.w && j < g.h && g.free[j * g.w + i]) return { i, j };
      }
  return null;
}

/** The nearest spot a body has room to stand on: the point itself when it is clear. */
export function clearSpot(level: Level, p: Vec3): Vec3 {
  const g = navGrid(level);
  if (walkable(level, p, p)) return p;
  const c = nearestFree(g, p);
  return c ? { ...centre(g, c.i, c.j), y: p.y } : p;
}

/** True when a straight walk between two points stays on free cells. */
export function walkable(level: Level, a: { x: number; z: number }, b: { x: number; z: number }): boolean {
  const g = navGrid(level);
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL / 2));
  for (let k = 0; k <= n; k++) {
    const t = n ? k / n : 0;
    const c = cellOf(g, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    if (!g.free[c.j * g.w + c.i]) return false;
  }
  return true;
}

/**
 * A* over the grid (8 neighbours, no corner cutting), then pulled tight so people walk straight
 * lines between corners. Returns waypoints ending at `to` (or the nearest free spot), or null.
 */
export function findPath(level: Level, from: Vec3, to: Vec3): Vec3[] | null {
  const g = navGrid(level);
  const s = nearestFree(g, from);
  const e = nearestFree(g, to);
  if (!s || !e) return null;
  const start = s.j * g.w + s.i;
  const goal = e.j * g.w + e.i;
  // Walled off from each other: say so at once instead of searching the whole map.
  if (g.area[start] !== g.area[goal]) return null;
  const st = ++g.stamp;
  const { came, closed, seen, heap } = g;
  const gs = g.g;
  const hx = (k: number) => {
    const dx = Math.abs((k % g.w) - e.i);
    const dz = Math.abs(Math.floor(k / g.w) - e.j);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  heap.clear();
  seen[start] = st;
  gs[start] = 0;
  came[start] = -1;
  heap.push(start, hx(start));
  let found = start === goal;
  while (heap.size && !found) {
    const cur = heap.pop();
    if (cur === goal) {
      found = true;
      break;
    }
    if (closed[cur] === st) continue;
    closed[cur] = st;
    const ci = cur % g.w;
    const cj = Math.floor(cur / g.w);
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= g.w || nj >= g.h) continue;
        const nk = nj * g.w + ni;
        if (!g.free[nk] || closed[nk] === st) continue;
        if (di && dj && (!g.free[cj * g.w + ni] || !g.free[nj * g.w + ci])) continue;
        const cost = gs[cur]! + (di && dj ? Math.SQRT2 : 1);
        if (seen[nk] === st && cost >= gs[nk]!) continue;
        seen[nk] = st;
        gs[nk] = cost;
        came[nk] = cur;
        heap.push(nk, cost + hx(nk));
      }
  }
  if (!found) return null;
  const cells: Vec3[] = [];
  for (let k = goal; k !== -1; k = came[k]!) cells.push(centre(g, k % g.w, Math.floor(k / g.w)));
  cells.reverse();
  const end = g.free[cellOf(g, to).j * g.w + cellOf(g, to).i]
    ? { x: to.x, y: 0, z: to.z }
    : cells[cells.length - 1]!;
  // String-pull: from each corner, head straight for the farthest point along the path that is in
  // a straight line (found by doubling the reach, then halving back), so people walk straight lines
  // between corners. Every leg is checked walkable; checking each cell in turn took a tenth of a
  // second on a long route.
  const pts = [...cells.slice(1, -1), end];
  const out: Vec3[] = [];
  let anchor: { x: number; z: number } = from;
  let k = 0;
  while (k < pts.length) {
    let good = k;
    let step = 1;
    let bad = pts.length;
    while (good + step < pts.length) {
      if (!walkable(level, anchor, pts[good + step]!)) {
        bad = good + step;
        break;
      }
      good += step;
      step *= 2;
    }
    while (bad - good > 1) {
      const mid = (good + bad) >> 1;
      if (walkable(level, anchor, pts[mid]!)) good = mid;
      else bad = mid;
    }
    out.push(pts[good]!);
    anchor = pts[good]!;
    k = good + 1;
  }
  return out;
}
