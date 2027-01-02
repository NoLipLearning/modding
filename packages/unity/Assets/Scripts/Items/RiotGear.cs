using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;

namespace PaidLeave.Items
{
    using Mesh = PaidLeave.Three.Mesh;
    using Side = PaidLeave.Three.Side;

    /// What an officer puts on for a riot, over the ordinary uniform: gas mask, helmet with a visor, shell armor, arm and shin guards, a clear shield on the left
    /// arm, and far more pepper spray than anybody signed for. The department rents all of it. Each piece is a name for `Carry.Wear`, for any call.
    public static class RiotGear
    {
        /// In the order it goes on.
        public static readonly string[] ALL = { "riotArmor", "riotLegs", "riotArms", "riotMask", "riotHelmet", "riotShield" };
        /// What stays on in a car: shoulder caps and a shield don't fit behind a wheel.
        static readonly List<string> SEATED = new List<string> { "riotLegs", "riotArms", "riotMask", "riotHelmet" };
        public static List<string> InCar(List<string> wear) => wear != null && wear.Contains("riotArmor") ? SEATED : wear;
        /// The spray comes in the big can.
        public static bool HasFogger(List<string> wear) => wear != null && wear.Contains("riotArmor");
        const double H = Math.PI / 2;
        const int SHELL = 0x232a3a, PAD = 0x14161d, EDGE = 0x39435a, STRAP = 0x0d0e12, GOLD = 0xe8b82a, ORANGE = 0xe8641c, STEEL = 0xaab2bd;
        /// Stickers on hire equipment stay on.
        public const string OWNER = "PARTY RENTAL\nDUE SUNDAY";

        /// (Unity mixes light, not paint: a pale pane of 0.3 over dark cloth comes out as thick fog there. Hence these low numbers.)
        static MeshToonMaterial Clear(double opacity) => Toon(0xbfe0f2, new ToonOpts { transparent = true, opacity = opacity, side = Side.Double, depthWrite = false, raw = true, smooth = true });
        static MeshToonMaterial Shiny(int hex) => Toon(hex, new ToonOpts { emissive = hex, emissiveIntensity = 0.16, smooth = true });

        static Mesh Label(string text, string ink, string board, double w, double h)
        {
            var m = new Mesh(new PlaneGeometry(w, h), TicketPlace.SignMat(text, ink, board, w, h));
            m.castShadow = m.receiveShadow = false;
            return m;
        }
        static Mesh At(Group g, Mesh m, double x, double y, double z, double rx = 0, double ry = 0, double rz = 0)
        {
            m.position.Set(x, y, z);
            m.rotation.Set(rx, ry, rz);
            g.Add(m);
            return m;
        }

        /// Part of a ball with a width, height and depth of its own.
        static BufferGeometry Bowl(double w, double h, double d, double from = 0, double turn = Math.PI * 2, double top = 0, double drop = H) =>
            new SphereGeometry(1, 28, 12, from, turn, top, drop).Scale(w, h, d);

        static Group Helmet()
        {
            var k = new PartKit();
            var shell = Shiny(SHELL);
            // (The crown of a head is at 0.35, the eyes at 0.2, and the face 0.14 in front.)
            k.Add(shell, Bowl(0.172, 0.17, 0.186), (0, 0.232, -0.008));
            k.Add(shell, new CylinderGeometry(0.172, 0.166, 0.07, 28, 1, true, H * 0.72, Math.PI * 2 - H * 1.44).Scale(1, 1, 1.08), (0, 0.198, -0.008), (0, Math.PI - H * 2, 0));
            // The flap over the neck, and the ear cups.
            k.Add(Paint(PAD), new CylinderGeometry(0.158, 0.184, 0.11, 24, 1, true, H * 0.86, Math.PI * 2 - H * 1.72).Scale(1, 1, 1.05), (0, 0.13, -0.022), (0, Math.PI - H * 2, 0));
            // Below it a soft curtain down the nape: looking down lifts the flap, and there is still no bare neck.
            k.Add(Toon(PAD, new ToonOpts { side = Side.Double }), new CylinderGeometry(0.15, 0.126, 0.1, 20, 1, true, H * 0.92, Math.PI * 2 - H * 1.84), (0, 0.045, -0.018), (0, Math.PI - H * 2, 0));
            foreach (var s in new[] { -1, 1 })
            {
                k.Add(Paint(PAD), new CylinderGeometry(0.052, 0.058, 0.035, 14), (s * 0.166, 0.17, 0.0), (0, 0, H));
                k.Add(Paint(STEEL), new CylinderGeometry(0.02, 0.02, 0.02, 10), (s * 0.186, 0.235, 0.05), (0, 0, H));
                k.Box(STRAP, (0.012, 0.13, 0.022), (s * 0.128, 0.09, 0.055), (0.3, 0, s * 0.35));
            }
            k.Box(STRAP, (0.11, 0.03, 0.05), (0, 0.028, 0.085));
            // The rim the visor hangs from, and a ridge over the top.
            k.Add(Paint(EDGE), new TorusGeometry(0.181, 0.014, 6, 28, Math.PI).Scale(1, 1.25, 1), (0, 0.256, -0.002), (H, 0, 0));
            k.Add(shell, new TorusGeometry(0.17, 0.014, 6, 20, Math.PI).Scale(1.08, 1, 1), (0, 0.232, -0.008), (0, H, 0));
            // Somebody taped a camera on it, in case this goes well.
            k.Box(0x1c1c20, (0.045, 0.045, 0.06), (0.075, 0.405, 0.045), (0, 0, -0.3));
            k.Add(Paint(0x10141c), new CylinderGeometry(0.014, 0.014, 0.012, 12), (0.075, 0.405, 0.08), (H, 0, 0));
            k.Box(0xc9ced6, (0.11, 0.008, 0.03), (0.07, 0.389, 0.03), (0, 0, -0.35));
            var g = k.Build("wear:riotHelmet");
            // Far enough out and down for a gas mask: its nose and its filter stay behind it.
            var visor = new Mesh(new CylinderGeometry(0.188, 0.212, 0.208, 28, 3, true, -H * 0.9, H * 1.8).Scale(1, 1, 1.31), Clear(0.045)) { castShadow = false, receiveShadow = false, renderOrder = 3 };
            At(g, visor, 0, 0.151, -0.002);
            var lip = new Mesh(new CylinderGeometry(0.213, 0.214, 0.013, 28, 1, true, -H * 0.9, H * 1.8).Scale(1, 1, 1.31), Toon(EDGE, new ToonOpts { side = Side.Double }));
            At(g, lip, 0, 0.049, -0.002);
            foreach (var s in new[] { -1, 1 }) At(g, new Mesh(new CylinderGeometry(0.026, 0.026, 0.016, 12), Paint(EDGE)), s * 0.196, 0.235, 0.012, 0, 0, H);
            At(g, Label("PLPD", "#f2c500", "#232a3a", 0.12, 0.04), 0, 0.292, 0.187, -0.42);
            At(g, Label(OWNER, "#c22a20", "#f2efe6", 0.11, 0.046), 0.089, 0.275, -0.178, 0.24, Math.PI - 0.5, 0.06);
            return g;
        }

