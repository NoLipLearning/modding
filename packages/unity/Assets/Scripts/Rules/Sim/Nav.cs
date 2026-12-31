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
        private List<double> k = new List<double>();

        private List<double> f = new List<double>();

        private List<double> order = new List<double>();

        private double n = 0;

        public double size
        {
            get
            {
                return this.k.Count;
            }
        }

        public void Clear()
        {
            this.order.SetLength(0);
            this.f.SetLength(0);
            this.k.SetLength(0);
            this.n = 0;
        }

        private bool Less(double a, double b)
        {
            var fa = this.f[(int)a];
            var fb = this.f[(int)b];
            return fa < fb || fa == fb && this.order[(int)a] < this.order[(int)b];
        }

        private void Swap(double a, double b)
        {
            var k = this.k[(int)a];
            this.k.Put(a, this.k[(int)b]);
            this.k.Put(b, k);
            var f = this.f[(int)a];
            this.f.Put(a, this.f[(int)b]);
            this.f.Put(b, f);
            var o = this.order[(int)a];
            this.order.Put(a, this.order[(int)b]);
            this.order.Put(b, o);
        }

        public void Push(double cell, double f)
        {
            double i = this.k.Count;
            this.k.Add(cell);
            this.f.Add(f);
            this.order.Add(this.n++);
            while (i > 0)
            {
                var p = Js.Shr(i - 1, 1);
                if (!this.Less(i, p)) break;
                this.Swap(i, p);
                i = p;
            }
        }

        public double Pop()
        {
            var top = this.k[0];
            double last = this.k.Count - 1;
            this.Swap(0, last);
            this.k.Pop();
            this.f.Pop();
            this.order.Pop();
            double i = 0;
            for (; ; )
            {
                var l = i * 2 + 1;
                var r = l + 1;
                var m = i;
                if (l < this.k.Count && this.Less(l, m)) m = l;
                if (r < this.k.Count && this.Less(r, m)) m = r;
                if (m == i) break;
                this.Swap(i, m);
                i = m;
            }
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
            var g = new NavGrid {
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
            cache.Set(level, g);
            return g;
        }

        /// <summary>Flood-fills the free cells into numbered areas, moving the same way a path can (no corner cutting).</summary>
        internal static int[] LabelAreas(byte[] free, double w, double h)
        {
            var area = new int[(int)(w * h)];
            var stack = new List<double>();
            double id = 0;
            for (int k0 = 0; k0 < w * h; k0++)
            {
                if (!Js.Truthy(free.At(k0)) || Js.Truthy(area.At(k0))) continue;
                area[k0] = (int)++id;
                stack.Add(k0);
                while (stack.Count != 0)
                {
                    var k = stack.Pop().Value;
                    var ci = k % w;
                    var cj = (k - ci) / w;
                    var n0 = Js.Truthy(ci) ? ci - 1 : 0;
                    var n1 = ci < w - 1 ? ci + 1 : ci;
                    var m1 = cj < h - 1 ? cj + 1 : cj;
                    for (double nj = Js.Truthy(cj) ? cj - 1 : 0; nj <= m1; nj++)
                    {
                        for (double ni = n0; ni <= n1; ni++)
                        {
                            var nk = nj * w + ni;
                            // (The cell itself has its number already.)
                            if (Js.Truthy(area.At(nk)) || !Js.Truthy(free.At(nk))) continue;
                            if (ni != ci
                                && nj != cj
                                && (!Js.Truthy(free.At(cj * w + ni))
                                || !Js.Truthy(free.At(nj * w + ci))))
                                continue;
                            area[(int)nk] = (int)id;
                            stack.Add(nk);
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
                var c = CellOf(g, new XZ { x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t });
                if (!Js.Truthy(g.free.At(c.j * g.w + c.i))) return false;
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
            double Hx(double k)
            {
                var dx = Math.Abs(k % g.w - e.i);
                var dz = Math.Abs(Math.Floor(k / g.w) - e.j);
                return Math.Max(dx, dz) + (1.4142135623730951 - 1) * Math.Min(dx, dz);
            }
            heap.Clear();
            seen[(int)start] = (int)st;
            gs[(int)start] = 0;
            came[(int)start] = (int)-1;
            heap.Push(start, Hx(start));
            var found = start == goal;
            while (Js.Truthy(heap.size)
            && !found)
            {
                var cur = heap.Pop();
                if (cur == goal)
                {
                    found = true;
                    break;
                }
                if (closed.At(cur) == st) continue;
                closed[(int)cur] = (int)st;
                var ci = cur % g.w;
                var cj = Math.Floor(cur / g.w);
                for (int dj = -1; dj <= 1; dj++)
                {
                    for (int di = -1; di <= 1; di++)
                    {
                        if (di == 0 && dj == 0) continue;
                        var ni = ci + di;
                        var nj = cj + dj;
                        if (ni < 0 || nj < 0 || ni >= g.w || nj >= g.h) continue;
                        var nk = nj * g.w + ni;
                        if (!Js.Truthy(g.free.At(nk)) || closed.At(nk) == st) continue;
                        if (di != 0
                            && dj != 0
                            && (!Js.Truthy(g.free.At(cj * g.w + ni))
                            || !Js.Truthy(g.free.At(nj * g.w + ci))))
                            continue;
                        var cost = gs[(int)cur] + (di != 0 && dj != 0 ? 1.4142135623730951 : 1);
                        if (seen.At(nk) == st && cost >= gs[(int)nk]) continue;
                        seen[(int)nk] = (int)st;
                        gs[(int)nk] = cost;
                        came[(int)nk] = (int)cur;
                        heap.Push(nk, cost + Hx(nk));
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
