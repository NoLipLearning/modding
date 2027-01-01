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
        /// What stays on in a car: two tanks and a shield don't fit behind a wheel.
        static readonly List<string> SEATED = new List<string> { "riotLegs", "riotArms", "riotMask", "riotHelmet" };
        public static List<string> InCar(List<string> wear) => wear != null && wear.Contains("riotArmor") ? SEATED : wear;
        /// The spray comes off the back, through a hose, instead of out of a can.
        public static bool HasWand(List<string> wear) => wear != null && wear.Contains("riotArmor");
        const double H = Math.PI / 2;
        const int SHELL = 0x232a3a, PAD = 0x14161d, EDGE = 0x39435a, STRAP = 0x0d0e12, GOLD = 0xe8b82a, ORANGE = 0xe8641c, STEEL = 0xaab2bd;
        /// Stickers on hire equipment stay on.
        public const string OWNER = "PARTY RENTAL\nDUE SUNDAY";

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
            // Far enough out for a gas mask, and its filter comes out below.
            var visor = new Mesh(new CylinderGeometry(0.188, 0.208, 0.17, 28, 3, true, -H * 0.9, H * 1.8).Scale(1, 1, 1.26), Clear(0.2)) { castShadow = false, receiveShadow = false, renderOrder = 3 };
            At(g, visor, 0, 0.17, -0.002);
            var lip = new Mesh(new CylinderGeometry(0.209, 0.21, 0.013, 28, 1, true, -H * 0.9, H * 1.8).Scale(1, 1, 1.26), Toon(EDGE, new ToonOpts { side = Side.Double }));
            At(g, lip, 0, 0.087, -0.002);
            foreach (var s in new[] { -1, 1 }) At(g, new Mesh(new CylinderGeometry(0.026, 0.026, 0.016, 12), Paint(EDGE)), s * 0.196, 0.235, 0.012, 0, 0, H);
            At(g, Label("PLPD", "#f2c500", "#232a3a", 0.12, 0.04), 0, 0.292, 0.187, -0.42);
            At(g, Label(OWNER, "#c22a20", "#f2efe6", 0.11, 0.046), 0.089, 0.275, -0.178, 0.24, Math.PI - 0.5, 0.06);
            return g;
        }

        const int RUBBER = 0x2b2e36, HOSE = 0x3f9a4a, RIM = 0xe8641c, CAN = 0x7d8f5a;
        /// A rubber band from the cheek (`y`) to the middle of the back of the head (`up`), over the hair.
        static BufferGeometry Band(BodyFit fit, int side, double y, double up)
        {
            const int N = 16;
            var p = new Vector3();
            var r = new double[N + 1];
            double A(int i) => 0.98 + i * (Math.PI - 0.96) / N;
            for (var i = 0; i <= N; i++)
                for (r[i] = 0.24; r[i] > 0.08; r[i] -= 0.005) if (fit.depth(p.Set(side * Math.Sin(A(i)) * r[i], y + (up - y) * i / N, Math.Cos(A(i)) * r[i] - 0.01)) < 0.006) break;
            var (at, index) = (new List<double>(), new List<double>());
            for (var i = 0; i <= N; i++)
            {
                // Pulled tight: it goes straight over a dip.
                double reach = r[i];
                for (var j = 1; j < 4; j++) if (i - j >= 0 && i + j <= N) reach = Math.Max(reach, (r[i - j] + r[i + j]) / 2);
                foreach (var (o, h) in new[] { (0.0, 0.011), (0.007, 0.011), (0.007, -0.011), (0.0, -0.011) })
                    at.AddRange(new[] { side * Math.Sin(A(i)) * (reach + o), y + (up - y) * i / N + h, Math.Cos(A(i)) * (reach + o) - 0.01 });
                if (i == 0) continue;
                for (var j = 0; j < 3; j++)
                {
                    int a = (i - 1) * 4 + j, b = a + 1, c = a + 4, d = c + 1;
                    index.AddRange(side < 0 ? new double[] { a, c, b, b, c, d } : new double[] { a, b, c, b, d, c });
                }
            }
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(at, 3));
            g.SetAttribute("uv", new Float32BufferAttribute(new List<double>(new double[at.Count / 3 * 2]), 2));
            g.SetIndex(index);
            g.ComputeVertexNormals();
            return g;
        }
        /// A gas mask for a duck pond: lenses like a deep sea diver's, so everybody can see how worried the eyes are, and a filter the size of a soup
        /// tin. The rubber lies on the very face it is on. Goes on with or without the helmet, and over whatever hair there is.
        static Group Mask(BodyFit fit)
        {
            const double LX = 0.068, LY = 0.197, R = 0.056;
            var p = new Vector3();
            // The front of the face here, coming from ahead.
            double Front(double x, double y) { double z = 0.24; for (; z > 0.0; z -= 0.006) if (fit.depth(p.Set(x, y, z)) < 0.009) break; return z; }
            const int ACROSS = 30, UP = 34;
            var (at, index) = (new List<double>(), new List<double>());
            var open = new bool[(ACROSS + 1) * (UP + 1)];
            for (var j = 0; j <= UP; j++)
                for (var i = 0; i <= ACROSS; i++)
                {
                    // (Round at the corners: the pieces of a square pulled in to an egg.)
                    double u = i * 2.0 / ACROSS - 1, v = j * 2.0 / UP - 1, x = u * Math.Sqrt(1 - v * v / 2) * 0.139, y = 0.152 + v * Math.Sqrt(1 - u * u / 2) * 0.138;
                    at.AddRange(new[] { x, y, Math.Max(0.02, Front(x, y)) + 0.006 });
                    open[j * (ACROSS + 1) + i] = Math.Sqrt((Math.Abs(x) - LX) * (Math.Abs(x) - LX) + (y - LY) * (y - LY)) < R * (Math.Abs(x) > LX + 0.02 ? 0.85 : 1.03);
                }
            // Rubber doesn't show every dimple: lifted to the middle of its neighbours where those are further out.
            for (var pass = 0; pass < 4; pass++)
                for (var j = 1; j < UP; j++)
                    for (var i = 1; i < ACROSS; i++)
                    {
                        int n = (j * (ACROSS + 1) + i) * 3 + 2, w = (ACROSS + 1) * 3;
                        at[n] = Math.Max(at[n], (at[n - 3] + at[n + 3] + at[n - w] + at[n + w]) / 4);
                    }
            for (var j = 0; j < UP; j++)
                for (var i = 0; i < ACROSS; i++)
                {
                    int a = j * (ACROSS + 1) + i, b = a + 1, c = a + ACROSS + 1, d = c + 1;
                    if (!(open[a] && open[b] && open[c])) index.AddRange(new double[] { a, b, c });
                    if (!(open[b] && open[d] && open[c])) index.AddRange(new double[] { b, d, c });
                }
            var face = new BufferGeometry();
            face.SetAttribute("position", new Float32BufferAttribute(at, 3));
            face.SetIndex(index);
            face.ComputeVertexNormals();
            var skin = new Mesh(face, Toon(RUBBER, new ToonOpts { emissive = RUBBER, emissiveIntensity = 0.3, side = Side.Double, smooth = true }));
            // How far out the lenses must be to clear the brow, the nose and the lashes.
            double near = 0;
            for (var i = 0; i < 12; i++) near = Math.Max(near, Front(LX + Math.Cos(i * H / 3) * R * 0.85, LY + Math.Sin(i * H / 3) * R * 0.85));
            near = Math.Min(0.175, near + 0.012);
            double snout = Math.Max(Front(0, 0.11), Front(0, 0.06));
            var k = new PartKit();
            foreach (var s in new[] { -1, 1 })
            {
                var turn = (0.0, s * 0.24, 0.0);
                k.Add(Paint(RIM, 0.3), new TorusGeometry(R, 0.0125, 8, 30), (s * LX, LY, near), turn);
                k.Add(Paint(RUBBER, 0.3), new CylinderGeometry(R + 0.003, R + 0.011, 0.11, 28, 1, true).RotateX(H), (s * (LX - 0.012), LY, near - 0.053), turn);
                // Cheek straps, round to the back of the head.
                foreach (var (y, up) in new[] { (0.235, 0.27), (0.1, 0.14) })
                    k.Add(Paint(STRAP), Band(fit, s, y, up), (0, 0, 0));
                k.Box(STEEL, (0.02, 0.03, 0.01), (s * 0.13, 0.235, 0.055), (0, s * 1.1, 0));
            }
            // Nose piece, and the tin: it hangs off the right of it, out of the way of a shield.
            k.Add(Paint(RUBBER, 0.3), Bowl(0.062, 0.068, 0.07, 0, Math.PI * 2, 0, Math.PI), (0, 0.083, snout - 0.012));
            k.Add(Paint(STEEL), new CylinderGeometry(0.03, 0.034, 0.014, 18), (0.016, 0.083, snout + 0.056), (H, 0, 0));
            foreach (var y in new[] { -0.01, 0.0, 0.01 }) k.Box(STRAP, (0.036, 0.004, 0.004), (0.016, 0.083 + y, snout + 0.064));
            // (Along the tin is z here.)
            var tin = new Matrix4().MakeRotationFromEuler(new Euler(0.42, -0.72, 0, "YXZ")).SetPosition(-0.02, 0.07, snout);
            BufferGeometry Tin(BufferGeometry part, double z) => part.Translate(0, 0, z).ApplyMatrix4(tin);
            k.Add(Paint(STEEL), Tin(new CylinderGeometry(0.036, 0.04, 0.035, 18).RotateX(H), 0.036), (0, 0, 0));
            k.Add(Paint(CAN, 0.3), Tin(new CylinderGeometry(0.052, 0.052, 0.05, 22).RotateX(H), 0.068), (0, 0, 0));
            foreach (var z in new[] { 0.045, 0.092 }) k.Add(Paint(STEEL), Tin(new TorusGeometry(0.052, 0.006, 6, 22), z), (0, 0, 0));
            k.Add(Paint(STRAP), Tin(new CylinderGeometry(0.043, 0.043, 0.012, 20).RotateX(H), 0.092), (0, 0, 0));
            foreach (var x in new[] { -0.02, 0, 0.02 }) k.Add(Paint(CAN, 0.3), Tin(new BoxGeometry(0.008, 0.054, 0.006).Translate(x * 0.9, 0, 0), 0.098), (0, 0, 0));
            var g = k.Build("wear:riotMask");
            g.Add(skin);
            foreach (var s in new[] { -1, 1 })
            {
                At(g, new Mesh(new CircleGeometry(R, 26), Clear(0.22)) { castShadow = false, receiveShadow = false, renderOrder = 2 }, s * LX, LY, near + 0.002, 0, s * 0.24);
                // A shine, so it reads as glass.
                At(g, new Mesh(new CapsuleGeometry(0.004, 0.02, 3, 6), Clear(0.85)) { castShadow = false, receiveShadow = false, renderOrder = 2 }, s * LX - 0.026, LY + 0.026, near + 0.006, 0, s * 0.24, -0.8);
            }
            var owner = Label(OWNER, "#c22a20", "#f2efe6", 0.054, 0.027);
            owner.geometry.RotateX(-H).Translate(0, 0.0535, 0.068).ApplyMatrix4(tin);
            g.Add(owner);
            return g;
        }

        // ---- The wand and its hose ----

        /// The garden sprayer's lance, in the space of a tool (muzzle down -z, `GripSpace`): a pistol grip, a tap, a pipe, a brass nose.
        public static Group Wand()
        {
            var b = new Bag();
            MeshToonMaterial Of(int hex) => Toon(hex, new ToonOpts { raw = true, emissive = hex, emissiveIntensity = 0.14 });
            MeshToonMaterial black = Of(0x1a1c22), orange = Of(ORANGE), brass = Of(0xd9a833), steel = Of(STEEL);
            var gs = (Func<double, double, double, Vector3>)WeaponModels.GripSpace;
            b.Box(0.032, 0.125, 0.044, black, 0, WeaponModels.GRIP.y, WeaponModels.GRIP.z, WeaponModels.GRIP.tilt, 0, 0, 0.008);
            b.Limb(steel, gs(0, -0.055, 0), gs(0, -0.085, 0.002), 0.017);
            b.Box(0.04, 0.046, 0.11, orange, 0, 0.018, 0.01, 0, 0, 0, 0.012);
            b.Box(0.012, 0.045, 0.012, orange, 0, -0.03, -0.012, 0.25, 0, 0, 0.004);
            b.Limb(black, V(0, 0.02, -0.03), V(0, 0.02, -0.09), 0.02);
            b.Limb(steel, V(0, 0.02, -0.08), V(0, 0.02, -0.3), 0.0105);
            b.Limb(orange, V(0, 0.02, -0.19), V(0, 0.02, -0.21), 0.017);
            b.Add(new CylinderGeometry(0.014, 0.024, 0.045, 14), brass, 0, 0.02, -0.315, H);
            b.Add(new CylinderGeometry(0.025, 0.025, 0.014, 14), brass, 0, 0.02, -0.342, H);
            var g = new Group { name = "wand" };
            b.Build(g, true);
            return g;
        }
        /// The bit of hose the wearer sees: from the grip, down and away to the right.
        public static Mesh OwnHose() => new Mesh(new TubeGeometry(new CatmullRomCurve3(new List<Vector3> { BUTT.Clone(), BUTT.Clone().Add(V(0.004, -0.06, 0.02)), V(0.07, -0.25, 0.06), V(0.2, -0.3, 0.13), V(0.36, -0.42, 0.3) }), 24, 0.012, 9), Paint(HOSE, 0.3));
        /// The very front of it, and where the hose goes in, in its own space.
        public static readonly Vector3 NOSE = new Vector3(0, 0.02, -0.35), BUTT = WeaponModels.GripSpace(0, -0.085, 0.002);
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
                // Glass that is a little dirtier towards the rim, the orange rim, and the rubber outside it.
                for (var i = 0; i < 4; i++) Ring(0.955 + i * 0.02, 0.945 + i * 0.02, 4.0, 0x8fb4c4, 0.035, 60);
                Ring(1.035, 1.025, 4.4, RIM, 0.55, 61);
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

        /// A hose of one shape that is bent again every picture, in place: no new lists, no new shapes.
        sealed class Hose : Group
        {
            const int RINGS = 15, SIDES = 8;
            const double R = 0.014;
            readonly BufferGeometry shape = new BufferGeometry();
            readonly BufferAttribute at = new BufferAttribute(new float[RINGS * SIDES * 3], 3), out_ = new BufferAttribute(new float[RINGS * SIDES * 3], 3);
            readonly Vector3[] line = new Vector3[RINGS];
            readonly Vector3 way = new Vector3(), side = new Vector3(), up = new Vector3(), b = new Vector3(), c = new Vector3(), end = new Vector3(), pull = new Vector3();
            /// Where it comes over the shoulder, and how far out the vest is.
            public Vector3 from;
            public double front;
            /// The wand on its clip, while the hand has something else to do.
            public Group clipped;
            public Hose()
            {
                name = "hose";
                var index = new List<int>();
                for (var i = 0; i < RINGS - 1; i++)
                    for (var j = 0; j < SIDES; j++)
                    {
                        int p = i * SIDES + j, q = i * SIDES + (j + 1) % SIDES;
                        index.AddRange(new[] { p, q, p + SIDES, q, q + SIDES, p + SIDES });
                    }
                shape.SetAttribute("position", at).SetAttribute("normal", out_).SetIndex(index);
                for (var i = 0; i < RINGS; i++) line[i] = new Vector3();
                Add(new Mesh(shape, Paint(HOSE, 0.3)) { frustumCulled = false });
            }
            /// To the wand in this hand, or to the one on the clip. World matrices must be fresh.
            public void Follow(Object3D wand)
            {
                clipped.visible = wand == null;
                wand ??= clipped;
                wand.UpdateWorldMatrix(true, false);
                UpdateWorldMatrix(true, false);
                end.Copy(BUTT).ApplyMatrix4(wand.matrixWorld);
                pull.Copy(BUTT); pull.y -= 0.1;
                pull.ApplyMatrix4(wand.matrixWorld);
                WorldToLocal(end); WorldToLocal(pull);
                pull.Sub(end).Normalize();
                // It leaves the shoulder downwards and the grip the way the grip points, with slack in between.
                var far = end.DistanceTo(from);
                var slack = Math.Min(0.34, 0.1 + far * 0.45);
                b.Copy(from); b.y -= slack; b.z += 0.07;
                c.Copy(end).AddScaledVector(pull, slack);
                for (var i = 0; i < RINGS; i++)
                {
                    double t = i / (RINGS - 1.0), s = 1 - t;
                    var l = line[i].Copy(from).MultiplyScalar(s * s * s).AddScaledVector(b, 3 * s * s * t).AddScaledVector(c, 3 * s * t * t).AddScaledVector(end, t * t * t);
                    // Round the chest and the cans on it, not through them.
                    double w = 0.36, d = front + 0.1, r = Math.Sqrt(l.x * l.x / (w * w) + l.z * l.z / (d * d)), k = Math.Min(1, Math.Min(t, s) * 7);
                    if (r > 0.01 && r < 1 && l.y > -0.15 && l.y < 0.46) { l.x *= 1 + (1 / r - 1) * k; l.z *= 1 + (1 / r - 1) * k; }
                }
                for (var i = 0; i < RINGS; i++)
                {
                    way.Copy(line[Math.Min(RINGS - 1, i + 1)]).Sub(line[Math.Max(0, i - 1)]).Normalize();
                    side.Set(way.y, -way.x, 0);
                    if (side.LengthSq() < 0.01) side.Set(0, way.z, -way.y);
                    side.Normalize();
                    up.CrossVectors(way, side);
                    for (var j = 0; j < SIDES; j++)
                    {
                        double a = j * Math.PI * 2 / SIDES, x = Math.Cos(a), y = Math.Sin(a), nx = side.x * x + up.x * y, ny = side.y * x + up.y * y, nz = side.z * x + up.z * y;
                        out_.SetXYZ(i * SIDES + j, nx, ny, nz);
                        at.SetXYZ(i * SIDES + j, line[i].x + nx * R, line[i].y + ny * R, line[i].z + nz * R);
                    }
                }
                at.needsUpdate = out_.needsUpdate = true;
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
            // The thing off a garden centre shelf: two tanks of the strong stuff, a pump, and a hose to the shoulder.
            double rear = -back - 0.115;
            foreach (var s in new[] { -1, 1 })
            {
                k.Add(Shiny(ORANGE), new CylinderGeometry(0.088, 0.088, 0.26, 20), (s * 0.1, 0.27, rear));
                k.Add(Shiny(ORANGE), Bowl(0.088, 0.06, 0.088), (s * 0.1, 0.4, rear));
                k.Add(Shiny(ORANGE), Bowl(0.088, 0.05, 0.088), (s * 0.1, 0.14, rear), (Math.PI, 0, 0));
                k.Tube(STEEL, (0.03, 0.034, 0.04), (s * 0.1, 0.465, rear));
                foreach (var y in new[] { 0.2, 0.345 }) k.Add(Paint(STRAP), new TorusGeometry(0.09, 0.008, 5, 20), (s * 0.1, y, rear), (H, 0, 0));
            }
            k.Tube(STEEL, (0.012, 0.012, 0.2), (0, 0.475, rear), (0, 0, H), 8);
            // (The gauge has been in the red since it was hired.)
            k.Add(Paint(WHITE), new CylinderGeometry(0.036, 0.036, 0.02, 16), (0, 0.5, rear - 0.01), (H, 0, 0));
            k.Box(0xc22a20, (0.006, 0.03, 0.004), (0.008, 0.508, rear - 0.022), (0, 0, -0.7));
            var hose = new List<(double x, double y, double z)> { (-0.1, 0.48, rear), (-0.16, 0.53, rear + 0.03), (-0.225, 0.56, -back + 0.02), (-0.245, 0.575, 0), (-0.235, 0.53, front - 0.08), (-0.215, 0.44, front + 0.03) };
            for (var i = 1; i < hose.Count; i++)
            {
                Vector3 a = new Vector3(hose[i - 1].x, hose[i - 1].y, hose[i - 1].z), b = new Vector3(hose[i].x, hose[i].y, hose[i].z), way = b.Clone().Sub(a);
                var e = new Euler().SetFromQuaternion(new Quaternion().SetFromUnitVectors(new Vector3(0, 1, 0), way.Clone().Normalize()));
                k.Add(Paint(HOSE, 0.3), new CapsuleGeometry(0.014, way.Length(), 4, 8), ((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), (e.x, e.y, e.z));
            }
            // Zip ties on the belt, enough for a wedding.
            for (var i = 0; i < 5; i++) k.Add(Paint(WHITE), new TorusGeometry(0.05 + i * 0.003, 0.004, 4, 16), (0.235 + i * 0.003, 0.05, -back + 0.01 - i * 0.004), (0.1 * i, 0.4 - i * 0.1, 0.2 * i));
            var g = k.Build("wear:riotArmor");
            // The wand hangs on the vest until somebody takes it.
            var hoseOn = new Hose { from = new Vector3(-0.215, 0.44, front + 0.03), front = front, clipped = Wand() };
            At(g, new Mesh(new BoxGeometry(0.06, 0.03, 0.03), Paint(STRAP)), -0.235, 0.165, front + 0.03);
            hoseOn.clipped.position.Set(-0.235, 0.2, front + 0.062);
            hoseOn.clipped.rotation.Set(-H, 0, -0.6);
            g.Add(hoseOn.clipped, hoseOn);
            At(g, Label("EXTRA HOT", "#1d1b22", "#f2c500", 0.24, 0.062), 0, 0.3, rear - 0.092, 0, Math.PI);
            At(g, Label("NOT FOR SALAD", "#f2efe6", "#c22a20", 0.24, 0.05), 0, 0.243, rear - 0.092, 0, Math.PI);
            At(g, Label("RIOT TEAM", "#f2c500", "#232a3a", 0.36, 0.066), 0, 0.155, -back - 0.0315, 0, Math.PI);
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
            var pane = new Mesh(new CylinderGeometry(0.8, 0.8, h * 2, 16, 1, true, -0.425, 0.85), Clear(0.3)) { castShadow = false, receiveShadow = false, renderOrder = 2 };
            At(turned, pane, 0, 0, -0.795);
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
        /// After the pose: keeps the shield upright and facing ahead, whatever the arm is doing, and takes the hose to the wand in the hand. `yaw`:
        /// which way its owner faces.
        public static void Steady(Dressed on, double yaw)
        {
            foreach (var g in on.carry.Worn)
            {
                if (g.name == "wear:riotArmor")
                {
                    foreach (var part in g.children) (part as Hose)?.Follow(on.tools.WandOut);
                    continue;
                }
                if (g.name != "wear:riotShield") continue;
                g.parent.UpdateWorldMatrix(true, false);
                g.parent.matrixWorld.Decompose(new Vector3(), _q, new Vector3());
                _e.Set(0, yaw, 0, "YXZ");
                g.quaternion.Copy(_q.Invert()).Multiply(new Quaternion().SetFromEuler(_e));
            }
        }

        public static readonly Table<Worn> RIOT_WEARS = new Table<Worn>
        {
            ["riotHelmet"] = new Worn { on = "head", make = _ => Helmet() },
            ["riotMask"] = new Worn { on = "head", make = Mask },
            ["riotArmor"] = new Worn { on = "spine", make = Armor },
            ["riotArms"] = new Worn
            {
                on = "foreL", make = _ => Guard("riotArms", 0.118, -0.02, -0.18, false, true),
                more = new List<Worn> { new Worn { on = "foreR", make = _ => Guard("riotArms", 0.118, -0.02, -0.18, false, true) } },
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