        const int RUBBER = 0x111216, FILTER = 0x26282c;
        /// How far the head reaches from the middle of it, this way (0 ahead, the wearer's left is +) at this height, hair included.
        static double Reach(BodyFit fit, double way, double y, double gap)
        {
            double r = 0.27, x = Math.Sin(way), z = Math.Cos(way);
            var p = new Vector3();
            for (; r > 0.085; r -= 0.003) if (fit.depth(p.Set(x * r, y, z * r)) < gap) break;
            return r;
        }
        static BufferGeometry Shape(List<double> at, List<double> index)
        {
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(at, 3));
            g.SetAttribute("uv", new Float32BufferAttribute(new List<double>(new double[at.Count / 3 * 2]), 2));
            g.SetIndex(index);
            g.ComputeVertexNormals();
            return g;
        }
        /// A flat rubber strap from the edge of the mask (`from` round the head, height `y`) to the pad at the back of it, over the hair.
        static BufferGeometry Band(BodyFit fit, int side, double from, double y, double up)
        {
            const int N = 20;
            double A(int i) => from + i * (Math.PI - 0.1 - from) / N;
            double Y(int i) { var t = i / (double)N; return y + (up - y) * t * t * (3 - 2 * t); }
            var r = new double[N + 1];
            for (var i = 0; i <= N; i++) r[i] = Math.Max(Reach(fit, side * A(i), Y(i) + 0.007, 0.002), Reach(fit, side * A(i), Y(i) - 0.007, 0.002));
            // Pulled tight: straight over a dip, and no corners.
            for (var pass = 0; pass < 6; pass++)
                for (var i = 1; i < N; i++) r[i] = Math.Max(r[i], (r[i - 1] + r[i + 1]) / 2);
            var (at, index) = (new List<double>(), new List<double>());
            for (var i = 0; i <= N; i++)
            {
                foreach (var (o, h) in new[] { (-0.008, 0.009), (0.005, 0.009), (0.005, -0.009), (-0.008, -0.009) })
                    at.AddRange(new[] { side * Math.Sin(A(i)) * (r[i] + o), Y(i) + h, Math.Cos(A(i)) * (r[i] + o) });
                if (i == 0) continue;
                for (var j = 0; j < 3; j++)
                {
                    int a = (i - 1) * 4 + j, b = a + 1, c = a + 4, d = c + 1;
                    index.AddRange(side < 0 ? new double[] { a, c, b, b, c, d } : new double[] { a, b, c, b, d, c });
                }
            }
            return Shape(at, index);
        }
        /// An ordinary black police gas mask: one wide lens, a short nose with the valve in it, one filter on the left cheek, a harness of flat straps. The
        /// rubber is made in rings from the edge of the lens to the edge of the mask, on the very face it is on. Goes on with or without the helmet, over
        /// whatever hair there is; all of it stays behind the helmet's visor (`Helmet`: 0.2 out at the sides, 0.26 ahead).
        static Group Mask(BodyFit fit)
        {
            const int N = 56, RINGS = 14;
            // Both edges as (round the head, height), for a turn `t`.
            (double way, double y) Egg(double t, double wide, double mid, double up, double down, double square)
            {
                double c = Math.Cos(t), s = Math.Sin(t), k = Math.Pow(Math.Pow(Math.Abs(c), square) + Math.Pow(Math.Abs(s), square), -1 / square);
                return (c * k * wide, mid + s * k * (s > 0 ? up : down));
            }
            (double way, double y) Lens(double t)
            {
                var (way, y) = Egg(t, 0.86, 0.204, 0.056, 0.068, 3.4);
                // Room for the nose under it.
                return (way, y < 0.204 ? y + 0.024 * Math.Exp(-way * way / 0.03) : y);
            }
            // (Narrower at the chin than at the brow.)
            (double way, double y) Edge(double t) => Egg(t, Math.Sin(t) < 0 ? 1.3 + 0.25 * Math.Sin(t) : 1.3, 0.16, 0.128, 0.142, 2.5);
            // The lens: one even bend, far enough out for the brow, the nose and the lashes.
            double wide = 0, ahead = 0;
            for (var i = -8; i <= 8; i++)
                for (var j = 0; j <= 7; j++)
                {
                    double way = i * 0.86 / 8, y = 0.136 + j * 0.0175 + (Math.Abs(i) < 3 && j == 0 ? 0.024 : 0), r = Reach(fit, way, y, 0.005) + 0.008;
                    if (Math.Abs(i) > 4) wide = Math.Max(wide, r); else ahead = Math.Max(ahead, r);
                }
            (wide, ahead) = (Math.Min(wide, 0.18), Math.Min(Math.Max(ahead, wide), 0.205));
            double Bend(double way) => 1 / Math.Sqrt(Math.Pow(Math.Sin(way) / wide, 2) + Math.Pow(Math.Cos(way) / ahead, 2));
            Vector3 At3(double way, double y, double r) => new Vector3(Math.Sin(way) * r, y, Math.Cos(way) * r);

            var far = new double[RINGS + 1, N];
            (double way, double y) On(int i, int j)
            {
                double t = j * Math.PI * 2 / N, k = i / (double)RINGS;
                var (a, b) = (Lens(t), Edge(t));
                return (a.way + (b.way - a.way) * k, a.y + (b.y - a.y) * k);
            }
            for (var i = 0; i <= RINGS; i++)
                for (var j = 0; j < N; j++)
                {
                    var (way, y) = On(i, j);
                    double k = i / (double)RINGS, lens = Bend(way), face = Reach(fit, way, y, 0.008) + 0.003;
                    far[i, j] = i == 0 ? lens : Math.Max(face, face + (lens - face) * Math.Pow(1 - k, 2));
                }
            // Rubber doesn't show every dimple: pulled out to the middle of its neighbours.
            for (var pass = 0; pass < 5; pass++)
                for (var i = 1; i <= RINGS; i++)
                    for (var j = 0; j < N; j++)
                    {
                        int l = (j + N - 1) % N, m = (j + 1) % N;
                        far[i, j] = Math.Max(far[i, j], i == RINGS ? (far[i, l] + far[i, m]) / 2 : (far[i, l] + far[i, m] + far[i - 1, j] + far[i + 1, j]) / 4);
                    }
            var (at, index) = (new List<double>(), new List<double>());
            for (var i = 0; i <= RINGS; i++)
                for (var j = 0; j < N; j++)
                {
                    var (way, y) = On(i, j);
                    var p = At3(way, y, far[i, j]);
                    at.AddRange(new[] { p.x, p.y, p.z });
                    if (i == RINGS) continue;
                    int a = i * N + j, b = i * N + (j + 1) % N, c = a + N, d = b + N;
                    index.AddRange(new double[] { a, c, b, b, c, d });
                }
            var skin = new Mesh(Shape(at, index), Toon(RUBBER, new ToonOpts { emissive = RUBBER, emissiveIntensity = 0.15, side = Side.Double, smooth = true }));
            List<Vector3> Round(int i)
            {
                var line = new List<Vector3>();
                for (var j = 0; j < N; j++) { var (way, y) = On(i, j); line.Add(At3(way, y, far[i, j] + (i == 0 ? 0.001 : -0.002))); }
                return line;
            }
            var k2 = new PartKit();
            // The frame of the lens, and the rolled edge that lies on the skin.
            k2.Add(Paint(0x0e0f13, 0.2), new TubeGeometry(new CatmullRomCurve3(Round(0), true), 90, 0.0075, 7, true), (0, 0, 0));
            k2.Add(Paint(RUBBER, 0.3), new TubeGeometry(new CatmullRomCurve3(Round(RINGS), true), 90, 0.0085, 7, true), (0, 0, 0));
            // The harness: three straps a side to one pad.
            double Rim(double y) { var best = 1.1; for (var j = 0; j < N / 4 + 1; j++) foreach (var q in new[] { j, N - 1 - j }) { var e = On(RINGS, q); if (Math.Abs(e.y - y) < 0.016) best = e.way; } return best; }
            foreach (var s in new[] { -1, 1 })
                foreach (var (y, up) in new[] { (0.25, 0.235), (0.17, 0.215), (0.085, 0.195) })
                {
                    var from = Rim(y) - 0.03;
                    k2.Add(Paint(STRAP), Band(fit, s, from, y, up), (0, 0, 0));
                    // A flat buckle where it starts.
                    var b = At3(s * (from + 0.13), y, Math.Max(Reach(fit, s * (from + 0.13), y, 0.002), Reach(fit, s * (from + 0.2), y, 0.002)) + 0.006);
                    k2.Box(STEEL, (0.02, 0.024, 0.006), (b.x, b.y, b.z), (0, s * (from + 0.13), 0));
                }
            var nape = Math.Max(Reach(fit, Math.PI, 0.215, 0.002), Math.Max(Reach(fit, Math.PI - 0.16, 0.215, 0.002), Reach(fit, Math.PI + 0.16, 0.215, 0.002)));
            k2.Add(Paint(STRAP), new RoundedBoxGeometry(0.075, 0.07, 0.016, 2, 0.007), (0, 0.215, -nape - 0.002));
            // The nose: short, a round valve in the front of it.
            var snout = Math.Max(Reach(fit, 0, 0.115, 0.004), Reach(fit, 0, 0.08, 0.004));
            k2.Add(Paint(RUBBER, 0.3), Bowl(0.056, 0.05, 0.044, 0, Math.PI * 2, 0, Math.PI), (0, 0.092, snout - 0.012));
            // (As black as the rest and round in the middle: a darker hole with bars across looked like an open mouth.)
            k2.Add(Paint(RUBBER, 0.3), new CylinderGeometry(0.022, 0.028, 0.014, 20), (0, 0.09, snout + 0.03), (H, 0, 0));
            k2.Add(Paint(FILTER, 0.25), new TorusGeometry(0.0165, 0.003, 6, 20), (0, 0.09, snout + 0.037));
            k2.Add(Paint(FILTER, 0.25), new CylinderGeometry(0.006, 0.006, 0.004, 12), (0, 0.09, snout + 0.038), (H, 0, 0));
            // The filter, screwed into the left cheek.
            const double CHEEK = 0.76, LOW = 0.083;
            var cheek = Reach(fit, CHEEK, LOW, 0.004);
            var tin = new Matrix4().MakeRotationFromEuler(new Euler(0.2, CHEEK + 0.08, 0, "YXZ")).SetPosition(Math.Sin(CHEEK) * cheek, LOW, Math.Cos(CHEEK) * cheek);
            BufferGeometry Tin(BufferGeometry part, double z) => part.Translate(0, 0, z).ApplyMatrix4(tin);
            k2.Add(Paint(RUBBER, 0.3), Tin(new CylinderGeometry(0.03, 0.04, 0.03, 20).RotateX(H), 0), (0, 0, 0));
            k2.Add(Paint(FILTER, 0.25), Tin(new CylinderGeometry(0.038, 0.038, 0.026, 24).RotateX(H), 0.022), (0, 0, 0));
            k2.Add(Paint(0x44474c, 0.15), Tin(new TorusGeometry(0.0365, 0.0035, 6, 24), 0.035), (0, 0, 0));
            k2.Add(Paint(0x0e0f13, 0.2), Tin(new CylinderGeometry(0.021, 0.021, 0.004, 18).RotateX(H), 0.036), (0, 0, 0));
            // A black hood down into the collar: no bare neck between the chin and the vest.
            k2.Add(Toon(PAD, new ToonOpts { side = Side.Double }), new CylinderGeometry(0.118, 0.13, 0.13, 24, 1, true).Scale(1, 1, 1.02), (0, -0.005, -0.012));
            // And up over the jaw and the ears, as far as the edge of the mask: from the side there was skin between the straps.
            (at, index) = (new List<double>(), new List<double>());
            const int BACK = 30, UP = 8;
            for (var i = 0; i <= BACK; i++)
                for (var j = 0; j <= UP; j++)
                {
                    double way = 1.0 + i * (Math.PI * 2 - 2.0) / BACK, y = -0.01 + j * 0.021;
                    var p = At3(way, y, Math.Max(0.112, Math.Max(Reach(fit, way, y, 0.002), Math.Max(Reach(fit, way, y - 0.01, 0.002), Reach(fit, way, y + 0.01, 0.002)))) + 0.002);
                    at.AddRange(new[] { p.x, p.y, p.z });
                    if (i == BACK || j == UP) continue;
                    int a = i * (UP + 1) + j, c = a + UP + 1;
                    index.AddRange(new double[] { a, c, a + 1, a + 1, c, c + 1 });
                }
            var hood = new Mesh(Shape(at, index), Toon(PAD, new ToonOpts { side = Side.Double }));
            var g = k2.Build("wear:riotMask");
            g.Add(hood);
            g.Add(skin);
            // The glass: from the middle of the lens out to its frame.
            (at, index) = (new List<double>(), new List<double>());
            const int OUT = 5;
            for (var i = 0; i <= OUT; i++)
                for (var j = 0; j < N; j++)
                {
                    var (way, y) = Lens(j * Math.PI * 2 / N);
                    double k = i / (double)OUT;
                    (way, y) = (way * k, 0.208 + (y - 0.208) * k);
                    var p = At3(way, y, Bend(way) + 0.001);
                    at.AddRange(new[] { p.x, p.y, p.z });
                    if (i == OUT) continue;
                    int a = i * N + j, b = i * N + (j + 1) % N, c = a + N, d = b + N;
                    index.AddRange(new double[] { a, c, b, b, c, d });
                }
            g.Add(new Mesh(Shape(at, index), Clear(0.05)) { castShadow = false, receiveShadow = false, renderOrder = 2 });
            // A shine on one side, so it reads as glass.
            foreach (var (way, size) in new[] { (-0.56, 0.03), (-0.47, 0.017) })
            {
                var p = At3(way, 0.225, Bend(way) + 0.003);
                At(g, new Mesh(new CapsuleGeometry(0.0032, size, 3, 6), Clear(0.7)) { castShadow = false, receiveShadow = false, renderOrder = 2 }, p.x, p.y, p.z, 0, way, -0.5);
            }
            return g;
        }

