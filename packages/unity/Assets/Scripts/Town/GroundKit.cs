using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.Terrain;

namespace PaidLeave.Town
{
    public static partial class GroundKit
    {
        internal static bool Overlaps(IAabb a, IAabb b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
        /// How high a kerb stands (m). People walk level across it, so at 12 cm their shoes went through it.
        public static readonly double KERB = 0.05;
        internal static readonly List<double> LAWNS = new List<double> { 0x31502a, 0x2d4a27, 0x36562d, 0x2a4524, 0x34532c };
        /// The ground between the buildings, drawn only (nothing here blocks anyone): a lawn, driveway and
        /// door path for every house, crosswalks and stop lines at every junction, a kerb along every
        /// pavement, painted parking bays on `lots`, and road patches, manholes and puddles. Seeded by the
        /// level id, so it is the same every time. One mesh per material, so it costs a handful of draws.
        public static void BuildGround(Level level, Object3D root)
        {
            var rand = SharedDecor.SeededRng($"{level.id}:ground");
            var surfaces = level.surfaces ?? new List<LevelSurfaces>();
            var roads = surfaces.Filter(s => s.kind == "road").Map(s => s.area);
            var paved = surfaces.Filter(s => s.kind != "road").Map(s => s.area);
            var b = new Batch();
            MeshToonMaterial Mat(double color, Extra extra = null)
            {
                extra ??= new Extra();
                return ToonUnique(new ToonOpts { color = color, polygonOffset = true, polygonOffsetFactor = extra.polygonOffsetFactor ?? -1, polygonOffsetUnits = extra.polygonOffsetUnits ?? -1 });
            }
            var paint = Mat(0xe8e2c8, new Extra { polygonOffsetFactor = -3, polygonOffsetUnits = -3 });
            var drive = Mat(0x8a877f);
            var patch = Mat(0x2a2a30, new Extra { polygonOffsetFactor = -2, polygonOffsetUnits = -2 });
            var manhole = Mat(0x26262a, new Extra { polygonOffsetFactor = -3, polygonOffsetUnits = -3 });
            var puddle = ToonUnique(new ToonOpts { color = 0x1a2230, raw = true, transparent = true, opacity = 0.75, polygonOffset = true, polygonOffsetFactor = -3,
                polygonOffsetUnits = -3 });
            var kerb = ToonUnique(new ToonOpts { color = 0x8a8680 });
            var lawns = LAWNS.Map(c => ToonUnique(new ToonOpts { color = c, raw = true }));
            // A flat rectangle on the ground.
            void Flat(Material m, IAabb r, double y)
            {
                double w = r.maxX - r.minX;
                double d = r.maxZ - r.minZ;
                if (w <= 0.01 || d <= 0.01)
                    return;
                b.Add(m, new PlaneGeometry(w, d), (r.minX + r.maxX) / 2, y, (r.minZ + r.maxZ) / 2, new AddOptions { rx = -Math.PI / 2 });
            }
            void Disc(Material m, double x, double z, double rx, double rz, double y, double ry = 0) => b.Add(m, new CircleGeometry(1, 14).Scale(rx, rz, 1), x, y, z,
                new AddOptions { rx = -Math.PI / 2, ry = ry });
            bool OnRoad(IAabb r) => roads.Some(a => Overlaps(a, r));
            bool OnPaved(IAabb r) => paved.Some(a => Overlaps(a, r));
            // --- Houses: a lawn of their own, a driveway and a path from the door ----------------------
            foreach (var h in level.props.Filter(p => p.kind == "house"))
            {
                var prm = Js.Read<Prm>(h.@params);
                double hw = (prm.w ?? 8) / 2;
                double hd = (prm.d ?? 8) / 2;
                var x = h.pos.x;
                var z = h.pos.z;
                // Work in the house's own space (front is +x), then turn each rectangle into the world. Houses
                // only turn in quarter turns, so a rectangle stays a rectangle.
                double c = Js.Round(Math.Cos(h.rotY ?? 0));
                double s = Js.Round(Math.Sin(h.rotY ?? 0));
                IAabb World(IAabb r)
                {
                    var xs = new List<double> { r.minX * c + r.minZ * s, r.maxX * c + r.maxZ * s };
                    var zs = new List<double> { -r.minX * s + r.minZ * c, -r.maxX * s + r.maxZ * c };
                    return new Aabb { minX = x + Js.Min(xs), maxX = x + Js.Max(xs), minZ = z + Js.Min(zs), maxZ = z + Js.Max(zs) };
                }
                // The lawn: the yard around the house, trimmed back from roads and pavements.
                var yard = World(new Aabb { minX = -hw - 4, maxX = hw + 7, minZ = -hd - 4, maxZ = hd + 4 });
                foreach (var a in Js.Cat<IAabb>(roads, paved))
                {
                    if (!Overlaps(a, yard))
                        continue;
                    // Trim the side the road is on.
                    var cut = new List<double> { a.minX - yard.minX, yard.maxX - a.maxX, a.minZ - yard.minZ, yard.maxZ - a.maxZ };
                    double k = cut.IndexOf(Js.Max(cut));
                    if (k == 0)
                        yard.maxX = Math.Min(yard.maxX, a.minX);
                    else if (k == 1)
                        yard.minX = Math.Max(yard.minX, a.maxX);
                    else if (k == 2)
                        yard.maxZ = Math.Min(yard.maxZ, a.minZ);
                    else
                        yard.minZ = Math.Max(yard.minZ, a.maxZ);
                }
                Flat(lawns[(int)Math.Floor(rand() * lawns.Count)], yard, 0.0);
                // Driveway and door path run out of the front (+x) toward the nearest pavement that way.
                double end = hw + 6;
                for (double t = hw + 1; t < hw + 30; t += 0.5)
                {
                    var r = World(new Aabb { minX = t, maxX = t + 0.5, minZ = 1.9, maxZ = 4.5 });
                    if (OnPaved(r) || OnRoad(r))
                    {
                        end = t;
                        break;
                    }
                }
                Flat(drive, World(new Aabb { minX = hw, maxX = end, minZ = 1.9, maxZ = 4.5 }), 0.003);
                Flat(drive, World(new Aabb { minX = hw, maxX = Math.Min(end, hw + 30), minZ = -1.6, maxZ = -0.4 }), 0.003);
            }
            // --- Junctions: crosswalks and stop lines ----------------------------------------------------
            // Roads that meet end to end with the same width are one street with two names (Oak and Alder).
            var merged = new List<IAabb>();
            foreach (var r in roads)
            {
                var same = merged.Find(m => (m.minZ == r.minZ && m.maxZ == r.maxZ && (m.maxX == r.minX || m.minX == r.maxX)) || (m.minX == r.minX && m.maxX == r.maxX && (m.maxZ == r.minZ || m.minZ == r.maxZ)));
                if (same != null)
                {
                    same.minX = Math.Min(same.minX, r.minX);
                    same.maxX = Math.Max(same.maxX, r.maxX);
                    same.minZ = Math.Min(same.minZ, r.minZ);
                    same.maxZ = Math.Max(same.maxZ, r.maxZ);
                }
                else
                    merged.Push((IAabb)r.Copy());
            }
            var tall = merged.Filter(r => r.maxZ - r.minZ > r.maxX - r.minX);
            var wide = merged.Filter(r => r.maxX - r.minX >= r.maxZ - r.minZ);
            double STRIPE = 0.55;
            foreach (var v in tall)
            {
                foreach (var h in wide)
                {
                    if (!Overlaps(v, h))
                        continue;
                    var box = new Aabb { minX = v.minX, maxX = v.maxX, minZ = h.minZ, maxZ = h.maxZ };
                    // North and south arms of the tall road (stripes run along z), if the road carries on.
                    foreach (var side in new List<double> { 1, -1 })
                    {
                        double edge = side > 0 ? box.maxZ : box.minZ;
                        if (side > 0 ? v.maxZ <= edge + 4 : v.minZ >= edge - 4)
                            continue;
                        for (double x = v.minX + 0.6; x + STRIPE < v.maxX - 0.4; x += STRIPE * 2)
                            Flat(paint, new Aabb { minX = x, maxX = x + STRIPE, minZ = Math.Min(edge, edge + side * 3), maxZ = Math.Max(edge, edge + side * 3) }, 0.012);
                        double sz = edge + side * 3.6;
                        double cx = (v.minX + v.maxX) / 2;
                        Flat(paint, side > 0 ? new Aabb { minX = cx, maxX = v.maxX - 0.3, minZ = sz, maxZ = sz + 0.4 } : new Aabb { minX = v.minX + 0.3, maxX = cx,
                            minZ = sz - 0.4, maxZ = sz }, 0.012);
                    }
                    foreach (var side in new List<double> { 1, -1 })
                    {
                        double edge = side > 0 ? box.maxX : box.minX;
                        if (side > 0 ? h.maxX <= edge + 4 : h.minX >= edge - 4)
                            continue;
                        for (double z = h.minZ + 0.6; z + STRIPE < h.maxZ - 0.4; z += STRIPE * 2)
                            Flat(paint, new Aabb { minX = Math.Min(edge, edge + side * 3), maxX = Math.Max(edge, edge + side * 3), minZ = z, maxZ = z + STRIPE }, 0.012);
                        double sx = edge + side * 3.6;
                        double cz = (h.minZ + h.maxZ) / 2;
                        Flat(paint, side > 0 ? new Aabb { minX = sx, maxX = sx + 0.4, minZ = h.minZ + 0.3, maxZ = cz } : new Aabb { minX = sx - 0.4, maxX = sx,
                            minZ = cz, maxZ = h.maxZ - 0.3 }, 0.012);
                    }
                }
            }
            // --- Kerbs: a low raised edge where a pavement meets a road ----------------------------------
            foreach (var s in surfaces.Filter(x => x.kind == "concrete"))
            {
                var a = s.area;
                foreach (var r in roads)
                {
                    // Touching along a long edge: build the kerb on the shared line, broken where other roads cross.
                    var alongZ = a.maxZ - a.minZ > a.maxX - a.minX;
                    double? touch = alongZ ? (double?)(Math.Abs(a.maxX - r.minX) < 0.05 ? (double?)r.minX : Math.Abs(a.minX - r.maxX) < 0.05 ? r.maxX : (double?)null) : Math.Abs(a.maxZ - r.minZ) < 0.05 ? (double?)r.minZ : Math.Abs(a.minZ - r.maxZ) < 0.05 ? r.maxZ : (double?)null;
                    if (touch == null)
                        continue;
                    double lo = Math.Max(alongZ ? a.minZ : a.minX, alongZ ? r.minZ : r.minX);
                    double hi = Math.Min(alongZ ? a.maxZ : a.maxX, alongZ ? r.maxZ : r.maxX);
                    // Gaps where a crossing road runs through the pavement.
                    var gaps = roads.Filter(o => o != r && Overlaps(o, a)).Map(o => (alongZ ? (o.minZ, o.maxZ) : (o.minX, o.maxX))).Sorted((p, q) => p.Item1 - q.Item1);
                    double t = lo;
                    foreach (var (g0, g1) in new List<(double, double)>(gaps) { (hi, hi) })
                    {
                        double t1 = Math.Min(g0, hi);
                        if (t1 - t > 0.5)
                        {
                            double len = t1 - t;
                            double mid = (t + t1) / 2;
                            KerbAt(alongZ ? touch.Value : mid, alongZ ? mid : touch.Value, alongZ ? 0.18 : len, alongZ ? len : 0.18);
                            if (alongZ)
                                b.Box(kerb, 0.18, KERB, len, touch.Value, KERB / 2, mid);
                            else
                                b.Box(kerb, len, KERB, 0.18, mid, KERB / 2, touch.Value);
                        }
                        t = Math.Max(t, g1);
                    }
                }
            }
            // --- Parking bays on lots ---------------------------------------------------------------------
            foreach (var lot in level.lots ?? new List<LevelLots>())
            {
                if (lot.kind != "parking")
                    continue;
                var a = lot.area;
                var f = lot.facing ?? "s";
                var alongX = f == "n" || f == "s";
                double lo = alongX ? a.minX : a.minZ;
                double hi = alongX ? a.maxX : a.maxZ;
                double depth = Math.Min(5, alongX ? a.maxZ - a.minZ : a.maxX - a.minX);
                for (double t = lo; t <= hi + 0.01; t += 2.6)
                {
                    IAabb line = alongX ? f == "s" ? new Aabb { minX = t - 0.06, maxX = t + 0.06, minZ = a.minZ, maxZ = a.minZ + depth } : new Aabb { minX = t - 0.06, maxX = t + 0.06, minZ = a.maxZ - depth, maxZ = a.maxZ } : f == "w" ? new Aabb { minX = a.minX, maxX = a.minX + depth, minZ = t - 0.06, maxZ = t + 0.06 } : new Aabb { minX = a.maxX - depth, maxX = a.maxX, minZ = t - 0.06, maxZ = t + 0.06 };
                    Flat(paint, line, 0.012);
                }
            }
            // --- Roads: patches, manholes and puddles ------------------------------------------------------
            foreach (var r in roads)
            {
                var alongZ = r.maxZ - r.minZ > r.maxX - r.minX;
                double len = alongZ ? r.maxZ - r.minZ : r.maxX - r.minX;
                double across = alongZ ? r.maxX - r.minX : r.maxZ - r.minZ;
                XZ At(double t, double s) => alongZ ? new XZ { x = r.minX + s, z = r.minZ + t } : new XZ { x = r.minX + t, z = r.minZ + s };
                bool InJunction(double x, double z) => roads.Some(o => o != r && x > o.minX - 3 && x < o.maxX + 3 && z > o.minZ - 3 && z < o.maxZ + 3);
                for (double t = 6 + rand() * 20; t < len - 4; t += 18 + rand() * 26)
                {
                    var p = At(t, 0.8 + rand() * (across - 1.6));
                    if (InJunction(p.x, p.z))
                        continue;
                    double k = rand();
                    if (k < 0.45)
                    {
                        double pw = 1 + rand() * 2.4;
                        double pd = 0.8 + rand() * 1.6;
                        Flat(patch, new Aabb { minX = p.x - pw / 2, maxX = p.x + pw / 2, minZ = p.z - pd / 2, maxZ = p.z + pd / 2 }, 0.007);
                    }
                    else if (k < 0.75)
                    {
                        var q = At(t, across * (rand() < 0.5 ? 0.3 : 0.7));
                        Disc(manhole, q.x, q.z, 0.4, 0.4, 0.011);
                    }
                    else
                        Disc(puddle, p.x, p.z, 0.8 + rand() * 1.4, 0.5 + rand() * 0.8, 0.013, rand() * Math.PI);
                }
            }
            var g = new Group();
            g.name = "ground";
            b.Flush(g, false);
            root.Add(g);
        }
    }

    public sealed class Extra
    {
        public double? polygonOffsetFactor;
        public double? polygonOffsetUnits;
    }

}
