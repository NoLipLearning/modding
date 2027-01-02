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
    public static partial class Inflatable
    {
        public static readonly string[] KINDS = { "duck", "pigeon", "lobster", "axolotl", "pickle", "cow", "donut", "cactus", "frog" };
        /// The fan, in the spine's space: its middle and how wide it is.
        public const double FAN_Y = -0.05, FAN_R = 0.135;
        /// How many shapes there are from limp (0) to normal (`FULL`); above that it is blown up too far.
        const int FULL = 12, MOST = 21;

        // ---- Shaping ----

        const double NAPE = 0.45, TALL = 1.33;
        static double Lift(double y, double tall) => NAPE + (y - NAPE) * tall;

        /// Corners with a colour each; a corner knows where it is when the suit is tight.
        sealed class Shell
        {
            public readonly List<Vector3> at = new List<Vector3>();
            public readonly List<float> paint = new List<float>();
            public readonly List<int> faces = new List<int>();
            public bool limb, raw;
            /// How many of `faces` are the skin itself: what comes after is stuck on it (eyes, beaks, sprinkles).
            public int skin = -1;
            /// A head is large: what the cuts say of anything above the shoulders is drawn this much higher.
            public double tall = 1;
            BufferAttribute ink;
            PaidLeave.Three.Index laid;

            public int Put(Vector3 p, Color c)
            {
                if (p.y > NAPE && !raw) p.y = Lift(p.y, tall);
                at.Add(p);
                paint.Add((float)c.r); paint.Add((float)c.g); paint.Add((float)c.b);
                return at.Count - 1;
            }
            /// A skin round the upright: `along` rows from the bottom up, `around` corners in each. `where` gets the turn from the front and how far up (0..1).
            public Shell Skin(int around, int along, Func<double, double, Vector3> where, Func<double, double, Vector3, int> color, Func<double, double, double> shade = null, Func<int, int, bool> hole = null)
            {
                var first = at.Count;
                for (var j = 0; j <= along; j++)
                    for (var i = 0; i < around; i++)
                    {
                        double a = i * Math.PI * 2 / around, v = (double)j / along;
                        var p = where(a, v);
                        Put(p, Ink(color(a, v, p)).MultiplyScalar(shade?.Invoke(a, v) ?? 1));
                    }
                for (var j = 0; j < along; j++)
                    for (var i = 0; i < around; i++)
                    {
                        if (hole != null && hole(i, j)) continue;
                        int k = (i + 1) % around, a = first + j * around + i, b = first + j * around + k, c = a + around, d = b + around;
                        faces.AddRange(new[] { a, b, d, a, d, c });
                    }
                return this;
            }
                /// A rope or a ribbon along a line, `w` wide and `t` thick.
            public Shell Rope(int hex, double w, double t, bool closed, IReadOnlyList<Vector3> path)
            {
                const int thick = 8;
                var (first, n) = (at.Count, path.Count);
                for (var i = 0; i < n; i++)
                {
                    Vector3 was = path[closed ? (i + n - 1) % n : Math.Max(0, i - 1)], next = path[closed ? (i + 1) % n : Math.Min(n - 1, i + 1)];
                    var way = next.Clone().Sub(was).Normalize();
                    var o = new Vector3(path[i].x, 0, path[i].z + 1e-4).Normalize();
                    var side = new Vector3().CrossVectors(way, o).Normalize();
                    o.CrossVectors(side, way).Normalize();
                    for (var j = 0; j < thick; j++)
                    {
                        var b = j * Math.PI * 2 / thick;
                        Put(path[i].Clone().AddScaledVector(side, Math.Cos(b) * w).AddScaledVector(o, Math.Sin(b) * t), Ink(hex));
                    }
                }
                for (var i = 0; i < (closed ? n : n - 1); i++)
                    for (var j = 0; j < thick; j++)
                    {
                        int k = (i + 1) % n, l = (j + 1) % thick, p = first + i * thick + j, q = first + k * thick + j, u = first + i * thick + l, v = first + k * thick + l;
                        faces.AddRange(new[] { p, u, v, p, v, q });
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
                var (p, ink) = (g.attributes.position, raw ? new Color(hex).MultiplyScalar(1.05) : Ink(hex));
                for (var i = 0; i < p.count; i++) Put(new Vector3().FromBufferAttribute(p, i), ink);
                var n = g.index?.count ?? p.count;
                for (var i = 0; i < n; i++) faces.Add(first + (g.index != null ? g.index.array[i] : i));
                return this;
            }
            public Shell Ball(int hex, double x, double y, double z, double rx, double ry, double rz, (double, double, double)? turn = null) =>
                Add(rough ? new SphereGeometry(1, 8, 6) : new SphereGeometry(1, 14, 10), hex, new Vector3(x, y, z), turn, new Vector3(rx, ry, rz));
            /// A round horn or spike: wide at the foot, blunt on top.
            public Shell Spike(int hex, double x, double y, double z, double r, double h, (double, double, double)? turn = null) =>
                Add(new CylinderGeometry(r * 0.25, r, h, 12, 2), hex, new Vector3(x, y, z), turn);

            public BufferGeometry At(double air)
            {
                var g = new BufferGeometry();
                var p = new float[at.Count * 3];
                for (var i = 0; i < at.Count; i++)
                {
                    var q = at[i];
                    double x = q.x, y = q.y, z = q.z;
                    if (!raw && limb) Sleeve(ref x, ref y, ref z, air);
                    else if (!raw) Trunk(ref x, ref y, ref z, air);
                    (p[i * 3], p[i * 3 + 1], p[i * 3 + 2]) = ((float)x, (float)y, (float)z);
                }
                // The colours and which corners make a triangle are the same however much air is in it: one list for all of them.
                if (ink == null || ink.count != at.Count || laid.array.Length != faces.Count) (ink, laid) = (new BufferAttribute(paint.ToArray(), 3), new PaidLeave.Three.Index(faces.ToArray()));
                g.SetAttribute("position", new BufferAttribute(p, 3));
                g.SetAttribute("color", ink);
                g.index = laid;
                g.ComputeVertexNormals();
                return g;
            }
        }

        static double Wrinkle(double a, double y) => 0.5 * Math.Sin(a * 9 + y * 13) + 0.3 * Math.Sin(a * 5 - y * 31) + 0.2 * Math.Sin(a * 14 + y * 7);

        /// Where a corner of the trunk goes with so much air: without any the cloth hangs on whoever is inside, and the animal's head flops down their back.
        static Vector3 Trunk(Vector3 p, double air)
        {
            double x = p.x, y = p.y, z = p.z;
            Trunk(ref x, ref y, ref z, air);
            return new Vector3(x, y, z);
        }
        static void Trunk(ref double px, ref double py, ref double pz, double air)
        {
            double r = Math.Sqrt(px * px + pz * pz), a = Math.Atan2(px, pz);
            if (air > 1)
            {
                // Too much of it: rounder everywhere, most of all in the middle.
                var k = 1 + (air - 1) * (0.62 + 0.4 * Math.Cos(Math.Min(1, Math.Abs(py - 0.25)) * 1.5));
                (px, py, pz) = (px * k, py + (py - 0.2) * (air - 1) * 0.35, pz * k);
                return;
            }
            // Where the cloth ends up with nothing in it. Round the window it keeps its shape: that seam is the stiffest thing on it.
            var near = pz < 0 ? 1 : Bits.Smooth(Math.Sqrt(Math.Pow(px / FACE_RX, 2) + Math.Pow((py - FACE_UP) / (FACE_RY * TALL), 2)), 1.1, 1.9);
            // The body under it: wide at the shoulders, flat front to back, narrower and round at the head.
            double head = Bits.Smooth(py, 0.44, 0.58), bx = 0.47 - 0.15 * head, bz = 0.3 + 0.045 * head;
            var body = 1 / Math.Sqrt(Math.Pow(Math.Sin(a) / bx, 2) + Math.Pow(Math.Cos(a) / bz, 2));
            var limp = r <= body ? r : body + (r - body) * 0.2 + 0.035 * Wrinkle(a, py) * Math.Min(1, (r - body) * 12) * near;
            // It comes down in folds, and lies lower the further out it was.
            var y = py - Math.Max(0, r - limp) * 0.4 * near + 0.02 * Math.Sin(py * 42 + a) * near;
            double x = r > 1e-6 ? px * limp / r : 0, z = r > 1e-6 ? pz * limp / r : 0;
            const double brow = 1.06, crown = 1.24;
            if (py > brow)
            {
                // Over the top of the head, and what is left hangs down behind.
                double u = (py - brow) / 0.62, over = Math.Min(1, u / 0.4), fall = Math.Max(0, u - 0.4) / 0.6, th = over * Math.PI / 2;
                double flat = Math.Cos(th) * 0.9 + 0.1, hang = Bits.Smooth(fall, 0, 0.12);
                (x, z) = (x * flat, z * flat - 0.04 * over);
                y = brow + (crown - brow) * Math.Sin(th) + 0.01 * Wrinkle(a, py);
                // (Lying on its back there: what was in front is on top.)
                var (ox, oz) = (px * 0.5, pz * 0.32);
                x += (ox - x) * hang;
                y += (crown + 0.02 + oz * 0.5 - fall * fall * 0.3 - y) * hang;
                z += (-0.12 - fall * 0.3 + oz * 0.45 - z) * hang;
            }
            var s = Bits.Smooth(air, 0, 1);
            (px, py, pz) = (x + (px - x) * s, y + (py - y) * s, z + (pz - z) * s);
        }
        static void Sleeve(ref double px, ref double py, ref double pz, double air)
        {
            if (air > 1)
            {
                (px, pz) = (px * (1 + (air - 1) * 0.7), pz * (1 + (air - 1) * 0.7));
                return;
            }
            var arm = py < -10 ? 0 : 0.118;
            double r = Math.Sqrt(px * px + pz * pz), a = Math.Atan2(px, pz), s = Bits.Smooth(air, 0, 1);
            var limp = r <= arm ? r : arm + (r - arm) * 0.25 + 0.012 * Wrinkle(a, py * 2);
            var k = r > 1e-6 ? limp / r + (1 - limp / r) * s : 1;
            (px, py, pz) = (px * k, py - (1 - s) * 0.015, pz * k);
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
            public bool ring, bareFront;
            public int? rim;
        }
        static readonly (double, double)[] PEAR = { (-0.38, 0.26), (-0.35, 0.38), (-0.24, 0.5), (-0.05, 0.565), (0.15, 0.56), (0.36, 0.5), (0.55, 0.455), (0.75, 0.425), (0.93, 0.385), (1.08, 0.3), (1.19, 0.19), (1.235, 0.09), (1.245, 0.0) };
        static readonly (double, double)[] TUBE = { (-0.38, 0.26), (-0.35, 0.35), (-0.22, 0.43), (0.0, 0.465), (0.25, 0.465), (0.55, 0.45), (0.85, 0.43), (1.08, 0.38), (1.24, 0.28), (1.35, 0.14), (1.385, 0.0) };
        const int WHITE = 0xf2efe6, BLACK = 0x1d1b22;
        /// Half width of a cut at a height.
        static double Wide(Cut c, double y)
        {
            var line = c.line;
            if (y <= line[0].y) return line[0].r;
            for (var i = 1; i < line.Length; i++)
                if (y <= line[i].y)
                {
                    var k = (y - line[i - 1].y) / (line[i].y - line[i - 1].y);
                    return line[i - 1].r + (line[i].r - line[i - 1].r) * k;
                }
            return 0;
        }
        /// On the front of a cut, `off` outside it.
        static Vector3 On(Cut c, double x, double y, double off = 0)
        {
            var r = Wide(c, y) * 0.985;
            return new Vector3(x, y, Math.Sqrt(Math.Max(0, r * r - x * x)) * c.deep + off);
        }

        static void Eyes(Shell s, double x, double y, double z, double r, int white = WHITE)
        {
            if (blind) return;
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
                    // Came straight from the office.
                    s.Ball(0xc2262c, 0, 0.41, 0.49, 0.055, 0.045, 0.03);
                    s.Add(new CylinderGeometry(0.035, 0.075, 0.3, 4, 1), 0xc2262c, new Vector3(0.02, 0.25, 0.545), (0, Math.PI / 4, 0.06), new Vector3(1, 1, 0.3));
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
                    // The rubber band is still on.
                    s.Add(new TorusGeometry(0.15, 0.022, 6, 18), 0x2f7fd0, new Vector3(0, -0.45, 0.02), (Math.PI / 2, 0, 0), new Vector3(1.05, 1, 1));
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

                    s.Spike(0x3f6f22, 0.02, 1.43, 0, 0.055, 0.15, (0.2, 0, 0.4));
                    // It wears sunglasses, and thinks a great deal of itself.
                    foreach (var side in new[] { -1, 1 }) { s.Add(new RoundedBoxGeometry(0.19, 0.11, 0.05, 3, 0.022), BLACK, new Vector3(side * 0.115, 1.08, 0.385), (-0.3, side * 0.35, -side * 0.08)); s.Add(new BoxGeometry(0.05, 0.014, 0.01), WHITE, new Vector3(side * 0.115 - 0.03, 1.1, 0.418), (-0.3, side * 0.35, 0.5)); }
                    s.Add(new BoxGeometry(0.07, 0.022, 0.03), BLACK, new Vector3(0, 1.095, 0.41), (-0.3, 0, 0));
                    var smirk = new List<Vector3>();
                    for (var i = 0; i <= 10; i++) { var k = i / 5.0 - 1; smirk.Add(On(CUTS["pickle"], 0.02 + k * 0.11, 0.975 + k * k * 0.02 + k * 0.012, 0.004)); }
                    s.Rope(0x2f5518, 0.012, 0.01, false, smirk);
                },
            },
            ["cow"] = new Cut
            {
                main = WHITE, belly = 0xf7c9c4, arm = WHITE, foot = 0x3a3138, line = PEAR,
                paint = (p, a) => Mix(WHITE, 0x2a262c, Bits.Smooth(Math.Sin(p.x * 8 + 1.3) + Math.Sin(p.y * 7 + p.z * 5) + Math.Sin(a * 2 + 0.6), 0.85, 1.15)),
                more = s =>
                {
                    // A bell, so that somebody notices.
                    s.Ball(0xd9a52a, 0, 0.36, 0.52, 0.065, 0.06, 0.055);
                    s.Add(new CylinderGeometry(0.06, 0.085, 0.06, 14), 0xd9a52a, new Vector3(0, 0.32, 0.525));
                    s.Ball(0x6a4c18, 0, 0.285, 0.525, 0.028, 0.028, 0.028);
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
                    Eyes(s, 0.16, 1.1, 0.33, 0.065);
                    for (var i = 0; i < 6; i++) s.Ball(0xf05a9a, 0.11 * Math.Sin(i * 1.047), 1.41, 0.11 * Math.Cos(i * 1.047), 0.07, 0.03, 0.07);
                    s.Ball(0xffd447, 0, 1.43, 0, 0.055, 0.04, 0.05);
                    // Two little arms of its own.
                    foreach (var side in new[] { -1, 1 }) { s.Ball(0x46a866, side * 0.5, 0.9, -0.05, 0.13, 0.065, 0.065); s.Ball(0x46a866, side * 0.6, 0.985, -0.05, 0.065, 0.13, 0.065); }
                },
            },
        };

        static Cut Frog() => new Cut
        {
            main = 0x8fb83a, belly = 0xf3e9b4, arm = 0x7fa632, foot = 0xd98a2c, rim = 0x5f8426, line = PEAR,
            paint = (p, a) => p.z > 0 && Math.Pow(p.x / 0.36, 2) + Math.Pow((p.y - 0.08) / 0.38, 2) < 1 ? 0xf3e9b4
                : Math.Sin(p.x * 11 + 2) + Math.Sin(p.y * 13 + p.z * 7) > 1.35 ? 0x5f8426 : 0x8fb83a,
            more = s =>
            {
                // Eyes on top, half shut: it has seen this before.
                foreach (var side in new[] { -1, 1 })
                {
                    s.Ball(0x8fb83a, side * 0.2, 1.17, 0.08, 0.14, 0.14, 0.13);
                    s.Ball(WHITE, side * 0.21, 1.18, 0.15, 0.1, 0.1, 0.085);
                    s.Ball(BLACK, side * 0.205, 1.165, 0.215, 0.05, 0.03, 0.03);
                    s.Ball(0x7fa632, side * 0.21, 1.225, 0.15, 0.108, 0.07, 0.096);
                    s.Ball(0x3d5518, side * 0.045, 1.07, 0.345, 0.014, 0.01, 0.012);
                }
                // A mouth from one side to the other, with the tongue out.
                var lip = new List<Vector3>();
                for (var i = 0; i <= 20; i++) { var k = i / 10.0 - 1; lip.Add(On(CUTS["frog"], k * 0.27, 0.985 + k * k * 0.05, 0.004)); }
                s.Rope(0x3d5518, 0.014, 0.012, false, lip);
                s.Ball(0xe86a78, 0.13, 0.965, 0.385, 0.045, 0.055, 0.02, (-0.2, 0.35, 0));
                // A bow tie, for the cameras.
                foreach (var side in new[] { -1, 1 }) s.Ball(0x7b3fa0, side * 0.085, 0.4, 0.5, 0.085, 0.06, 0.03, (0, 0, side * 0.2));
                s.Ball(0x5c2c7c, 0, 0.4, 0.515, 0.034, 0.038, 0.032);
            },
        };

        /// Where a shoe turns on its shin.
        const double ANKLE = -0.205;
        const double RING_Y = 0.83, RING_R = 0.52, RING_T = 0.255;

        static Shell TrunkOf(Cut c, int around = 72, int along = 64)
        {
            var s = new Shell { tall = c.ring ? 1 : TALL };
            if (c.ring)
            {
                // A donut stands on its edge, and the face is in the hole.
                int round = rough ? 22 : 44, tube = rough ? 10 : 20;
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
                // The tights go all the way up.
                s.Skin(28, 12, (a, v) => { var y = -0.38 + 0.66 * v; var w = 0.27 + 0.09 * Math.Sin(Math.PI * Math.Min(1, v * 0.85 + 0.05)) + 0.006 * Math.Sin(a * 7 + v * 14); return new Vector3(Math.Sin(a) * w * 1.1, y, Math.Cos(a) * w); }, (a, v, p) => c.arm, (a, v) => 0.95 + 0.06 * Math.Sin(a * 7 + v * 14));
                // What closes the hole behind the head.
                s.Ball(c.main, 0, RING_Y, -0.16, 0.335, 0.335, 0.2);
            }
            else
            {
                double foot = c.line[0].y, top = c.line[c.line.Length - 1].y;
                // Rows are closer together where it bends in.
                double Row(double v) => Math.Max(foot, Math.Min(top, foot + (top - foot) * (v + Math.Sin(v * Math.PI * 2) * 0.035)));
                // How near the next seam is (0 on it, 1 between two), and the gathers along it.
                double Panel(double a) => Math.Abs(Math.Sin(a * 4 + Math.PI / 2));
                double Gather(double a, double y) => Math.Pow(1 - Panel(a), 3) * Math.Sin(y * 52 + Math.Floor(a * 1.3) * 2.1);
                // Thin stuff with air behind it never lies quite smooth, least of all at the waist and the hem.
                double Crease(double a, double y) => Math.Sin(a * 3 + y * 9) * 0.35 + Math.Sin(a * 13 + y * 5 + Math.Sin(y * 11)) * (Math.Exp(-Math.Pow((y - 0.44) / 0.1, 2)) + 0.5 * Math.Exp(-Math.Pow((y + 0.35) / 0.04, 2)));
                s.Skin(around, along, (a, v) =>
                {
                    var y = Row(v);
                    var r = Wide(c, y) * (0.925 + 0.075 * Math.Pow(Panel(a), 0.5));
                    r += 0.0075 * Gather(a, y) + 0.008 * Crease(a, y) * Math.Min(1, r * 4);
                    var p = new Vector3(Math.Sin(a) * r, y, Math.Cos(a) * r * c.deep);
                    // The cloth is pulled apart round the window, so that its edge is a clean one.
                    var d = FromFace(p);
                    if (d >= 1.9) return p;
                    double k = d < 1e-6 ? 1 : (1 + d * (0.9 / 1.9)) / d, x = p.x * k, up = FACE_Y + (p.y - FACE_Y) * k;
                    return d < 1e-6 ? p : On(c, x, up);
                }, (a, v, p) =>
                {
                    if (c.paint != null) return c.paint(p, a);
                    return p.z < 0 ? c.main : Mix(c.belly, c.main, Bits.Smooth(Math.Pow(p.x / 0.36, 2) + Math.Pow((p.y - 0.08) / 0.38, 2), 0.92, 1.08));
                }, (a, v) =>
                {
                    // Dark down in the seams and folds, and the light comes through in the middle of a panel.
                    var y = Row(v);
                    return 0.72 + 0.34 * Math.Pow(Panel(a), 0.45) + 0.07 * Gather(a, y) + 0.05 * Crease(a, y) - 0.12 * Bits.Smooth(-y, 0.2, 0.38);
                }, (i, j) =>
                {
                    // (Everything round the spot in the middle of the window is the window.)
                    int at = (int)Math.Round(MiddleRow() * along);
                    return (i == 0 || i == around - 1) && (j == at || j == at - 1);
                });
                double MiddleRow() { double lo = 0, hi = 1; for (var i = 0; i < 30; i++) { var m = (lo + hi) / 2; if (Row(m) < FACE_Y) lo = m; else hi = m; } return lo; }
                // The window is set in a fat ring of its own, with a welt inside it.
                var ring = new List<Vector3>();
                for (var i = 0; i < 44; i++) { var a = i * Math.PI * 2 / 44; ring.Add(On(c, Math.Sin(a) * FACE_RX * 1.07, FACE_Y + Math.Cos(a) * FACE_RY * 1.07, 0.004)); }
                s.Rope(Mix(c.rim ?? c.main, BLACK, c.rim != null ? 0 : 0.28), 0.03, 0.034, true, ring);
                // The zipper they can't reach from inside, off to one side of the belly.
                if (!c.bareFront)
                {
                    var zip = new List<Vector3>();
                    for (var i = 0; i <= 22; i++) { var y = 0.43 - i * 0.027; zip.Add(On(c, 0.26 + 0.02 * Math.Sin(y * 9), y, -0.004)); }
                    s.Rope(Mix(c.main, BLACK, 0.45), 0.02, 0.009, false, zip);
                    for (var i = 0; i < 22; i++) { var p = zip[i]; s.Add(new BoxGeometry(0.016, 0.008, 0.008), 0xc9c4b4, new Vector3(p.x, p.y, p.z + 0.008)); }
                    s.Add(new BoxGeometry(0.02, 0.055, 0.012), 0xd8b040, new Vector3(zip[0].x, zip[0].y - 0.02, zip[0].z + 0.02));
                }
            }
            s.skin = s.faces.Count;
            c.more?.Invoke(s);
            return s;
        }
        static Shell Sleeve(Cut c, bool upper, int side)
        {
            int around = rough ? 9 : 20, along = rough ? 7 : 14;
            var s = new Shell { limb = true };
            var r = c.sleeve;
            // Upper arm into the trunk, forearm down to a tight cuff; the hand sticks out.
            double from = upper ? 0.1 : 0.06, to = upper ? -0.27 : -0.2;
            s.Skin(around, along, (a, v) =>
            {
                var w = r * (upper ? 1.08 : 1);
                // The forearm ends in elastic with a frill after it.
                if (!upper && v < 0.3) w *= v < 0.05 ? 0.86 + 0.06 * Math.Sin(a * 8) : v < 0.16 ? 0.66 : 0.66 + 0.34 * Bits.Smooth(v, 0.16, 0.3);
                else if (v > 0.99) w *= 0.25;
                else if (upper && v < 0.01) w *= 0.6;
                w += 0.006 * Math.Sin(a * 5 + v * 17) + 0.005 * Math.Sin(v * 40 + a * 2);
                return new Vector3(Math.Sin(a) * w, to + (from - to) * v, Math.Cos(a) * w);
            }, (a, v, p) => !upper && v < 0.17 ? Mix(c.arm, BLACK, v < 0.08 ? 0.12 : 0.4) : c.arm, (a, v) => 0.93 + 0.1 * Math.Sin(a * 5 + v * 17));
            if (!upper) c.hand?.Invoke(s, side);
            return s;
        }
        static Shell Trouser(Cut c, bool upper)
        {
            var s = new Shell { limb = true };
            double r = c.leg * (upper ? 1.06 : 1), from = upper ? 0.06 : 0.08, to = upper ? -0.3 : -0.2;
            s.Skin(rough ? 9 : 18, rough ? 5 : 8, (a, v) =>
            {
                var w = r * (v > 0.99 ? 0.4 : v < 0.01 ? 0.5 : v < 0.15 ? 0.9 : 1);
                return new Vector3(Math.Sin(a) * w, to + (from - to) * v, Math.Cos(a) * w);
            }, (a, v, p) => c.main);
            // Big soft feet, the sole on the ground.
            return s;
        }
        /// Big soft feet with flat soles, from the ankle: they turn with the shoe inside.
        static Shell Foot(Cut c)
        {
            var s = new Shell { raw = true };
            var ball = new SphereGeometry(1, 20, 14).Scale(0.2, 0.165, 0.345);
            var at = ball.attributes.position;
            for (var i = 0; i < at.count; i++) at.array[i * 3 + 1] = Math.Max(-0.124f, at.array[i * 3 + 1]);
            s.Add(ball, 0xffffff, new Vector3(0, -0.2 - ANKLE, 0.07));
            for (var i = 0; i < s.at.Count; i++) { var ink = Ink(c.foot); (s.paint[i * 3], s.paint[i * 3 + 1], s.paint[i * 3 + 2]) = ((float)ink.r, (float)ink.g, (float)ink.b); }
            return s;
        }

        // ---- Every shape once ----

        static readonly Dictionary<string, Shell> shells = new Dictionary<string, Shell>();
        static readonly Dictionary<(string, int), BufferGeometry> made = new Dictionary<(string, int), BufferGeometry>();
        static Shell ShellOf(string kind, string part)
        {
            var key = kind + "/" + part;
            if (shells.TryGetValue(key, out var s)) return s;
            return shells[key] = part[0] == '~' ? Rough(kind, part.Substring(1)) : Sewn(kind, part);
        }
        static Shell Sewn(string kind, string part)
        {
            var c = CUTS[kind];
            return part switch
            {
                "trunk" => rough ? TrunkOf(c, 26, 24) : TrunkOf(c),
                "armL" => Sleeve(c, true, 1), "armR" => Sleeve(c, true, -1),
                "foreL" => Sleeve(c, false, 1), "foreR" => Sleeve(c, false, -1),
                "thigh" => Trouser(c, true),
                "foot" => Foot(c),
                _ => Trouser(c, false),
            };
        }
        static BufferGeometry Shape(string kind, string part, int step)
        {
            var key = (kind + "/" + part, step);
            if (!made.TryGetValue(key, out var g)) made[key] = g = ShellOf(kind, part).At((double)step / FULL);
            return g;
        }

        /// Thin nylon, in the few states it is in by now: as sold, sun-bleached, washed with something red, kept in a garage, and this year's.
        static readonly int[] TINTS = { 0xffffff, 0xfff2d2, 0xffdccb, 0xc9c6bb, 0xdcecff };
        public static readonly int STATES = TINTS.Length;
        static readonly double[] SIZES = { 1, 1.05, 0.96, 1.02, 0.98 };
        static readonly PersonPaint[] vinyl = new PersonPaint[TINTS.Length];
        static PersonPaint Vinyl(int state)
        {
            if (vinyl[state] != null) return vinyl[state];
            var m = Style.ToonUnique(new ToonOpts { color = new Color(TINTS[state]), raw = true, smooth = true, vertexColors = true, side = PaidLeave.Three.Side.Double });
            m.self = new double[] { 0, 0, 0.16, 0, 0 };
            return vinyl[state] = Cloths.BodyLit(m);
        }

        // ---- What happens behind the window ----

        /// All of it is made for one window, flat on `Glass`, and moved and squeezed with the real one.
        static double Glass(double x, double y) => -0.95 * x * x - 0.15 * y * y;
        const double WX = FACE_RX, WY = FACE_RY * TALL;
        const int STAGES = 14;
        static readonly Dictionary<(int, int), BufferGeometry> messes = new Dictionary<(int, int), BufferGeometry>();
        /// Pepper on the outside of the window: one wet film that lies on the plastic, with a splat's ragged edge, and then runs down it. Cut out of a fine grid
        /// where the drops run together, so it has no thickness and nothing stands off the glass.
        static BufferGeometry Splash(int stage)
        {
            if (messes.TryGetValue((1, stage), out var made)) return made;
            double t = (double)stage / STAGES, hit = Math.Min(1, 0.45 + t / 0.3), slide = Bits.Smooth(t, 0.2, 1);
            var drops = new List<(double x, double y, double r, double tall)>();
            void Drop(double x, double y, double r, double tall = 1) => drops.Add((x, y, r, tall));
            // No lid over the whole face: a small splat in the middle that runs out, and light between the fingers.
            Drop(0.01, 0.01 - slide * 0.07, (0.085 - 0.03 * slide) * hit, 1 + slide * 0.25);
            for (var i = 0; i < 17; i++)
            {
                // Long thin fingers and short fat ones, and a few drops that flew on by themselves.
                double a = i * Math.PI * 2 / 17 + 0.25 * Math.Sin(i * 5.1), wild = Math.Abs(Math.Sin(i * 2.7 + 0.6)), far = (0.1 + 0.11 * wild) * hit, r = 0.034 - 0.016 * wild;
                double x = Math.Sin(a) * far, y = Math.Cos(a) * far * 1.1 - slide * 0.05;
                Drop(x * 0.72, y * 0.72, r * 0.95);
                Drop(x, y, r);
                if (i % 4 == 1) Drop(x * 1.5, y * 1.5, r * 0.6);
            }
            // Runs, each at its own pace, with a fat drop at the end.
            for (var i = 0; i < 7; i++)
            {
                double x = (i - 3) * 0.052 + 0.014 * Math.Sin(i * 4.3), from = -0.06, down = slide * (0.1 + 0.15 * Math.Abs(Math.Sin(i * 2.3 + 1)));
                if (down < 0.01) continue;
                for (var k = 0; k <= 6; k++) Drop(x + 0.004 * Math.Sin(k * 1.3 + i), from - down * k / 6, 0.0125);
                Drop(x, from - down, 0.021, 1.35);
            }
            const int nx = 54, ny = 72;
            const double EDGE = 1.0;
            double High(double x, double y)
            {
                var sum = 0.0;
                foreach (var d in drops)
                {
                    double dx = (x - d.x) / d.r, dy = (y - d.y) / (d.r * d.tall), q = dx * dx + dy * dy;
                    if (q < 4) sum += Math.Pow(1 - q / 4, 2) * 1.78;
                }
                // Never past the rim.
                double rim = 1 - Math.Sqrt(x * x / (WX * WX) + y * y / (WY * WY));
                return Math.Min(Math.Min(sum, 2.6), EDGE + rim * 9);
            }
            var s = new Shell { raw = true };
            Color edge = new Color(0xa33c06), thin = new Color(0xd9640f), thick = new Color(0xe87f22), glint = new Color(0xfff1d8);
            int Corner(double x, double y)
            {
                const double e = 0.006;
                double h = High(x, y), lit = (High(x - e, y + e) - High(x + e, y - e)) * 0.5;
                var c = new Color(0).Copy(edge).Lerp(thin, Math.Min(1, Math.Max(0, (h - EDGE) / 0.35))).Lerp(thick, Math.Min(1, Math.Max(0, (h - 1.5) / 1.1)) * 0.75);
                // Wet: the side towards the sky shines a little. (Much of it, and it is a spoon of jam.)
                c.Lerp(glint, Math.Min(0.3, Math.Max(0, -lit - 0.4) * 1.1)).MultiplyScalar(1 - Math.Min(0.1, Math.Max(0, lit) * 0.14));
                return s.Put(new Vector3(x, y, Glass(x, y) + 0.005), c);
            }
            var grid = new double[nx + 1, ny + 1];
            double X(int i) => (i * 2.0 / nx - 1) * WX;
            double Y(int j) => (j * 2.0 / ny - 1) * WY;
            for (var i = 0; i <= nx; i++) for (var j = 0; j <= ny; j++) grid[i, j] = High(X(i), Y(j));
            var known = new Dictionary<(int, int, int, int), int>();
            int At(int i, int j, int k, int l)
            {
                if ((i, j).CompareTo((k, l)) > 0) (i, j, k, l) = (k, l, i, j);
                if (known.TryGetValue((i, j, k, l), out var v)) return v;
                var f = i == k && j == l ? 0 : (EDGE - grid[i, j]) / (grid[k, l] - grid[i, j]);
                return known[(i, j, k, l)] = Corner(X(i) + (X(k) - X(i)) * f, Y(j) + (Y(l) - Y(j)) * f);
            }
            var cut = new List<int>();
            for (var i = 0; i < nx; i++)
                for (var j = 0; j < ny; j++)
                {
                    cut.Clear();
                    var way = new[] { (i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1) };
                    for (var k = 0; k < 4; k++)
                    {
                        var ((a, b), (c, d)) = (way[k], way[(k + 1) % 4]);
                        bool from = grid[a, b] >= EDGE, to = grid[c, d] >= EDGE;
                        if (from) cut.Add(At(a, b, a, b));
                        if (from != to) cut.Add(At(a, b, c, d));
                    }
                    for (var k = 2; k < cut.Count; k++) s.faces.AddRange(new[] { cut[0], cut[k - 1], cut[k] });
                }
            return messes[(1, stage)] = s.At(1);
        }
        /// What somebody had for lunch, on the inside of the window (`what` 0; 1 is the pepper on the outside): first it hits, then it slides, then it stands at the bottom.
        static BufferGeometry Mess(int what, int stage)
        {
            if (what == 1) return Splash(stage);
            if (messes.TryGetValue((what, stage), out var g)) return g;
            var s = new Shell { raw = true };
            double t = (double)stage / STAGES, hit = Math.Min(1, t / 0.22), slide = Bits.Smooth(t, 0.22, 1), face = -0.014;
            var ink = new[] { 0xa9b53a, 0x86982c, 0xc9cc5e };
            var bits = new[] { 0xe8842a, 0xf4ead0, 0xc23a2a, 0x5f9a33, 0xe8842a };
            // Never past the rim.
            (double x, double y) In(double x, double y, double r)
            {
                double d = Math.Sqrt(Math.Pow(x / (WX - r * 0.7), 2) + Math.Pow(y / (WY - r * 0.7), 2));
                return d > 1 ? (x / d, y / d) : (x, y);
            }
            void Blob(int hex, double x, double y, double rx, double ry, double thick = 0.012)
            {
                (x, y) = In(x, y, Math.Max(rx, ry));
                if (rx > 0.004) s.Ball(hex, x, y, Glass(x, y) + face, rx, ry, thick, (0, -x * 1.9 / Math.Max(1, 1), 0));
            }
            const int lobes = 11;
            for (var i = 0; i < lobes; i++)
            {
                double a = i * Math.PI * 2 / lobes + 0.3 * Math.Sin(i * 5.1), far = (0.55 + 0.45 * Math.Abs(Math.Sin(i * 2.7))) * hit, big = (0.05 + 0.03 * Math.Abs(Math.Sin(i * 3.3))) * hit;
                double x = Math.Sin(a) * WX * 0.62 * far, y = Math.Cos(a) * WY * 0.55 * far - 0.02, down = slide * (0.16 + 0.2 * Math.Abs(Math.Sin(i * 1.9 + 1)));
                // It leaves a film and a drip where it was.
                if (down > 0.01) Blob(ink[1], x, y - down * 0.5, big * 0.5, big * 0.5 + down * 0.5, 0.006);
                Blob(ink[i % 2 == 0 ? 0 : 2], x, y - down, big * (1 - slide * 0.25), big * (1.1 + slide * 0.2));
            }
            if (hit > 0.3) Blob(ink[0], 0, -0.03 - slide * 0.2, 0.13 * hit, 0.12 * hit * (1 - slide * 0.3), 0.02);
            for (var i = 0; i < 7; i++)
            {
                double x = Math.Sin(i * 2.4) * WX * 0.6 * hit, y = Math.Cos(i * 3.7) * WY * 0.45 * hit - slide * (0.1 + 0.04 * i);
                (x, y) = In(x, Math.Max(-WY * 0.8, y), 0.03);
                if (hit > 0.5) s.Add(new BoxGeometry(0.03, 0.022, 0.02), bits[i % 5], new Vector3(x, y, Glass(x, y) + face + 0.004), (i * 0.7, i * 1.3, i * 2.1));
            }
            // What came down stands in the bottom of the hood.
            var level = -WY + WY * 0.85 * Bits.Smooth(slide, 0.1, 1);
            if (slide > 0.12)
            {
                const int n = 24;
                var first = s.at.Count;
                for (var i = 0; i <= n; i++)
                {
                    var x = (i * 2.0 / n - 1) * WX * 0.985;
                    var low = -WY * Math.Sqrt(Math.Max(0, 1 - x * x / (WX * WX)));
                    var up = Math.Max(low, level + 0.012 * Math.Sin(i * 1.1) + 0.006 * Math.Sin(i * 2.9));
                    foreach (var (y, z, c) in new[] { (low, 0.0, 1), ((low + up) / 2, 0.0, 0), (up, 0.0, 2), (up - 0.004, -0.16, 2) }) s.Put(new Vector3(x, y, Glass(x, y) + face + 0.004 + z), new Color(ink[c]).MultiplyScalar(1.05));
                }
                for (var i = 0; i < n; i++)
                    for (var j = 0; j < 3; j++)
                    {
                        int p = first + i * 4 + j, q = p + 4;
                        s.faces.AddRange(new[] { p, q, q + 1, p, q + 1, p + 1 });
                    }
                for (var i = 0; i < 6; i++) { var x = (i - 2.5) * 0.06; if (level > -WY * 0.75) s.Add(new BoxGeometry(0.032, 0.024, 0.02), bits[(i * 2) % 5], new Vector3(x, level - 0.03 - 0.03 * (i % 3), Glass(x, level) + face + 0.006), (i, i * 1.3, i * 0.6)); }
            }
            return messes[(what, stage)] = s.At(1);
        }

        // ---- Wearing one ----

        /// What one suit is doing now, kept with each of its pieces. Whoever draws the person sets it (`Show`).
        sealed class Piece
        {
            public string kind, part;
            public Mesh skin, glow, blades, lunch, pepper;
            /// Everything in and on the window, and the cloud in there.
            public Group glass, cloud;
            /// The fan without its sticker, and all of the suit in one (`Sew`), on the trunk.
            public Group works;
            public Joined one;
            public bool joined;
            public int state;
            public int step = -1, sick = -1, wet = -1;
            /// So far off that the plain shapes do.
            public bool far;
            public double haze = -1, size = 1, beat;
            /// Where the suit was and how far it lags behind: it is a balloon, it wobbles.
            public Vector3 was, speed, lag, lagV;
            public double t = double.NaN;
            /// The head of whoever is in it.
            public Object3D head;
            /// How far that head was put back so as not to come out of the window.
            public readonly Vector3 kept = new Vector3();
            /// How far each arm was turned out of the cloth last time (`ArmsOut`).
            public ArmOut[] arms;
            public double armsAt = double.NaN;
        }
        const string PIECE = "suit";

        static Group Made(string kind, string part, int state)
        {
            var g = new Group { name = "wear:suit:" + kind };
            var p = new Piece { kind = kind, part = part, size = part == "trunk" ? SIZES[state] : 1, state = state, beat = state * 1.7 };
            g.userData[PIECE] = p;
            p.skin = new Mesh(Shape(kind, part, FULL), Vinyl(state)) { castShadow = true, receiveShadow = true };
            g.Add(p.skin);
            g.scale.SetScalar(p.size);
            if (part == "foot") g.position.y = ANKLE;
            if (part == "trunk")
            {
                Workings(g, p);
                Window(g, p);
                if (state == 3 && !CUTS[kind].ring) Patch(p);
            }
            Fit(p, FULL);
            return g;
        }

        /// How far back the fan is for a suit, tight, and how far in front its window.
        static double BackOf(Cut c) => c.ring ? 0.362 : Wide(c, FAN_Y) * 0.985 * c.deep + 0.004;
        static double FanY(string kind) => CUTS[kind].ring ? -0.12 : FAN_Y;
        static double GlassZ(Cut c) => c.ring ? 0.12 : On(c, 0, FACE_Y).z;

        static MeshToonMaterial black, lit, tape;
        static BufferGeometry frame, disc, blades, guard, sticker, ball, pane, streaks;
        static BufferGeometry Bar(double turn) => new BoxGeometry(FAN_R * 2, 0.007, 0.007).RotateZ(turn).Translate(0, 0, 0.024);
        static BufferGeometry One(params BufferGeometry[] parts)
        {
            var all = new List<BufferGeometry>();
            foreach (var g in parts) all.Add(g.index != null ? g.ToNonIndexed() : g);
            return BufferGeometry.Merge(all);
        }
        static void Workings(Group g, Piece p)
        {
            black ??= Style.ToonUnique(new ToonOpts { color = new Color(0x202026), raw = true });
            lit ??= Style.ToonUnique(new ToonOpts { color = new Color(0xff5a1e), emissive = 0xff4a10, emissiveIntensity = 1.8, raw = true });
            var fan = new Group { name = "fan" };
            fan.rotation.y = Math.PI;
            fan.Add(p.works = new Group { name = "works" });
            // A collar of cloth and the frame, the glow of whatever is in there, the blades and a guard over them: the same shapes for everybody.
            frame ??= One(new TorusGeometry(FAN_R + 0.022, 0.034, 8, 26).Scale(1, 1, 0.8), new TorusGeometry(FAN_R, 0.02, 8, 26).Translate(0, 0, 0.018));
            disc ??= new CircleGeometry(FAN_R, 22);
            blades ??= One(Blade(0), Blade(1), Blade(2), Blade(3));
            guard ??= One(new TorusGeometry(FAN_R * 0.5, 0.004, 5, 18).Translate(0, 0, 0.025), Bar(0), Bar(Math.PI / 3), Bar(-Math.PI / 3));
            p.works.Add(new Mesh(frame, black));
            p.glow = new Mesh(disc, lit);
            p.works.Add(p.glow);
            p.blades = new Mesh(blades, black);
            p.blades.position.z = 0.008;
            p.works.Add(p.blades);
            p.works.Add(new Mesh(guard, black));
            // The sticker that gives it away.
            var says = new Mesh(sticker ??= new PlaneGeometry(0.25, 0.066), TicketPlace.SignMat("AIR GOES IN HERE", "#1d1b22", "#f2d34a", 0.25, 0.066));
            says.castShadow = says.receiveShadow = false;
            says.position.Set(0, FAN_R + 0.1, 0.012);
            says.rotation.Set(-0.06, 0, 0.05);
            fan.Add(says);
            g.Add(fan);
        }
        static MeshBasicMaterial clear, shine, film;
        static void Window(Group g, Piece p)
        {
            film ??= new MeshBasicMaterial { vertexColors = true, transparent = true, opacity = 0.36, depthWrite = false, side = PaidLeave.Three.Side.Double };
            clear ??= new MeshBasicMaterial { color = new Color(0xdcecf4), transparent = true, opacity = 0.1, depthWrite = false, side = PaidLeave.Three.Side.Double };
            shine ??= new MeshBasicMaterial { color = new Color(0xffffff), transparent = true, opacity = 0.4, depthWrite = false, side = PaidLeave.Three.Side.Double };
            p.glass = new Group { name = "window" };
            static void Flat(Shell s, IReadOnlyList<(double x, double y)> rim, double off)
            {
                double mx = 0, my = 0;
                var o = s.at.Count;
                foreach (var (x, y) in rim) (mx, my) = (mx + x / rim.Count, my + y / rim.Count);
                s.Put(new Vector3(mx, my, Glass(mx, my) + off), new Color(0xffffff));
                foreach (var ring in new[] { 0.5, 1.0 }) foreach (var (x, y) in rim) { double a = mx + (x - mx) * ring, b = my + (y - my) * ring; s.Put(new Vector3(a, b, Glass(a, b) + off), new Color(0xffffff)); }
                var n = rim.Count;
                for (var i = 0; i < n; i++) { int k = (i + 1) % n; foreach (var c in new[] { 0, 1 + k, 1 + i, 1 + i, 1 + k, 1 + n + k, 1 + i, 1 + n + k, 1 + n + i }) s.faces.Add(o + c); }
            }
            if (pane == null)
            {
                var round = new List<(double, double)>();
                for (var i = 0; i < 32; i++) round.Add((Math.Sin(i * Math.PI / 16) * WX * 1.02, Math.Cos(i * Math.PI / 16) * WY * 1.02));
                var (all, two) = (new Shell { raw = true }, new Shell { raw = true });
                Flat(all, round, 0);
                // The sky in the plastic: two slanting streaks.
                foreach (var (x, w) in new[] { (-0.12, 0.022), (-0.075, 0.008) }) Flat(two, new[] { (x - w, -0.02), (x + w, -0.02), (x + w + 0.075, 0.19), (x - w + 0.075, 0.19) }, 0.003);
                (pane, streaks) = (all.At(1), two.At(1));
            }
            p.glass.Add(new Mesh(pane, clear) { castShadow = false, receiveShadow = false, renderOrder = 4 }, new Mesh(streaks, shine) { castShadow = false, receiveShadow = false, renderOrder = 5 });
            p.lunch = new Mesh(Mess(0, 0), Vinyl(0)) { castShadow = false, receiveShadow = false, visible = false };
            p.pepper = new Mesh(Mess(1, 0), film) { castShadow = false, receiveShadow = false, visible = false, renderOrder = 6 };
            p.glass.Add(p.lunch, p.pepper);
            p.cloud = new Group { visible = false };
            p.glass.Add(p.cloud);
            g.Add(p.glass);
        }
        /// Only once somebody has pepper in there: most of a big march never does.
        static void Smoke(Piece p)
        {
            ball ??= new SphereGeometry(1, 14, 9);
            for (var i = 0; i < 7; i++)
                // Each a cloud of its own colour: a flat one would be a lid.
                p.cloud.Add(new Mesh(ball, new MeshBasicMaterial { color = new Color(new[] { 0xe8741c, 0xf7a548, 0xd2600f }[i % 3]), transparent = true, opacity = 0, depthWrite = false }) { castShadow = false, receiveShadow = false, renderOrder = 2 });
            Drift(p, 0);
        }
        /// Mended with what was in the garage.
        static void Patch(Piece p)
        {
            tape ??= Style.ToonUnique(new ToonOpts { color = new Color(0x9aa0a6), raw = true, smooth = true });
            p.skin.Add(new Mesh(Strips(p.kind), tape) { castShadow = false, name = "tape" });
        }
        static readonly Dictionary<string, BufferGeometry> strips = new Dictionary<string, BufferGeometry>();
        static BufferGeometry Strips(string kind)
        {
            if (strips.TryGetValue(kind, out var g)) return g;
            var s = new Shell();
            var c = CUTS[kind];
            foreach (var way in new[] { -1, 1 })
            {
                var path = new List<Vector3>();
                for (var i = 0; i <= 8; i++) { var k = i / 4.0 - 1; path.Add(On(c, -0.25 + k * 0.075, 0.2 + way * k * 0.06, 0.004)); }
                s.Rope(0xffffff, 0.024, 0.006, false, path);
            }
            return strips[kind] = s.At(1);
        }
        static BufferGeometry Blade(int i) => new BoxGeometry(0.035, FAN_R * 0.85, 0.004).Translate(0, FAN_R * 0.45, 0).RotateY(0.5).RotateZ(i * Math.PI / 2).ToNonIndexed();

        static Worn Of(string kind, string on, string part, int state) => new Worn { on = on, make = _ => Made(kind, part, state) };
        public static readonly Table<Worn> SUIT_WEARS = All();
        static Table<Worn> All()
        {
            CUTS["frog"] = Frog();
            var t = new Table<Worn>();
            foreach (var kind in KINDS)
                for (var n = 0; n < TINTS.Length; n++)
                {
                    var state = n;
                    t[Name(kind, n)] = new Worn
                    {
                        on = "spine", make = _ => Made(kind, "trunk", state), update = Turn,
                        more = new List<Worn>
                        {
                            Of(kind, "armL", "armL", n), Of(kind, "armR", "armR", n), Of(kind, "foreL", "foreL", n), Of(kind, "foreR", "foreR", n),
                            Of(kind, "thighL", "thigh", n), Of(kind, "thighR", "thigh", n), Of(kind, "shinL", "shin", n), Of(kind, "shinR", "shin", n),
                            Of(kind, "footL", "foot", n), Of(kind, "footR", "foot", n), new Worn { on = "head", make = _ => new Group { name = HEAD } },
                        },
                    };
                }
            return t;
        }
        /// "suit:cow", and the same one in another state: "suit:cow:3".
        public static string Name(string kind, int state) => "suit:" + kind + (state % TINTS.Length == 0 ? "" : ":" + state % TINTS.Length);

        static void Drift(Piece p, double t)
        {
            for (var i = 0; i < p.cloud.children.Count; i++)
            {
                var (puff, a) = (p.cloud.children[i], t * (0.7 + i * 0.13) + i * 2.4);
                puff.position.Set(Math.Sin(a) * WX * 0.5, Math.Cos(a * 0.8 + i) * WY * 0.5, -0.05 - 0.012 * i);
                puff.scale.Set(WX * (0.5 + 0.06 * Math.Sin(a * 1.7)), WY * (0.5 + 0.06 * Math.Cos(a * 1.3)), 0.028);
            }
        }
        const string HEAD = "wear:suit:head";
        /// The shoe inside has turned.
        public static void Ankle(Carry carry, Object3D shin, Quaternion q)
        {
            foreach (var g in carry.Worn)
                if (g.parent == shin && g.userData.TryGetValue(PIECE, out var o) && ((Piece)o).part == "foot") g.quaternion.Copy(q);
        }
        static void Turn(Group g, double t)
        {
            var p = (Piece)g.userData[PIECE];
            Picture(t);
            // No air, no fan.
            p.blades.rotation.z = p.step > 2 ? -(t * 19 % (Math.PI * 2)) : 0;
            if (p.cloud.visible) Drift(p, t);
            Wobble(g, p, t);
        }
        static readonly Vector3 _head = new Vector3();
        /// Every step goes through the whole of it, a moment late.
        static void Wobble(Group g, Piece p, double t)
        {
            var e = g.parent.matrixWorld.elements;
            var dt = t - p.t;
            p.t = t;
            if (!(dt > 0 && dt < 0.2)) { p.was = new Vector3(e[12], e[13], e[14]); p.speed = new Vector3(); p.lag = new Vector3(); p.lagV = new Vector3(); dt = 0; }
            var soft = Math.Min(1, p.step / (double)FULL);
            if (dt > 0)
            {
                double vx = (e[12] - p.was.x) / dt, vy = (e[13] - p.was.y) / dt, vz = (e[14] - p.was.z) / dt;
                p.was.Set(e[12], e[13], e[14]);
                // (Cut up small, or a slow picture would shake it to bits.)
                var n = (int)Math.Ceiling(dt * 120);
                for (var i = 0; i < n; i++)
                {
                    var h = dt / n;
                    p.lagV.x += (-p.lag.x * 190 - p.lagV.x * 9 - (vx - p.speed.x) / dt) * h;
                    p.lagV.y += (-p.lag.y * 260 - p.lagV.y * 9 - (vy - p.speed.y) / dt) * h;
                    p.lagV.z += (-p.lag.z * 190 - p.lagV.z * 9 - (vz - p.speed.z) / dt) * h;
                    p.lag.AddScaledVector(p.lagV, h);
                }
                p.speed.Set(vx, vy, vz);
                p.lag.MultiplyScalar(0.07 / Math.Max(0.07, Math.Sqrt(p.lag.x * p.lag.x + p.lag.y * p.lag.y + p.lag.z * p.lag.z)));
            }
            // Into the space of whoever wears it.
            double size = Math.Sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]), x = (p.lag.x * e[0] + p.lag.y * e[1] + p.lag.z * e[2]) / size, y = (p.lag.x * e[4] + p.lag.y * e[5] + p.lag.z * e[6]) / size, z = (p.lag.x * e[8] + p.lag.y * e[9] + p.lag.z * e[10]) / size;
            var breath = 0.006 * Math.Sin(t * 8.3 + p.beat) * soft;
            // The hood goes where the head goes: loose cloth all the way, a tight one as far as it gives.
            if (p.head?.parent == null) g.parent.Traverse(o => { if (o.name == HEAD) p.head = o; });
            double tipX = 0, tipZ = 0;
            if (p.head != null)
            {
                _head.Set(0, 0.17, 0.02);
                p.head.LocalToWorld(_head);
                g.parent.WorldToLocal(_head);
                // (Where it would be. Else it would tip the suit back, and the suit would push it back further.)
                _head.Sub(p.kept);
                var give = 1 - 0.35 * soft;
                (tipX, tipZ) = (Math.Max(-0.6, Math.Min(0.6, Math.Atan2(_head.z, _head.y) - 0.02)) * give, -Math.Max(-0.6, Math.Min(0.6, Math.Atan2(_head.x, _head.y))) * give);
            }
            g.rotation.Set(z * 0.9 * soft + tipX, 0, -x * 0.9 * soft + tipZ);
            g.scale.Set(p.size * (1 - y * 0.9 * soft + breath), p.size * (1 + y * 1.3 * soft - breath), p.size * (1 - y * 0.9 * soft + breath));
        }

        public static string KindOf(IReadOnlyList<string> wear)
        {
            if (wear != null) for (var i = 0; i < wear.Count; i++) if (wear[i].StartsWith("suit:", StringComparison.Ordinal)) return wear[i].Substring(5).Split(':')[0];
            return null;
        }
        /// Goes over the whole head.
        public static bool Hoods(string wear) => wear == "riotHelmet" || wear.StartsWith("suit:", StringComparison.Ordinal);

        static void Fit(Piece p, int step)
        {
            p.step = step;
            p.skin.geometry = Shape(p.kind, p.far ? "~" + p.part : p.part, step);
            if (p.glass == null) return;
            var (c, air) = (CUTS[p.kind], (double)step / FULL);
            // The fan goes where the cloth goes, and so does the window.
            p.works.parent.position.Copy(Trunk(new Vector3(0, FanY(p.kind), -BackOf(c)), air));
            p.glow.visible = step > 1;
            double y = c.ring ? RING_Y : FACE_UP, z = GlassZ(c);
            Vector3 mid = Trunk(new Vector3(0, y, z), air), up = Trunk(new Vector3(0, y + WY, z - 0.02), air), low = Trunk(new Vector3(0, y - WY, z), air), side = Trunk(new Vector3(WX, y, z - 0.06), air);
            p.glass.position.Set(0, (up.y + low.y) / 2, mid.z);
            p.glass.rotation.x = -Math.Atan2(low.z - up.z, up.y - low.y) * 0.8;
            p.glass.scale.Set(side.x / WX, (up.y - low.y) / (WY * 2), 1);
            foreach (var tape in p.skin.children) tape.visible = Taped(step);
        }

        /// The corners of a shape that stick out furthest, every way: enough to know what it goes through.
        static readonly System.Runtime.CompilerServices.ConditionalWeakTable<BufferGeometry, float[]> tips = new System.Runtime.CompilerServices.ConditionalWeakTable<BufferGeometry, float[]>();
        static float[] Tips(BufferGeometry g)
        {
            var (p, found) = (g.attributes.position.array, new List<int>());
            for (var way = 0; way < 27; way++)
            {
                int dx = way % 3 - 1, dy = way / 3 % 3 - 1, dz = way / 9 - 1, best = 0;
                var most = float.NegativeInfinity;
                for (var i = 0; i + 2 < p.Length; i += 3) { var far = p[i] * dx + p[i + 1] * dy + p[i + 2] * dz; if (far > most) (most, best) = (far, i); }
                if (way != 13 && p.Length > 2 && !found.Contains(best)) found.Add(best);
            }
            var all = new float[found.Count * 3];
            for (var i = 0; i < found.Count; i++) Array.Copy(p, found[i], all, i * 3, 3);
            return all;
        }
        static readonly Matrix4 back = new Matrix4(), there = new Matrix4();
        /// Whoever coughs or looks down inside a suit has their face against the window, and not through it: the head goes back as far as it takes.
        public static void KeepIn(Carry carry, Object3D neck, double high)
        {
            neck.position.Set(0, high, 0);
            Piece trunk = null;
            foreach (var g in carry.Worn) if (g.userData.TryGetValue(PIECE, out var o) && o is Piece { glass: { } } p) trunk = p;
            if (trunk == null) return;
            trunk.kept.Set(0, 0, 0);
            trunk.glass.UpdateWorldMatrix(true, false);
            neck.UpdateWorldMatrix(false, true);
            back.Copy(trunk.glass.matrixWorld).Invert();
            var most = 0.0;
            void Of(Object3D o)
            {
                if (!o.visible) return;
                if (o is Mesh { geometry: { } g } m && g.attributes.position != null)
                {
                    var e = there.MultiplyMatrices(back, m.matrixWorld).elements;
                    var t = tips.GetValue(g, Tips);
                    for (var i = 0; i < t.Length; i += 3)
                    {
                        double x = e[0] * t[i] + e[4] * t[i + 1] + e[8] * t[i + 2] + e[12], y = e[1] * t[i] + e[5] * t[i + 1] + e[9] * t[i + 2] + e[13];
                        // (Above and beside the window as well: what lies between two of these corners is in it.)
                        if (Math.Abs(x) > WX * 1.5 || Math.Abs(y) > WY * 1.5) continue;
                        most = Math.Max(most, e[2] * t[i] + e[6] * t[i + 1] + e[10] * t[i + 2] + e[14] - Glass(Math.Max(-WX, Math.Min(WX, x)), Math.Max(-WY, Math.Min(WY, y))) + 0.03);
                    }
                }
                foreach (var k in o.children) Of(k);
            }
            Of(neck);
            if (most <= 0) return;
            // Straight back from the window, in the words of what the neck hangs on.
            var w = trunk.glass.matrixWorld.elements;
            var way = new Vector3(w[8], w[9], w[10]).MultiplyScalar(-Math.Min(0.45, most));
            var up = new Vector3().Copy(neck.GetWorldPosition(new Vector3())).Add(way);
            neck.position.Copy(neck.parent.WorldToLocal(up));
            trunk.kept.Copy(neck.position).Sub(new Vector3(0, high, 0));
        }

        /// How much air is in somebody's suit (0 limp, 1 as it should be, 1.7 about to go), how thick the pepper in it is (0..1), how far their lunch has got
        /// on the inside of the window (0 kept it, 0.2 just hit, 1 settled), and the same for pepper on the outside. `plain`: far enough off for the plain shapes.
        public static void Show(Carry carry, double air, double haze, double sick = 0, double wet = 0, bool plain = false)
        {
            var step = (int)Math.Round(Math.Max(0, Math.Min((double)MOST / FULL, air)) * FULL);
            Piece trunk = null;
            foreach (var g in carry.Worn)
            {
                if (!g.userData.TryGetValue(PIECE, out var o)) continue;
                var p = (Piece)o;
                if (p.part == "trunk") trunk = p;
                if (plain != p.far) { Plain(p, plain); p.step = -1; }
                if (p.step != step) Fit(p, step);
                if (p.glass == null) continue;
                foreach (var (what, mesh, now, was) in new[] { (0, p.lunch, sick, p.sick), (1, p.pepper, wet, p.wet) })
                {
                    var stage = (int)Math.Ceiling(Math.Max(0, Math.Min(1, now)) * STAGES);
                    if (stage == was) continue;
                    if (what == 0) p.sick = stage; else p.wet = stage;
                    mesh.visible = stage > 0;
                    mesh.geometry = Mess(what, stage);
                }
                if (Math.Abs(p.haze - haze) < 0.02) continue;
                p.haze = haze;
                p.cloud.visible = haze > 0.02;
                if (p.cloud.visible && p.cloud.children.Count == 0) Smoke(p);
                for (var i = 0; i < p.cloud.children.Count; i++) ((Mesh)p.cloud.children[i]).material.opacity = Math.Min(0.62, Math.Max(0, haze * 1.25 - i * 0.07));
            }
            if (trunk == null) return;
            if (!trunk.joined) { trunk.joined = true; trunk.one = Join(carry); }
            if (trunk.one != null) Sew(trunk.one);
        }
    }
}