        // ---- The big can ----

        /// Crowd spray, the size of a small fire extinguisher, in the space of a tool (muzzle down -z, `GripSpace`): a pistol grip with a trigger, a fat nozzle on
        /// top, and the can hanging in front of the fist.
        public static Group Fogger()
        {
            var b = new Bag();
            MeshToonMaterial Of(int hex) => Toon(hex, new ToonOpts { raw = true, emissive = hex, emissiveIntensity = 0.14 });
            MeshToonMaterial black = Of(0x1a1c22), orange = Of(ORANGE), steel = Of(STEEL), red = Of(0xc22a20);
            const double Z = -0.118, R = 0.052;
            b.Box(0.032, 0.125, 0.044, black, 0, WeaponModels.GRIP.y, WeaponModels.GRIP.z, WeaponModels.GRIP.tilt, 0, 0, 0.008);
            // The head over both, the nozzle, the trigger and its pin.
            b.Box(0.04, 0.05, 0.235, black, 0, 0.014, -0.022, 0, 0, 0, 0.012);
            b.Limb(black, V(0, 0.022, -0.12), V(0, 0.022, -0.185), 0.018);
            b.Add(new CylinderGeometry(0.019, 0.027, 0.03, 16), red, 0, 0.022, -0.2, -H);
            b.Box(0.014, 0.052, 0.011, red, 0, -0.032, -0.012, 0.3, 0, 0, 0.004);
            b.Add(new TorusGeometry(0.013, 0.0028, 6, 16), steel, 0.031, 0.022, -0.03, 0, H);
            // The can: collar, shoulder, body, foot.
            b.Add(new CylinderGeometry(0.026, 0.026, 0.022, 18), steel, 0, -0.003, Z);
            b.Add(new SphereGeometry(R, 22, 8, 0, Math.PI * 2, 0, H).Scale(1, 0.55, 1), orange, 0, -0.04, Z);
            b.Add(new CylinderGeometry(R, R, 0.22, 24), orange, 0, -0.15, Z);
            b.Add(new CylinderGeometry(R + 0.002, R + 0.002, 0.014, 24), black, 0, -0.055, Z);
            b.Add(new CylinderGeometry(R + 0.002, R - 0.004, 0.02, 24), black, 0, -0.262, Z);
            var g = new Group { name = "fogger" };
            b.Build(g, true);
            // Labels on both sides, bent round it.
            foreach (var s in new[] { -1, 1 })
            {
                void Wrap(string text, string ink, string board, double y, double high)
                {
                    const double ARC = 2.1;
                    var m = new Mesh(new CylinderGeometry(R + 0.0015, R + 0.0015, high, 18, 1, true, -ARC / 2, ARC), TicketPlace.SignMat(text, ink, board, ARC * R, high)) { castShadow = false };
                    // Turned towards its owner, who has to read it too.
                    At(g, m, 0, y, Z, 0, s * (H - 0.5));
                }
                Wrap("EXTRA\nHOT", "#1d1b22", "#f2c500", -0.115, 0.082);
                Wrap("NOT FOR SALAD", "#f2efe6", "#c22a20", -0.177, 0.03);
                Wrap("PAID LEAVE PD", "#f2c500", "#232a3a", -0.215, 0.03);
            }
            return g;
        }
        /// The very front of it, in its own space.
        public static readonly Vector3 NOSE = new Vector3(0, 0.022, -0.218);
        static Vector3 V(double x, double y, double z) => new Vector3(x, y, z);

