using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;
using PaidLeave.Sim;

namespace PaidLeave.Items
{
    using Mesh = PaidLeave.Three.Mesh;

    /// Blow-up suits for a whole person ("suit:duck" in somebody's `wear`): a fat one-piece shell with a window for the face, short fat sleeves and
    /// legs, and the little fan at the back that keeps it up. A suit is one shape per joint that can stand anywhere between limp and tight; each of
    /// those shapes is made once and shared by everybody in the same suit, so nothing is worked out while the air only trickles.
    /// Measures are the body's own (Rig.cs), in the space of the joint each piece hangs from.
    public static class Inflatable
    {
        public static readonly string[] KINDS = { "duck", "pigeon", "lobster", "axolotl", "pickle", "cow", "donut", "cactus" };
        /// The fan, in the spine's space: its middle and how wide it is.
        public const double FAN_Y = -0.07, FAN_R = 0.135;
        /// How many shapes there are from limp (0) to normal (`FULL`); above that it is blown up too far.
        const int FULL = 12, MOST = 18;

        // ---- Shaping ----

        const double NAPE = 0.45, TALL = 1.33;
        static double Lift(double y, double tall) => NAPE + (y - NAPE) * tall;

        /// Corners with a colour each; a corner knows where it is when the suit is tight.
        sealed class Shell
        {
            public readonly List<Vector3> at = new List<Vector3>();
            public readonly List<float> paint = new List<float>();
            public readonly List<int> faces = new List<int>();
            public bool limb;
            /// A head is large: what the cuts say of anything above the shoulders is drawn this much higher.
            public double tall = 1;

            public int Put(Vector3 p, Color c)
            {
                if (p.y > NAPE) p.y = Lift(p.y, tall);
                at.Add(p);
                paint.Add((float)c.r); paint.Add((float)c.g); paint.Add((float)c.b);
                return at.Count - 1;
            }
            /// A skin round the upright: `along` rows from the bottom up, `around` corners in each. `where` gets the turn from the front and how far up (0..1).
            public Shell Skin(int around, int along, Func<double, double, Vector3> where, Func<double, double, Vector3, int> color)
            {
                var first = at.Count;
                for (var j = 0; j <= along; j++)
                    for (var i = 0; i < around; i++)
                    {
                        double a = i * Math.PI * 2 / around, v = (double)j / along;
                        var p = where(a, v);
                        Put(p, Ink(color(a, v, p)));
                    }
                for (var j = 0; j < along; j++)
                    for (var i = 0; i < around; i++)
                    {
                        int k = (i + 1) % around, a = first + j * around + i, b = first + j * around + k, c = a + around, d = b + around;
                        faces.AddRange(new[] { a, b, d, a, d, c });
                    }
                return this;
            }
            /// Any ready shape, in one colour.
            public Shell Add(BufferGeometry g, int hex, Vector3 to, (double x, double y, double z)? turn = null, Vector3 size = null)
            {
                var (x, y, z) = turn ?? (0, 0, 0);
                if (size != null) g.Scale(size.x, size.y, size.z);
                g.ApplyMatrix4(new Matrix4().MakeRotationFromEuler(new Euler(x, y, z, "YXZ")).SetPosition(to.x, to.y, to.z));
                var first = at.Count;
                var (p, ink) = (g.attributes.position, Ink(hex));
                for (var i = 0; i < p.count; i++) Put(new Vector3().FromBufferAttribute(p, i), ink);
                var n = g.index?.count ?? p.count;
                for (var i = 0; i < n; i++) faces.Add(first + (g.index != null ? g.index.array[i] : i));
                return this;
            }
            public Shell Ball(int hex, double x, double y, double z, double rx, double ry, double rz, (double, double, double)? turn = null) =>
                Add(new SphereGeometry(1, 14, 10), hex, new Vector3(x, y, z), turn, new Vector3(rx, ry, rz));
            /// A round horn or spike: wide at the foot, blunt on top.
            public Shell Spike(int hex, double x, double y, double z, double r, double h, (double, double, double)? turn = null) =>
                Add(new CylinderGeometry(r * 0.25, r, h, 12, 2), hex, new Vector3(x, y, z), turn);

