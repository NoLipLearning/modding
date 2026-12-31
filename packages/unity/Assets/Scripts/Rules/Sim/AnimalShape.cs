// From packages/sim/src/animalShape.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class AnimalHit
    {
        public double t;
        public string part;
        public Vec3 n;
    }

    public sealed partial class HitAnimalAt
    {
        public double x;
        public double y;
        public double z;
        public double yaw;
        public double size;
    }

    public static class AnimalShape
    {
        /// <summary>Both legs of a pair: 0 and 1 in front, 2 and 3 behind, the odd one on +x.</summary>
        internal static List<(string, List<double>, List<double>, double)> Pair(
            double n,
            double x,
            List<double> top,
            List<double> foot,
            double r
        ) =>
            new List<double> { -1, 1 }.Map(
                (d, i) => (
                    $"leg{Js.Str(n + i)}",
                    new List<double> { d * x, Js.Spread(top) },
                    new List<double> { d * x, Js.Spread(foot) },
                    r
                )
            );

        public static readonly Table<List<(string, List<double>, List<double>, double)>> RACCOON = new Table<List<(string, List<double>, List<double>, double)>> {
            ["stand"] = new List<(string, List<double>, List<double>, double)> {
                ("head", new List<double> { 0, 0.33, 0.2 }, new List<double> { 0, 0.32, 0.29 }, 0.1),
                ("body", new List<double> { 0, 0.22, -0.13 }, new List<double> { 0, 0.225, 0.1 }, 0.12),
                Js.Spread(Pair(0, 0.072, new List<double> { 0.17, 0.09 }, new List<double> { 0.04, 0.1 }, 0.038)),
                Js.Spread(Pair(2, 0.085, new List<double> { 0.17, -0.14 }, new List<double> { 0.04, -0.16 }, 0.04)),
                ("tail", new List<double> { 0, 0.23, -0.28 }, new List<double> { 0, 0.14, -0.56 }, 0.055),
            },
            ["up"] = new List<(string, List<double>, List<double>, double)> {
                ("head", new List<double> { 0, 0.46, 0.06 }, new List<double> { 0, 0.45, 0.13 }, 0.1),
                ("body", new List<double> { 0, 0.13, -0.08 }, new List<double> { 0, 0.32, 0.03 }, 0.12),
                Js.Spread(Pair(0, 0.05, new List<double> { 0.33, 0.06 }, new List<double> { 0.33, 0.13 }, 0.038)),
                Js.Spread(Pair(2, 0.095, new List<double> { 0.09, 0 }, new List<double> { 0.04, -0.05 }, 0.04)),
                ("tail", new List<double> { 0, 0.1, -0.22 }, new List<double> { 0, 0.06, -0.5 }, 0.055),
            },
            ["down"] = new List<(string, List<double>, List<double>, double)> {
                ("head", new List<double> { 0, 0.1, 0.17 }, new List<double> { 0, 0.1, 0.26 }, 0.1),
                ("body", new List<double> { 0, 0.11, -0.13 }, new List<double> { 0, 0.11, 0.1 }, 0.15),
                ("tail", new List<double> { 0, 0.06, -0.28 }, new List<double> { 0, 0.05, -0.55 }, 0.055),
            },
        };

        public static readonly Table<List<(string, List<double>, List<double>, double)>> DOG = new Table<List<(string, List<double>, List<double>, double)>> {
            ["stand"] = new List<(string, List<double>, List<double>, double)> {
                ("head", new List<double> { 0, 0.62, 0.34 }, new List<double> { 0, 0.57, 0.52 }, 0.12),
                ("body", new List<double> { 0, 0.46, 0.18 }, new List<double> { 0, 0.52, 0.27 }, 0.09),
                ("body", new List<double> { 0, 0.37, -0.22 }, new List<double> { 0, 0.37, 0.12 }, 0.135),
                Js.Spread(Pair(0, 0.09, new List<double> { 0.33, 0.18 }, new List<double> { 0.05, 0.17 }, 0.05)),
                Js.Spread(Pair(2, 0.095, new List<double> { 0.3, -0.2 }, new List<double> { 0.05, -0.26 }, 0.055)),
                ("tail", new List<double> { 0, 0.37, -0.31 }, new List<double> { 0, 0.15, -0.44 }, 0.06),
            },
            ["sit"] = new List<(string, List<double>, List<double>, double)> {
                ("head", new List<double> { 0, 0.72, 0.14 }, new List<double> { 0, 0.69, 0.32 }, 0.12),
                ("body", new List<double> { 0, 0.17, -0.14 }, new List<double> { 0, 0.46, 0.04 }, 0.135),
                Js.Spread(Pair(0, 0.09, new List<double> { 0.4, 0.09 }, new List<double> { 0.05, 0.15 }, 0.05)),
                Js.Spread(Pair(2, 0.12, new List<double> { 0.14, 0 }, new List<double> { 0.05, 0.02 }, 0.055)),
                ("tail", new List<double> { 0, 0.1, -0.26 }, new List<double> { 0, 0.07, -0.5 }, 0.055),
            },
            ["down"] = new List<(string, List<double>, List<double>, double)> {
                ("head", new List<double> { 0, 0.13, 0.32 }, new List<double> { 0, 0.12, 0.5 }, 0.12),
                ("body", new List<double> { 0, 0.14, -0.22 }, new List<double> { 0, 0.14, 0.14 }, 0.17),
                ("tail", new List<double> { 0, 0.06, -0.33 }, new List<double> { 0, 0.05, -0.55 }, 0.055),
            },
        };

        /// <summary>The first part of one animal a shot reaches, or null.</summary>
        public static AnimalHit HitAnimal(
            Func<Vec3, Vec3, Vec3, Vec3, double, double> ray,
            Vec3 ro,
            Vec3 rd,
            List<(string, List<double>, List<double>, double)> shape,
            HitAnimalAt at
        )
        {
            // Most are nowhere near the shot: one ball round the whole of it first.
            var mid = new Vec3 { x = at.x - ro.x, y = at.y + 0.3 * at.size - ro.y, z = at.z - ro.z };
            var along = mid.x * rd.x + mid.y * rd.y + mid.z * rd.z;
            var reach = 0.85 * at.size;
            if (along < -reach
                || V8.Pow(mid.x, 2) + V8.Pow(mid.y, 2) + V8.Pow(mid.z, 2) - V8.Pow(along, 2) > V8.Pow(reach, 2))
                return null;
            var s = V8.Sin(at.yaw) * at.size;
            var c = V8.Cos(at.yaw) * at.size;
            Vec3 Put(List<double> p) =>
                new Vec3 { x = at.x + p[0] * c + p[2] * s, y = at.y + p[1] * at.size, z = at.z - p[0] * s + p[2] * c };
            AnimalHit best = null;
            foreach (var (part, p, q, r) in shape.Each())
            {
                var a = Put(p);
                var b = Put(q);
                var t = ray(ro, rd, a, b, r * at.size);
                if (t < 0 || best != null && t >= best.t) continue;
                var h = new Vec3 { x = ro.x + rd.x * t, y = ro.y + rd.y * t, z = ro.z + rd.z * t };
                var ab = new Vec3 { x = b.x - a.x, y = b.y - a.y, z = b.z - a.z };
                var k = Math.Max(
                    0,
                    Math.Min(
                        1,
                        ((h.x - a.x) * ab.x + (h.y - a.y) * ab.y + (h.z - a.z) * ab.z) / (V8.Pow(
                            ab.x,
                            2
                        ) + V8.Pow(ab.y, 2) + V8.Pow(ab.z, 2))
                    )
                );
                var n = SharedMath.Normalize(
                    new Vec3 { x = h.x - a.x - ab.x * k, y = h.y - a.y - ab.y * k, z = h.z - a.z - ab.z * k }
                );
                best = new AnimalHit { t = t, part = part, n = n };
            }
            return best;
        }

        /// <summary>The three ways a hit counts, for the animals: what kills, what cripples, what only stings.</summary>
        public static string PartKind(string p) => p.Starts("leg") ? "leg" : p;
    }
}