        // ---- What its wearer sees of it ----

        /// The mask, the helmet and the shield from inside: rubber and glass round the very edge of the picture, breath on the glass, and the top of the
        /// shield low on the left. Hangs from the camera; the middle and the words over the picture stay free.
        public sealed class Inside
        {
            /// How far in front of the camera the glass is.
            const double NEAR = 0.16;
            readonly Group group = new Group(), edge = new Group(), pane;
            readonly Mesh brim;
            readonly MeshBasicMaterial breath;
            bool mask, helmet, shield;
            double low = 1, clock;

            /// A frame with a rounded hole, for a picture that reaches from -1 to 1: `a`, `b` how wide and high the hole is, `n` how square.
            static BufferGeometry Frame(double a, double b, double n, double to, double lift = 0)
            {
                const int N = 64;
                var (at, index) = (new List<double>(), new List<double>());
                for (var i = 0; i <= N; i++)
                {
                    double t = i * Math.PI * 2 / N, x = Math.Cos(t), y = Math.Sin(t), k = Math.Pow(Math.Pow(Math.Abs(x), n) + Math.Pow(Math.Abs(y), n), -1 / n);
                    at.AddRange(new[] { x * k * a, y * k * b + lift, 0, x * to, y * to, 0 });
                    if (i < N) { int j = i * 2; index.AddRange(new double[] { j, j + 1, j + 2, j + 1, j + 3, j + 2 }); }
                }
                var g = new BufferGeometry();
                g.SetAttribute("position", new Float32BufferAttribute(at, 3));
                g.SetIndex(index);
                return g;
            }
            static MeshBasicMaterial Flat(int hex, double opacity) =>
                new MeshBasicMaterial { color = new Color(hex), transparent = opacity < 1, opacity = opacity, depthWrite = false, fog = false, side = Side.Double };

