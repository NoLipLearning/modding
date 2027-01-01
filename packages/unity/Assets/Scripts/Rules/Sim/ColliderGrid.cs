// From packages/sim/src/colliderGrid.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Grid
    {
        /// <summary>Boxes too big to be worth filing (a ground slab): always looked at.</summary>
        public List<double> big;
        public JsMap<double, List<double>> cells;
        public double minX;
        public double minZ;
        public double nx;
        public double nz;
    }

    public static class ColliderGrid
    {
        internal const double CELL = 6;

        internal const double BIG = 400;

        /// <summary>Slack around every square, far more than rounding error can move a ray.</summary>
        internal const double PAD = 0.01;

        internal static readonly WeakMap<List<Box>, Grid> cache = new WeakMap<List<Box>, Grid>();

        internal static Grid GridOf(List<Box> boxes)
        {
            var hit = cache.Get(boxes);
            if (hit != null) return hit;
            double Span(double h) => Math.Ceiling(2 * h / CELL) + 1;
            var big = new List<double>();
            var small = new List<double>();
            boxes.ForAll((b, i) => (Span(b.half.x) * Span(b.half.z) > BIG ? big : small).Add(i));
            var minX = double.PositiveInfinity;
            var minZ = double.PositiveInfinity;
            var maxX = -double.PositiveInfinity;
            var maxZ = -double.PositiveInfinity;
            foreach (var i in small)
            {
                var part1 = boxes[(int)i];
                var c = part1.center;
                var h = part1.half;
                minX = Math.Min(minX, c.x - h.x - PAD);
                maxX = Math.Max(maxX, c.x + h.x + PAD);
                minZ = Math.Min(minZ, c.z - h.z - PAD);
                maxZ = Math.Max(maxZ, c.z + h.z + PAD);
            }
            var nx = small.Count != 0 ? Math.Floor((maxX - minX) / CELL) + 1 : 0;
            var nz = small.Count != 0 ? Math.Floor((maxZ - minZ) / CELL) + 1 : 0;
            var cells = new JsMap<double, List<double>>();
            foreach (var i in small)
            {
                var part2 = boxes[(int)i];
                var c = part2.center;
                var h = part2.half;
                var x1 = Math.Floor((c.x + h.x + PAD - minX) / CELL);
                var z1 = Math.Floor((c.z + h.z + PAD - minZ) / CELL);
                for (double ix = Math.Floor((c.x - h.x - PAD - minX) / CELL); ix <= x1; ix++)
                {
                    for (double iz = Math.Floor((c.z - h.z - PAD - minZ) / CELL); iz <= z1; iz++)
                    {
                        var list = cells.Get(ix * nz + iz);
                        if (list != null) list.Add(i);
                        else cells.Set(ix * nz + iz, new List<double> { i });
                    }
                }
            }
            var grid = new Grid { big = big, cells = cells, minX = minX, minZ = minZ, nx = nx, nz = nz };
            cache.Set(boxes, grid);
            return grid;
        }

        /// <summary>
        /// Visits the boxes a ray of length `maxDist` might touch, in no order and some of them more than once,
        /// until `stop` says it has seen enough. Returns whether it did.
        /// </summary>
        public static bool AnyBoxNearRay(List<Box> boxes, Vec3 ro, Vec3 rd, double maxDist, Func<double, bool> stop)
        {
            var g = GridOf(boxes);
            foreach (var i in g.big.Each()) if (stop(i)) return true;
            // The stretch of the ray inside [lo, hi] on one axis, as distances along it.
            double near = 0;
            double far = 0;
            void Clip(double o, double d, double lo, double hi)
            {
                if (Math.Abs(d) < 1e-12)
                {
                    var inside = o >= lo
                    && o <= hi;
                    near = inside ? 0 : 1;
                    far = inside ? maxDist : 0;
                    return;
                }
                var a = (lo - o) / d;
                var b = (hi - o) / d;
                near = Math.Max(0, Math.Min(a, b));
                far = Math.Min(maxDist, Math.Max(a, b));
            }
            double Cell(double v, double min, double n) => Math.Max(0, Math.Min(n - 1, Math.Floor((v - min) / CELL)));
            Clip(ro.x, rd.x, g.minX - PAD, g.minX + g.nx * CELL + PAD);
            var from = near;
            var to = far;
            Clip(ro.z, rd.z, g.minZ - PAD, g.minZ + g.nz * CELL + PAD);
            from = Math.Max(from, near);
            to = Math.Min(to, far);
            if (!Js.Truthy(g.nx) || from > to) return false;
            var xa = ro.x + rd.x * from;
            var xb = ro.x + rd.x * to;
            var last = Cell(Math.Max(xa, xb) + PAD, g.minX, g.nx);
            for (double ix = Cell(Math.Min(xa, xb) - PAD, g.minX, g.nx); ix <= last; ix++)
            {
                var lo = g.minX + ix * CELL;
                Clip(ro.x, rd.x, lo - PAD, lo + CELL + PAD);
                var a = Math.Max(from, near);
                var b = Math.Min(to, far);
                if (a > b) continue;
                var za = ro.z + rd.z * a;
                var zb = ro.z + rd.z * b;
                var end = Cell(Math.Max(za, zb) + PAD, g.minZ, g.nz);
                for (double iz = Cell(Math.Min(za, zb) - PAD, g.minZ, g.nz); iz <= end; iz++)
                {
                    var list = g.cells.Get(ix * g.nz + iz);
                    if (list != null) foreach (var i in list.Each()) if (stop(i)) return true;
                }
            }
            return false;
        }

        /// <summary>
        /// The boxes a ray of length `maxDist` might touch, as places in `boxes`, in their original order
        /// (when two are hit at the same distance, the first one listed must still win).
        /// </summary>
        public static List<double> BoxesNearRay(List<Box> boxes, Vec3 ro, Vec3 rd, double maxDist)
        {
            var found = new JsSet<double>();
            AnyBoxNearRay(
                boxes,
                ro,
                rd,
                maxDist,
                i =>
                {
                    found.Add(i);
                    return false;
                }
            );
            return new List<double>(found).SortJs((a, b) => a - b);
        }

        /// <summary>Visits every box that could overlap a footprint, some of them more than once, in no order.</summary>
        public static void EachBoxOver(List<Box> boxes, IAabb s, Action<Box> visit)
        {
            var g = GridOf(boxes);
            foreach (var i in g.big.Each()) visit(boxes[(int)i]);
            if (!Js.Truthy(g.nx)) return;
            var x1 = Math.Min(g.nx - 1, Math.Floor((s.maxX + PAD - g.minX) / CELL));
            var z0 = Math.Max(0, Math.Floor((s.minZ - PAD - g.minZ) / CELL));
            var z1 = Math.Min(g.nz - 1, Math.Floor((s.maxZ + PAD - g.minZ) / CELL));
            for (double ix = Math.Max(0, Math.Floor((s.minX - PAD - g.minX) / CELL)); ix <= x1; ix++)
                for (double iz = z0; iz <= z1; iz++)
                    foreach (var i in g.cells.Get(ix * g.nz + iz) ?? new List<double>()) visit(boxes[(int)i]);
        }

        internal static readonly WeakMap<List<IAabb>, Dictionary<(double ix, double iz, double reach), List<IAabb>>> pointCache = new WeakMap<List<IAabb>, Dictionary<(double ix, double iz, double reach), List<IAabb>>>();

        /// <summary>The solid footprints that could be within `reach` of a point: all of them that are, and few that aren't.</summary>
        public static List<IAabb> SolidsNearPoint(List<IAabb> solids, double x, double z, double reach)
        {
            var cells = pointCache.Get(solids);
            if (cells == null)
            {
                cells = new Dictionary<(double ix, double iz, double reach), List<IAabb>>();
                pointCache.Set(solids, cells);
            }
            var ix = Math.Floor(x / CELL);
            var iz = Math.Floor(z / CELL);
            var key = (ix, iz, reach);
            if (!cells.TryGetValue(key, out var near))
            {
                // Worked out the first time anything stands in this square, then kept.
                var pad = reach + PAD;
                near = solids.FindAll(
                    s => s.maxX + pad >= ix * CELL
                    && s.minX - pad <= (ix + 1) * CELL
                    && s.maxZ + pad >= iz * CELL
                    && s.minZ - pad <= (iz + 1) * CELL
                );
                cells[key] = near;
            }
            return near;
        }
    }
}
