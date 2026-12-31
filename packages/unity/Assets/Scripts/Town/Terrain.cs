using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    public static partial class Terrain
    {
        /// The hills of the level on show (`terrain` or `hills` in its file), for everything drawn on the ground: marks,
        /// shells, torn limbs. Every other level is flat, where the height is 0 and nothing is tilted.
        internal static Level level = null;
        /// Called when a level's view is built, before anything of it is drawn.
        public static void SetTerrain(Level next)
        {
            level = SharedTerrain.Hilly(next) ? next : null;
            edges = new List<double>();
        }
        internal static List<double> edges = new List<double>();
        /// The kerbs of that level, noted down as they are built: least and most x, least and most z of each.
        public static List<double> Kerbs() => edges;
        public static void KerbAt(double x, double z, double wide, double @long) => edges.Push(x - wide / 2, x + wide / 2, z - @long / 2, z + @long / 2);
        public static double GroundY(double x, double z) => (level != null ? SharedTerrain.HeightAt(level, x, z) : 0);
        /// How a car sits on the ground there (see `carOnGround`).
        public static CarOnGroundResult CarSits(XZ p, double yaw) => level != null ? SharedTerrain.CarOnGround(level, p, yaw) : new CarOnGroundResult { y = 0, nose = 0, left = 0 };
        internal static readonly Vector3 UP = new Vector3(0, 1, 0);
        internal static readonly Vector3 normal = new Vector3();
        internal static readonly Quaternion tilt = new Quaternion();
        /// Tips something laid flat so that it lies along the slope there.
        public static Quaternion LayOnHill(Quaternion q, double x, double z)
        {
            if (level == null)
                return q;
            double e = 0.12;
            normal.Set(GroundY(x - e, z) - GroundY(x + e, z), 2 * e, GroundY(x, z - e) - GroundY(x, z + e)).Normalize();
            return q.Premultiply(tilt.SetFromUnitVectors(UP, normal));
        }
        /// The flat ground round a level (a square, laid flat by whoever adds it), with a hole where its water is.
        public static BufferGeometry DryGround(Level l, double size, double n)
        {
            var sea = l.edges?.Find(e => e.kind == "water" && e.area != null)?.area;
            if (sea == null)
                return new PlaneGeometry(size, size, n, n);
            var (cx, cz) = ((l.bounds.minX + l.bounds.maxX) / 2, (l.bounds.minZ + l.bounds.maxZ) / 2);
            double h = size / 2;
            double Fit(double v) => Math.Max(-h, Math.Min(h, v));
            // (On the plane before it is laid down, up is -z.)
            var (x0, x1, y0, y1) = (Fit(sea.minX - cx), Fit(sea.maxX - cx), Fit(cz - sea.maxZ), Fit(cz - sea.minZ));
            var parts = new List<(double, double, double, double)> { (-h, x0, -h, h), (x1, h, -h, h), (x0, x1, -h, y0), (x0, x1, y1, h) }
                .Filter(p => p.Item2 - p.Item1 > 0.01 && p.Item4 - p.Item3 > 0.01);
            var pos = parts.FlatMap(p =>
            {
                var (a, b, c, d) = p;
                return new List<double> { a, c, 0, b, c, 0, b, d, 0, a, c, 0, b, d, 0, a, d, 0 };
            });
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(pos, 3));
            g.SetAttribute("normal", new Float32BufferAttribute(pos.Map((_, i) => i % 3 == 2 ? 1.0 : 0.0), 3));
            var uv = pos.FlatMap((v, i) => (i % 3 == 2 ? new List<double>() : new List<double> { v / size + 0.5 }));
            g.SetAttribute("uv", new Float32BufferAttribute(uv, 2));
            return g;
        }
        internal static readonly List<Color> TONES = new List<double> { 0x6b5a35, 0x705d36, 0x665734, 0x756136, 0x6d5833 }.Map(c => new Color(c));
        /// The hill itself: one mesh over every square of the grid that isn't flat at 0, in leaf-litter colours.
        public static BufferGeometry HillGeometry(Level l)
        {
            var t = l.terrain;
            if (t == null)
                return null;
            var pos = new List<double>();
            var col = new List<double>();
            double N = 2;
            double s = t.cell / N;
            Color Tone(double i, double j)
            {
                double v = V8.Sin(i * 127.1 + j * 311.7) * 43758.5453;
                return TONES[(int)Math.Floor((v - Math.Floor(v)) * TONES.Count)];
            }
            for (var j = 0; j < t.heights.Count - 1; j++)
            {
                for (var i = 0; i < t.heights[0].Count - 1; i++)
                {
                    var (a, b) = (t.heights[j], t.heights[j + 1]);
                    if (!(Js.Truthy(a[i]) || Js.Truthy(a[i + 1]) || Js.Truthy(b[i]) || Js.Truthy(b[i + 1])))
                        continue;
                    for (var v = 0; v < N; v++)
                    {
                        for (var u = 0; u < N; u++)
                        {
                            double x = t.at.x + i * t.cell + u * s;
                            double z = t.at.z + j * t.cell + v * s;
                            (double, double, double) P(double dx, double dz)
                            {
                                // The far edge of the grid belongs to it.
                                double px = Math.Min(x + dx * s, t.at.x + (t.heights[0].Count - 1) * t.cell);
                                double pz = Math.Min(z + dz * s, t.at.z + (t.heights.Count - 1) * t.cell);
                                return (px, SharedTerrain.HeightAt(l, px, pz), pz);
                            }
                            var q = new List<(double, double, double)> { P(0, 0), P(0, 1), P(1, 1), P(0, 0), P(1, 1), P(1, 0) };
                            var c = Tone(i * N + u, j * N + v);
                            foreach (var w in q)
                            {
                                pos.Push(w.Item1, w.Item2, w.Item3);
                                col.Push(c.r, c.g, c.b);
                            }
                        }
                    }
                }
            }
            if (pos.Count == 0)
                return null;
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(pos, 3));
            g.SetAttribute("color", new Float32BufferAttribute(col, 3));
            g.ComputeVertexNormals();
            return g;
        }
        internal static readonly double RINGS = 9;
        internal static readonly double SPOKES = 28;
        /// The little grassy hills of a level (`hills`), smooth, with the same grass on them as the flat ground (`lot` says how
        /// that is laid) and a lighter crown, so that a low hump still shows on a dull day.
        public static BufferGeometry KnollGeometry(Level l, TerrainLot lot, List<LevelHills> some = null)
        {
            some ??= l.hills;
            if (!Js.Truthy(some?.Count))
                return null;
            var pos = new List<double>();
            var nor = new List<double>();
            var uv = new List<double>();
            var col = new List<double>();
            var index = new List<double>();
            foreach (var k in some)
            {
                double first = (double)pos.Count / 3;
                for (var r = 0; r <= RINGS; r++)
                {
                    for (var s = 0; s < SPOKES; s++)
                    {
                        double a = (s / SPOKES) * Math.PI * 2;
                        double x = k.x + Math.Cos(a) * k.rx * (r / RINGS);
                        double z = k.z + Math.Sin(a) * k.rz * (r / RINGS);
                        double y = SharedTerrain.HeightAt(l, x, z);
                        pos.Push(x, y, z);
                        double e = 0.1;
                        normal.Set(SharedTerrain.HeightAt(l, x - e, z) - SharedTerrain.HeightAt(l, x + e, z), 2 * e, SharedTerrain.HeightAt(l, x, z - e) - SharedTerrain.HeightAt(l, x, z + e)).Normalize();
                        nor.Push(normal.x, normal.y, normal.z);
                        uv.Push((x - lot.x + lot.size / 2) / 5, (lot.z - z + lot.size / 2) / 5);
                        // Lighter and yellower toward the top, a touch darker round the foot where the ground turns up.
                        double up = Math.Min(1, y / 1.2);
                        double foot = Math.Sin(Math.Min(1, (1 - r / RINGS) / 0.45) * Math.PI) * 0.1;
                        col.Push(1 + up * 1.9 - foot, 1 + up * 1.25 - foot, 1 + up * 0.5 - foot);
                        if (r == RINGS)
                            continue;
                        var (i, j) = (first + r * SPOKES + s, first + r * SPOKES + ((s + 1) % SPOKES));
                        if (r > 0)
                            index.Push(i, j, i + SPOKES);
                        index.Push(j, j + SPOKES, i + SPOKES);
                    }
                }
            }
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(pos, 3));
            g.SetAttribute("normal", new Float32BufferAttribute(nor, 3));
            g.SetAttribute("uv", new Float32BufferAttribute(uv, 2));
            g.SetAttribute("color", new Float32BufferAttribute(col, 3));
            g.SetIndex(index);
            return g;
        }
    }

    public sealed class TerrainLot
    {
        public double x;
        public double z;
        public double size;
        public TerrainLot() { }
        public TerrainLot Copy() => (TerrainLot)MemberwiseClone();
    }

}