            public Inside(Object3D camera)
            {
                void Ring(double a, double b, double n, int hex, double opacity, int order) =>
                    edge.Add(new Mesh(Frame(a, b, n, 2.2), Flat(hex, opacity)) { frustumCulled = false, renderOrder = order });
                // Glass that is a little dirtier towards the rim, the frame, and the rubber outside it.
                for (var i = 0; i < 4; i++) Ring(0.955 + i * 0.02, 0.945 + i * 0.02, 4.0, 0x8fb4c4, 0.035, 60);
                Ring(1.035, 1.025, 4.4, 0x2b2f38, 0.6, 61);
                Ring(1.05, 1.045, 4.4, 0x14161c, 0.96, 62);
                breath = Flat(0xdfeaf0, 0);
                // (Many faint layers, so that it has no edge.)
                for (var i = 0; i < 8; i++) edge.Add(new Mesh(Frame(0.98 + i * 0.02, 0.84 + i * 0.03, 2.8, 2.2, 0.2), breath) { frustumCulled = false, renderOrder = 63 });
                brim = new Mesh(Frame(2.0, 0.975, 9, 4), Flat(0x1b2230, 0.9)) { frustumCulled = false, renderOrder = 64 };
                edge.position.z = brim.position.z = -NEAR;
                pane = Shield();
                // (Its front is +z; the wearer looks at the back of it.)
                pane.rotation.Set(0.06, Math.PI + 0.16, 0.05);
                pane.Traverse(o => o.frustumCulled = false);
                group.Add(edge, brim, pane);
                group.visible = false;
                camera.Add(group);
            }
            public void Wear(List<string> worn)
            {
                (mask, helmet, shield) = (worn?.Contains("riotMask") == true, worn?.Contains("riotHelmet") == true, worn?.Contains("riotShield") == true);
                group.visible = mask || helmet || shield;
            }
            /// `aside`: both hands are needed, so the shield goes down. `dt`: 0 when nothing moves, null in the video.
            public void Update(PerspectiveCamera camera, double swayX, double swayY, bool aside, double? dt)
            {
                if (!group.visible) return;
                double h = Math.Tan(camera.fov * Math.PI / 360) * NEAR, step = dt ?? 1 / 60.0;
                clock += step;
                (edge.visible, brim.visible) = (mask, helmet);
                edge.scale.Set(h * camera.aspect, h, 1);
                // Only the top of the frame is the helmet's; the rest of it lies outside the picture.
                brim.scale.Set(h * camera.aspect, h * 1.5, 1);
                brim.position.y = -h * 0.5;
                // In and out, four seconds to a breath: it mists over at the bottom and clears again.
                var air = Math.Max(0, Math.Sin(clock * Math.PI / 2));
                breath.opacity = 0.003 + 0.02 * air * air;
                low = Math.Max(0, Math.Min(1, low + (aside || !shield ? 1 : -1) * step * 4));
                pane.visible = shield && low < 1;
                var k = low * low * (3 - 2 * low);
                pane.position.Set(-0.66 + swayX, -0.74 - k * 0.5 + swayY, -0.62);
            }
        }

