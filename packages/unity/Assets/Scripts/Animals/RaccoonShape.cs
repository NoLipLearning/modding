using System;
using System.Collections.Generic;
using static PaidLeave.Animals.Sums;

namespace PaidLeave.Animals
{
    /// How one kind of raccoon is built.
    public struct Look { public double head, belly, leg, snout, ear, eye, along; }

    /// The bones of a raccoon and where its joints are.
    public sealed class Joints
    {
        public const int Hips = 0, Spine = 1, Chest = 2, Neck = 3, Head = 4, Jaw = 5, Ear = 6, Eye = 8, Tail = 10, Leg = 16, Count = 32, Tails = 6;
        /// The length of one bone of the tail.
        public const double TailLong = 0.056;
        public readonly V3[] at = new V3[Count];
        /// The middle of its skull.
        public V3 skull;
        public Look look;

        public Joints(Look k)
        {
            look = k;
            double y = 0.155 * k.leg + 0.035, l = k.along, s = k.head;
            at[Hips] = new V3(0, y + 0.01, -0.12 * l);
            at[Spine] = new V3(0, y + 0.025, -0.02);
            at[Chest] = new V3(0, y + 0.02, 0.08 * l);
            at[Neck] = new V3(0, y + 0.035, 0.13 * l);
            at[Head] = new V3(0, y + 0.075, 0.175 * l);
            var c = skull = new V3(0, y + 0.075 + 0.035 * s, 0.175 * l + 0.05 * s);
            at[Jaw] = new V3(0, c.y - 0.04 * s, c.z + 0.03 * s);
            for (var i = 0; i < 2; i++)
            {
                var d = i == 1 ? 1 : -1;
                at[Ear + i] = new V3(d * 0.069 * s, c.y + 0.058 * s, c.z - 0.012 * s);
                at[Eye + i] = new V3(d * 0.043 * s, c.y + 0.006 * s, c.z + 0.075 * s);
            }
            for (var i = 0; i < Tails; i++) at[Tail + i] = new V3(0, y + 0.03, -0.215 * l - i * TailLong);
            for (var j = 0; j < 4; j++)
            {
                var x = j % 2 == 1 ? 1 : -1;
                var o = Leg + j * 4;
                if (j < 2)
                {
                    at[o] = new V3(x * 0.062, y - 0.005, 0.085 * l);
                    at[o + 1] = new V3(x * 0.066, y * 0.52, 0.066 * l);
                    at[o + 2] = new V3(x * 0.064, 0.032, 0.09 * l);
                    at[o + 3] = new V3(x * 0.064, 0.018, 0.09 * l + 0.02);
                }
                else
                {
                    at[o] = new V3(x * 0.07, y - 0.01, -0.13 * l);
                    at[o + 1] = new V3(x * 0.08, y * 0.55, -0.095 * l);
                    at[o + 2] = new V3(x * 0.076, 0.034, -0.15 * l);
                    at[o + 3] = new V3(x * 0.076, 0.018, -0.15 * l + 0.03);
                }
            }
        }
    }

    /// One smooth raccoon, grown from soft shapes that melt together, with a skin stretched over them and every point of it knowing which
    /// bones move it. An ordinary round raccoon in the game's flat colours. An original design.
    public sealed class RaccoonShape
    {
        /// What a point is made of: the painter in the shader goes by it.
        public const int Body = 0, Head = 1, Tail = 2, Paw = 3, Eye = 4, Tooth = 5, Nose = 6, Ear = 7, Jaw = 8;

        /// Places and directions (3 a point), the four bones of each point and how much each moves it, what it is made of, and the triangles.
        public readonly List<float> place = new List<float>(), way = new List<float>(), weight = new List<float>(), kind = new List<float>();
        public readonly List<byte> bone = new List<byte>();
        public readonly List<int> tri = new List<int>();

        delegate double Soft(double x, double y, double z);
        sealed class Piece { public readonly List<V3> p = new List<V3>(), n = new List<V3>(); public readonly List<int> tri = new List<int>(); }