            public BufferGeometry At(double air)
            {
                var g = new BufferGeometry();
                var p = new float[at.Count * 3];
                for (var i = 0; i < at.Count; i++)
                {
                    var v = limb ? Sleeve(at[i], air) : Trunk(at[i], air);
                    (p[i * 3], p[i * 3 + 1], p[i * 3 + 2]) = ((float)v.x, (float)v.y, (float)v.z);
                }
                g.SetAttribute("position", new BufferAttribute(p, 3));
                g.SetAttribute("color", new BufferAttribute(paint.ToArray(), 3));
                g.index = new PaidLeave.Three.Index(faces.ToArray());
                g.ComputeVertexNormals();
                return g;
            }
        }

        static double Wrinkle(double a, double y) => 0.5 * Math.Sin(a * 9 + y * 13) + 0.3 * Math.Sin(a * 5 - y * 31) + 0.2 * Math.Sin(a * 14 + y * 7);

        /// Where a corner of the trunk goes with so much air: without any the cloth hangs on whoever is inside, and all that stood above the head folds over.
        static Vector3 Trunk(Vector3 p, double air)
        {
            double r = Math.Sqrt(p.x * p.x + p.z * p.z), a = Math.Atan2(p.x, p.z);
            if (air > 1)
            {
                // Too much of it: rounder everywhere, most of all in the middle.
                var k = 1 + (air - 1) * (0.55 + 0.35 * Math.Cos(Math.Min(1, Math.Abs(p.y - 0.25)) * 1.5));
                return new Vector3(p.x * k, p.y + (p.y - 0.2) * (air - 1) * 0.35, p.z * k);
            }
            // The body under it: wide at the shoulders, flat front to back, narrower at the head.
            double head = Bits.Smooth(p.y, 0.48, 0.62), bx = 0.47 - 0.2 * head, bz = 0.28;
            var body = 1 / Math.Sqrt(Math.Pow(Math.Sin(a) / bx, 2) + Math.Pow(Math.Cos(a) / bz, 2));
            var limp = r <= body ? r : body + (r - body) * 0.2 + 0.035 * Wrinkle(a, p.y) * Math.Min(1, (r - body) * 12);
            // It comes down in folds, and lies lower the further out it was.
            var y = p.y - Math.Max(0, r - limp) * 0.55 + 0.02 * Math.Sin(p.y * 42 + a);
            double back = 0;
            const double top = 1.16;
            if (p.y > top)
            {
                y = top + (p.y - top) * 0.16 + 0.015 * Wrinkle(a, p.y);
                back = -(p.y - top) * 0.45;
            }
            double k2 = r > 1e-6 ? limp / r : 1, s = Bits.Smooth(air, 0, 1);
            return new Vector3(p.x * (k2 + (1 - k2) * s), y + (p.y - y) * s, p.z * (k2 + (1 - k2) * s) + back * (1 - s));
        }
        static Vector3 Sleeve(Vector3 p, double air)
        {
            if (air > 1) return new Vector3(p.x * (1 + (air - 1) * 0.7), p.y, p.z * (1 + (air - 1) * 0.7));
            var arm = p.y < -10 ? 0 : 0.118;
            double r = Math.Sqrt(p.x * p.x + p.z * p.z), a = Math.Atan2(p.x, p.z), s = Bits.Smooth(air, 0, 1);
            var limp = r <= arm ? r : arm + (r - arm) * 0.25 + 0.012 * Wrinkle(a, p.y * 2);
            var k = r > 1e-6 ? limp / r + (1 - limp / r) * s : 1;
            return new Vector3(p.x * k, p.y - (1 - s) * 0.015, p.z * k);
        }

        static Color Ink(int hex) => Style.CapAlbedo(Style.Saturate(new Color(hex)).MultiplyScalar(Style.STYLE_LIGHT.albedoGain));
        static int Mix(int a, int b, double k)
        {
            int One(int s) => (int)Math.Round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
            return One(16) << 16 | One(8) << 8 | One(0);
        }

        // ---- The window for the face ----

