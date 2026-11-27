import { levelGeometry, type Level, type Vec3 } from '@ci/shared';

/** Walkable grid for people other than the officer: cell size and body clearance (metres). */
const CELL = 0.25;
const CLEAR = 0.3;

type Grid = { minX: number; minZ: number; w: number; h: number; free: Uint8Array };
const cache = new WeakMap<Level, Grid>();

/** Cells are free when a body standing there touches no solid. Doors aren't solid, so doorways are open. */
export function navGrid(level: Level): Grid {
  const hit = cache.get(level);
  if (hit) return hit;
  const b = level.bounds;
  const w = Math.ceil((b.maxX - b.minX) / CELL);
  const h = Math.ceil((b.maxZ - b.minZ) / CELL);
  const free = new Uint8Array(w * h);
  const solids = levelGeometry(level).solids;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = b.minX + (i + 0.5) * CELL;
      const z = b.minZ + (j + 0.5) * CELL;
      const edge = x < b.minX + CLEAR || x > b.maxX - CLEAR || z < b.minZ + CLEAR || z > b.maxZ - CLEAR;
      free[j * w + i] =
        !edge &&
        !solids.some(
          (s) => x > s.minX - CLEAR && x < s.maxX + CLEAR && z > s.minZ - CLEAR && z < s.maxZ + CLEAR,
        )
          ? 1
          : 0;
    }
  const g = { minX: b.minX, minZ: b.minZ, w, h, free };
  cache.set(level, g);
  return g;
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
  const N = g.w * g.h;
  const start = s.j * g.w + s.i;
  const goal = e.j * g.w + e.i;
  const gScore = new Float64Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const open: number[] = [start];
  const f = new Float64Array(N).fill(Infinity);
  const hx = (k: number) => {
    const dx = Math.abs((k % g.w) - e.i);
    const dz = Math.abs(Math.floor(k / g.w) - e.j);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  gScore[start] = 0;
  f[start] = hx(start);
  while (open.length) {
    let bi = 0;
    for (let k = 1; k < open.length; k++) if (f[open[k]!]! < f[open[bi]!]!) bi = k;
    const cur = open[bi]!;
    open[bi] = open[open.length - 1]!;
    open.pop();
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const ci = cur % g.w;
    const cj = Math.floor(cur / g.w);
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= g.w || nj >= g.h) continue;
        const nk = nj * g.w + ni;
        if (!g.free[nk] || closed[nk]) continue;
        if (di && dj && (!g.free[cj * g.w + ni] || !g.free[nj * g.w + ci])) continue;
        const cost = gScore[cur]! + (di && dj ? Math.SQRT2 : 1);
        if (cost >= gScore[nk]!) continue;
        gScore[nk] = cost;
        came[nk] = cur;
        f[nk] = cost + hx(nk);
        open.push(nk);
      }
  }
  if (came[goal] === -1 && goal !== start) return null;
  const cells: Vec3[] = [];
  for (let k = goal; k !== -1; k = came[k]!) cells.push(centre(g, k % g.w, Math.floor(k / g.w)));
  cells.reverse();
  const end = g.free[cellOf(g, to).j * g.w + cellOf(g, to).i]
    ? { x: to.x, y: 0, z: to.z }
    : cells[cells.length - 1]!;
  // String-pull: keep a waypoint only when the straight line past it is blocked.
  const pts = [...cells.slice(1, -1), end];
  const out: Vec3[] = [];
  let anchor: { x: number; z: number } = from;
  for (let k = 0; k < pts.length; k++) {
    const next = pts[k + 1];
    if (next && walkable(level, anchor, next)) continue;
    out.push(pts[k]!);
    anchor = pts[k]!;
  }
  return out;
}