        /// One can of spray, standing up.
        static void Can(PartKit k, double x, double y, double z)
        {
            k.Tube(ORANGE, (0.026, 0.026, 0.1), (x, y, z));
            k.Tube(STRAP, (0.017, 0.026, 0.026), (x, y + 0.062, z));
            k.Box(0xf2c500, (0.012, 0.01, 0.022), (x, y + 0.078, z + 0.006));
        }

        static Group Armor(BodyFit fit)
        {
            var k = new PartKit();
            var shell = Shiny(SHELL);
            // How far out the vest is on this body, in front and behind.
            double Out(double y, double way) { var p = new Vector3(0, y, 0); double z = 0.1; for (; z < 0.36; z += 0.01) if (fit.depth(p.Set(0, y, way * z)) > 0.004) break; return z; }
            double front = Math.Max(Out(0.36, 1), Out(0.2, 1)) + 0.02, back = Math.Max(Out(0.36, -1), Out(0.2, -1)) + 0.02;
            // Two breast plates, a belly in three bands, a plate on the back.
            foreach (var s in new[] { -1, 1 })
            {
                k.Add(shell, new RoundedBoxGeometry(0.245, 0.19, 0.06, 3, 0.026), (s * 0.128, 0.375, front), (-0.08, s * 0.2, 0));
                // Shoulder caps a size too large.
                k.Add(shell, Bowl(0.165, 0.15, 0.185), (s * 0.37, 0.475, 0), (0, 0, -s * 0.5));
                k.Add(Paint(EDGE), new TorusGeometry(0.165, 0.014, 6, 22).Scale(1, 1.1, 1), (s * 0.37, 0.477, 0), (H, 0, -s * 0.5));
                k.Add(Paint(GOLD, 0.35), new CylinderGeometry(0.022, 0.022, 0.016, 10), (s * 0.44, 0.608, 0), (0, 0, -s * 0.5));
                // Side straps.
                foreach (var y in new[] { 0.14, 0.25 }) k.Add(Paint(STRAP), BodyFits.Strap(fit, (0.02, 0.035, 0.34), (s * 0.3, y, 0)), (0, 0, 0));
            }
            for (var i = 0; i < 3; i++) k.Add(Shiny(i == 1 ? EDGE : SHELL), new RoundedBoxGeometry(0.42 - i * 0.03, 0.068, 0.055, 3, 0.02), (0, 0.25 - i * 0.07, front - 0.004));
            k.Add(shell, new RoundedBoxGeometry(0.5, 0.38, 0.06, 3, 0.026), (0, 0.3, -back));
            // The bandolier: cans where another trade keeps its cartridges.
            for (var i = 0; i < 6; i++)
            {
                double t = (i - 2.5) / 2.5, x = -t * 0.2, y = 0.27 + t * 0.14;
                Can(k, x, y, front + 0.052);
            }
            k.Box(STRAP, (0.56, 0.05, 0.014), (0, 0.27, front + 0.036), (0, 0, -0.61));
            // A medal nobody asks about.
            k.Box(0x3d6fd0, (0.022, 0.05, 0.006), (0.17, 0.43, front + 0.034));
            k.Add(Paint(GOLD, 0.35), new CylinderGeometry(0.022, 0.022, 0.008, 14), (0.17, 0.395, front + 0.036), (H, 0, 0));
            // Zip ties on the belt, enough for a wedding.
            for (var i = 0; i < 5; i++) k.Add(Paint(WHITE), new TorusGeometry(0.05 + i * 0.003, 0.004, 4, 16), (0.235 + i * 0.003, 0.05, -back + 0.01 - i * 0.004), (0.1 * i, 0.4 - i * 0.1, 0.2 * i));
            var g = k.Build("wear:riotArmor");
            At(g, Label("RIOT TEAM", "#f2c500", "#232a3a", 0.4, 0.1), 0, 0.33, -back - 0.0315, 0, Math.PI);
            return g;
        }
        const int WHITE = 0xf2efe6;

