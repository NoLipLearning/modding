// From packages/sim/src/nav.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class NavGrid
    {
        public double minX;
        public double minZ;
        public double w;
        public double h;
        public byte[] free;
        /// <summary>Connected area of each free cell (0 = blocked): two cells in different areas have no path.</summary>
        public int[] area;
        /// <summary>Search scratch, reused by every path on this grid (the sim is single-threaded).</summary>
        public double[] g;
        public int[] came;
        /// <summary>`seen[k] === stamp` marks a cell touched by the current search; anything else is unvisited.</summary>
        public int[] seen;
        public int[] closed;
        public double stamp;
        public Heap heap;
    }

    public sealed partial class CellOfResult
    {
        public double i;
        public double j;
    }

    /// <summary>A binary min-heap of cells keyed by f score; ties go to the cell pushed first, so paths are the same everywhere.</summary>
    public sealed class Heap
    {
        // In plain rows of numbers: a long way over the map asks thousands of cells, and a whole fire crew sets off in one step.
        private int[] k = new int[256];

        private double[] f = new double[256];

        private int[] order = new int[256];

        private int n = 0;

        private int count = 0;

        public double size => count;

        public void Clear() => n = count = 0;

        public void Push(double cell, double by)
        {
            if (count == k.Length)
            {
                Array.Resize(ref k, count * 2);
                Array.Resize(ref f, count * 2);
                Array.Resize(ref order, count * 2);
            }
            var i = count++;
            var mine = n++;
            // (Pushed last, so behind everything as near.)
            while (i > 0)
            {
                var p = (i - 1) >> 1;
                if (!(by < f[p])) break;
                (k[i], f[i], order[i]) = (k[p], f[p], order[p]);
                i = p;
            }
            (k[i], f[i], order[i]) = ((int)cell, by, mine);
        }

        public double Pop()
        {
            var top = k[0];
            var last = --count;
            var cell = k[last];
            var by = f[last];
            var mine = order[last];
            var i = 0;
            for (; ; )
            {
                var c = i * 2 + 1;
                if (c >= last) break;
                if (c + 1 < last && (f[c + 1] < f[c] || f[c + 1] == f[c] && order[c + 1] < order[c])) c++;
                if (!(f[c] < by || f[c] == by && order[c] < mine)) break;
                (k[i], f[i], order[i]) = (k[c], f[c], order[c]);
                i = c;
            }
            (k[i], f[i], order[i]) = (cell, by, mine);
            return top;
        }
    }

    public static class Nav
    {
        /// <summary>Walkable grid for people other than the officer: cell size and body clearance (metres).</summary>
        internal const double CELL = 0.25;

        internal const double CLEAR = 0.3;

        internal static readonly WeakMap<Level, NavGrid> cache = new WeakMap<Level, NavGrid>();

        /// <summary>
        /// Cells are free when a body standing there touches no solid. Doors aren't solid, so doorways are
        /// open. Built once per level: each solid marks the cells it covers (not every cell testing every
        /// solid, which took a tenth of a second on the patrol map).
        /// </summary>
        public static NavGrid NavGrid(Level level)
        {
            var hit = cache.Get(level);
            if (hit != null) return hit;
            System.Threading.Tasks.Task<NavGrid> under;
            lock (ahead) under = ahead.Get(level);
            if (under == null) return Keep(level, Work(level));
            var done = under.Result;
            lock (ahead) ahead.Delete(level);
            return Keep(level, done);
        }

        static NavGrid Keep(Level level, NavGrid g)
        {
            cache.Set(level, g);
            return g;
        }

        static readonly WeakMap<Level, System.Threading.Tasks.Task<NavGrid>> ahead = new WeakMap<Level, System.Threading.Tasks.Task<NavGrid>>();

        /// <summary>
        /// Works the grid out beside the game: in the step that begins a call it held a picture up for a tenth of a second and more. Whoever
        /// asks for it first waits for the rest, so the rules see the same either way.
        /// </summary>
        public static void Ahead(Level level)
        {
            if (cache.Get(level) != null) return;
            lock (ahead) if (ahead.Get(level) != null) return;
            // (Its walls here: there must only ever be one of each.)
            SharedInterior.LevelGeometry(level);
            lock (ahead) ahead.Set(level, System.Threading.Tasks.Task.Run(() => Work(level)));
        }

        static NavGrid Work(Level level)
        {
            var b = level.bounds;
            var w = Math.Ceiling((b.maxX - b.minX) / CELL);
            var h = Math.Ceiling((b.maxZ - b.minZ) / CELL);
            var free = new byte[(int)(w * h)];
            for (int j = 0; j < h; j++)
            {
                for (int i = 0; i < w; i++)
                {
                    var x = b.minX + (i + 0.5) * CELL;
                    var z = b.minZ + (j + 0.5) * CELL;
                    free[(int)(j * w + i)] = (byte)(x < b.minX + CLEAR
                    || x > b.maxX - CLEAR
                    || z < b.minZ + CLEAR
                    || z > b.maxZ - CLEAR
                        ? 0
                        : 1);
                }
            }
            foreach (var s in SharedInterior.LevelGeometry(level).solids)
            {
                // Cells whose centre is strictly inside the solid grown by the body's clearance.
                var i0 = Math.Max(0, Math.Floor((s.minX - CLEAR - b.minX) / CELL - 0.5));
                var i1 = Math.Min(w - 1, Math.Ceiling((s.maxX + CLEAR - b.minX) / CELL - 0.5));
                var j0 = Math.Max(0, Math.Floor((s.minZ - CLEAR - b.minZ) / CELL - 0.5));
                var j1 = Math.Min(h - 1, Math.Ceiling((s.maxZ + CLEAR - b.minZ) / CELL - 0.5));
                for (double j = j0; j <= j1; j++)
                {
                    var z = b.minZ + (j + 0.5) * CELL;
                    if (!(z > s.minZ - CLEAR && z < s.maxZ + CLEAR)) continue;
                    for (double i = i0; i <= i1; i++)
                    {
                        var x = b.minX + (i + 0.5) * CELL;
                        if (x > s.minX - CLEAR && x < s.maxX + CLEAR) free[(int)(j * w + i)] = (byte)0;
                    }
                }
            }
            var N = w * h;
            return new NavGrid {
                minX = b.minX,
                minZ = b.minZ,
                w = w,
                h = h,
                free = free,
                area = LabelAreas(free, w, h),
                g = new double[(int)N],
                came = new int[(int)N],
                seen = new int[(int)N],
                closed = new int[(int)N],
                stamp = 0,
                heap = new Heap(),
            };
        }

        /// <summary>Flood-fills the free cells into numbered areas, moving the same way a path can (no corner cutting).</summary>
        internal static int[] LabelAreas(byte[] free, double wide, double high)
        {
            int w = (int)wide, h = (int)high, id = 0, n = 0;
            var area = new int[w * h];
            var stack = new int[1024];
            for (int k0 = 0; k0 < area.Length; k0++)
            {
                if (free[k0] == 0 || area[k0] != 0) continue;
                area[k0] = ++id;
                stack[n++] = k0;
                while (n > 0)
                {
                    int k = stack[--n], ci = k % w, cj = k / w;
                    int n0 = ci > 0 ? ci - 1 : 0, n1 = ci < w - 1 ? ci + 1 : ci, m1 = cj < h - 1 ? cj + 1 : cj;
                    // (At most eight more.)
                    if (n + 8 > stack.Length) Array.Resize(ref stack, stack.Length * 2);
                    for (int nj = cj > 0 ? cj - 1 : 0; nj <= m1; nj++)
                    {
                        for (int ni = n0; ni <= n1; ni++)
                        {
                            var nk = nj * w + ni;
                            // (The cell itself has its number already.)
                            if (area[nk] != 0 || free[nk] == 0) continue;
                            if (ni != ci && nj != cj && (free[cj * w + ni] == 0 || free[nj * w + ci] == 0)) continue;
                            area[nk] = id;
                            stack[n++] = nk;
                        }
                    }
                }
            }
            return area;
        }

        internal static CellOfResult CellOf(NavGrid g, XZ p) =>
            new CellOfResult {
                i = Math.Max(0, Math.Min(g.w - 1, Math.Floor((p.x - g.minX) / CELL))),
                j = Math.Max(0, Math.Min(g.h - 1, Math.Floor((p.z - g.minZ) / CELL))),
            };

        internal static Vec3 Centre(NavGrid g, double i, double j) =>
            new Vec3 { x = g.minX + (i + 0.5) * CELL, y = 0, z = g.minZ + (j + 0.5) * CELL };

        /// <summary>The free cell nearest to a point (searching outwards a few metres), or null.</summary>
        internal static CellOfResult NearestFree(NavGrid g, XZ p)
        {
            var c = CellOf(g, p);
            for (int r = 0; r < 12; r++)
            {
                for (int dj = -r; dj <= r; dj++)
                {
                    for (int di = -r; di <= r; di++)
                    {
                        if (Math.Max(Math.Abs((double)di), Math.Abs((double)dj)) != r) continue;
                        var i = c.i + di;
                        var j = c.j + dj;
                        if (i >= 0 && j >= 0 && i < g.w && j < g.h && Js.Truthy(g.free.At(j * g.w + i)))
                            return new CellOfResult { i = i, j = j };
                    }
                }
            }
            return null;
        }

        /// <summary>The nearest spot a body has room to stand on: the point itself when it is clear.</summary>
        public static Vec3 ClearSpot(Level level, Vec3 p)
        {
            var g = NavGrid(level);
            if (Walkable(level, p, p)) return p;
            var c = NearestFree(g, p);
            return c != null ? new Vec3(Centre(g, c.i, c.j)) { y = p.y } : p;
        }

        /// <summary>True when a straight walk between two points stays on free cells.</summary>
        public static bool Walkable(Level level, XZ a, XZ b)
        {
            var g = NavGrid(level);
            var n = Math.Ceiling(V8.Hypot(b.x - a.x, b.z - a.z) / (CELL / 2));
            for (int k = 0; k <= n; k++)
            {
                var t = Js.Truthy(n) ? k / n : 0;
                // (`CellOf`, without making anything: asked for every step of every walk.)
                var i = Math.Max(0, Math.Min(g.w - 1, Math.Floor((a.x + (b.x - a.x) * t - g.minX) / CELL)));
                var j = Math.Max(0, Math.Min(g.h - 1, Math.Floor((a.z + (b.z - a.z) * t - g.minZ) / CELL)));
                if (!Js.Truthy(g.free.At(j * g.w + i))) return false;
            }
            return true;
        }

        /// <summary>
        /// A* over the grid (8 neighbours, no corner cutting), then pulled tight so people walk straight
        /// lines between corners. Returns waypoints ending at `to` (or the nearest free spot), or null.
        /// </summary>
        public static List<Vec3> FindPath(Level level, Vec3 from, Vec3 to)
        {
            var g = NavGrid(level);
            var s = NearestFree(g, from);
            var e = NearestFree(g, to);
            if (s == null || e == null) return null;
            var start = s.j * g.w + s.i;
            var goal = e.j * g.w + e.i;
            // Walled off from each other: say so at once instead of searching the whole map.
            if (g.area.At(start) != g.area.At(goal)) return null;
            var st = ++g.stamp;
            var came = g.came;
            var closed = g.closed;
            var seen = g.seen;
            var heap = g.heap;
            var gs = g.g;
            int w = (int)g.w, h = (int)g.h, ei = (int)e.i, ej = (int)e.j, last = (int)goal, mark = (int)st;
            var free = g.free;
            double Hx(int i, int j)
            {
                var dx = Math.Abs(i - ei);
                var dz = Math.Abs(j - ej);
                return Math.Max(dx, dz) + (1.4142135623730951 - 1) * Math.Min(dx, dz);
            }
            heap.Clear();
            seen[(int)start] = mark;
            gs[(int)start] = 0;
            came[(int)start] = -1;
            heap.Push(start, Hx((int)s.i, (int)s.j));
            var found = start == goal;
            while (heap.size > 0 && !found)
            {
                var cur = (int)heap.Pop();
                if (cur == last)
                {
                    found = true;
                    break;
                }
                if (closed[cur] == mark) continue;
                closed[cur] = mark;
                var ci = cur % w;
                var cj = cur / w;
                for (int dj = -1; dj <= 1; dj++)
                {
                    for (int di = -1; di <= 1; di++)
                    {
                        if (di == 0 && dj == 0) continue;
                        var ni = ci + di;
                        var nj = cj + dj;
                        if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
                        var nk = nj * w + ni;
                        if (free[nk] == 0 || closed[nk] == mark) continue;
                        var slant = di != 0 && dj != 0;
                        if (slant && (free[cj * w + ni] == 0 || free[nj * w + ci] == 0)) continue;
                        var cost = gs[cur] + (slant ? 1.4142135623730951 : 1);
                        if (seen[nk] == mark && cost >= gs[nk]) continue;
                        seen[nk] = mark;
                        gs[nk] = cost;
                        came[nk] = cur;
                        heap.Push(nk, cost + Hx(ni, nj));
                    }
                }
            }
            if (!found) return null;
            var cells = new List<Vec3>();
            for (double k = goal; k != -1; k = came[(int)k]) cells.Add(Centre(g, k % g.w, Math.Floor(k / g.w)));
            cells.Reversed();
            var end = Js.Truthy(g.free.At(CellOf(g, to).j * g.w + CellOf(g, to).i))
                ? new Vec3 { x = to.x, y = 0, z = to.z }
                : cells[cells.Count - 1];
            // String-pull: from each corner, head straight for the farthest point along the path that is in
            // a straight line (found by doubling the reach, then halving back), so people walk straight lines
            // between corners. Every leg is checked walkable; checking each cell in turn took a tenth of a
            // second on a long route.
            var pts = new List<Vec3>(cells.Slice(1, -1)) { end };
            var @out = new List<Vec3>();
            XZ anchor = from;
            double k1 = 0;
            while (k1 < pts.Count)
            {
                var good = k1;
                double step = 1;
                double bad = pts.Count;
                while (good + step < pts.Count)
                {
                    if (!Walkable(level, anchor, pts[(int)(good + step)]))
                    {
                        bad = good + step;
                        break;
                    }
                    good += step;
                    step *= 2;
                }
                while (bad - good > 1)
                {
                    var mid = Js.Shr(good + bad, 1);
                    if (Walkable(level, anchor, pts[(int)mid])) good = mid;
                    else bad = mid;
                }
                @out.Add(pts[(int)good]);
                anchor = pts[(int)good];
                k1 = good + 1;
            }
            return @out;
        }
    }
}
