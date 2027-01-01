using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    public static partial class BuildingDress
    {
        /// How high the ceiling of a room hangs: on its lowest wall. A placed house has lower walls than the town's own
        /// height, and a ceiling left up there let a strip of sky in all the way round the room.
        public static double CeilingOver(Interior inside, IAabb r)
        {
            double h = inside.height;
            foreach (var w in inside.walls)
            {
                var alongX = Math.Abs(w.from.z - w.to.z) < 0.01;
                var (at, lo, hi) = alongX ? new List<double> { w.from.z, Math.Min(w.from.x, w.to.x), Math.Max(w.from.x, w.to.x) } : new List<double> { w.from.x,
                    Math.Min(w.from.z, w.to.z), Math.Max(w.from.z, w.to.z) };
                var (a, b, from, to) = alongX ? new List<double> { r.minZ, r.maxZ, r.minX, r.maxX } : new List<double> { r.minX, r.maxX, r.minZ, r.maxZ };
                double wall = w.height ?? inside.height;
                if (wall < 2 || Math.Min(Math.Abs(at - a), Math.Abs(at - b)) > 0.3)
                    continue;
                if (Math.Min(hi, to) - Math.Max(lo, from) > 0.3)
                    h = Math.Min(h, wall);
            }
            return h;
        }
        /// The outside of each building made of interior rooms (shops, apartment blocks): a dark footing,
        /// a cornice and coping along every outside edge, posts at the corners and a roof deck with rooftop
        /// units, so a flat-walled box reads as a building from the street. An edge a room shares with the
        /// next room is inside the building and gets nothing.
        public static void DressOutside(Interior inside, Object3D root)
        {
            // A shop or house opened up by `openUp` is dressed outside by its own kit.
            var areas = inside.floors.Filter(f => f.shell != true).Map(f => (IAabb)f.area.Copy());
            var every = inside.floors.Map(f => f.area);
            var walls = inside.walls.Map(w => (new BuildingDressWall { a = w.from, b = w.to, h = w.height ?? inside.height }));
            // The tallest wall along this area's outline (placed buildings keep their own wall height).
            double HeightOf(IAabb r)
            {
                double h = 0;
                foreach (var w in walls)
                {
                    var onX = Math.Abs(w.a.z - w.b.z) < 0.01 && (Math.Abs(w.a.z - r.minZ) < 0.3 || Math.Abs(w.a.z - r.maxZ) < 0.3);
                    var onZ = Math.Abs(w.a.x - w.b.x) < 0.01 && (Math.Abs(w.a.x - r.minX) < 0.3 || Math.Abs(w.a.x - r.maxX) < 0.3);
                    var inX = Math.Min(w.a.x, w.b.x) < r.maxX && Math.Max(w.a.x, w.b.x) > r.minX;
                    var inZ = Math.Min(w.a.z, w.b.z) < r.maxZ && Math.Max(w.a.z, w.b.z) > r.minZ;
                    if ((onX && inX) || (onZ && inZ))
                        h = Math.Max(h, w.h);
                }
                return Js.Or(h, inside.height);
            }
            // The parts of [lo, hi] not covered by any of `cover`.
            List<(double, double)> Minus(double lo, double hi, List<(double, double)> cover)
            {
                var @out = new List<(double, double)> { (lo, hi) };
                foreach (var (a, b) in cover)
                    @out = @out.FlatMap<(double, double), (double, double)>(a_ =>
                    {
                        var (x, y) = a_;
                        if (b <= x || a >= y)
                            return new List<(double, double)> { (x, y) };
                        var r = new List<(double, double)>();
                        if (a > x)
                            r.Push((x, a));
                        if (b < y)
                            r.Push((b, y));
                        return r;
                });
                return @out.Filter(a_ =>
                    {
                        var (x, y) = a_;
                        return y - x > 0.4;
                });
            }
            var b2 = new Batch();
            var band = Toon(0x4a4038);
            var cap = Toon(0xcfc6b4);
            var foot = Toon(0x4a4743);
            var roof = Toon(0x2e3036);
            var brick = Toon(0x5c4038);
            var unit = Toon(0x8a8e94);
            var vent = Toon(0x55595e);
            // Openings in the real walls, as intervals along a line: [fixed coord, along X?, lo, hi].
            var holes = new List<(double, bool, double, double)>();
            foreach (var w in inside.walls)
            {
                var alongX = Math.Abs(w.from.z - w.to.z) < 0.01;
                double len = Js.Hypot(w.to.x - w.from.x, w.to.z - w.from.z);
                if (len < 0.01)
                    continue;
                double ux = (w.to.x - w.from.x) / len;
                double uz = (w.to.z - w.from.z) / len;
                foreach (var o in w.openings ?? new List<Opening>())
                {
                    double p0 = alongX ? w.from.x + ux * o.at : w.from.z + uz * o.at;
                    double p1 = alongX ? w.from.x + ux * (o.at + o.width) : w.from.z + uz * (o.at + o.width);
                    holes.Push((alongX ? w.from.z : w.from.x, alongX, Math.Min(p0, p1), Math.Max(p0, p1)));
                }
            }
            var frame = Toon(0xd8d0c0);
            var litA = ToonUnique(new ToonOpts { color = 0x2a1c10, emissive = 0xffb866, emissiveIntensity = 1.1, raw = true });
            var litB = ToonUnique(new ToonOpts { color = 0x1c1a24, emissive = 0x9fb8ff, emissiveIntensity = 0.7, raw = true });
            var dark = ToonUnique(new ToonOpts { color = 0x141a26, raw = true });
            double seed = 0;
            // Painted-on windows along a blank outside wall run (skipping its real doors and windows).
            void Windows(bool alongX, double c, double sgn, double lo, double hi, double H)
            {
                var busy = holes.Filter(h => h.Item2 == alongX && Math.Abs(h.Item1 - c) < 0.3).Map(h => new List<double> { h.Item3, h.Item4 });
                double n = Math.Floor((hi - lo - 0.6) / 2.6);
                if (n < 1)
                    return;
                double step = (hi - lo) / n;
                for (var i = 0; i < n; i++)
                {
                    double m = lo + step * (i + 0.5);
                    if (busy.Some(a_ =>
                        {
                            var a = a_.At(0);
                            var b = a_.At(1);
                            return m + 0.8 > a - 0.3 && m - 0.8 < b + 0.3;
                    }))
                    continue;
                    double r = Math.Abs(Math.Sin((c * 31.7 + m * 17.3 + seed++) * 12.9898)) % 1;
                    MeshToonMaterial pane = r < 0.38 ? litA : r < 0.48 ? litB : dark;
                    double y = Math.Min(1.55, H - 0.85);
                    void Put(Material mat, double w, double h, double off, double? yyIn = null)
                    {
                        var yy = yyIn ?? y;
                        if (alongX)
                            b2.Mbox(mat, w, h, 0.04, m, yy, c + sgn * off);
                        else
                            b2.Mbox(mat, 0.04, h, w, c + sgn * off, yy, m);
                    }
                    Put(frame, 1.3, 1.25, 0.07);
                    Put(pane, 1.1, 1.05, 0.1);
                    Put(frame, 1.1, 0.05, 0.11);
                    Put(frame, 1.45, 0.08, 0.12, y - 0.66);
                }
            }
            double G = 0.6;
            foreach (var r in areas)
            {
                double H = HeightOf(r);
                // Opened-up neighbours count too: their inside must not get this one's brick and painted windows.
                var others = every.Filter(o => o.minX != r.minX || o.minZ != r.minZ || o.maxX != r.maxX);
                // Each side: [fixed coordinate, along X?, outward sign, start, end, neighbours' cover].
                var sides = new List<(double, bool, double, double, double,
                    List<(double, double)>)> { (r.maxZ, true, 1, r.minX, r.maxX, others.Filter(o => Math.Abs(o.minZ - r.maxZ) < G).Map(o => (o.minX, o.maxX))),
                    (r.minZ, true, -1, r.minX, r.maxX, others.Filter(o => Math.Abs(o.maxZ - r.minZ) < G).Map(o => (o.minX, o.maxX))),
                    (r.maxX, false, 1, r.minZ, r.maxZ, others.Filter(o => Math.Abs(o.minX - r.maxX) < G).Map(o => (o.minZ, o.maxZ))),
                    (r.minX, false, -1, r.minZ, r.maxZ, others.Filter(o => Math.Abs(o.maxX - r.minX) < G).Map(o => (o.minZ, o.maxZ))) };
                foreach (var (c, alongX, sgn, lo, hi, cover) in sides)
                {
                    foreach (var (a, z) in Minus(lo, hi, cover))
                    {
                        double len = z - a + 0.44;
                        double mid = (a + z) / 2;
                        void Put(Material m, double w, double h, double t, double y, double off)
                        {
                            if (alongX)
                                b2.Mbox(m, w, h, t, mid, y, c + sgn * off);
                            else
                                b2.Mbox(m, t, h, w, c + sgn * off, y, mid);
                        }
                        Put(band, len, 0.42, 0.3, H + 0.12, 0.11);
                        Put(cap, len + 0.12, 0.08, 0.42, H + 0.37, 0.11);
                        Put(foot, z - a + 0.24, 0.32, 0.12, 0.16, 0.12);
                        Windows(alongX, c, sgn, a, z, H);
                        // A brick skirt along the bottom, broken at the doors and windows.
                        var gaps = holes.Filter(h => h.Item2 == alongX && Math.Abs(h.Item1 - c) < 0.3).Map(h => (h.Item3, h.Item4));
                        foreach (var (s0, s1) in Minus(a, z, gaps))
                        {
                            double m = (s0 + s1) / 2;
                            if (alongX)
                                b2.Mbox(brick, s1 - s0, 0.95, 0.06, m, 0.475, c + sgn * 0.05);
                            else
                                b2.Mbox(brick, 0.06, 0.95, s1 - s0, c + sgn * 0.05, 0.475, m);
                        }
                    }
                }
                double w2 = r.maxX - r.minX;
                double d = r.maxZ - r.minZ;
                double cx = (r.minX + r.maxX) / 2;
                double cz = (r.minZ + r.maxZ) / 2;
                // Only seen from above: a ceiling below it stays the room's own.
                b2.Add(roof, new PlaneGeometry(w2, d).RotateX(-Math.PI / 2), cx, H + 0.06, cz, new AddOptions());
                if (w2 * d > 50)
                {
                    double k = Math.Abs(Math.Sin(cx * 12.9898 + cz * 78.233));
                    double ux = cx + (k - 0.5) * (w2 - 3);
                    b2.Mbox(unit, 1.6, 0.9, 1.1, ux, H + 0.55, cz - d * 0.2);
                    b2.Mbox(vent, 1.5, 0.08, 1.0, ux, H + 1.02, cz - d * 0.2);
                    b2.Mbox(unit, 0.5, 0.7, 0.5, cx - (k - 0.5) * (w2 - 4), H + 0.45, cz + d * 0.25);
                }
            }
            b2.Flush(root, true, BUILT_UP);
            // The video's circling view takes the panes away with their walls.
            root.Traverse(o => { if (o is Mesh m && (m.material == litA || m.material == litB || m.material == dark)) m.name = Hung.Name; });
        }
    }

    public sealed class BuildingDressWall
    {
        public XZ a;
        public XZ b;
        public double h;
    }

}
