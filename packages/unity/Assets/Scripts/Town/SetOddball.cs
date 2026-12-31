using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.SignKit;

namespace PaidLeave.Town
{
    public static partial class SetOddball
    {
        /// Props for the oddball and story calls: the bake sale, the evidence slot, the pier, the motel, the
        /// flamingos, the wedding by the pond, the film set, unit thirteen. Each stands on the ground at the
        /// origin facing +z; things for a table top are lifted with `off.y`.
        internal static readonly double H = Math.PI / 2;
        /// `loose`: only what is on the table, standing at 0, for a table the place already has.
        internal static Group Lowered(Group g, Table<object> p)
        {
            if (Js.Truthy(p["loose"]))
                g.children.ForEach(m => m.position.y -= 0.74);
            return g;
        }
        internal static readonly double WOOD = 0x8a6238;
        internal static readonly double DARK = 0x24262c;
        internal static readonly double PAPER = 0xf2eee2;
        internal static readonly double STEEL = 0x9aa0a8;
        internal static readonly double WATER = 0x9fc4d0;
        /// A folding table 1.5 wide in a cloth, its top at 0.74.
        internal static PartKit Table(double cloth, double w = 1.5, double d = 0.7)
        {
            var k = new PartKit().Box(cloth, (w, 0.03, d), (0, 0.725, 0)).Box(cloth, (w, 0.34, 0.012), (0, 0.555, d / 2)).Box(cloth, (0.012, 0.34, d),
                (w / 2, 0.555, 0)).Box(cloth, (0.012, 0.34, d), (-w / 2, 0.555, 0));
            foreach (var x in new List<double> { -1, 1 })
            {
                foreach (var z in new List<double> { -1, 1 })
                    k.Tube(STEEL, (0.016, 0.016, 0.72), (x * (w / 2 - 0.08), 0.36, z * (d / 2 - 0.08)), null, 6);
            }
            return k;
        }
        internal static Mesh Letters(string text, double w, double h, double hex = 0x20242c)
        {
            var m = new Mesh(new PlaneGeometry(w, h), new MeshLambertMaterial { map = PaintTexture(text, hex, w / h), transparent = true, depthWrite = false });
            m.userData["letters"] = true;
            return m;
        }
        /// A flat puddle, lying on the floor.
        internal static Mesh Puddle(double r, double hex, double opacity)
        {
            var m = new Mesh(new CircleGeometry(r, 18).RotateX(-H), new MeshBasicMaterial { color = hex, transparent = true, opacity = opacity, depthWrite = false });
            m.position.y = 0.014;
            return m;
        }
        /// One plastic flamingo on its wire legs, `at` with a turn.
        internal static void Bird(PartKit k, Material pink, double x, double y, double z, double turn)
        {
            double s = Math.Sin(turn);
            double c = Math.Cos(turn);
            (double, double, double) On(double dx, double dy, double dz) => (x + dx * c + dz * s, y + dy, z - dx * s + dz * c);
            k.Add(pink, new SphereGeometry(0.17, 5, 3).Scale(0.75, 0.75, 1.25), On(0, 0.6, 0), (0, turn, 0));
            k.Add(pink, new CylinderGeometry(0.025, 0.04, 0.42, 4, 1, true), On(0, 0.82, 0.2), (0.35, turn, 0));
            k.Add(pink, new SphereGeometry(0.065, 4, 3), On(0, 1.03, 0.29));
            k.Box(DARK, (0.03, 0.03, 0.09), On(0, 1.0, 0.37), (0.6, turn, 0));
            k.Box(STEEL, (0.012, 0.5, 0.012), On(0.04, 0.25, 0));
            k.Box(STEEL, (0.012, 0.5, 0.012), On(-0.04, 0.25, 0));
        }
        /// How the flock moves: shoved together, over like dominoes, and up again (s, m).
        internal static readonly FLOCK FLOCK = new FLOCK { shove = 0.7, squeeze = 0.6, wave = 1.1, fall = 0.34, rise = 0.45, gap = 0.25, lie = 1.48 };
        internal static double Smooth(double k)
        {
            double t = Math.Max(0, Math.Min(1, k));
            return t * t * (3 - 2 * t);
        }
        internal static SetView Flock(double n, double w, double d)
        {
            var one = new PartKit();
            Bird(one, Paint(0xf06aa0, 0.22), 0, 0, 0, 0);
            var group = new Group();
            group.name = "set:flamingoFlock";
            // Every bird is the same bird, so the whole lawn is three draws however they stand.
            var parts = Js.As<Mesh>(one.Build("bird").children).Map(m =>
                {
                    var all = new InstancedMesh(m.geometry, m.material, n);
                    all.castShadow = true;
                    all.receiveShadow = true;
                    all.frustumCulled = false;
                    group.Add(all);
                    return all;
            });
            double cols = Math.Ceiling(Math.Sqrt((n * w) / d));
            double rows = Math.Ceiling(n / cols);
            double side = Math.Ceiling(Math.Sqrt(n));
            var spots = Js.From(n, (_, i) => (new Spot { x = (((i % cols) + 0.5) / cols - 0.5) * w + 0.3 * Math.Sin(i * 12.7),
                z = ((Math.Floor(i / cols) + 0.5) / rows - 0.5) * d + 0.25 * Math.Sin(i * 7.3 + 1), turn = 0.6 * Math.Sin(i * 3.1),
                // Shoulder to shoulder, and there is always one the wrong way round.
                tx = ((i % side) - (side - 1) / 2) * FLOCK.gap, tz = (Math.Floor(i / side) - (Math.Ceiling(n / side) - 1) / 2) * FLOCK.gap * 1.15,
                    tturn = i == n - Math.Ceiling(side / 2) ? Math.PI : 0.12 * Math.Sin(i * 5.3) }));
            var m2 = new Matrix4();
            var at = new Vector3();
            var turn = new Quaternion();
            var e = new Euler();
            var size = new Vector3(1, 1, 1);
            var drawn = "";
            void Update(string set, double since)
            {
                double s = set == "down" || set == "tight" ? Math.Min(since, 4) : 0;
                var key = $"{set}:{Js.Str(s)}";
                if (key == drawn)
                    return;
                drawn = key;
                spots.ForEach((b, i) =>
                    {
                        var (x, z, ry, over) = (b.x, b.z, b.turn, 0.0);
                        double q = 1 - (1 - FLOCK.squeeze) * (set == "down" ? Smooth(s / FLOCK.shove) : 1);
                        double wait = (b.x / w + 0.5) * FLOCK.wave;
                        if (set == "down")
                        {
                            (x, z) = (b.x * q, b.z * q);
                            double k = Math.Max(0, Math.Min(1, (s - FLOCK.shove - wait) / FLOCK.fall));
                            over = k * k;
                        }
                        else if (set == "tight")
                        {
                            double k = Smooth((s - wait * 0.7) / FLOCK.rise);
                            x = b.x * q + (b.tx - b.x * q) * k;
                            z = b.z * q + (b.tz - b.z * q) * k;
                            ry = b.turn + (b.tturn - b.turn) * k;
                            over = 1 - k;
                        }
                        double lean = over * (FLOCK.lie + 0.06 * Math.Sin(i * 9.1));
                        // On its side it lies on its belly, not in the lawn.
                        at.Set(x, 0.135 * Math.Sin(lean), z);
                        turn.SetFromEuler(e.Set(0, ry + over * 0.5 * Math.Sin(i * 4.7), -lean, "ZYX"));
                        m2.Compose(at, turn, size);
                        foreach (var q2 in parts)
                            q2.SetMatrixAt(i, m2);
                });
                foreach (var q in parts)
                    q.instanceMatrix.needsUpdate = true;
            }
            Update(null, 0);
            return new SetView { group = group, update = (a, b, ___) => Update(a, b) };
        }
        internal static SetView Suit(double hex, double shirt, bool floating)
        {
            var k = new PartKit().Box(hex, (0.5, 0.05, 0.6), (0, 0.03, 0)).Box(hex, (0.14, 0.05, 0.55), (0.38, 0.03, 0.02), (0, 0.5, 0)).Box(hex, (0.14, 0.05, 0.55),
                (-0.38, 0.03, 0.02), (0, -0.6, 0)).Box(shirt, (0.12, 0.054, 0.26), (0, 0.034, -0.16)).Box(hex, (0.18, 0.05, 0.8), (0.14, 0.025, 0.78), (0, 0.12, 0)).Box(hex,
                (0.18, 0.05, 0.8), (-0.16, 0.025, 0.76), (0, -0.25, 0));
            var group = k.Build($"set:{(floating ? "float" : "down")}");
            return new SetView { group = group, update = (_s, _since, t) =>
                {
                    group.children.ForEach(m => m.position.y = 0.012 * (1 + Math.Sin(t * 1.3)));
                } };
        }
        public static readonly Table<Func<Table<object>, SetView>> ODDBALL_PIECES = new Table<Func<Table<object>, SetView>> {
            // Guy's table: store cookies on foil with the price sticker still on, and a jar of dollars.
            ["cookieTable"] = p =>
            {
                PartKit k = Js.Truthy(p["loose"]) ? new PartKit() : Table(0xb8402e, 1.2, 0.6);
                k.Box(STEEL, (0.56, 0.02, 0.38), (-0.12, 0.75, 0));
                for (var i = 0; i < 12; i++)
                    k.Tube(0xb87a3a, (0.05, 0.055, 0.022), (-0.33 + (i % 4) * 0.14, 0.77, -0.12 + Math.Floor((double)i / 4) * 0.12));
                k.Box(STEEL, (0.3, 0.012, 0.36), (0.05, 0.8, -0.03), (0, 0.1, 0.25));
                k.Box(0xf08a24, (0.1, 0.03, 0.008), (-0.3, 0.755, 0.194));
                k.Tube(0xcfe0e4, (0.07, 0.07, 0.17), (0.42, 0.825, 0.02));
                k.Box(0x5a8a58, (0.08, 0.09, 0.05), (0.42, 0.89, 0.02), (0.2, 0.4, 0.2));
                return Lowered(k.Build("set:cookieTable"), p);
            },
            // Delphine's table: a cake with slices out, lemon bars, the brownies, and the cash box.
            ["churchTable"] = p =>
            {
                PartKit k = Js.Truthy(p["loose"]) ? new PartKit() : Table(PAPER, 1.7, 0.7);
                k.Tube(0xf0d8e0, (0.17, 0.17, 0.13), (-0.55, 0.81, 0.02), null, 16);
                k.Box(0x5a3420, (0.17, 0.115, 0.015), (-0.47, 0.805, 0.03), (0, 0.4, 0));
                k.Box(STEEL, (0.42, 0.018, 0.28), (-0.08, 0.75, 0.02));
                k.Box(0xf0cc48, (0.38, 0.035, 0.24), (-0.08, 0.772, 0.02));
                k.Box(STEEL, (0.38, 0.018, 0.3), (0.38, 0.75, 0.05));
                for (var i = 0; i < 6; i++)
                    k.Box(0x5a3420, (0.09, 0.045, 0.1), (0.26 + (i % 3) * 0.12, 0.78, -0.02 + Math.Floor((double)i / 3) * 0.13));
                k.Box(0x3a7a58, (0.24, 0.12, 0.17), (0.7, 0.8, -0.02));
                return Lowered(k.Build("set:churchTable"), p);
            },
            // A handful of raisins on the grass.
            ["raisins"] = _ =>
            {
                var k = new PartKit();
                for (var i = 0; i < 26; i++)
                {
                    double a = i * 2.4;
                    double r = 0.05 * Math.Sqrt(i);
                    k.Box(0x3a1c24, (0.028, 0.02, 0.022), (Math.Cos(a) * r, 0.012, Math.Sin(a) * r), (0, a, 0));
                }
                return k.Build("set:raisins");
            },
            // The lobby's drop box with a leaf blower jammed in its slot. `out`: on the floor beside it.
            ["evidenceSlot"] = _ =>
            {
                var group = new PartKit().Box(0x3a5a86, (0.72, 1.24, 0.46), (0, 0.62, 0)).Box(0x1c2430, (0.56, 0.11, 0.02), (0, 0.92, 0.225)).Box(PAPER,
                    (0.6, 0.17, 0.012), (0, 1.1, 0.232)).Build("set:evidenceSlot");
                var sign = Letters("EVIDENCE", 0.56, 0.14);
                sign.position.Set(0, 1.1, 0.24);
                var blower = new PartKit().Box(0xf0c020, (0.24, 0.24, 0.3), (0, 0, 0.36)).Tube(0x24262c, (0.05, 0.065, 0.62), (0, 0, 0), (H, 0, 0)).Box(0x24262c,
                    (0.05, 0.05, 0.22), (0, 0.17, 0.36)).Build("set:evidenceSlot:blower");
                blower.position.Set(0, 0.92, 0.3);
                group.Add(blower, sign);
                return new SetView { group = group, update = (set, _, ___) =>
                    {
                        if (set == "out")
                        {
                            blower.position.Set(0.62, 0.13, 0.35);
                            blower.rotation.Set(0, 0.7, 0);
                        }
                        else
                        {
                            blower.position.Set(0, 0.92, 0.3);
                            blower.rotation.Set(0.1, 0, 0);
                        }
                    } };
            },
            // Rod in a stand with the line over the side, bucket, a wet left shoe. `caught`: the right one.
            ["pierGear"] = _ =>
            {
                var group = new PartKit().Box(0x5a4632, (0.05, 0.5, 0.05), (0, 0.25, 0.1)).Tube(0x5a4632, (0.008, 0.016, 2.3), (0, 1.25, 0.72), (0.72, 0, 0),
                    6).Tube(STEEL, (0.04, 0.04, 0.05), (0.04, 0.62, 0.18), (0, 0, H), 10).Tube(0x4a7a90, (0.15, 0.12, 0.26), (0.62, 0.13, -0.1), null, 14).Box(0x5a3c28,
                    (0.1, 0.06, 0.27), (0.62, 0.03, 0.26), (0, 0.4, 0)).Box(0x5a3c28, (0.095, 0.08, 0.12), (0.58, 0.09, 0.17), (0, 0.4, 0)).Build("set:pierGear");
                var line = new PartKit().Box(0xdde4e8, (0.004, 1, 0.004), (0, -0.5, 0)).Build("set:pierGear:line");
                line.position.Set(0, 2.1, 1.48);
                var shoe = new PartKit().Box(0x5a3c28, (0.1, 0.27, 0.07), (0, -0.13, 0)).Box(0x5a3c28, (0.095, 0.12, 0.11), (0, -0.05, 0.05)).Build("set:pierGear:shoe");
                shoe.position.Set(0, 1.4, 1.48);
                group.Add(line, shoe);
                return new SetView { group = group, update = (set, since, t) =>
                    {
                        double up = set == "caught" ? Math.Min(1, since / 3) : 0;
                        shoe.visible = up > 0;
                        shoe.position.y = 0.55 + 0.85 * up;
                        line.scale.y = up != 0 ? 2.1 - shoe.position.y : 2.1;
                        shoe.rotation.y = 0.6 * Math.Sin(t * 2);
                    } };
            },
            // A low folding chair: the seat is 0.4 up.
            ["foldingChair"] = p =>
            {
                double c = Js.Number(p["color"] ?? 0x3f7a5a);
                var k = new PartKit().Box(c, (0.46, 0.025, 0.42), (0, 0.39, 0)).Box(c, (0.46, 0.4, 0.025), (0, 0.68, -0.24), (-0.2, 0, 0));
                foreach (var s in new List<double> { -1, 1 })
                {
                    k.Box(STEEL, (0.025, 0.025, 0.6), (s * 0.23, 0.2, 0), (0.72, 0, 0));
                    k.Box(STEEL, (0.025, 0.025, 0.6), (s * 0.23, 0.2, 0), (-0.72, 0, 0));
                    k.Box(STEEL, (0.025, 0.9, 0.025), (s * 0.23, 0.46, -0.24), (-0.2, 0, 0));
                }
                return k.Build("set:foldingChair");
            },
            // A rented singing machine: speaker, a lit screen, and its cord going away behind it (-z).
            ["singingMachine"] = p =>
            {
                double cord = Js.Number(p["cord"] ?? 1.3);
                var group = new PartKit().Box(0x2a1c3c, (0.46, 0.8, 0.36), (0, 0.4, 0)).Tube(0x4a4a55, (0.15, 0.15, 0.02), (0, 0.26, 0.185), (H, 0, 0),
                    16).Box(0x2a1c3c, (0.42, 0.3, 0.06), (0, 0.95, 0.02), (-0.15, 0, 0)).Add(Shine(0x4a7af0, 1.2), new BoxGeometry(0.37, 0.24, 0.01), (0, 0.953, 0.056),
                    (-0.15, 0, 0)).Box(DARK, (0.02, 0.016, cord), (0.12, 0.01, -0.15 - cord / 2), (0, 0.15, 0)).Build("set:singingMachine");
                var words = new PartKit();
                foreach (var (y, w) in new List<(double, double)> { (1.0, 0.26), (0.95, 0.3), (0.9, 0.18) })
                    words.Add(Shine(0xffffff, 1.4), new BoxGeometry(w, 0.018, 0.004), (0, y, 0.066), (-0.15, 0, 0));
                var shown = words.Build("set:singingMachine:words", false);
                group.Add(shown);
                return new SetView { group = group, update = (set, _s, t) => shown.visible = set != "off" && t % 2.4 > 0.3 };
            },
            // Peach crates stacked on their side of the truth: one says it was made in Georgia.
            ["peachStall"] = _ =>
            {
                var k = new PartKit();
                var peach = Paint(0xf0924a, 0.2);
                foreach (var (x, y, z) in new List<(double, double, double)> { (-0.62, 0, 0), (0, 0, 0), (0.62, 0, 0), (-0.31, 0.34, -0.02), (0.31, 0.34, -0.02) })
                {
                    k.Box(0xc09a62, (0.58, 0.3, 0.4), (x, y + 0.15, z));
                    k.Box(0x8a6a3c, (0.585, 0.02, 0.405), (x, y + 0.2, z));
                    if (y > 0 || x > 0.5)
                    {
                        for (var i = 0; i < 8; i++)
                            k.Add(peach, new IcosahedronGeometry(0.075, 1), (x - 0.2 + (i % 4) * 0.135, y + 0.33, z - 0.09 + Math.Floor((double)i / 4) * 0.17));
                    }
                }
                k.Box(PAPER, (1.1, 0.34, 0.025), (0, 0.94, -0.15));
                k.Box(0x8a6a3c, (0.04, 0.36, 0.03), (0.48, 0.7, -0.17));
                k.Box(0x8a6a3c, (0.04, 0.36, 0.03), (-0.48, 0.7, -0.17));
                var g = k.Build("set:peachStall");
                var local = Letters("LOCAL PEACHES", 1.0, 0.24, 0x7a2a1c);
                local.position.Set(0, 0.94, -0.13);
                var stamp = Letters("GEORGIA", 0.42, 0.1, 0x3a2a1a);
                stamp.position.Set(0, 0.08, 0.206);
                g.Add(local, stamp);
                return g;
            },
            // `n` flamingos over `w` by `d` metres of lawn, all facing more or less the street (+z). `down`: shoved together,
            // and over they go, one after the other. `tight`: stood up again shoulder to shoulder, as one ornament.
            ["flamingoFlock"] = p => Flock(Math.Min(42, Js.Number(p["n"] ?? 40)), Js.Number(p["w"] ?? 7), Js.Number(p["d"] ?? 4)),
            // The president's file, shut, with her pen on it.
            ["hoaFile"] = _ => new PartKit().Box(0xe8c878, (0.32, 0.006, 0.24), (0, 0.003, 0)).Box(PAPER, (0.3, 0.018, 0.225), (0.004, 0.015, 0)).Box(0xe8c878, (0.32, 0.006, 0.24), (0, 0.027, 0), (0, 0.04, 0)).Box(0xe890a8, (0.16, 0.003, 0.06), (-0.03, 0.0315, -0.03)).Tube(DARK, (0.006, 0.006, 0.15), (0.07, 0.037, 0.05), (H, 0.7, 0), 6).Build("set:hoaFile"),
            // A coir doormat with something rude on it, for whoever comes to the door.
            ["rudeMat"] = _ =>
            {
                var g = new PartKit().Box(0x9a7446, (0.76, 0.024, 0.46), (0, 0.012, 0)).Box(0x3a2a1c, (0.72, 0.004, 0.42), (0, 0.025, 0)).Box(0xb08a58,
                    (0.68, 0.005, 0.38), (0, 0.026, 0)).Build("set:rudeMat");
                var words = Letters("COME BACK\nWITH A WARRANT", 0.64, 0.34, 0x2a1c12);
                words.rotation.x = -H;
                words.position.y = 0.031;
                g.Add(words);
                return g;
            },
            // One flamingo, standing by itself: on a roof, by a mailbox, or in the back of a car.
            ["flamingo"] = _ =>
            {
                var k = new PartKit();
                Bird(k, Paint(0xf06aa0, 0.22), 0, 0, 0, 0);
                return k.Build("set:flamingo");
            },
            // His wedding suit, face down in the pond.
            ["floatingSuit"] = _ => Suit(0x2c3040, PAPER, true), ["floatingJeans"] = _ =>
            {
                var group = new PartKit().Box(0x3f5f94, (0.42, 0.05, 0.24), (0, 0.03, 0)).Box(0x3f5f94, (0.18, 0.05, 0.72), (0.13, 0.028, 0.44),
                    (0, 0.18, 0)).Box(0x3f5f94, (0.18, 0.05, 0.72), (-0.14, 0.028, 0.43), (0, -0.3, 0)).Add(Paint(0x7a5a3a), new SphereGeometry(0.13, 8, 5).Scale(0.8, 0.7, 1.3),
                    (0, 0.12, 0.05)).Add(Paint(0x7a5a3a), new SphereGeometry(0.065, 7, 5), (0, 0.25, 0.19)).Box(0xf0a030, (0.05, 0.02, 0.07),
                    (0, 0.24, 0.26)).Build("set:floatingJeans");
                return new SetView { group = group, update = (_s, _i, t) => group.children.ForEach(m => m.position.y = 0.01 + 0.01 * Math.Sin(t * 1.3)) };
            },
            // The duck ramp: a sanded board from the water up over the kerb (+z is up onto the grass).
            ["duckRamp"] = _ => new PartKit().Box(WOOD, (0.42, 0.03, 1.1), (0, 0.17, 0), (-0.24, 0, 0)).Box(0xc09a62, (0.42, 0.012, 0.03), (0, 0.13, -0.3), (-0.24, 0, 0)).Box(0xc09a62, (0.42, 0.012, 0.03), (0, 0.2, 0), (-0.24, 0, 0)).Box(0xc09a62, (0.42, 0.012, 0.03), (0, 0.275, 0.3), (-0.24, 0, 0)).Box(0x6a6e74, (0.3, 0.28, 0.12), (0, 0.14, 0.44)).Box(0x6a6e74, (0.2, 0.04, 0.1), (0, 0.02, -0.45)).Build("set:duckRamp"),
            // An arch of flowers and two rows of white chairs, waiting for noon.
            ["weddingArch"] = _ =>
            {
                var k = new PartKit();
                foreach (var s in new List<double> { -1, 1 })
                    k.Box(PAPER, (0.08, 2.1, 0.08), (s * 0.8, 1.05, 0));
                k.Box(PAPER, (1.7, 0.08, 0.08), (0, 2.12, 0));
                for (var i = 0; i < 15; i++)
                {
                    double x = -0.85 + ((double)i / 14) * 1.7;
                    k.Add(Paint(i % 2 != 0 ? 0xf0a8c0 : 0xf6e8b0), new IcosahedronGeometry(0.11, 0), (x, 2.16 + 0.05 * Math.Sin(i * 2), 0.04 * Math.Cos(i * 3)));
                }
                for (var r = 0; r < 2; r++)
                {
                    foreach (var x in new List<double> { -1.5, -0.95, 0.95, 1.5 })
                    {
                        double z = 1.7 + r * 0.9;
                        k.Box(PAPER, (0.4, 0.03, 0.38), (x, 0.42, z));
                        k.Box(PAPER, (0.4, 0.42, 0.03), (x, 0.66, z + 0.19));
                        foreach (var dx in new List<double> { -0.17, 0.17 })
                            k.Box(PAPER, (0.03, 0.42, 0.34), (x + dx, 0.21, z));
                    }
                }
                return k.Build("set:weddingArch");
            },
            // An empty bottle of wine, standing up.
            ["wineBottle"] = _ => new PartKit().Tube(0x2c4a30, (0.04, 0.042, 0.2), (0, 0.1, 0)).Tube(0x2c4a30, (0.014, 0.036, 0.06), (0, 0.23, 0)).Tube(0x2c4a30, (0.014, 0.014, 0.07), (0, 0.29, 0)).Tube(PAPER, (0.0425, 0.0435, 0.09), (0, 0.1, 0)).Build("set:wineBottle"),
            // Water coming out over a carpet: `more`, then `lots`.
            ["wetCarpet"] = _ =>
            {
                var group = new Group();
                group.name = "set:wetCarpet";
                var wet = Puddle(1, 0x24404a, 0.5);
                var shineOn = Puddle(0.62, WATER, 0.35);
                shineOn.position.y = 0.018;
                group.Add(wet, shineOn);
                double size = 0.35;
                return new SetView { group = group, update = (set, since, _) =>
                    {
                        double from = set == "lots" ? 0.75 : 0.35;
                        double to = set == "lots" ? 1.35 : set == "more" ? 0.75 : 0.35;
                        size = from + (to - from) * Math.Min(1, since / 5);
                        wet.scale.Set(size, 1, size);
                        shineOn.scale.Set(size, 1, size);
                    } };
            },
            // A sink that came off the wall, on its side, with its pipe and some pink gum.
            ["brokenSink"] = _ => new PartKit().Box(0xf0f0ec, (0.5, 0.16, 0.4), (0, 0.24, 0), (0, 0.3, 1.2)).Box(0xc4c8cc, (0.36, 0.02, 0.28), (-0.08, 0.27, 0), (0, 0.3, 1.2)).Tube(STEEL, (0.025, 0.025, 0.4), (0.35, 0.03, 0.12), (H, 0, 0.8)).Box(0xf08ab0, (0.12, 0.03, 0.05), (0.1, 0.02, 0.26), (0, 0.6, 0)).Build("set:brokenSink"),
            // Forty-one nights: a tall house plant called Linda, a heap of mail, and three cardboard boxes.
            ["lindaAndMail"] = _ =>
            {
                var k = new PartKit().Tube(0xb8603a, (0.17, 0.13, 0.26), (0, 0.13, 0), null, 14);
                k.Tube(0x5a4632, (0.02, 0.025, 0.5), (0, 0.5, 0));
                for (var i = 0; i < 11; i++)
                {
                    double a = i * 2.4;
                    double up = 0.45 + i * 0.055;
                    k.Box(0x3f8a48, (0.1, 0.012, 0.36), (Math.Sin(a) * 0.17, up, Math.Cos(a) * 0.17), (-0.5 + 0.05 * i, a, 0));
                }
                k.Box(0xb08a58, (0.42, 0.3, 0.34), (0.5, 0.15, -0.02), (0, 0.2, 0));
                for (var i = 0; i < 9; i++)
                    k.Box(PAPER, (0.22, 0.008, 0.11), (0.48 + 0.05 * Math.Sin(i * 3), 0.306 + i * 0.008, 0.03 * Math.Cos(i * 2)), (0, i * 0.9, 0));
                return k.Build("set:lindaAndMail");
            },
            // Corn syrup, a lot of it, on a motel floor.
            ["cornSyrup"] = _ =>
            {
                var g = new Group();
                g.name = "set:cornSyrup";
                foreach (var (x, z, r) in new List<(double, double, double)> { (0, 0, 0.62), (0.5, 0.3, 0.3), (-0.42, 0.42, 0.24), (-0.7, -0.1, 0.1), (0.8, -0.1, 0.12) })
                {
                    var p = Puddle(r, 0xa01420, 0.92);
                    p.position.Set(x, 0.014, z);
                    g.Add(p);
                }
                return g;
            },
            // A film student's camera on a tripod, its red light on, until it is set `off`.
            ["tripodCamera"] = _ =>
            {
                var k = new PartKit();
                for (var i = 0; i < 3; i++)
                {
                    double a = i * ((2 * Math.PI) / 3) + 0.5;
                    k.Box(DARK, (0.025, 1.15, 0.025), (Math.Sin(a) * 0.2, 0.56, Math.Cos(a) * 0.2), (-0.35, a, 0));
                }
                k.Box(0x34363e, (0.16, 0.15, 0.3), (0, 1.2, 0)).Tube(DARK, (0.055, 0.065, 0.12), (0, 1.2, 0.2), (H, 0, 0), 12).Tube(0x34363e, (0.05, 0.05, 0.06),
                    (0, 1.31, -0.05), (H, 0, 0), 10);
                var group = k.Build("set:tripodCamera");
                var dot = new PartKit().Add(Shine(0xff2020, 2.5), new SphereGeometry(0.018, 8, 6), (0.05, 1.25, 0.155)).Build("set:tripodCamera:dot", false);
                group.Add(dot);
                return new SetView { group = group, update = (set, _, ___) => dot.visible = set != "off" };
            },
            // Someone's whole home: the light rug, a lamp that is on, soup on a hot plate, the orange cord.
            ["unitHome"] = _ =>
            {
                var k = new PartKit().Box(0xd8cbb0, (2.2, 0.018, 1.7), (0, 0.009, 0)).Box(WOOD, (0.45, 0.42, 0.4), (0.85, 0.23, -0.4)).Tube(DARK, (0.06, 0.09, 0.3),
                    (0.85, 0.58, -0.4)).Add(Shine(0xffd890, 1.4), new CylinderGeometry(0.09, 0.17, 0.2, 12), (0.85, 0.82, -0.4)).Box(DARK, (0.3, 0.06, 0.26),
                    (-0.85, 0.05, -0.35)).Tube(STEEL, (0.12, 0.11, 0.13), (-0.85, 0.145, -0.35), null, 14).Box(0xf07818, (0.02, 0.016, 1.5), (1.2, 0.026, 0.4), (0, 0.25, 0));
                return k.Build("set:unitHome");
            },
            // A soft old armchair, seat at 0.42.
            ["armchair"] = p =>
            {
                double c = Js.Number(p["color"] ?? 0x7a4a3a);
                return new PartKit().Box(c, (0.66, 0.26, 0.6), (0, 0.29, 0.02)).Box(c, (0.8, 0.62, 0.18), (0, 0.62, -0.32), (-0.12, 0, 0)).Box(c, (0.14, 0.46, 0.66),
                    (0.4, 0.37, 0.02)).Box(c, (0.14, 0.46, 0.66), (-0.4, 0.37, 0.02)).Box(DARK, (0.72, 0.1, 0.56), (0, 0.08, 0)).Build("set:armchair");
            },
            // Four full beers for a table top: the friends who went home.
            ["fourBeers"] = _ =>
            {
                var k = new PartKit();
                foreach (var (x, z) in new List<(double, double)> { (-0.28, -0.14), (0.26, -0.16), (-0.22, 0.17), (0.29, 0.14) })
                {
                    k.Tube(0xe0a030, (0.042, 0.036, 0.13), (x, 0.065, z), null, 12);
                    k.Tube(0xf8f4e8, (0.043, 0.042, 0.025), (x, 0.14, z), null, 12);
                }
                return k.Build("set:fourBeers");
            },
            // The party's cake table: a sheet cake with a piece out, cups, and a banner across the front.
            ["leaveCake"] = _ =>
            {
                var k = Table(0x2f4a86, 1.5, 0.65);
                k.Box(PAPER, (0.7, 0.1, 0.42), (-0.25, 0.79, 0));
                k.Box(0x5a3420, (0.14, 0.09, 0.14), (0.03, 0.788, 0.16));
                for (var i = 0; i < 7; i++)
                    k.Tube(0xc8322a, (0.042, 0.03, 0.11), (0.32 + (i % 3) * 0.12, 0.795, -0.16 + Math.Floor((double)i / 3) * 0.14));
                var g = k.Build("set:leaveCake");
                var banner = Letters("HAPPY LEAVE", 1.3, 0.26, 0xf6e27a);
                banner.position.Set(0, 0.56, 0.36);
                g.Add(banner);
                return g;
            },
            // For the booth table: a shut laptop and a phone lying face up.
            ["laptopAndPhone"] = _ => new PartKit().Box(0x8a9098, (0.34, 0.022, 0.24), (0, 0.011, 0)).Box(DARK, (0.075, 0.012, 0.15), (0.29, 0.006, 0.02), (0, 0.3, 0)).Add(Shine(0x9ac4f0, 0.8), new BoxGeometry(0.062, 0.003, 0.13), (0.29, 0.0135, 0.02), (0, 0.3, 0)).Build("set:laptopAndPhone"),
            // A sheet of paper with a few words on it: taped to a wall (lift it), or lying `flat`.
            ["doorNote"] = p =>
            {
                var lines = Js.Str(p["text"] ?? "NOTICE").Cut("\n");
                var g = new PartKit().Box(PAPER, (0.36, 0.28, 0.008), (0, 0.14, 0)).Build("set:doorNote");
                lines.ForEach((l, i) =>
                    {
                        double h = Math.Min(0.1, 0.24 / lines.Count);
                        var m = Letters(l, 0.32, h);
                        m.position.Set(0, 0.14 + ((double)(lines.Count - 1) / 2 - i) * h, 0.006);
                        g.Add(m);
                });
                if (!Js.Truthy(p["flat"]))
                    return g;
                g.children.ForEach(m =>
                    {
                        m.rotation.x = -H;
                        m.position.Set(0, m.position.z + 0.004, 0.14 - m.position.y);
                });
                var turned = new Group();
                turned.Add(g);
                return turned;
            },
            // Mr. Fogg's binder, four hundred and one complaints thick, shut, with tabs.
            ["bigBinder"] = _ =>
            {
                var k = new PartKit().Box(0x1f3a5a, (0.32, 0.012, 0.36), (0, 0.006, 0)).Box(PAPER, (0.29, 0.13, 0.33), (0.005, 0.077, 0)).Box(0x1f3a5a, (0.32, 0.012, 0.36), (0, 0.15, 0));
                k.Box(0x1f3a5a, (0.014, 0.156, 0.36), (-0.16, 0.078, 0));
                for (var i = 0; i < 6; i++)
                    k.Box(new List<double> { 0xd84a3a, 0xf0c020 }[i % 2], (0.03, 0.018, 0.035), (0.16, 0.03 + i * 0.019, -0.14 + i * 0.055));
                return k.Build("set:bigBinder");
            } };
        /// For a hand, resting on its base at the origin.
        public static readonly Table<Func<Group>> ODDBALL_HOLDS = new Table<Func<Group>> { ["mic"] = () => new PartKit().Tube(DARK, (0.026, 0.02, 0.17), (0, 0.085, 0)).Add(Paint(0xb8bcc8, 0.3), new SphereGeometry(0.038, 10, 8), (0, 0.195, 0)).Build("hold:mic"), ["cookie"] = () => new PartKit().Tube(0xb87a3a, (0.07, 0.07, 0.022), (0, 0.07, 0), (H, 0, 0), 14).Box(0x3a2010, (0.018, 0.018, 0.026), (0.02, 0.09, 0)).Box(0x3a2010, (0.018, 0.018, 0.026), (-0.025, 0.06, 0)).Box(0x3a2010, (0.018, 0.018, 0.026), (0.015, 0.045, 0)).Build("hold:cookie"),
            // A bag's worth of evidence, with a bite out of it.
            ["peach"] = () => new PartKit().Add(Paint(0xf0924a, 0.2), new IcosahedronGeometry(0.055, 1), (0, 0.055, 0)).Add(Paint(0xf6d08a, 0.2), new IcosahedronGeometry(0.03, 1), (0.035, 0.07, 0.02)).Build("hold:peach"),
            // The cup he brought from home. It is a bowl.
            ["hugeMug"] = () => new PartKit().Tube(0xe8e2d0, (0.12, 0.1, 0.19), (0, 0.095, 0), null, 16).Tube(0x3a2010, (0.108, 0.108, 0.006), (0, 0.189, 0), null, 16).Box(0xe8e2d0, (0.09, 0.024, 0.03), (0.15, 0.165, 0)).Box(0xe8e2d0, (0.09, 0.024, 0.03), (0.15, 0.025, 0)).Tube(0xe8e2d0, (0.017, 0.017, 0.164), (0.19, 0.095, 0), null, 10).Build("hold:hugeMug"), ["laundryBag"] = () => new PartKit().Add(Paint(0x4a78a8), new SphereGeometry(0.24, 10, 8).Scale(1, 1.15, 0.85), (0, 0.27, 0)).Tube(0x4a78a8, (0.09, 0.05, 0.1), (0, 0.57, 0)).Box(PAPER, (0.16, 0.08, 0.01), (0, 0.28, 0.205)).Box(0x3f8a48, (0.1, 0.06, 0.05), (0.03, 0.62, 0.02), (0, 0.3, 0.4)).Build("hold:laundryBag") };
        /// Worn round the neck: Dutch's brace, for a back that is broken on paper.
        /// A foam collar, in the neck's space: a stiff ring that sits on whatever collar and shoulders are there.
        public static Group NeckBrace(BodyFit fit)
        {
            var (r, y, h) = (0.165, 0.035, 0.13);
            var spots = Js.From(16, (_, i) => (i / 16) * Math.PI * 2);
            var ring = new CylinderGeometry(r - 0.01, r + 0.005, h, 32, 5).Translate(0, y, 0.01);
            // The same way out all the way up at each side, or it would drape like a scarf.
            var outAt = spots.Map(a => Shove(fit, new List<double> { -0.4, -0.2, 0, 0.2, 0.4 }.Map(k => (Math.Sin(a) * r, y + k * h, Math.Cos(a) * r + 0.01)),
                (Math.Sin(a), 0, Math.Cos(a)), 0.008));
            double At(double a)
            {
                double f = ((a / (Math.PI * 2) + 1) % 1) * 16;
                double i = Math.Floor(f);
                return Math.Min(0.08, outAt[(int)(i % 16)] + (outAt[(int)((i + 1) % 16)] - outAt[(int)(i % 16)]) * (f - i));
            }
            var p = ring.attributes["position"];
            for (var i = 0; i < p.count; i++)
            {
                var (x, z) = (p.GetX(i), p.GetZ(i) - 0.01);
                if (Js.Hypot(x, z) < 0.01)
                    continue;
                double a = Math.Atan2(x, z);
                p.SetX(i, x + Math.Sin(a) * At(a));
                p.SetZ(i, z + 0.01 + Math.Cos(a) * At(a));
            }
            ring.ComputeVertexNormals();
            return new PartKit().Add(Paint(PAPER), ring, (0, 0, 0)).Box(0x9ab4d0, (0.1, 0.03, 0.02), (0, y, r + 0.01 + At(0))).Build("wear:neckBrace");
        }
        /// A work badge on a cord, in the chest's space: the cord lies on the body, the badge hangs in front of it.
        public static Group Lanyard(BodyFit fit)
        {
            double y = BodyFits.NECK;
            double @out = Shove(fit, Patch(0, y - 0.34, 0.2, 0.11, 0.14), (0, 0, 1), 0.012);
            var k = new PartKit();
            foreach (var s in new List<double> { -1, 1 })
                k.Add(Paint(0x2f5aa0), Strap(fit, (0.018, 0.34, 0.012), (s * 0.055, y - 0.13, 0.19), (-0.1, 0, s * 0.32)), (0, 0, 0));
            return k.Box(PAPER, (0.11, 0.14, 0.012), (0, y - 0.34, 0.206 + @out)).Box(0xd9a07a, (0.045, 0.05, 0.014), (0, y - 0.325, 0.208 + @out)).Build("wear:lanyard");
        }
    }

    public sealed class FLOCK
    {
        public double shove;
        public double squeeze;
        public double wave;
        public double fall;
        public double rise;
        public double gap;
        public double lie;
    }

    public sealed class Spot
    {
        public double x;
        public double z;
        public double turn;
        // Shoulder to shoulder, and there is always one the wrong way round.
        public double tx;
        public double tz;
        public double tturn;
    }

}
