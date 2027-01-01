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

    /// What an officer puts on for a riot, over the ordinary uniform: helmet with a visor, shell armor, arm and shin guards, a clear shield on the left
    /// arm, and far more pepper spray than anybody signed for. The department rents all of it. Each piece is a name for `Carry.Wear`, for any call.
    public static class RiotGear
    {
        /// In the order it goes on.
        public static readonly string[] ALL = { "riotArmor", "riotLegs", "riotArms", "riotHelmet", "riotShield" };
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
            k.Add(Paint(EDGE), new TorusGeometry(0.178, 0.011, 6, 24, Math.PI).Scale(1, 1.1, 1), (0, 0.236, 0), (H, 0, 0));
            k.Add(shell, new TorusGeometry(0.17, 0.014, 6, 20, Math.PI).Scale(1.08, 1, 1), (0, 0.232, -0.008), (0, H, 0));
            // Somebody taped a camera on it, in case this goes well.
            k.Box(0x1c1c20, (0.045, 0.045, 0.06), (0.075, 0.405, 0.045), (0, 0, -0.3));
            k.Add(Paint(0x10141c), new CylinderGeometry(0.014, 0.014, 0.012, 12), (0.075, 0.405, 0.08), (H, 0, 0));
            k.Box(0xc9ced6, (0.11, 0.008, 0.03), (0.07, 0.389, 0.03), (0, 0, -0.35));
            var g = k.Build("wear:riotHelmet");
            var visor = new Mesh(new CylinderGeometry(0.19, 0.198, 0.2, 24, 3, true, -H * 0.86, H * 1.72).Scale(1, 1, 1.07), Clear(0.24)) { castShadow = false, receiveShadow = false, renderOrder = 3 };
            At(g, visor, 0, 0.142, 0.012);
            var lip = new Mesh(new CylinderGeometry(0.2, 0.2, 0.012, 24, 1, true, -H * 0.86, H * 1.72).Scale(1, 1, 1.07), Toon(EDGE, new ToonOpts { side = Side.Double }));
            At(g, lip, 0, 0.044, 0.012);
            At(g, Label("PLPD", "#f2c500", "#232a3a", 0.12, 0.04), 0, 0.292, 0.187, -0.42);
            At(g, Label(OWNER, "#c22a20", "#f2efe6", 0.13, 0.054), 0, 0.275, -0.201, 0.2, Math.PI, 0.06);
            return g;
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
                k.Add(Paint(STRAP), new CapsuleGeometry(0.014, way.Length(), 4, 8), ((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), (e.x, e.y, e.z));
            }
            // Zip ties on the belt, enough for a wedding.
            for (var i = 0; i < 5; i++) k.Add(Paint(WHITE), new TorusGeometry(0.05 + i * 0.003, 0.004, 4, 16), (0.235 + i * 0.003, 0.05, -back + 0.01 - i * 0.004), (0.1 * i, 0.4 - i * 0.1, 0.2 * i));
            var g = k.Build("wear:riotArmor");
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
        /// Keeps the shield upright and facing ahead, whatever the arm is doing. `yaw`: which way its owner faces.
        public static void Steady(Carry carry, double yaw)
        {
            foreach (var g in carry.Worn)
            {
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
