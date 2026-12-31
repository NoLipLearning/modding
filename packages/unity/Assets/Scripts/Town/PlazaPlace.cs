using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using Shape = PaidLeave.Three.Shape;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.StreetKit;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.TicketPlace;

namespace PaidLeave.Town
{
    public static partial class PlazaPlace
    {
        internal static Vector3 V(double x, double y, double z) => new Vector3(x, y, z);
        internal static double Num(object v, double @or) => ((v is double) ? ((double)v) : @or);
        internal static double Jit(double i, double k)
        {
            double v = V8.Sin(i * 73.3 + k * 191.9) * 43758.5453;
            return v - Math.Floor(v);
        }
        internal static readonly double H = Math.PI / 2;
        internal static readonly double WHITE = 0xe4e2da;
        internal static readonly (double, double, double, double) STUCCO = (0xd8d0c0, 0xb39a80, 0xe0dccf, 0xc7a98a);
        internal static readonly double BRICK = 0x8a7058;
        internal static readonly double BLUE = 0x2f64a8;
        internal static readonly double GLASS = 0x24384a;
        internal static readonly double FRAME = 0x3a3e44;
        internal static readonly (double, double, double) HEDGE = (0x2c4526, 0x35502d, 0x4d3029);
        /// The shops, 12 m each, from +z to -z. All made up.
        internal static readonly List<List<string>> SHOPS = new List<List<string>> { new List<string> { "PIZZA ADJACENT", "#fff4dc", "#a8322a" },
            new List<string> { "MARKDOWN MANOR", "#ffffff", "#234f94" }, new List<string> { "NAILS & NOTARY", "#f7e6ee", "#7c3a66" },
            new List<string> { "MATTRESS REGRET", "#fff2c4", "#1f6a5c" }, new List<string> { "DOLLAR-ISH", "#fff6d0", "#2c7a3a" },
            new List<string> { "TAX PREP & TANNING", "#fff0d8", "#9a5a1c" }, new List<string> { "VAPE CATHEDRAL", "#e8dcff", "#4a3a86" },
            new List<string> { "SECOND-BEST BUY-IT", "#ffffff", "#37424f" } };
        internal static readonly List<string> POSTERS = new List<string> { "CLEARANCE", "EVERYTHING\nMUST GO", "2 FOR 1.75", "NOW\nHIRING", "SALE\n(AGAIN)" };
        /// Every sign and poster of the row on one picture (pixels), so all of them are one draw.
        internal static readonly double SW = 2048;
        internal static readonly double SH = 1088;
        internal static readonly List<PIECES> PIECES = Js.Cat<PIECES>(SHOPS.Map((s, i) => (new PIECES { s = s, x = 0, y = i * 136, w = 1024, h = 135 })),
            POSTERS.Map((p, i) => (new PIECES { s = new List<string> { p, "#ffffff", "#2f64a8" }, x = 1030 + (i % 2) * 410, y = (i / 2) * 340, w = 400, h = 331 })));
        internal static readonly List<SHEET> SHEET = PIECES.Map(a_ =>
            {
                var x = a_.x;
                var y = a_.y;
                var w = a_.w;
                var h = a_.h;
                return (new SHEET { u = x / SW, v = y / SH, du = w / SW, dv = h / SH });
        });
        internal static Material SignSheet()
        {
            var map = Tex("plaza signs", SW, SH, 0, c =>
                {
                    foreach (var each_ in PIECES)
                    {
                        var s = each_.s;
                        var x = each_.x;
                        var y = each_.y;
                        var w = each_.w;
                        var h = each_.h;
                        c.Save();
                        c.Translate(x, y);
                        DrawSign(c, s[0], s[1], s[2], w, h);
                        c.Restore();
                    }
            });
            return Toon(0xffffff, map != null ? new ToonOpts { raw = true, map = map } : new ToonOpts());
        }
        internal static Group Stores()
        {
            var b = new Batch();
            var faces = SignSheet();
            void Sign(double which, double w, double h, double x, double y, double z)
            {
                var it_1 = SHEET[(int)which];
                var u = it_1.u;
                var v = it_1.v;
                var du = it_1.du;
                var dv = it_1.dv;
                var geo = new PlaneGeometry(w, h);
                var uv = geo.GetAttribute("uv");
                for (var i = 0; i < uv.count; i++)
                    uv.SetXY(i, u + uv.GetX(i) * du, 1 - v - (1 - uv.GetY(i)) * dv);
                b.Add(faces, geo, x, y, z, new AddOptions { ry = H });
            }
            SHOPS.ForEach((_, i) =>
                {
                    double z = 42 - i * 12;
                    var tall = i % 3 == 1;
                    double top = tall ? 7.4 : 6.2;
                    double wall = i % 2 != 0 ? BRICK : Js.Of(STUCCO, (int)(i % 4));
                    b.Box(Toon(wall), 11.9, 5.4, 12, -6, 2.7, z);
                    // The parapet: white, with a cap, higher over every third shop.
                    b.Box(Toon(WHITE), 11.9, top - 5.4, 12, -6, 5.4 + (top - 5.4) / 2, z);
                    b.Box(Toon(0xc4c0b4), 12.2, 0.16, 12.04, -5.95, top + 0.08, z);
                    b.Box(Toon(BLUE), 0.08, 0.22, 12, 0, 5.4, z);
                    if (tall)
                    {
                        // A gable on the front with the sign in it.
                        b.Add(Toon(WHITE), new ExtrudeGeometry(new Shape(new List<Vector2> { new Vector2(-4.4, 0), new Vector2(4.4, 0), new Vector2(0, 2.1) }),
                            new ExtrudeOptions { depth = 0.5, bevelEnabled = false }), -0.35, top, z, new AddOptions { ry = H });
                    }
                    Sign(i, 7.6, 1.0, 0.16, tall ? 6.35 : 4.72, z);
                    // Glass fronts either side of a double door, brick below, posters in the windows.
                    b.Box(Toon(0x6a5a4c), 0.16, 0.5, 11.2, 0.04, 0.25, z);
                    foreach (var s in new List<double> { -1, 1 })
                    {
                        b.Box(Toon(GLASS), 0.1, 2.2, 4.1, 0.05, 1.6, z + s * 3.4);
                        foreach (var k in new List<double> { -2.05, 0, 2.05 })
                            b.Box(Toon(FRAME), 0.14, 2.3, 0.08, 0.06, 1.62, z + s * 3.4 + k);
                        b.Box(Toon(FRAME), 0.14, 0.08, 4.2, 0.06, 2.74, z + s * 3.4);
                        double poster = (i * 2 + (s > 0 ? 1 : 0)) % POSTERS.Count;
                        Sign(SHOPS.Count + poster, 1.45, 1.2, 0.13, 1.7, z + s * 3.4 + s * 1.02);
                    }
                    b.Box(Toon(GLASS), 0.1, 2.45, 2.1, 0.06, 1.24, z);
                    foreach (var k in new List<double> { -1.08, 0, 1.08 })
                        b.Box(Toon(FRAME), 0.16, 2.55, 0.1, 0.07, 1.28, z + k);
                    b.Box(Toon(0xb8bcc0), 0.06, 0.5, 0.05, 0.18, 1.15, z + 0.16);
                    b.Box(Toon(0xb8bcc0), 0.06, 0.5, 0.05, 0.18, 1.15, z - 0.16);
                    // The awning's posts.
                    foreach (var k in new List<double> { -5.6, 0.0 })
                        b.Box(Toon(WHITE), 0.22, 3, 0.22, 2.05, 1.5, z + k - (k != 0 ? 0 : 0));
            });
            // One sloped metal awning over the whole row, ribbed.
            var metal = Toon(BLUE);
            var (z0, z1) = ((double)(-48), 48.0);
            b.Add(metal, QuadGeo(V(0, 3.72, z1), V(0, 3.72, z0), V(2.2, 2.98, z0), V(2.2, 2.98, z1), V(0.32, 0.95, 0)), 0, 0, 0);
            b.Add(Toon(0xd6d8da), QuadGeo(V(0, 3.62, z0), V(0, 3.62, z1), V(2.2, 2.9, z1), V(2.2, 2.9, z0), V(-0.3, -0.95, 0)), 0, 0, 0);
            b.Box(Toon(WHITE), 0.1, 0.22, 96, 2.2, 2.92, 0);
            var rib = Toon(0x24508a);
            for (double z = z0 + 0.6; z < z1; z += 1.2)
                b.Add(rib, new BoxGeometry(2.3, 0.05, 0.06), 1.1, 3.385, z, new AddOptions { rz = -0.324 });
            return Done(b, "plazaStores");
        }
        /// A painted word on the ground, reading for somebody coming from +z or, `ry` turned, another way.
        internal static void Painted(Group g, string text, double w, double d, double x, double z, double ry)
        {
            if (false)
                return;
            var c = new Page();
            c.width = 512;
            c.height = Js.Round((512 * d) / w);
            var k = c.GetContext();
            k.fillStyle = "#d9b43a";
            k.textAlign = "center";
            k.textBaseline = "middle";
            k.font = $"900 {Js.Str(c.height * 0.95)}px \"Arial Black\", Impact, sans-serif";
            k.FillText(text, 256, c.height * 0.54, 500);
            var map = new CanvasTexture(c);
            map.srgb = true;
            map.anisotropy = 8;
            var m = new Mesh(new PlaneGeometry(w, d).RotateX(-H).RotateY(ry), Flat(0xffffff, 5, new ToonOpts { map = map, alphaTest = 0.4, raw = true }));
            m.position.Set(x, 0.012, z);
            m.renderOrder = -54;
            g.Add(m);
        }
        internal static Group Lot()
        {
            var b = new Batch();
            var paint = Flat(0xd9d8d0, 4);
            var yellow = Flat(0xd2a92e, 4);
            void MakeLine(Material mat, double w, double d, double x, double z, double ry = 0) => b.Add(mat, new PlaneGeometry(w, d).RotateX(-H), x, 0.01, z, new AddOptions { ry = ry });
            // The kerb by the shops, and the fire lane's edge.
            MakeLine(yellow, 0.2, 152, -7.9, -14);
            MakeLine(yellow, 0.12, 152, -0.4, -14);
            // Three double rows of stalls: lines across, one down the middle.
            foreach (var (mid, half) in new List<(double, double)> { (-10.8, 5.3), (-29.8, 5.3), (12.2, 5.4), (-50, 2.7) })
            {
                for (var i = 0; i <= 12; i++)
                    MakeLine(paint, 0.1, half * 2, 3.45 + i * 3.15, mid);
                if (half > 3)
                    MakeLine(paint, 37.9, 0.1, 22.35, mid);
            }
            // Arrows down the lanes, one way and the other.
            void Arrow(double x, double z, double ry)
            {
                var s = new Shape(new List<(double, double)> { (-0.13, -1.3), (0.13, -1.3), (0.13, 0.3), (0.5, 0.3), (0, 1.3), (-0.5, 0.3), (-0.13, 0.3) }.Map(a_ =>
                    {
                        var (p, q) = a_;
                        return new Vector2(p, q);
                }));
                b.Add(paint, new ShapeGeometry(s).RotateX(-H), x, 0.01, z, new AddOptions { ry = ry });
            }
            foreach (var (x, z, ry) in new List<(double, double, double)> { (-2.3, -2, 0), (-5.9, -12, 0), (-2.3, -27, Math.PI), (8, -18.4, H), (18, -22, -H),
                (30, -18.4, H), (7, 1.4, H), (26, -1.4, -H), (-5.9, 14, 0) })
                Arrow(x, z, ry);
            // A crossing from the lot to the shops.
            for (var i = 0; i < 6; i++)
                MakeLine(paint, 0.55, 3.2, -7.1 + i * 1.15, -20.4);
            // Oil where cars stand, tar where it cracked.
            var oil = Flat(0x222120, 2);
            var tar = Flat(0x1d1c1b, 3);
            for (var i = 0; i < 26; i++)
                b.Add(oil, Patch(0.7 + Jit(i, 1), 0.6 + Jit(i, 2) * 0.9, i, 0.5, 14), 5 + ((i * 3.15) % 37), 0.008,
                    new List<double> { -8.6, -13, -27.4, -32.4, 9.8, 14.6 }[i % 6] + Jit(i, 3), new AddOptions { ry = i });
            for (var i = 0; i < 30; i++)
            {
                // A crack wanders: short pieces end to end.
                double x = -6 + Jit(i, 11) * 46;
                double z = -56 + Jit(i, 12) * 76;
                double a = Jit(i, 13) * Math.PI * 2;
                for (var k = 0; k < 7; k++)
                {
                    double l = 0.5 + Jit(i * 7 + k, 14) * 0.9;
                    MakeLine(tar, 0.045, l + 0.03, x + (Math.Sin(a) * l) / 2, z + (Math.Cos(a) * l) / 2, a);
                    x += Math.Sin(a) * l;
                    z += Math.Cos(a) * l;
                    a += (Jit(i * 7 + k, 15) - 0.5) * 1.3;
                }
            }
            // Past the lot: grass, a hedge, trees, and the water tower over them.
            var grass = Flat(0x6f8a48, 1);
            foreach (var (w, d, x, z) in new List<(double, double, double, double)> { (60, 170, 78, -14), (90, 40, 20, 54), (90, 40, 20, -84) })
                b.Add(grass, new PlaneGeometry(w, d).RotateX(-H), x, 0.006, z);
            var g = Ground(Done(b, "plazaGround"));
            Painted(g, "FIRE LANE", 5.4, 1.1, -7.15, 8, H);
            Painted(g, "FIRE LANE", 5.4, 1.1, -7.15, -10, H);
            Painted(g, "FIRE LANE", 5.4, 1.1, -7.15, -34, H);
            var far = new Batch();
            for (var i = 0; i < 44; i++)
            {
                double side = i % 3;
                double along = Jit(i, 21);
                var (x, z) = side == 0 ? new List<double> { 50 + Jit(i, 22) * 16, -62 + along * 100 } : side == 1 ? new List<double> { -6 + along * 54,
                    36 + Jit(i, 22) * 12 } : new List<double> { -6 + along * 54, -66 - Jit(i, 22) * 12 };
                AddTree(far, x, z, 1.1 + Jit(i, 23) * 0.9, Jit(i, 24));
            }
            for (var i = 0; i < 14; i++)
            {
                double h = 1 + Jit(i, 25) * 0.3;
                far.Box(Toon(Js.Of(HEDGE, i % 2)), 1.3, h, 6.6, 47, h / 2, -58 + i * 6.7);
            }
            var steel = Toon(0xc9d2d8);
            var (tx, tz) = (66.0, (double)(-92));
            for (var i = 0; i < 6; i++)
            {
                double a = ((double)i / 6) * Math.PI * 2;
                far.Add(steel, new CylinderGeometry(0.35, 0.45, 26, 6), tx + Math.Cos(a) * 5, 13, tz + Math.Sin(a) * 5);
            }
            far.Add(steel, new CylinderGeometry(1.1, 1.1, 26, 8), tx, 13, tz);
            far.Add(steel, new SphereGeometry(8, 18, 12).Scale(1, 0.72, 1), tx, 30, tz);
            far.Add(Toon(BLUE), new CylinderGeometry(8.05, 8.05, 1.1, 18), tx, 30, tz);
            // The other shops across the road, only their shapes.
            for (var i = 0; i < 5; i++)
            {
                double h = 4 + Jit(i, 31) * 2;
                far.Box(Toon(Js.Of(STUCCO, i % 4)), 16, h, 18, 86, h / 2, -70 + i * 26);
            }
            g.Add(Done(far, "plazaFar"));
            return g;
        }
        internal static Group Island(Table<object> p)
        {
            var b = new Batch();
            double len = Num(p["len"], 11);
            double seed = len * 1.7;
            // A kerb with round ends, bark chips, a clipped hedge that is mostly green and partly not, one tree.
            Shape Oval(double w, double l)
            {
                double r = w / 2;
                var s = new Shape();
                s.Absarc(0, l / 2 - r, r, 0, Math.PI);
                s.Absarc(0, -l / 2 + r, r, Math.PI, Math.PI * 2);
                return s;
            }
            BufferGeometry Lay(double w, double l, double h) => new ExtrudeGeometry(Oval(w, l), new ExtrudeOptions { depth = h, bevelEnabled = false, curveSegments = 8 }).RotateX(-H);
            b.Add(Toon(0xb8b4aa), Lay(2.5, len, 0.14), 0, 0, 0);
            b.Add(Toon(0x584436), Lay(2.16, len - 0.34, 0.17), 0, 0, 0);
            double n = Js.Round((len - 3.6) / 0.8);
            for (var i = 0; i < n; i++)
            {
                double z = -len / 2 + 2.6 + i * 0.8 + 0.1;
                double hex = Js.Of(HEDGE, Jit(i, seed) > 0.74 ? 2 : i % 2);
                double r = 0.66 + Jit(i, seed + 1) * 0.12;
                b.Add(Toon(hex), new IcosahedronGeometry(r, 1).Scale(1.12, 0.78, 0.95), (Jit(i, seed + 2) - 0.5) * 0.24, 0.58, z, new AddOptions { ry = i });
            }
            AddTree(b, 0, -len / 2 + 1, 0.8, Jit(3, seed), 0.15);
            return Done(b, "plazaIsland");
        }
        internal static Group Lamp()
        {
            var b = new Batch();
            var dark = Toon(0x33363c);
            b.Add(Toon(0xb8b4aa), new CylinderGeometry(0.32, 0.36, 0.8, 12), 0, 0.4, 0);
            b.Add(Toon(0xd2a92e), new CylinderGeometry(0.335, 0.345, 0.2, 12), 0, 0.62, 0);
            b.Add(dark, new CylinderGeometry(0.07, 0.1, 8.4, 8), 0, 5, 0);
            foreach (var s in new List<double> { -1, 1 })
            {
                b.Box(dark, 1.2, 0.08, 0.08, s * 0.6, 9.1, 0);
                b.Box(dark, 0.7, 0.14, 0.36, s * 1.35, 9.08, 0);
                b.Box(Toon(0xf2efe0), 0.56, 0.03, 0.28, s * 1.35, 9, 0);
            }
            return Done(b, "plazaLamp");
        }
        public static readonly Table<Func<Table<object>, SetView>> PLAZA_PIECES = new Table<Func<Table<object>,
            SetView>> { ["plazaGround"] = _ => Lot(), ["plazaStores"] = _ => Stores(), ["plazaIsland"] = a => Island(a), ["plazaLamp"] = _ => Lamp() };
    }

    public sealed class PIECES
    {
        public List<string> s;
        public double x;
        public double y;
        public double w;
        public double h;
    }

    public sealed class SHEET
    {
        public double u;
        public double v;
        public double du;
        public double dv;
    }

    public sealed class PlazaPlaceThing
    {
        public bool? raw;
        public Texture map;
    }

}