        const double FACE_Y = 0.715, FACE_RX = 0.25, FACE_RY = 0.225, FACE_UP = NAPE + (FACE_Y - NAPE) * TALL;
        const int INSIDE = 0x1c1a20;
        /// How far from the middle of the window a spot on the front is: 1 on its rim.
        static double FromFace(Vector3 p) => p.z < 0 ? 9 : Math.Sqrt(Math.Pow(p.x / FACE_RX, 2) + Math.Pow((p.y - FACE_Y) / FACE_RY, 2));
        /// Pushes the front in behind the face, so that whoever is inside looks out of a hole.
        static Vector3 Window(Vector3 p)
        {
            var d = FromFace(p);
            if (d < 1) p.z = -0.1 + (p.z + 0.1) * Bits.Smooth(d, 0.84, 0.96);
            return p;
        }

        // ---- The suits ----

        sealed class Cut
        {
            public int main, belly, arm, foot;
            /// Height (spine's space) and half widths, from the crotch to the crown.
            public (double y, double r)[] line;
            public double deep = 0.95, sleeve = 0.15, leg = 0.175;
            public Func<Vector3, double, int> paint;
            public Action<Shell> more;
            public Action<Shell, int> hand;
            public bool ring;
        }
        static readonly (double, double)[] PEAR = { (-0.38, 0.26), (-0.35, 0.38), (-0.24, 0.5), (-0.05, 0.565), (0.15, 0.56), (0.36, 0.5), (0.55, 0.455), (0.75, 0.425), (0.93, 0.385), (1.08, 0.3), (1.19, 0.19), (1.235, 0.09), (1.245, 0.0) };
        static readonly (double, double)[] TUBE = { (-0.38, 0.26), (-0.35, 0.35), (-0.22, 0.43), (0.0, 0.465), (0.25, 0.465), (0.55, 0.45), (0.85, 0.43), (1.08, 0.38), (1.24, 0.28), (1.35, 0.14), (1.385, 0.0) };
        const int WHITE = 0xf2efe6, BLACK = 0x1d1b22;

        static void Eyes(Shell s, double x, double y, double z, double r, int white = WHITE)
        {
            foreach (var side in new[] { -1, 1 })
            {
                s.Ball(white, side * x, y, z, r, r * 1.1, r * 0.8);
                // They look a little past each other: whoever drew them was paid by the hour.
                s.Ball(BLACK, side * (x + r * 0.16), y - r * 0.08, z + r * 0.58, r * 0.45, r * 0.5, r * 0.35);
            }
        }