        /// How far out the clothes reach at a height, whichever way is furthest.
        static double Around(BodyFit fit, double y)
        {
            double most = 0;
            var p = new Vector3();
            for (var i = 0; i < 8; i++)
                for (var r = 0.04; r < 0.24; r += 0.008)
                    if (fit.depth(p.Set(Math.Sin(i * H / 2) * r, y, Math.Cos(i * H / 2) * r)) > 0.004) { most = Math.Max(most, r); break; }
            return most;
        }
        static Group Guard(string name, double r, double from, double to, bool knee, bool back)
        {
            var k = new PartKit();
            var z = back ? -1 : 1;
            double len = from - to, mid = (from + to) / 2;
            k.Add(Shiny(SHELL), new CylinderGeometry(r, r * 0.9, len, 16, 1, false, -H * 0.95, H * 1.9), (0, mid, 0), (0, back ? Math.PI : 0, 0));
            k.Add(Paint(EDGE), new RoundedBoxGeometry(0.035, len * 0.8, 0.02, 2, 0.008), (0, mid, z * r * 0.96));
            if (!knee) foreach (var y in new[] { from - len * 0.22, to + len * 0.22 }) k.Add(Paint(STRAP), new TorusGeometry(r * 0.93, 0.01, 5, 12, Math.PI), (0, y, 0), (back ? -H : H, 0, 0));
            if (knee) k.Add(Shiny(EDGE), Bowl(r * 0.92, r * 0.8, r * 0.55, 0, Math.PI * 2, 0, Math.PI), (0, from + 0.01, r * 0.6));
            return k.Build("wear:" + name);
        }

        /// `side`: 1 the left arm, -1 the right.
        static Group ArmGuard(int side)
        {
            var g = new Group { name = "wear:riotArms" };
            var plate = Guard("riotArms", 0.118 * PaidLeave.Sculpting.Anatomy.OfficerArms, -0.02, -0.18, false, true);
            plate.rotation.y = side * -1.1;
            g.Add(plate);
            return g;
        }