        static Soft Ball(V3 c, V3 r)
        {
            var inside = -Min(r.x, Min(r.y, r.z));
            return (x, y, z) =>
            {
                double a = (x - c.x) / r.x, b = (y - c.y) / r.y, d = (z - c.z) / r.z;
                var k1 = Hypot(a / r.x, b / r.y, d / r.z);
                if (k1 == 0) return inside;
                var k0 = Hypot(a, b, d);
                return k0 * (k0 - 1) / k1;
            };
        }
        static Soft Cone(V3 a, V3 b, double ra, double rb) => (x, y, z) =>
        {
            double bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z;
            var h = Min(1, Max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
            return Hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
        };
        static double Join(double a, double b, double k)
        {
            var h = Max(k - Abs(a - b), 0) / k;
            return Min(a, b) - h * h * k * 0.25;
        }
        static Soft Melt(double k, params Soft[] all) => (x, y, z) =>
        {
            double d = 9;
            foreach (var f in all) d = Join(d, f(x, y, z), k);
            return d;
        };
        static Soft Carve(double k, Soft a, Soft b) => (x, y, z) => -Join(-a(x, y, z), b(x, y, z), k);

        /// A skin over a soft shape ("surface nets"), its points pulled exactly onto the surface.
        static Piece Grow(Soft f, V3 from, V3 to, double cell)
        {
            // Room under the lowest point, or the soles of the feet are left open.
            var lo = new V3(from.x - cell, from.y - cell * 1.5, from.z - cell);
            int nx = (int)Math.Ceiling((to.x - lo.x) / cell) + 1, ny = (int)Math.Ceiling((to.y - lo.y) / cell) + 1, nz = (int)Math.Ceiling((to.z - lo.z) / cell) + 1;
            int At(int i, int j, int k) => i + nx * (j + ny * k);
            var d = new float[nx * ny * nz];
            for (var k = 0; k < nz; k++)
                for (var j = 0; j < ny; j++)
                    for (var i = 0; i < nx; i++) d[At(i, j, k)] = (float)f(lo.x + i * cell, lo.y + j * cell, lo.z + k * cell);
            var id = new int[d.Length];
            for (var i = 0; i < id.Length; i++) id[i] = -1;
            var made = new Piece();
            var e = cell * 0.2;
            V3 Out(V3 p)
            {
                double a = f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), b = f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), c = f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e);
                var l = Hypot(a, b, c);
                if (l == 0) l = 1;
                return new V3(a / l, b / l, c / l);
            }
            for (var k = 0; k < nz - 1; k++)
                for (var j = 0; j < ny - 1; j++)
                    for (var i = 0; i < nx - 1; i++)
                    {
                        double sx = 0, sy = 0, sz = 0;
                        var m = 0;
                        for (var a = 0; a < 8; a++)
                            for (var ax = 0; ax < 3; ax++)
                            {
                                if ((a & (1 << ax)) != 0) continue;
                                var b = a | (1 << ax);
                                double da = d[At(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))], db = d[At(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))];
                                if (da < 0 == db < 0) continue;
                                var t = da / (da - db);
                                sx += (a & 1) + (ax == 0 ? t : 0);
                                sy += ((a >> 1) & 1) + (ax == 1 ? t : 0);
                                sz += (a >> 2) + (ax == 2 ? t : 0);
                                m++;
                            }
                        if (m == 0) continue;
                        var p = new V3(lo.x + (i + sx / m) * cell, lo.y + (j + sy / m) * cell, lo.z + (k + sz / m) * cell);
                        for (var r = 0; r < 2; r++)
                        {
                            var g = Out(p);
                            p -= g * Max(-cell, Min(cell, f(p.x, p.y, p.z)));
                        }
                        id[At(i, j, k)] = made.p.Count;
                        made.p.Add(p);
                        made.n.Add(Out(p));
                    }
            void Quad(int a, int b, int c, int g, bool flip)
            {
                if (a < 0 || b < 0 || c < 0 || g < 0) return;
                made.tri.AddRange(flip ? new[] { a, c, b, a, g, c } : new[] { a, b, c, a, c, g });
            }
            for (var k = 1; k < nz - 1; k++)
                for (var j = 1; j < ny - 1; j++)
                    for (var i = 1; i < nx - 1; i++)
                    {
                        var s = d[At(i, j, k)] < 0;
                        int Q(int a, int b, int c) => id[At(i - a, j - b, k - c)];
                        if (s != d[At(i + 1, j, k)] < 0) Quad(Q(0, 1, 1), Q(0, 0, 1), Q(0, 0, 0), Q(0, 1, 0), !s);
                        if (s != d[At(i, j + 1, k)] < 0) Quad(Q(1, 0, 1), Q(1, 0, 0), Q(0, 0, 0), Q(0, 0, 1), !s);
                        if (s != d[At(i, j, k + 1)] < 0) Quad(Q(1, 1, 0), Q(0, 1, 0), Q(0, 0, 0), Q(1, 0, 0), !s);
                    }
            return made;
        }

        static V3 Short(V3 v) => new V3((float)v.x, (float)v.y, (float)v.z);
        /// Puts a ready shape in its place. three.js keeps these with half the digits, so they are rounded as it does.
        static void Place(Piece g, V3 at, V3 size, double tip)
        {
            double c = Cos(tip / 2), s = Sin(tip / 2);
            var m = M4.Of(at, new Turn(s, 0, 0, c), size);
            var flat = m.Inverse.Flipped;
            for (var i = 0; i < g.p.Count; i++) g.p[i] = Short(m * g.p[i]);
            for (var i = 0; i < g.n.Count; i++) g.n[i] = Short(flat.Along(g.n[i]));
        }
        static Piece Sphere(int wide, int high)
        {
            var g = new Piece();
            for (var iy = 0; iy <= high; iy++)
            {
                var y = Cos((double)iy / high * Pi);
                var ring = Math.Sqrt(1 - y * y);
                for (var ix = 0; ix <= wide; ix++)
                {
                    var phi = (double)ix / wide * Tau;
                    var v = new V3(-ring * Cos(phi), y, ring * Sin(phi));
                    g.p.Add(Short(v));
                    g.n.Add(Short(v.Unit));
                }
            }
            for (var iy = 0; iy < high; iy++)
                for (var ix = 0; ix < wide; ix++)
                {
                    int b = iy * (wide + 1) + ix, a = b + 1, c = b + wide + 1, d = c + 1;
                    if (iy != 0) g.tri.AddRange(new[] { a, b, d });
                    if (iy != high - 1) g.tri.AddRange(new[] { b, c, d });
                }
            return g;
        }
        static Piece Spike(double radius, double high, int sides)
        {
            var g = new Piece();
            void Point(double x, double y, double z, V3 n) { g.p.Add(Short(new V3(x, y, z))); g.n.Add(Short(n)); }
            for (var row = 0; row < 2; row++)
                for (var i = 0; i <= sides; i++)
                {
                    double a = (double)i / sides * Tau, s = Sin(a), c = Cos(a), r = row * radius;
                    Point(r * s, -row * high + high / 2, r * c, new V3(s, radius / high, c).Unit);
                }
            var under = 2 * (sides + 1);
            for (var i = 0; i < sides; i++) g.tri.AddRange(new[] { sides + 1 + i, sides + 2 + i, i + 1 });
            for (var i = 0; i < sides; i++) Point(0, -high / 2, 0, new V3(0, -1, 0));
            for (var i = 0; i <= sides; i++)
            {
                var a = (double)i / sides * Tau;
                Point(radius * Sin(a), -high / 2, radius * Cos(a), new V3(0, -1, 0));
            }
            for (var i = 0; i < sides; i++) g.tri.AddRange(new[] { under + sides + i + 1, under + sides + i, under + i });
            return g;
        }

        struct Pull { public int bone; public double by; }
        struct Bone { public int bone; public V3 a, b; public double r; }
        static Bone Of(int bone, V3 a, V3 b, double r) => new Bone { bone = bone, a = a, b = b, r = r };
        /// How much each of these bones moves a point: the nearest most.
        static List<Pull> Near(V3 p, IEnumerable<Bone> all)
        {
            var w = new List<Pull>();
            foreach (var o in all)
            {
                V3 b = o.b - o.a, q = p - o.a;
                var long2 = b.x * b.x + b.y * b.y + b.z * b.z;
                var h = long2 > 0 ? Min(1, Max(0, (q.x * b.x + q.y * b.y + q.z * b.z) / long2)) : 0;
                var d = Max(0, Hypot(q.x - b.x * h, q.y - b.y * h, q.z - b.z * h) - o.r) + 0.016;
                w.Add(new Pull { bone = o.bone, by = 1 / (d * d * d * d) });
            }
            return w;
        }

        void Add(Piece m, int what, Func<V3, List<Pull>> bones, Func<V3, double> extra = null)
        {
            var o = kind.Count;
            for (var i = 0; i < m.p.Count; i++)
            {
                V3 p = m.p[i], n = m.n[i];
                place.Add((float)p.x);
                place.Add((float)p.y);
                place.Add((float)p.z);
                way.Add((float)n.x);
                way.Add((float)n.y);
                way.Add((float)n.z);
                var w = bones(p);
                // The strongest first; two alike stay in the order they were in.
                for (var a = 1; a < w.Count; a++)
                    for (var b = a; b > 0 && w[b].by > w[b - 1].by; b--) (w[b], w[b - 1]) = (w[b - 1], w[b]);
                double sum = 0;
                for (var q = 0; q < 4 && q < w.Count; q++) sum += w[q].by;
                for (var q = 0; q < 4; q++)
                {
                    bone.Add((byte)(q < w.Count ? w[q].bone : 0));
                    weight.Add((float)((q < w.Count ? w[q].by : 0) / sum));
                }
                kind.Add((float)(what + (extra == null ? 0 : extra(p))));
            }
            foreach (var t in m.tri) tri.Add(o + t);
        }
        void Add(Piece m, int what, int bone) => Add(m, what, _ => new List<Pull> { new Pull { bone = bone, by = 1 } });

        /// The whole animal. `fine` is the size of its smallest facet: larger for far away. The eyes in `j` are moved to where they came out.
        public RaccoonShape(Joints j, double fine)
        {
            var at = j.at;
            var c = j.skull;
            var k = j.look;
            double s = k.head, l = k.along;

            // Trunk, neck and legs: a pear, fat end at the back.
            double y = at[Joints.Spine].y - 0.025, b = k.belly;
            var trunk = Melt(0.06,
                Ball(new V3(0, y + 0.004, -0.11 * l), new V3(0.124 * b, 0.122 * (0.4 + 0.6 * b), 0.125 * l)),
                Ball(new V3(0, y - 0.012 * b, -0.015), new V3(0.112 * b, 0.1 * b, 0.15 * l)),
                Ball(new V3(0, y + 0.004, 0.085 * l), new V3(0.092, 0.092, 0.095)),
                Cone(new V3(0, y + 0.02, 0.09 * l), new V3(0, c.y - 0.02, c.z - 0.045), 0.08, 0.072 * s));
            var legs = new Soft[4];
            for (var i = 0; i < 4; i++)
            {
                var o = Joints.Leg + i * 4;
                var f = i < 2;
                legs[i] = Melt(0.03, Cone(at[o], at[o + 1], f ? 0.048 : 0.066, f ? 0.037 : 0.045), Cone(at[o + 1], at[o + 2], f ? 0.036 : 0.04, f ? 0.028 : 0.029));
            }
            Add(Grow((x, v, z) =>
                {
                    var d = trunk(x, v, z);
                    foreach (var g in legs) d = Join(d, g(x, v, z), 0.035);
                    return d;
                }, new V3(-0.2, 0.004, -0.3), new V3(0.2, 0.45, 0.32), 0.0125 * fine),
                Body,
                p =>
                {
                    var near = new List<Bone>
                    {
                        Of(Joints.Hips, new V3(0, y, -0.2 * l), new V3(0, y, -0.09 * l), 0.07),
                        Of(Joints.Spine, new V3(0, y, -0.045), new V3(0, y, 0.015), 0.07),
                        Of(Joints.Chest, new V3(0, y, 0.06 * l), new V3(0, y, 0.1 * l), 0.065),
                        Of(Joints.Neck, at[Joints.Neck], at[Joints.Head], 0.055),
                        Of(Joints.Head, c, c, 0.085 * s),
                    };
                    for (var i = 0; i < 4; i++)
                    {
                        if (p.x * (i % 2 == 1 ? 1 : -1) < -0.004) continue;
                        var o = Joints.Leg + i * 4;
                        near.Add(Of(o, at[o], at[o + 1], i < 2 ? 0.006 : 0.012));
                        near.Add(Of(o + 1, at[o + 1], at[o + 2], 0.016));
                    }
                    return Near(p, near);
                },
                // How far out on a leg, for the dark socks: never on the belly between them.
                p => 0.45 * Clamp(trunk(p.x, p.y, p.z) / 0.012, 0, 1));

            // Head: a wide soft skull, full cheeks and a small muzzle.
            V3 H(double a, double v, double d) => new V3(c.x + a * s, c.y + v * s, c.z + d * s);
            var tip = 0.082 + 0.04 * k.snout;
            var skull = Melt(0.035 * s,
                Ball(H(0, 0.004, -0.004), new V3(0.106 * s, 0.087 * s, 0.09 * s)),
                Ball(H(-0.07, -0.03, 0.004), new V3(0.054 * s, 0.043 * s, 0.05 * s)),
                Ball(H(0.07, -0.03, 0.004), new V3(0.054 * s, 0.043 * s, 0.05 * s)),
                Cone(H(0, -0.024, 0.058), H(0, -0.03, tip - 0.018), 0.041 * s, 0.024 * s));
            Add(Grow(skull, new V3(c.x - 0.15 * s, c.y - 0.12 * s, c.z - 0.13 * s), new V3(0.15 * s, c.y + 0.13 * s, c.z + 0.18 * s), 0.0078 * s * fine), Head, Joints.Head);
            Add(Grow(Melt(0.012, Cone(H(0, -0.05, 0.03), H(0, -0.049, tip - 0.027), 0.023 * s, 0.0145 * s), Ball(H(0, -0.05, 0.04), new V3(0.032 * s, 0.013 * s, 0.028 * s))),
                new V3(-0.07 * s, c.y - 0.1 * s, c.z - 0.02), new V3(0.07 * s, c.y, c.z + 0.18 * s), 0.006 * s * fine), Jaw, Joints.Jaw);
            for (var i = 0; i < 2; i++)
            {
                var d = i == 1 ? 1 : -1;
                var e = at[Joints.Ear + i];
                var q = s * k.ear;
                var m = new V3(e.x + d * 0.008 * q, e.y + 0.018 * q, e.z);
                Add(Grow(Carve(0.008,
                        Melt(0.02 * q, Ball(m, new V3(0.032 * q, 0.032 * q, 0.017 * q)), Ball(new V3(m.x + d * 0.004 * q, m.y + 0.017 * q, m.z), new V3(0.019 * q, 0.024 * q, 0.012 * q))),
                        Ball(new V3(m.x, m.y + 0.002 * q, m.z + 0.02 * q), new V3(0.021 * q, 0.029 * q, 0.014 * q))),
                    new V3(m.x - 0.05 * q, m.y - 0.05 * q, m.z - 0.03 * q), new V3(m.x + 0.05 * q, m.y + 0.06 * q, m.z + 0.03 * q), 0.0052 * s * fine), Ear, Joints.Ear + i);
                // Small dark eyes, sunk a little into the face wherever its surface is.
                var v = at[Joints.Eye + i];
                var z = v.z + 0.06 * s;
                while (skull(v.x, v.y, z) > 0) z -= 0.0005;
                var r = 0.0142 * s * k.eye;
                var eye = Sphere(18, 14);
                at[Joints.Eye + i] = new V3(v.x, v.y, z - r * 0.35);
                Place(eye, at[Joints.Eye + i], new V3(r, r * 1.08, r * 0.8), 0);
                Add(eye, Eye, Joints.Eye + i);
                // Two small teeth, inside the mouth until it opens.
                var tooth = Spike(0.0042 * s, 0.015 * s, 7);
                Place(tooth, H(d * 0.013, -0.05, tip - 0.034), V3.One, Pi);
                Add(tooth, Tooth, Joints.Head);
            }
            var nose = Sphere(16, 12);
            Place(nose, H(0, -0.0175, tip + 0.001), new V3(0.0165 * s, 0.0115 * s, 0.011 * s), 0);
            Add(nose, Nose, Joints.Head);

            // Tail: a fat soft brush with a round end.
            double[] thick = { 0.034, 0.045, 0.052, 0.054, 0.051, 0.043, 0.028 };
            V3 T(int i) => new V3(0, at[Joints.Tail].y, at[Joints.Tail].z - Joints.TailLong * i);
            var brush = new Soft[Joints.Tails + 1];
            brush[0] = Cone(new V3(0, y + 0.012, -0.15 * l), T(0), 0.05, thick[0]);
            for (var i = 0; i < Joints.Tails; i++) brush[i + 1] = Cone(T(i), T(i + 1), thick[i], thick[i + 1]);
            var tail = new List<Bone> { Of(Joints.Hips, new V3(0, y, -0.18 * l), new V3(0, y, -0.12 * l), 0.05) };
            for (var i = 0; i < Joints.Tails; i++) tail.Add(Of(Joints.Tail + i, T(i), T(i + 1), 0.03));
            Add(Grow(Melt(0.03, brush), new V3(-0.09, T(0).y - 0.1, T(Joints.Tails).z - 0.05), new V3(0.09, T(0).y + 0.1, -0.1), 0.0115 * fine), Tail, p => Near(p, tail));

            // Paws: soft mitts with four toes just showing.
            for (var i = 0; i < 4; i++)
            {
                var o = Joints.Leg + i * 4;
                V3 w = at[o + 2], q = at[o + 3];
                var far = i < 2 ? 0.03 : 0.037;
                var mitt = new Soft[6];
                mitt[0] = Cone(new V3(w.x, w.y + 0.006, w.z), new V3(q.x, q.y + 0.003, q.z), 0.027, 0.022);
                mitt[1] = Ball(new V3(q.x, 0.0185, q.z + 0.006), new V3(0.031, 0.0185, far));
                for (var n = 0; n < 4; n++)
                {
                    var a = n - 1.5;
                    mitt[n + 2] = Ball(new V3(q.x + a * 0.0135, 0.0125, q.z + 0.006 + far * (0.86 - 0.09 * a * a)), new V3(0.0085, 0.0118, 0.013));
                }
                Add(Grow(Melt(0.012, mitt), new V3(q.x - 0.05, -0.004, w.z - 0.045), new V3(q.x + 0.05, w.y + 0.045, q.z + 0.07), 0.0058 * fine), Paw, p =>
                {
                    double t = Smooth(p.z, q.z, q.z + 0.03), up = Smooth(p.y, w.y - 0.002, w.y + 0.024) * (1 - t);
                    return new List<Pull> { new Pull { bone = o + 3, by = t + 1e-4 }, new Pull { bone = o + 2, by = (1 - t) * (1 - up) + 1e-4 }, new Pull { bone = o + 1, by = up + 1e-5 } };
                });
            }
        }
    }
}