        static readonly Dictionary<string, Cut> CUTS = new Dictionary<string, Cut>
        {
            ["duck"] = new Cut
            {
                main = 0xf6c21c, belly = 0xffdb55, arm = 0xf0b40e, foot = 0xef7416, line = PEAR,
                more = s =>
                {
                    s.Ball(0xef7416, 0, 0.98, 0.42, 0.22, 0.05, 0.19, (-0.12, 0, 0));
                    s.Ball(0xd8600c, 0, 0.94, 0.4, 0.17, 0.035, 0.15, (0.12, 0, 0));
                    Eyes(s, 0.17, 1.13, 0.25, 0.08);
                    s.Ball(0xf6c21c, 0, 0.28, -0.58, 0.14, 0.1, 0.16, (0.7, 0, 0));
                    s.Spike(0xf6c21c, 0, 1.3, -0.02, 0.06, 0.18, (-0.5, 0, 0));
                },
            },
            ["pigeon"] = new Cut
            {
                main = 0x8b93a3, belly = 0xa9b0bd, arm = 0x6d7585, foot = 0xd9605e, line = PEAR,
                paint = (p, a) => p.y > 0.36 && p.y < 0.47 ? 0x3f9a78 : p.y > 0.28 && p.y <= 0.36 ? 0x8a5aa6 : p.y >= 0.47 ? 0x69738a : p.z > 0 && Math.Abs(p.x) < 0.26 ? 0xa9b0bd : 0x8b93a3,
                more = s =>
                {
                    s.Spike(0x2b2a30, 0, 1.0, 0.47, 0.08, 0.24, (Math.PI / 2 + 0.35, 0, 0));
                    s.Ball(WHITE, 0, 1.05, 0.38, 0.09, 0.05, 0.06);
                    Eyes(s, 0.2, 1.12, 0.23, 0.075, 0xf08a24);
                    s.Ball(0x5b6272, 0, 0.24, -0.62, 0.18, 0.05, 0.24, (-0.5, 0, 0));
                },
            },
            ["lobster"] = new Cut
            {
                main = 0xd6322a, belly = 0xef6a4c, arm = 0xc42a24, foot = 0xa81f1d, line = TUBE, sleeve = 0.135,
                paint = (p, a) => p.z > 0.05 && Math.Abs(p.x) < 0.3 && p.y < 0.42 ? (Math.Sin(p.y * 42) > 0.4 ? 0xd6322a : 0xf08a63) : 0xd6322a,
                hand = (s, side) =>
                {
                    s.Ball(0xe0382e, 0, -0.3, 0.02, 0.19, 0.2, 0.15);
                    s.Ball(0xe0382e, -side * 0.08, -0.52, 0.02, 0.1, 0.19, 0.1, (0, 0, -side * 0.25));
                    s.Ball(0xb9261f, side * 0.13, -0.49, 0.02, 0.065, 0.15, 0.075, (0, 0, side * 0.35));
                },
                more = s =>
                {
                    foreach (var side in new[] { -1, 1 })
                    {
                        s.Spike(0xa81f1d, side * 0.2, 1.52, 0.02, 0.03, 0.5, (0.25, 0, -side * 0.5));
                        s.Spike(0xa81f1d, side * 0.17, 1.26, 0.18, 0.04, 0.14);
                        foreach (var y in new[] { -0.02, 0.13, 0.28 }) s.Spike(0xb9261f, side * 0.52, y, 0.1, 0.045, 0.22, (0, 0, -side * 1.9));
                    }
                    Eyes(s, 0.17, 1.37, 0.2, 0.08);
                    for (var i = 0; i < 3; i++) s.Ball(0xc42a24, 0, 0.3 - i * 0.03, -0.5 - i * 0.07, 0.26 - i * 0.03, 0.06, 0.1, (-0.5, 0, 0));
                },
            },
            ["axolotl"] = new Cut
            {
                main = 0xf39ab4, belly = 0xffd0dc, arm = 0xef8aa8, foot = 0xe6718f, line = PEAR,
                more = s =>
                {
                    foreach (var side in new[] { -1, 1 })
                        for (var i = 0; i < 3; i++)
                        {
                            var tilt = 0.45 + i * 0.55;
                            s.Ball(0xc9365f, side * (0.4 + 0.1 * Math.Sin(tilt)), 1.12 - i * 0.15, -0.06, 0.055, 0.17, 0.045, (0, 0, -side * tilt));
                            s.Ball(0xe2557d, side * (0.49 + 0.14 * Math.Sin(tilt)), 1.19 - i * 0.18, -0.06, 0.075, 0.075, 0.06);
                        }
                    Eyes(s, 0.22, 1.08, 0.27, 0.06, BLACK);
                    s.Ball(0xe6718f, 0, 0.26, -0.68, 0.055, 0.16, 0.26, (-0.25, 0, 0));
                },
            },
            ["pickle"] = new Cut
            {
                main = 0x5f9a33, belly = 0x7cb845, arm = 0x4f8529, foot = 0x3f6f22, line = TUBE,
                paint = (p, a) => Math.Sin(a * 7) > 0.72 ? 0x4b7f28 : 0x6aa63a,
                more = s =>
                {
                    for (var i = 0; i < 26; i++)
                    {
                        double a = i * i * 1.7 + i * 2.4, y = -0.2 + 1.35 * ((i * 0.618) % 1), r = 0.46 * (y > 1 ? 0.84 : y > 0.8 ? 0.93 : 1);
                        var p = new Vector3(Math.Sin(a) * r, y, Math.Cos(a) * r * 0.95);
                        if (FromFace(p) < 1.45 || p.z < -0.2 && Math.Abs(p.y - FAN_Y) < 0.2) continue;
                        s.Ball(0x86c04e, p.x, p.y, p.z, 0.04, 0.045, 0.04);
                    }
                    Eyes(s, 0.14, 1.12, 0.31, 0.075);
                    s.Spike(0x3f6f22, 0.02, 1.43, 0, 0.055, 0.15, (0.2, 0, 0.4));
                },
            },
            ["cow"] = new Cut
            {
                main = WHITE, belly = 0xf7c9c4, arm = WHITE, foot = 0x3a3138, line = PEAR,
                paint = (p, a) => Mix(WHITE, 0x2a262c, Bits.Smooth(Math.Sin(p.x * 8 + 1.3) + Math.Sin(p.y * 7 + p.z * 5) + Math.Sin(a * 2 + 0.6), 0.85, 1.15)),
                more = s =>
                {
                    // The udder is at about the height of a policeman's face.
                    s.Ball(0xf19aa5, 0, -0.16, 0.5, 0.19, 0.15, 0.15);
                    foreach (var (x, z) in new[] { (-0.09, 0.57), (0.09, 0.57), (-0.08, 0.47), (0.08, 0.47) }) s.Ball(0xe0737f, x, -0.3, z, 0.028, 0.06, 0.028);
                    s.Ball(0xf0a6a6, 0, 1.02, 0.37, 0.2, 0.1, 0.13);
                    foreach (var side in new[] { -1, 1 })
                    {
                        s.Ball(0x8a4a4e, side * 0.075, 1.035, 0.49, 0.025, 0.02, 0.02);
                        s.Ball(WHITE, side * 0.42, 1.08, 0, 0.15, 0.055, 0.045, (0, 0, -side * 0.35));
                        s.Spike(0xe2cf9c, side * 0.19, 1.27, 0, 0.055, 0.2, (0, 0, -side * 0.35));
                    }
                    Eyes(s, 0.15, 1.17, 0.23, 0.075);
                },
            },
            ["donut"] = new Cut
            {
                main = 0xd79a56, belly = 0xf27fb2, arm = 0xd79a56, foot = 0xb97a3c, ring = true,
                more = s =>
                {
                    var bright = new[] { 0xfff2a8, 0x6fd3e8, WHITE, 0x9be06a, 0xffc13d };
                    for (var i = 0; i < 44; i++)
                    {
                        double a = i * 2.39996, r = 0.33 + 0.32 * ((i * 0.618) % 1), d = r - RING_R;
                        var z = Math.Sqrt(Math.Max(0, 1 - Math.Pow(d / RING_T, 2))) * RING_T * 1.02;
                        s.Add(new CapsuleGeometry(0.016, 0.06, 3, 6), bright[i % 5], new Vector3(Math.Sin(a) * r, RING_Y + Math.Cos(a) * r, z), (0, 0, i * 1.7));
                    }
                },
            },
            ["cactus"] = new Cut
            {
                main = 0x3f9b5c, belly = 0x55b573, arm = 0x378a50, foot = 0xb5643a, line = TUBE, sleeve = 0.16,
                paint = (p, a) => p.y < -0.16 ? 0xb5643a : Math.Cos(a * 10) > 0.55 ? 0x2f7d48 : 0x46a866,
                more = s =>
                {
                    for (var i = 0; i < 30; i++)
                    {
                        double a = (i % 10) * Math.PI / 5 + Math.PI / 10 * (i / 10 % 2), y = 0.02 + i / 10 * 0.45 + 0.06 * (i % 3);
                        var p = new Vector3(Math.Sin(a) * 0.475, y, Math.Cos(a) * 0.455);
                        if (FromFace(p) < 1.4) continue;
                        s.Spike(WHITE, p.x, p.y, p.z, 0.014, 0.07, (Math.PI / 2, a, 0));
                    }
                    for (var i = 0; i < 6; i++) s.Ball(0xf05a9a, 0.11 * Math.Sin(i * 1.047), 1.41, 0.11 * Math.Cos(i * 1.047), 0.07, 0.03, 0.07);
                    s.Ball(0xffd447, 0, 1.43, 0, 0.055, 0.04, 0.05);
                },
            },
        };