        /// Clear, tall, and with a dent in it from the last people who hired it. It hangs on the left forearm and is held upright by whoever draws them (`Steady`).
        public static Group Shield()
        {
            var k = new PartKit();
            const double w = 0.33, h = 0.56;
            // The bar for the fist, its two feet on the pane, and a pad for the knuckles.
            k.Tube(STRAP, (0.019, 0.019, 0.26), (GRIP.x, GRIP.y, GRIP.z));
            foreach (var y in new[] { -0.12, 0.12 })
            {
                k.Box(STRAP, (0.034, 0.034, -GRIP.z), (GRIP.x, GRIP.y + y, GRIP.z / 2));
                k.Box(EDGE, (0.08, 0.06, 0.016), (GRIP.x, GRIP.y + y, -0.012));
                foreach (var x in new[] { -0.026, 0.026 }) k.Tube(STEEL, (0.008, 0.008, 0.008), (GRIP.x + x, GRIP.y + y, 0.012), (H, 0, 0), 8);
            }
            k.Add(Paint(PAD), new RoundedBoxGeometry(0.09, 0.16, 0.02, 2, 0.008), (GRIP.x, GRIP.y, -0.014));
            foreach (var s in new[] { -1, 1 })
            {
                k.Box(EDGE, (0.02, h * 2, 0.024), (s * w, 0, -0.07), (0, s * -0.35, 0));
                k.Add(Paint(EDGE), new TorusGeometry(0.8, 0.011, 5, 16, 0.85), (0, s * h, -0.795), (H, 0, H - 0.425));
            }
            var g = new Group { name = "wear:riotShield" };
            var turned = k.Build("shield");
            var pane = new Mesh(new CylinderGeometry(0.8, 0.8, h * 2, 16, 1, true, -0.425, 0.85), Clear(0.07)) { castShadow = false, receiveShadow = false, renderOrder = 2 };
            At(turned, pane, 0, 0, -0.795);
            // Two bands of light down it: with so clear a pane they say that there is one.
            foreach (var (from, wide) in new[] { (-0.3, 0.085), (-0.19, 0.03) })
                At(turned, new Mesh(new CylinderGeometry(0.802, 0.802, h * 2 - 0.03, 3, 1, true, from, wide), Clear(0.13)) { castShadow = false, receiveShadow = false, renderOrder = 3 }, 0, 0, -0.795);
            At(turned, Label("PAID LEAVE PD", "#f2efe6", "#232a3a", 0.44, 0.09), 0, 0.33, 0.016);
            At(turned, Label("PLEASE HOLD", "#232a3a", "#f2c500", 0.32, 0.066), 0, 0.22, 0.016);
            At(turned, Label(OWNER, "#c22a20", "#f2efe6", 0.2, 0.07), 0.16, -0.44, -0.002, 0, 0.2, -0.07);
            turned.name = "pane";
            g.Add(turned);
            return g;
        }
        /// Where the bar is behind the pane, from the middle of it.
        static readonly (double x, double y, double z) GRIP = (0.07, 0.1, -0.13);
        /// The bar is in the fist: everything turns about that.
        static Group InHand()
        {
            var g = Shield();
            g.position.Set(0, Grips.HELD_AT.Item2, Grips.HELD_AT.Item3);
            g.children[0].position.Set(-GRIP.x, -GRIP.y, -GRIP.z);
            return g;
        }
        static readonly Quaternion _q = new Quaternion();
        static readonly Euler _e = new Euler(0, 0, 0, "YXZ");
        const double BESIDE = 0.85;
        /// After the pose: keeps the shield upright and facing ahead, whatever the arm is doing. `yaw`:
        /// which way its owner faces.
        public static void Steady(Dressed on, double yaw)
        {
            foreach (var g in on.carry.Worn)
            {
                if (g.name != "wear:riotShield") continue;
                g.parent.UpdateWorldMatrix(true, false);
                g.parent.matrixWorld.Decompose(new Vector3(), _q, new Vector3());
                _e.Set(0, yaw, 0, "YXZ");
                g.position.Set(0, Grips.HELD_AT.Item2, Grips.HELD_AT.Item3);
                // Somebody on the ground has let go of it: it lies on its face on the road beside them, or it would stand in their chest.
                on.Spine.UpdateWorldMatrix(true, false);
                var m = on.Spine.matrixWorld.elements;
                double ax = m[4], az = m[6], flat = Math.Sqrt(ax * ax + az * az), down = flat < 1e-3 ? 0 : 1 - Bits.Smooth(m[5] / Math.Sqrt(flat * flat + m[5] * m[5]), 0.3, 0.65);
                var turn = new Quaternion().SetFromEuler(_e);
                if (down > 0)
                {
                    (ax, az) = (ax / flat, az / flat);
                    var hand = g.parent.LocalToWorld(g.position.Clone());
                    var side = (hand.x - m[12]) * az - (hand.z - m[14]) * ax >= 0 ? 1 : -1;
                    double x = m[12] + az * side * BESIDE, z = m[14] - ax * side * BESIDE;
                    hand.Lerp(new Vector3(x, Town.Terrain.GroundY(x, z) + 0.16, z), down);
                    g.position.Copy(g.parent.WorldToLocal(hand));
                    turn.Slerp(new Quaternion().SetFromEuler(_e.Set(Math.PI / 2, Math.Atan2(ax, az), 0, "YXZ")), down);
                }
                g.quaternion.Copy(_q.Invert()).Multiply(turn);
            }
        }

        public static readonly Table<Worn> RIOT_WEARS = new Table<Worn>
        {
            ["riotHelmet"] = new Worn { on = "head", make = _ => Helmet() },
            ["riotMask"] = new Worn { on = "head", make = Mask },
            ["riotArmor"] = new Worn { on = "spine", make = Armor },
            // Turned out to the side: straight behind, the plate was hidden under the arm as soon as it was raised.
            ["riotArms"] = new Worn
            {
                on = "foreL", make = _ => ArmGuard(1),
                more = new List<Worn> { new Worn { on = "foreR", make = _ => ArmGuard(-1) } },
            },
            ["riotLegs"] = new Worn
            {
                on = "shinL", make = fit => Guard("riotLegs", Around(fit, -0.08) + 0.014, -0.0, -0.19, true, false),
                more = new List<Worn>
                {
                    new Worn { on = "shinR", make = fit => Guard("riotLegs", Around(fit, -0.08) + 0.014, -0.0, -0.19, true, false) },
                    new Worn { on = "thighL", make = fit => Guard("riotLegs", Around(fit, -0.1) + 0.014, -0.05, -0.19, false, false) },
                    new Worn { on = "thighR", make = fit => Guard("riotLegs", Around(fit, -0.1) + 0.014, -0.05, -0.19, false, false) },
                },
            },
            ["riotShield"] = new Worn { on = "handL", make = _ => InHand() },
        };
    }
}
