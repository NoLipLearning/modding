using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

using static PaidLeave.Items.Bits;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.Items
{
    using Mesh = PaidLeave.Three.Mesh;
    /// As `render/skiMask.ts`.
    public static class SkiMask
    {
        /// A knitted ski mask (Eric, Dec 24). It is not one size: it is drawn over the very head it is on, nose, ears
        /// and jowls included, so it fits men, women and old people alike and bends with their face. The eyes and
        /// the mouth show through real holes. All in the neck joint's own space, where the drawn face has its
        /// eyes at (±0.061, 0.186) and its mouth at y 0.072 (faceKit.ts).
        public const int AROUND = 76;
        public const int DOWN = 46;
        public const double THICK = 0.0085;
        /// Where the lines of sight start: the middle of the head.
        public const double MIDDLE = 0.17;


        public static readonly Table<List<(double, double, double, double, double)>> MASK_CUTS = new Table<List<(double, double, double, double, double)>> { ["three"] = new List<(double, double, double, double, double)> { (-0.06, 0.187, 0.042, 0.032, 0), (0.06, 0.187, 0.042, 0.032, 0), (0, 0.063, 0.054, 0.026, 0) }, ["slit"] = new List<(double, double, double, double, double)> { (0, 0.188, 0.112, 0.036, 0) }, ["crooked"] = new List<(double, double, double, double, double)> { (-0.061, 0.179, 0.036, 0.03, 0.3), (0.06, 0.194, 0.05, 0.039, -0.25), (0.01, 0.062, 0.05, 0.029, 0.2) } };


        /// How far out along a hole's own axes a spot is: under 1 is in the hole.
        public static (double, double, double) InHole((double, double, double, double, double) t0, double x, double y)
        {
            var (hx, hy, w, h, tilt) = t0;
            double c = Math.Cos(tilt), s = Math.Sin(tilt);
            double u = ((x - hx) * c + (y - hy) * s) / w;
            double v = (-(x - hx) * s + (y - hy) * c) / h;
            return (Math.Pow((Math.Pow(Math.Abs(u), 2.5) + Math.Pow(Math.Abs(v), 2.5)), 0.4), u, v);
        }

        static float[] Ones(int n)
        {
            var all = new float[n];
            for (var i = 0; i < n; i++) all[i] = 1;
            return all;
        }

        public static (BufferGeometry, List<BufferGeometry>) SkiMaskGeometry(Variant of, string cut)
        {
            var seg = Segment.Named("neck");
            var bare = new Variant { hair = of.hair, hairName = of.hairName, fem = of.fem, old = of.old };
            var body = new Anatomy();
            /// The spot on the outside of the cloth, looking from the middle of the head.
            Vector3 Skin(Vector3 dir)
            {
                double r = 0.05;
                for (var i = 0; i < 60; i++)
                {
                    double d = body.Sample(seg, dir.x * r, MIDDLE + dir.y * r, 0.01 + dir.z * r, bare) - THICK;
                    if (d > -0.0004)
                        break;
                    r += Math.Max(0.001, -d * 0.7);
                }
                return new Vector3(dir.x * r, MIDDLE + dir.y * r, 0.01 + dir.z * r);
            }
            /// The spot of the front of the face at this x and y.
            Vector3 Front(double x, double y, double @out = 0)
            {
                double z = 0.24;
                for (var i = 0; i < 60; i++)
                {
                    double d = body.Sample(seg, x, y, z, bare) - THICK - @out;
                    if (d < 0.0004)
                        break;
                    z -= Math.Max(0.0008, d * 0.7);
                }
                return new Vector3(x, y, z);
            }
            var holes = MASK_CUTS[cut];
            var spots = new List<Vector3>();
            var open = new List<bool>();
            var dir = new Vector3();
            for (var j = 0; j <= DOWN; j++)
            {
                // From the crown to under the chin and the nape.
                double up = Math.PI / 2 - ((double)j / DOWN) * (Math.PI / 2 + 1.12);
                for (var i = 0; i < AROUND; i++)
                {
                    double a = ((double)i / AROUND) * Math.PI * 2;
                    Vector3 p = Skin(dir.Set(Math.Sin(a) * Math.Cos(up), Math.Sin(up), Math.Cos(a) * Math.Cos(up)));
                    var gone = false;
                    if (p.z > 0.05)
                        foreach (var h in holes)
                        {
                            var (d, u, v) = InHole(h, p.x, p.y);
                            if (d >= 1.35)
                                continue;
                            gone = d < 1;
                            // Near the edge the cloth is pulled onto it, so the hole is round and not a staircase.
                            if (d > 0.72)
                            {
                                double c = Math.Cos(h.Item5), s = Math.Sin(h.Item5);
                                double uu = (u / d) * h.Item3, vv = (v / d) * h.Item4;
                                if (d < 1.16)
                                    p = Front(h.Item1 + uu * c - vv * s, h.Item2 + uu * s + vv * c);
                                gone = d < 0.86;
                            }
                        }
                    spots.Add(p);
                    open.Add(gone);
                }
            }
            var pos = new List<double>();
            var shade = new List<double>();
            var index = new List<double>();
            for (var n = 0; n < spots.Count; n++)
            {
                var p = spots[n];
                pos.AddRange(new[] { p.x, p.y, p.z });
                // Ribs up and down, and a turned hem at the neck.
                double j = Math.Floor((double)n / AROUND);
                shade.AddRange(Js.Blank<double>(3).Filled(j > DOWN - 3 ? 0.7 : n % 2 != 0 ? 1 : 0.84));
            }
            for (var j = 0; j < DOWN; j++)
                for (var i = 0; i < AROUND; i++)
                {
                    int a = j * AROUND + i;
                    int b = j * AROUND + ((i + 1) % AROUND);
                    double c = a + AROUND, d = b + AROUND;
                    if (!(open[a] == true || open[(int)(c)] == true || open[b] == true))
                        index.AddRange(new[] { a, c, b });
                    if (!(open[b] == true || open[(int)(c)] == true || open[(int)(d)] == true))
                        index.AddRange(new[] { b, c, d });
                }
            var knit = new BufferGeometry();
            knit.SetAttribute("position", new Float32BufferAttribute(pos, 3));
            knit.SetAttribute("color", new Float32BufferAttribute(shade, 3));
            knit.SetIndex(index);
            knit.ComputeVertexNormals();
            var rims = holes.Map<(double, double, double, double, double), BufferGeometry>(h =>
            {
                double c = Math.Cos(h.Item5), s = Math.Sin(h.Item5);
                var line = new List<Vector3>();
                for (var i = 0; i < 28; i++)
                {
                    double a = (i / 28.0) * Math.PI * 2;
                    double x = Math.Cos(a), y = Math.Sin(a);
                    double k = Math.Pow((Math.Pow(Math.Abs(x), 2.5) + Math.Pow(Math.Abs(y), 2.5)), -0.4);
                    double u = x * k * h.Item3, v = y * k * h.Item4;
                    line.Add(Front(h.Item1 + u * c - v * s, h.Item2 + u * s + v * c, -0.002));
                }
                var g = new TubeGeometry(new CatmullRomCurve3(line, true), 56, 0.0075, 6, true);
                int n = g.GetAttribute("position").count;
                g.SetAttribute("color", new BufferAttribute(Ones(n * 3), 3));
                return g;
            });
            return (knit, rims);
        }
    }
}