        const double RING_Y = 0.83, RING_R = 0.52, RING_T = 0.255;

        static Shell TrunkOf(Cut c)
        {
            var s = new Shell { tall = c.ring ? 1 : TALL };
            if (c.ring)
            {
                // A donut stands on its edge, and the face is in the hole.
                const int round = 44, tube = 20;
                for (var i = 0; i < round; i++)
                    for (var j = 0; j < tube; j++)
                    {
                        double a = i * Math.PI * 2 / round, b = j * Math.PI * 2 / tube, r = RING_R + RING_T * Math.Cos(b), z = RING_T * Math.Sin(b);
                        var ice = z > 0.045 + 0.05 * Math.Sin(a * 7) * Math.Abs(Math.Cos(b));
                        s.Put(new Vector3(Math.Sin(a) * r, RING_Y + Math.Cos(a) * r, z), Ink(ice ? c.belly : c.main));
                    }
                for (var i = 0; i < round; i++)
                    for (var j = 0; j < tube; j++)
                    {
                        int k = (i + 1) % round, l = (j + 1) % tube, p = i * tube + j, q = k * tube + j, u = i * tube + l, w = k * tube + l;
                        s.faces.AddRange(new[] { p, u, w, p, w, q });
                    }
                // What closes the hole behind the head.
                s.Ball(INSIDE, 0, RING_Y, -0.26, 0.34, 0.34, 0.04);
            }
            else
            {
                var line = c.line;
                double Wide(double y)
                {
                    for (var i = 1; i < line.Length; i++)
                        if (y <= line[i].y)
                        {
                            var k = (y - line[i - 1].y) / (line[i].y - line[i - 1].y);
                            return line[i - 1].r + (line[i].r - line[i - 1].r) * k;
                        }
                    return 0;
                }
                double foot = line[0].y, top = line[line.Length - 1].y;
                s.Skin(64, 56, (a, v) =>
                {
                    // Rows are closer together where it bends in.
                    var y = foot + (top - foot) * (v + Math.Sin(v * Math.PI * 2) * 0.035);
                    // Eight panels, sewn together: the seams hold it in.
                    var r = Wide(Math.Max(foot, Math.Min(top, y))) * (0.94 + 0.06 * Math.Pow(Math.Abs(Math.Sin(a * 4)), 0.45));
                    return Window(new Vector3(Math.Sin(a) * r, y, Math.Cos(a) * r * c.deep));
                }, (a, v, p) =>
                {
                    var d = FromFace(p);
                    if (d < 1) return INSIDE;
                    if (c.paint != null) return c.paint(p, a);
                    return p.z < 0 ? c.main : Mix(c.belly, c.main, Bits.Smooth(Math.Pow(p.x / 0.36, 2) + Math.Pow((p.y - 0.08) / 0.38, 2), 0.85, 1.15));
                });
                // The seam round the window.
                const int round = 36, thick = 6;
                var first = s.at.Count;
                for (var i = 0; i < round; i++)
                    for (var j = 0; j < thick; j++)
                    {
                        double a = i * Math.PI * 2 / round, b = j * Math.PI * 2 / thick, k = 1 + 0.11 * Math.Cos(b);
                        double x = Math.Sin(a) * FACE_RX * k, y = FACE_Y + Math.Cos(a) * FACE_RY * k, r = Wide(y) * 0.985;
                        s.Put(new Vector3(x, y, Math.Sqrt(Math.Max(0, r * r - x * x)) * c.deep + 0.022 * Math.Sin(b)), Ink(Mix(c.main, BLACK, 0.5)));
                    }
                for (var i = 0; i < round; i++)
                    for (var j = 0; j < thick; j++)
                    {
                        int k = (i + 1) % round, l = (j + 1) % thick, p = first + i * thick + j, q = first + k * thick + j, u = first + i * thick + l, w = first + k * thick + l;
                        s.faces.AddRange(new[] { p, w, u, p, q, w });
                    }
            }
            c.more?.Invoke(s);
            return s;
        }
        static Shell Sleeve(Cut c, bool upper, int side)
        {
            var s = new Shell { limb = true };
            var r = c.sleeve;
            // Upper arm into the trunk, forearm down to a tight cuff; the hand sticks out.
            double from = upper ? 0.1 : 0.06, to = upper ? -0.27 : -0.2;
            s.Skin(16, 8, (a, v) =>
            {
                var w = r * (upper ? 1.08 : 1) * (v > 0.99 ? 0.25 : v < 0.01 ? (upper ? 0.5 : 0.52) : v < 0.15 ? 0.86 : 1);
                return new Vector3(Math.Sin(a) * w, to + (from - to) * v, Math.Cos(a) * w);
            }, (a, v, p) => !upper && v < 0.14 ? Mix(c.arm, BLACK, 0.35) : c.arm);
            if (!upper) c.hand?.Invoke(s, side);
            return s;
        }
        static Shell Trouser(Cut c, bool upper)
        {
            var s = new Shell { limb = true };
            double r = c.leg * (upper ? 1.06 : 1), from = upper ? 0.06 : 0.08, to = upper ? -0.3 : -0.2;
            s.Skin(18, 8, (a, v) =>
            {
                var w = r * (v > 0.99 ? 0.4 : v < 0.01 ? 0.5 : v < 0.15 ? 0.9 : 1);
                return new Vector3(Math.Sin(a) * w, to + (from - to) * v, Math.Cos(a) * w);
            }, (a, v, p) => c.main);
            // Big soft feet, the sole on the ground.
            if (!upper) s.Add(new SphereGeometry(1, 16, 10), c.foot, new Vector3(0, -0.2, 0.075), null, new Vector3(0.18, 0.115, 0.3));
            return s;
        }

        // ---- Every shape once ----

        static readonly Dictionary<string, Shell> shells = new Dictionary<string, Shell>();
        static readonly Dictionary<(string, int), BufferGeometry> made = new Dictionary<(string, int), BufferGeometry>();
        static Shell ShellOf(string kind, string part)
        {
            var key = kind + "/" + part;
            if (shells.TryGetValue(key, out var s)) return s;
            var c = CUTS[kind];
            return shells[key] = part switch
            {
                "trunk" => TrunkOf(c),
                "armL" => Sleeve(c, true, 1), "armR" => Sleeve(c, true, -1),
                "foreL" => Sleeve(c, false, 1), "foreR" => Sleeve(c, false, -1),
                "thigh" => Trouser(c, true),
                _ => Trouser(c, false),
            };
        }
        static BufferGeometry Shape(string kind, string part, int step)
        {
            var key = (kind + "/" + part, step);
            if (!made.TryGetValue(key, out var g)) made[key] = g = ShellOf(kind, part).At((double)step / FULL);
            return g;
        }

        static PersonPaint vinyl;
        static PersonPaint Vinyl()
        {
            if (vinyl != null) return vinyl;
            var m = Style.ToonUnique(new ToonOpts { color = new Color(0xffffff), raw = true, smooth = true, vertexColors = true, side = PaidLeave.Three.Side.Double });
            m.self = new double[] { 0, 0, 0.16, 0, 0 };
            return vinyl = Cloths.BodyLit(m);
        }

        // ---- Wearing one ----

        /// What one suit is doing now, kept with each of its pieces. Whoever draws the person sets it (`Show`).
        sealed class Piece
        {
            public string kind, part;
            public Mesh skin, glow, blades, fog;
            public int step = -1;
            public double haze = -1;
        }
        const string PIECE = "suit";

        static Group Made(string kind, string part)
        {
            var g = new Group { name = "wear:suit:" + kind };
            var p = new Piece { kind = kind, part = part };
            g.userData[PIECE] = p;
            p.skin = new Mesh(Shape(kind, part, FULL), Vinyl()) { castShadow = true, receiveShadow = true };
            p.step = FULL;
            g.Add(p.skin);
            if (part == "trunk") Workings(g, p);
            return g;
        }

        /// How far back the fan is for a suit, tight.
        static double BackOf(string kind) => CUTS[kind].ring ? 0.3 : CUTS[kind].line == TUBE ? 0.455 : 0.545;
        static double FanY(string kind) => CUTS[kind].ring ? 0.2 : FAN_Y;

        static MeshToonMaterial black, lit;
        static void Workings(Group g, Piece p)
        {
            black ??= Style.ToonUnique(new ToonOpts { color = new Color(0x202026), raw = true });
            lit ??= Style.ToonUnique(new ToonOpts { color = new Color(0xff5a1e), emissive = 0xff4a10, emissiveIntensity = 1.8, raw = true });
            var fan = new Group { name = "fan" };
            fan.position.Set(0, FanY(p.kind), -BackOf(p.kind));
            fan.rotation.y = Math.PI;
            fan.Add(new Mesh(new TorusGeometry(FAN_R, 0.03, 8, 22), black));
            p.glow = new Mesh(new CircleGeometry(FAN_R, 22), lit);
            fan.Add(p.glow);
            p.blades = new Mesh(BufferGeometry.Merge(new List<BufferGeometry> { Blade(0), Blade(1), Blade(2), Blade(3) }), black);
            p.blades.position.z = 0.008;
            fan.Add(p.blades);
            foreach (var turn in new[] { 0, Math.PI / 2 })
            {
                var bar = new Mesh(new BoxGeometry(FAN_R * 2, 0.008, 0.008), black);
                bar.position.z = 0.02;
                bar.rotation.z = turn;
                fan.Add(bar);
            }
            g.Add(fan);
            // What is in the air inside, seen through the window.
            p.fog = new Mesh(new SphereGeometry(1, 18, 10), new MeshBasicMaterial { color = new Color(0xf07a1e), transparent = true, opacity = 0, depthWrite = false });
            p.fog.position.Set(0, FACE_UP, FogZ(p.kind));
            p.fog.scale.Set(FACE_RX * 0.98, FACE_RY * TALL * 0.98, 0.05);
            p.fog.visible = false;
            g.Add(p.fog);
        }
        static double FogZ(string kind) => CUTS[kind].ring ? 0.2 : CUTS[kind].line == TUBE ? 0.37 : 0.32;
        static BufferGeometry Blade(int i) => new BoxGeometry(0.035, FAN_R * 0.85, 0.004).Translate(0, FAN_R * 0.45, 0).RotateY(0.5).RotateZ(i * Math.PI / 2).ToNonIndexed();

        static Worn Of(string kind, string on, string part) => new Worn { on = on, make = _ => Made(kind, part) };
        public static readonly Table<Worn> SUIT_WEARS = All();
        static Table<Worn> All()
        {
            var t = new Table<Worn>();
            foreach (var kind in KINDS)
                t["suit:" + kind] = new Worn
                {
                    on = "spine", make = _ => Made(kind, "trunk"), update = Turn,
                    more = new List<Worn>
                    {
                        Of(kind, "armL", "armL"), Of(kind, "armR", "armR"), Of(kind, "foreL", "foreL"), Of(kind, "foreR", "foreR"),
                        Of(kind, "thighL", "thigh"), Of(kind, "thighR", "thigh"), Of(kind, "shinL", "shin"), Of(kind, "shinR", "shin"),
                    },
                };
            return t;
        }
        static void Turn(Group g, double t)
        {
            var p = (Piece)g.userData[PIECE];
            // No air, no fan.
            p.blades.rotation.z = p.step > 2 ? -(t * 19 % (Math.PI * 2)) : 0;
        }

        public static string KindOf(IReadOnlyList<string> wear)
        {
            if (wear != null) for (var i = 0; i < wear.Count; i++) if (wear[i].StartsWith("suit:", StringComparison.Ordinal)) return wear[i].Substring(5);
            return null;
        }

        /// How much air is in somebody's suit (0 limp, 1 as it should be, 1.5 about to go) and how thick the pepper in it is (0..1).
        public static void Show(Carry carry, double air, double haze)
        {
            var step = (int)Math.Round(Math.Max(0, Math.Min((double)MOST / FULL, air)) * FULL);
            foreach (var g in carry.Worn)
            {
                if (!g.userData.TryGetValue(PIECE, out var o)) continue;
                var p = (Piece)o;
                if (p.step != step)
                {
                    p.step = step;
                    p.skin.geometry = Shape(p.kind, p.part, step);
                    if (p.fog != null)
                    {
                        // The fan goes where the cloth goes.
                        var at = Trunk(new Vector3(0, FanY(p.kind), -BackOf(p.kind)), (double)step / FULL);
                        p.blades.parent.position.Copy(at);
                        p.glow.visible = step > 1;
                        var see = Trunk(new Vector3(0, FACE_UP, FogZ(p.kind)), (double)step / FULL);
                        p.fog.position.Set(0, see.y, see.z);
                    }
                }
                if (p.fog == null || Math.Abs(p.haze - haze) < 0.02) continue;
                p.haze = haze;
                p.fog.visible = haze > 0.02;
                p.fog.material.opacity = Math.Min(0.94, haze);
            }
        }
    }
}
