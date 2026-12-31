using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.DataCenterPlace;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.TicketPlace;

namespace PaidLeave.Town
{
    /// Everything thirteen metres down: the lot, the fence, the road, the lake that was, the pool that was, the town.
    /// Flat layers of ground as one mesh: painted one after the other, the higher `lift` later, each in the colour of its
    /// corners. Eleven colours used to be eleven drawings.
    public class Layers
    {
        internal List<All> all = new List<All>();
        public void Add(double hex, double lift, BufferGeometry from, double x, double y, double z)
        {
            var geo = (from.index != null ? from.ToNonIndexed() : from).Translate(x, y, z);
            var c = Flat(hex, lift) as MeshToonMaterial;
            double n = geo.attributes["position"].count;
            var col = new float[(int)(n * 3)];
            for (var i = 0; i < n; i++)
                c.color.ToArray(col, i * 3);
            geo.SetAttribute("color", new BufferAttribute(col, 3));
            this.all.Push(new All { lift = lift, geo = geo });
        }
        public Group Done()
        {
            var g = new Group();
            var geos = this.all.Sorted((a, b) => a.lift - b.lift).Map(l => l.geo);
            var mat = Flat(0xffffff, 0, new ToonOpts { raw = true, vertexColors = true });
            var m = new Mesh(BufferGeometry.Merge(geos), mat);
            m.renderOrder = Js.Number(mat.userData.Get("order"));
            g.Add(m);
            return Ground(g);
        }
    }

    public static partial class DataCenterPlace
    {
        internal static double Num(object v, double @or) => ((v is double) ? ((double)v) : @or);
        internal static double Jit(double i, double k)
        {
            double v = V8.Sin(i * 91.7 + k * 211.3) * 43758.5453;
            return v - Math.Floor(v);
        }
        internal static readonly double H = Math.PI / 2;
        public static readonly double LOW = -13;
        internal static readonly double HW = 32;
        internal static readonly double HD = 22;
        /// Greys have the same red, green and blue: anything else turns blue or brown in this light.
        internal static readonly double WALL = 0x4a4a4a;
        internal static readonly double WALL_DEEP = 0x3a3a3a;
        internal static readonly double SEAM = 0x2c2c2c;
        internal static readonly double CAP = 0x6c6c6c;
        internal static readonly double STEEL = 0xb4b4b4;
        internal static readonly double DARK = 0x222222;
        internal static readonly double ROOF = 0x6e6e6e;
        internal static readonly double GREEN = 0x3c6e3e;
        internal static readonly double GREEN_DEEP = 0x2a4f2d;
        internal static readonly double YELLOW = 0xe0b02c;
        internal static readonly double TANK = 0xd9dee0;
        /// A sign on a flat board, facing the way `ry` turns it (0 is +z).
        internal static void Board(Batch b, string text, string ink, string back, double w, double h, (double, double, double) at, double ry = 0, double px = 1024)
        {
            b.Add(SignMat(text, ink, back, px, Js.Round((px * h) / w)), new PlaneGeometry(w, h), at.Item1, at.Item2, at.Item3, new AddOptions { ry = ry });
        }
        /// Words painted straight on, no board and no frame: one picture, a row of `h` for each text, the first on top.
        internal static Material Painted(List<string> texts, string ink, double w, double h)
        {
            var map = Tex($"paint {texts.Join("|")} {ink}", w, h * texts.Count, 0, c =>
                {
                    c.ClearRect(0, 0, w, h * texts.Count);
                    texts.ForEach((text, row) =>
                        {
                            var lines = text.Cut("\n");
                            double size = (h * 0.8) / lines.Count;
                            string Font() => (c.font = $"900 {Js.Str(size)}px \"Arial Black\", Impact, sans-serif");
                            Font();
                            double wide = Js.Max(lines.Map(l => c.MeasureText(l).width));
                            if (wide > w * 0.96)
                                size *= (w * 0.96) / wide;
                            Font();
                            c.fillStyle = ink;
                            c.textAlign = "center";
                            c.textBaseline = "middle";
                            lines.ForEach((l, i) => c.FillText(l, w / 2, h * (row + 0.5) + (i - (double)(lines.Count - 1) / 2) * size * 1.08));
                    });
            });
            return map != null ? Toon(0xffffff, new ToonOpts { raw = true, map = map, transparent = true, alphaTest = 0.4 }) : Toon(0xffffff);
        }
        /// One long wall in tilt-up panels: seams, a paler band near the top and louvres, but hardly any glass.
        internal static void Wall(Batch b, double @long, double x, double z, double ry, bool vents)
        {
            var f = new BatchFrame { x = x, y = 0, z = z, ry = ry };
            double n = Js.Round(@long / 6.4);
            for (var i = 0; i <= n; i++)
                b.Box(Toon(SEAM), 0.14, 13.6, 0.12, -@long / 2 + (i * @long) / n, -6.2, 0.04, f);
            b.Box(Toon(CAP), @long, 0.5, 0.14, 0, -1.5, 0.05, f);
            b.Box(Toon(WALL_DEEP), @long, 1.6, 0.16, 0, LOW + 0.8, 0.06, f);
            if (!vents)
                return;
            for (var i = 1; i < n; i += 2)
            {
                double at = -@long / 2 + ((i + 0.5) * @long) / n;
                b.Box(Toon(DARK), 4.2, 3.2, 0.1, at, -5.2, 0.05, f);
                for (var k = 0; k < 8; k++)
                    b.Add(Toon(CAP), new BoxGeometry(4.2, 0.08, 0.26), at, -6.6 + k * 0.4, 0.14, new AddOptions { rx = 0.6, frame = f });
            }
        }
        internal static Group Building()
        {
            var b = new Batch();
            // The shell in four slabs, so the roof has its own colour and the parapet stands on it.
            void Slab(double w, double d, double x, double z) => b.Box(Toon(WALL), w, 13.95, d, x, LOW + 13.95 / 2, z);
            Slab(2 * HW, 0.5, 0, -HD + 0.25);
            Slab(2 * HW, 0.5, 0, HD - 0.25);
            Slab(0.5, 2 * HD - 1, -HW + 0.25, 0);
            Slab(0.5, 2 * HD - 1, HW - 0.25, 0);
            void Cap(double w, double d, double x, double z) => b.Box(Toon(CAP), w, 0.1, d, x, 1.0, z);
            Cap(2 * HW + 0.16, 0.66, 0, -HD + 0.25);
            Cap(2 * HW + 0.16, 0.66, 0, HD - 0.25);
            Cap(0.66, 2 * HD - 1.1, -HW + 0.25, 0);
            Cap(0.66, 2 * HD - 1.1, HW - 0.25, 0);
            Wall(b, 2 * HW, 0, HD, 0, true);
            Wall(b, 2 * HW, 0, -HD, Math.PI, true);
            Wall(b, 2 * HD, HW, 0, H, false);
            Wall(b, 2 * HD, -HW, 0, -H, false);
            // The one place with glass: the lobby, and the name over it.
            b.Box(Toon(0x25404e), 11, 5.2, 0.3, 0, LOW + 2.6, HD + 0.1);
            for (int i = -3; i <= 3; i++)
                b.Box(Toon(STEEL), 0.14, 5.2, 0.4, i * 1.8, LOW + 2.6, HD + 0.12);
            b.Box(Toon(STEEL), 12.4, 0.35, 2.6, 0, LOW + 5.4, HD + 1.2);
            Board(b, "STILLWATER DATA CENTER", "#ffffff", "#2b2b2b", 22, 2.3, (0, -5.9, HD + 0.36), 0, 2048);
            Board(b, "PAYS 80% OF YOUR TAXES", "#ffe27a", "#2b2b2b", 13, 1.1, (0, -3.6, HD + 0.36));
            // Loading docks.
            for (var i = 0; i < 3; i++)
            {
                b.Box(Toon(STEEL), 0.2, 3.6, 3.4, HW + 0.05, LOW + 3, -9 + i * 5.4);
                b.Box(Toon(DARK), 0.5, 1.1, 3.8, HW + 0.2, LOW + 0.6, -9 + i * 5.4);
            }
            var g = Done(b, "dcBuilding");
            // The sun's shadows only reach so far from the officer: from the lot, half the front would be in them.
            g.Traverse(o => { o.receiveShadow = false; });
            return g;
        }
        /// What people walk on: pale membrane in welded strips, walk pads, painted lines, cable trays, small vents.
        internal static Group Roof()
        {
            var b = new Batch();
            b.Box(Toon(ROOF), 2 * HW - 1, 0.4, 2 * HD - 1, 0, -0.2, 0);
            var g = new Batch();
            for (double x = -HW + 3; x < HW; x += 3.2)
                g.Box(Toon(0x606060), 0.09, 0.012, 2 * HD - 1, x, 0.004, 0);
            // Walk pads from the stair hut to the crate, and round to the generators and the corner.
            void Pad(double w, double d, double x, double z)
            {
                g.Box(Toon(0x4e4e4e), w, 0.016, d, x, 0.008, z);
                var along = w > d;
                foreach (var s in new List<double> { -1, 1 })
                    g.Box(Toon(YELLOW), along ? w : 0.08, 0.02, along ? 0.08 : d, x + (along ? 0 : (s * (w - 0.08)) / 2), 0.01, z + (along ? (s * (d - 0.08)) / 2 : 0));
            }
            Pad(1.6, 32, 12.5, -1);
            Pad(28, 1.6, -2.4, -8);
            Pad(9, 1.6, 7.2, 7.4);
            // Puddles under the chillers, of all things.
            foreach (var (x, z, s) in new List<(double, double, double)> { (-13, 14.4, 3), (-5.6, 14.6, 2.2), (-24.2, 0.4, 2.4) })
                g.Add(Toon(0x6f8088), Patch(s * 1.5, s, s, 0.3), x, 0.02, z);
            var top = Done(g, "dcRoofLines");
            Ground(top);
            // Cable trays and pipes, low enough to step over, along the edges where nobody walks.
            foreach (var (w, d, x, z) in new List<(double, double, double, double)> { (0.5, 30, 30.2, -3), (38, 0.5, 2, -20.6) })
            {
                b.Box(Toon(STEEL), w, 0.12, d, x, 0.26, z);
                double n = Js.Round(Math.Max(w, d) / 3);
                for (var i = 0; i < n; i++)
                {
                    double k = (i + 0.5) / n - 0.5;
                    b.Box(Toon(DARK), 0.5, 0.2, 0.5, x + (w > d ? k * w : 0), 0.1, z + (d > w ? k * d : 0));
                }
            }
            foreach (var (x, z) in new List<(double, double)> { (6, -12.5), (-6, -14.5), (-9, 3), (8.4, -18.4) })
            {
                b.Add(Toon(STEEL), new CylinderGeometry(0.16, 0.2, 0.34, 10), x, 0.17, z);
                b.Add(Toon(CAP), new ConeGeometry(0.3, 0.14, 10), x, 0.42, z);
            }
            // Dishes on the parapet, all looking at the same bit of sky.
            foreach (var x in new List<double> { -2, 1.4, 4.2 })
            {
                b.Add(Toon(STEEL), new CylinderGeometry(0.05, 0.05, 1, 6), x, 1.5, -HD + 0.25);
                b.Add(Toon(0xe6e6e6), new SphereGeometry(0.6, 14, 6, 0, Math.PI * 2, 0, 0.9), x, 1.7, -HD + 0.35, new AddOptions { rx = 2.2 });
            }
            var @out = Done(b, "dcRoof");
            @out.Add(top);
            return @out;
        }
        /// The taller corner with the tanks on it, and what it says on them. Its middle is (0, 0).
        internal static Group Corner()
        {
            var b = new Batch();
            b.Box(Toon(WALL), 14, 7, 11, 0, 3.5, 0);
            // On down the outside of the building, a little proud of it.
            b.Box(Toon(WALL), 14.3, 20, 11.3, -0.65, -3.05, -0.65);
            foreach (var x in new List<double> { -4.6, 0, 4.6 })
                b.Box(Toon(SEAM), 0.12, 7, 0.1, x, 3.5, 5.5);
            foreach (var z in new List<double> { -2.7, 2.7 })
                b.Box(Toon(SEAM), 0.1, 7, 0.12, 7, 3.5, z);
            b.Box(Toon(CAP), 14.7, 0.3, 11.7, -0.5, 7.05, -0.5);
            // The good intentions, facing whoever comes out of the stair hut.
            Board(b, "THIS DATA CENTER TOTALLY TRIES\nTO RECYCLE ITS WATER", "#ffffff", "#2f6f9a", 12, 2.5, (0, 4.75, 5.58), 0, 2048);
            Board(b, "(results may vary)", "#dcecf6", "#2f6f9a", 4.4, 0.62, (3.6, 2.95, 5.58));
            Board(b, "PLEASE TAKE\nSHORTER SHOWERS", "#2a2a2a", "#ffe27a", 4.6, 1.9, (7.08, 4.3, -1), H);
            // A ladder nobody may climb.
            foreach (var z in new List<double> { 3.1, 3.7 })
                b.Box(Toon(YELLOW), 0.07, 6.6, 0.07, 7.2, 3.9, z);
            for (double y = 1; y < 7; y += 0.42)
                b.Box(Toon(YELLOW), 0.06, 0.05, 0.6, 7.2, y, 3.4);
            // The tanks: at the same places as the ones in the level file.
            var says = new List<string> { "WE\nTOTALLY", "TRY TO\nRECYCLE", "OUR\nWATER" };
            var words = Painted(says, "#12456b", 1024, 720);
            new List<List<double>> { new List<double> { -3.9, 0 }, new List<double> { 0.4, -0.6 }, new List<double> { 4.7, 0 } }.ForEach((a_, i) =>
                {
                    var x = a_.At(0);
                    var z = a_.At(1);
                    var (tx, tz) = (x, z);
                    for (var k = 0; k < 6; k++)
                    {
                        double a = ((double)k / 6) * Math.PI * 2;
                        b.Box(Toon(DARK), 0.2, 1, 0.2, tx + Math.Cos(a) * 1.6, 7.6, tz + Math.Sin(a) * 1.6);
                    }
                    b.Add(Toon(TANK), new CylinderGeometry(2, 2, 4.4, 28), tx, 10.2, tz);
                    foreach (var y in new List<double> { 8.1, 9, 11.9 })
                        b.Add(Toon(0x8fa2ab), new CylinderGeometry(2.05, 2.05, 0.12, 28), tx, y, tz);
                    b.Add(Toon(0xbac6cb), new ConeGeometry(2.15, 1, 28), tx, 12.9, tz);
                    b.Add(Toon(STEEL), new CylinderGeometry(0.2, 0.2, 0.3, 10), tx, 13.45, tz);
                    double arc = 1.7;
                    var band = new CylinderGeometry(2.03, 2.03, 2.4, 24, 1, true, -arc / 2, arc);
                    var uv = band.attributes["uv"];
                    for (var k = 0; k < uv.count; k++)
                        uv.SetY(k, (says.Count - 1 - i + uv.GetY(k)) / says.Count);
                    b.Add(words, band, tx, 10.45, tz, new AddOptions { ry = 0.55 });
                    // The way out is thinner than the way in.
                    b.Add(Toon(0x2f6f9a), new CylinderGeometry(0.42, 0.42, 1.4, 12), tx - 0.9, 7.6, tz);
            });
            return Done(b, "dcCorner");
        }
        /// A diesel generator the size of a bus, painted so nobody asks. Its middle is (0, 0), its long side is x.
        internal static Group Generator(Table<object> p)
        {
            var b = new Batch();
            double n = Num(p["n"], 1);
            var (L, W) = (10.5, 3.6);
            b.Box(Toon(DARK), L, 0.5, W, 0, 0.25, 0);
            b.Box(Toon(YELLOW), L + 0.04, 0.1, W + 0.04, 0, 0.52, 0);
            b.Box(Toon(GREEN), L - 0.3, 2.9, W - 0.3, 0, 2, 0);
            b.Box(Toon(GREEN_DEEP), L - 0.1, 0.16, W - 0.1, 0, 3.5, 0);
            foreach (var s in new List<double> { -1, 1 })
            {
                // Doors with hinges and louvres down both sides.
                for (var i = 0; i < 5; i++)
                {
                    double x = -3.9 + i * 1.95;
                    b.Box(Toon(GREEN_DEEP), 1.75, 2.4, 0.06, x, 2, s * (W / 2 - 0.13));
                    for (var k = 0; k < 5; k++)
                        b.Box(Toon(DARK), 1.3, 0.07, 0.05, x, 1.2 + k * 0.17, s * (W / 2 - 0.08));
                    b.Box(Toon(STEEL), 0.07, 0.3, 0.08, x + 0.7, 2.3, s * (W / 2 - 0.08));
                }
                Board(b, "GREEN ENERGY", "#f4fff0", "#2d6a33", 4.4, 0.62, (0.2, 2.85, s * (W / 2 - 0.07)), s > 0 ? 0 : Math.PI);
            }
            // The radiator end: a wall of slats and a very big fan behind it.
            b.Box(Toon(DARK), 0.08, 2.5, 2.9, -L / 2 + 0.13, 2, 0);
            for (var k = 0; k < 9; k++)
                b.Box(Toon(STEEL), 0.1, 0.07, 2.9, -L / 2 + 0.09, 0.95 + k * 0.27, 0);
            Board(b, $"DIESEL {Js.Str(n)}\n(THE GREEN KIND)", "#f4fff0", "#2d6a33", 2.2, 0.9, (-L / 2 + 0.02, 2.75, 0), -H);
            // Two stacks with rain flaps, a muffler lying between them.
            b.Add(Toon(0x5a5a5a), new CylinderGeometry(0.42, 0.42, 3.4, 14), 1.6, 4.05, 0, new AddOptions { rz = H });
            foreach (var x in new List<double> { 0.6, 3.4 })
            {
                b.Add(Toon(0x7a7a7a), new CylinderGeometry(0.2, 0.24, 2.6, 12), x, 4.9, 0);
                b.Add(Toon(DARK), new CylinderGeometry(0.25, 0.25, 0.1, 12), x + 0.1, 6.28, 0, new AddOptions { rz = 0.5 });
            }
            b.Add(Toon(YELLOW), new CylinderGeometry(0.16, 0.16, 0.3, 10), -4.2, 3.7, 1);
            return Done(b, "dcGenerator");
        }
        /// An evaporative chiller: coils down the sides, two fans on top, and it never stops dripping.
        internal static Group Chiller()
        {
            var b = new Batch();
            b.Box(Toon(DARK), 5.3, 0.4, 2.9, 0, 0.2, 0);
            b.Box(Toon(0xc2c6c8), 5.4, 1.9, 3, 0, 1.35, 0);
            foreach (var s in new List<double> { -1, 1 })
            {
                b.Box(Toon(0x4c5458), 4.9, 1.4, 0.06, 0, 1.3, s * 1.5);
                for (var i = 0; i < 16; i++)
                    b.Box(Toon(0x8a9296), 0.06, 1.4, 0.1, -2.3 + i * 0.306, 1.3, s * 1.5);
            }
            foreach (var x in new List<double> { -1.35, 1.35 })
            {
                b.Add(Toon(0x9aa0a2), new CylinderGeometry(1.15, 1.25, 0.4, 22, 1, true), x, 2.5, 0);
                b.Add(Toon(0x3a3e40), new CylinderGeometry(1.14, 1.14, 0.06, 22), x, 2.4, 0);
                for (var k = 0; k < 5; k++)
                    b.Add(Toon(0x707678), new BoxGeometry(1.05, 0.05, 0.34), x + Math.Cos(k * 1.257) * 0.55, 2.5, Math.Sin(k * 1.257) * 0.55, new AddOptions { ry = -k * 1.257, rx = 0.3 });
                b.Add(Toon(DARK), new TorusGeometry(1.16, 0.05, 6, 22), x, 2.7, 0, new AddOptions { rx = H });
            }
            // The water comes in here.
            b.Add(Toon(0x2f6f9a), new CylinderGeometry(0.22, 0.22, 1.2, 12), 2.5, 0.75, 1.2, new AddOptions { rz = 0 });
            return Done(b, "dcChiller");
        }
        /// The way up: a stair hut with a door that says what it thinks of visitors. It faces -z.
        internal static Group Hut()
        {
            var b = new Batch();
            b.Box(Toon(WALL), 4.4, 3.2, 3.6, 0, 1.6, 0);
            b.Box(Toon(CAP), 4.7, 0.16, 3.9, 0, 3.28, 0);
            b.Box(Toon(0x7a2f2a), 1.2, 2.3, 0.08, -0.6, 1.17, -1.82);
            b.Box(Toon(STEEL), 0.24, 0.07, 0.1, -0.2, 1.1, -1.9);
            Board(b, "ROOF ACCESS\nNO DRINKING", "#ffffff", "#7a2f2a", 1.5, 0.62, (1.1, 2.05, -1.83), Math.PI, 512);
            Board(b, "DAYS SINCE\nLAST DROUGHT\n0", "#2a2a2a", "#ffe27a", 1.4, 1.1, (1.1, 1.1, -1.83), Math.PI, 512);
            b.Add(Toon(0xfff2c0, new ToonOpts { emissive = 0xfff2c0, emissiveIntensity = 0.8 }), new SphereGeometry(0.12, 8, 6), -0.6, 2.65, -1.86);
            return Done(b, "dcHut");
        }
        internal static Group Crate()
        {
            var b = new Batch();
            var (GREEN, EDGE) = ((double)0x4c5634, (double)0x3c4528);
            // A long army box with its lid pushed half off, and boxes of rounds beside it.
            b.Box(Toon(GREEN), 2, 0.62, 0.9, 0, 0.4, 0);
            foreach (var x in new List<double> { -0.8, 0.8 })
                b.Box(Toon(EDGE), 0.12, 0.72, 0.98, x, 0.38, 0);
            foreach (var z in new List<double> { -0.3, 0.3 })
                b.Box(Toon(0x8a6f4a), 1.9, 0.1, 0.16, 0, 0.05, z);
            for (var i = 0; i < 9; i++)
                b.Add(Toon(0xc6a23a), new CylinderGeometry(0.05, 0.05, 0.62, 8), -0.72 + i * 0.12, 0.74, 0, new AddOptions { rx = H });
            b.Add(Toon(EDGE), new BoxGeometry(2.04, 0.09, 0.96), 0.62, 0.83, 0.06, new AddOptions { rz = -0.1 });
            foreach (var (x, z, y) in new List<(double, double, double)> { (-1.45, 0.1, 0.17), (-1.5, -0.3, 0.17), (-1.46, -0.1, 0.51) })
            {
                b.Box(Toon(EDGE), 0.5, 0.33, 0.3, x, y, z);
                b.Box(Toon(STEEL), 0.26, 0.04, 0.05, x, y + 0.19, z);
            }
            Board(b, "NOT AMMO", "#f2efd8", "#3c4528", 1.3, 0.32, (0, 0.42, -0.5), Math.PI, 512);
            Board(b, "NOT AMMO", "#f2efd8", "#3c4528", 1.3, 0.32, (0, 0.42, 0.5), 0, 512);
            return Done(b, "dcCrate");
        }
        /// A parked car from above: nobody ever sees one closer than ten metres.
        internal static void Car(Batch b, double x, double z, double ry, double hex)
        {
            var f = new BatchFrame { x = x, y = LOW, z = z, ry = ry };
            b.Box(Toon(hex), 1.8, 0.62, 4.3, 0, 0.62, 0, f);
            b.Box(Toon(0x26323a), 1.6, 0.5, 2.3, 0, 1.15, -0.1, f);
            b.Box(Toon(hex), 1.5, 0.08, 1.9, 0, 1.42, -0.1, f);
            foreach (var s in new List<double> { -1, 1 })
            {
                foreach (var k in new List<double> { -1.35, 1.35 })
                    b.Add(Toon(DARK), new CylinderGeometry(0.33, 0.33, 0.22, 10), s * 0.85, 0.33, k, new AddOptions { rz = H, frame = f });
            }
        }
        /// A tree nobody gets near: a stick and three lumps, a tenth of a street tree.
        internal static void FarTree(Batch b, double x, double z, double s, double seed)
        {
            var f = new BatchFrame { x = x, y = LOW, z = z, ry = seed * 6 };
            double leaf = new List<double> { 0x7f8f4a, 0x9a8f4c, 0x6d8a4c, 0xa8874a }[(int)(Math.Floor(seed * 100) % 4)];
            b.Add(Toon(0x5a3d26), new CylinderGeometry(0.14 * s, 0.24 * s, 2.6 * s, 5, 1, true), 0, 1.3 * s, 0, new AddOptions { frame = f });
            foreach (var (lx, ly, lz, r) in new List<(double, double, double, double)> { (0, 3.4, 0, 1.45), (0.9, 2.9, 0.3, 1.05), (-0.8, 3.1, -0.4, 1.1) })
                b.Add(Toon(leaf), new IcosahedronGeometry(r * s, 0), lx * s, ly * s, lz * s, new AddOptions { frame = f, ry = r });
        }
        internal static Group Grounds()
        {
            var g = new Layers();
            void Lay(double hex, double lift, double w, double d, double x, double z) => g.Add(hex, lift, new PlaneGeometry(w, d).RotateX(-H), x, LOW + lift * 0.004, z);
            // Nothing in this town has been watered for a while.
            Lay(0xa6997a, 1, 760, 760, 0, 0);
            for (var i = 0; i < 26; i++)
            {
                var (a, r) = (Jit(i, 1) * 6.283, 70 + Jit(i, 2) * 220);
                g.Add(i % 3 != 0 ? 0x988a68 : 0xb3a688, 2, Patch(26 + Jit(i, 3) * 40, 20 + Jit(i, 4) * 30, i, 0.35), Math.Cos(a) * r, LOW + 0.008, Math.Sin(a) * r);
            }
            double TAR = 0x4c4c4c;
            Lay(TAR, 3, 92, 34, 0, 42);
            Lay(TAR, 3, 26, 62, 46, 6);
            Lay(TAR, 3, 760, 9, 0, 78);
            Lay(TAR, 3, 9, 24, 0, 66);
            Lay(0xe0c23c, 5, 760, 0.2, 0, 78);
            for (var i = 0; i < 28; i++)
            {
                foreach (var z in new List<double> { 36, 51 })
                    Lay(0xd6d6d6, 5, 0.14, 5.4, -40.5 + i * 3, z);
            }
            // The lake: a bed of cracked mud and what is left in the middle.
            g.Add(0x9a7f58, 3, Patch(190, 96, 5, 0.22, 40), -10, LOW + 0.012, -108);
            g.Add(0x86694a, 4, Patch(130, 62, 8, 0.25, 34), -8, LOW + 0.016, -108);
            g.Add(0x5d8794, 5, Patch(17, 9, 3, 0.2), -4, LOW + 0.02, -106);
            // The town pool, just over the fence.
            Lay(0xcfd0cc, 4, 26, 18, 84, 20);
            Lay(0x9fc3cc, 5, 19, 11, 84, 20);
            var @out = g.Done();
            var b = new Batch();
            var LOT = new List<double> { 0xb23a34, 0xd8d8d8, 0x3a5a86, 0x2e2e2e, 0x8c9096, 0xd8a53a, 0x4c7a58 };
            for (var i = 0; i < 26; i++)
            {
                if (Jit(i, 9) < 0.62)
                    Car(b, -39 + i * 3, i % 2 != 0 ? 36 : 51, i % 4 > 1 ? 0 : Math.PI, LOT[i % LOT.Count]);
            }
            // The fence, with wire along the top.
            void Post(double x, double z) => b.Box(Toon(0x8a8a8a), 0.12, 2.6, 0.12, x, LOW + 1.3, z);
            void Rail(double x0, double z0, double x1, double z1)
            {
                double @long = Js.Hypot(x1 - x0, z1 - z0);
                double n = Js.Round(@long / 6);
                for (var i = 0; i <= n; i++)
                    Post(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n);
                foreach (var y in new List<double> { 0.4, 1.4, 2.5 })
                    b.Box(Toon(0x9a9a9a), Js.Or(Math.Abs(x1 - x0), 0.05), 0.05, Js.Or(Math.Abs(z1 - z0), 0.05), (x0 + x1) / 2, LOW + y, (z0 + z1) / 2);
            }
            Rail(-62, -44, 64, -44);
            Rail(-62, -44, -62, 62);
            Rail(64, -44, 64, 62);
            Rail(-62, 62, -6, 62);
            Rail(6, 62, 64, 62);
            // The pipe: from the lake to the corner with the tanks, as thick as a van.
            b.Add(Toon(0x2f6f9a), new CylinderGeometry(1.1, 1.1, 74, 16), -24, LOW + 1.5, -62, new AddOptions { rx = H });
            for (int z = -96; z < -26; z += 9)
                b.Box(Toon(0x7a7a7a), 3, 0.9, 0.8, -24, LOW + 0.45, z);
            b.Add(Toon(0x2f6f9a), new CylinderGeometry(1.1, 1.1, 9, 16), -24, LOW + 4.4, -25);
            // Boats, waiting for it to come back. The dock too.
            b.Box(Toon(0x8a6a44), 2.4, 0.2, 26, 24, LOW + 1.5, -72);
            for (var i = 0; i < 6; i++)
                b.Box(Toon(0x6a5034), 0.3, 1.6, 0.3, 24 + (i % 2 != 0 ? 1 : -1), LOW + 0.8, -83 + i * 4.4);
            foreach (var (x, z, ry, hex) in new List<(double, double, double, double)> { (30, -84, 0.4, 0xe8e4da), (12, -92, 2.1, 0xc7463c), (44, -96, 1.2, 0x4a78a8) })
            {
                var f = new BatchFrame { x = x, y = LOW, z = z, ry = ry };
                b.Add(Toon(hex), new BoxGeometry(2, 0.9, 5), 0, 0.6, 0, new AddOptions { rz = 0.3, frame = f });
                b.Add(Toon(hex), new ConeGeometry(1.2, 2, 4), 0, 0.6, 3.3, new AddOptions { rx = H, ry = 0, frame = f });
                b.Add(Toon(0x9a8a6a), new BoxGeometry(1.3, 0.4, 3.4), -0.1, 1, -0.2, new AddOptions { rz = 0.3, frame = f });
            }
            // Signs big enough to read from up here.
            void Hoarding(string text, string ink, string back, double x, double z, double ry, double w, double h)
            {
                var f = new BatchFrame { x = x, y = LOW, z = z, ry = ry };
                foreach (var s in new List<double> { -1, 1 })
                    b.Box(Toon(0x5a4a38), 0.4, 6, 0.4, s * w * 0.36, 3, -0.3, f);
                b.Box(Toon(0x5a5a5a), w + 0.4, h + 0.4, 0.2, 0, 5 + h / 2, -0.12, f);
                b.Add(SignMat(text, ink, back, 1024, Js.Round((1024 * h) / w)), new PlaneGeometry(w, h), 0, 5 + h / 2, 0, new AddOptions { frame = f });
            }
            Hoarding("LAKE STILLWATER\nBOAT RAMP", "#ffffff", "#3a6a4a", 6, -58, 0, 15, 5);
            Hoarding("TOWN POOL\nCLOSED (SEE DATA CENTER)", "#ffffff", "#2f6f9a", 72, 6, -H, 13, 4.6);
            Hoarding("YOUR WATER BILL\nHELPS AI DRAW HANDS", "#2a2a2a", "#ffe27a", -74, -8, H, 16, 5.6);
            // Houses across the road and behind the fence: brown lawns, all of them.
            var ROOFS = new List<double> { 0x7a4a3c, 0x5a5e66, 0x6a5a48, 0x84604a };
            var SIDES = new List<double> { 0xd8cfba, 0xb8c4c8, 0xcfb8a0, 0xc4cdb4, 0xe0d8d0 };
            double n2 = 0;
            void House(double x, double z, double ry)
            {
                double i = n2++;
                var f = new BatchFrame { x = x, y = LOW, z = z, ry = ry };
                double w = 9 + Jit(i, 21) * 3;
                b.Box(Toon(SIDES[(int)(i % SIDES.Count)]), w, 3.4, 7.6, 0, 1.7, 0, f);
                b.Add(Toon(ROOFS[(int)(i % ROOFS.Count)]), new CylinderGeometry(0.02, 4.9, 2.6, 4, 1), 0, 4.7, 0, new AddOptions { ry = Math.PI / 4, frame = f });
                foreach (var s in new List<double> { -1, 1 })
                {
                    b.Add(Toon(ROOFS[(int)(i % ROOFS.Count)]), new BoxGeometry(w + 0.8, 0.22, 4.9), 0, 4.2, s * 2.05, new AddOptions { rx = s * 0.5, frame = f });
                    b.Box(Toon(0x3a4a54), 1.3, 1.2, 0.1, s * w * 0.28, 1.9, 3.82, f);
                }
                b.Box(Toon(0x6a4634), 1.1, 2.2, 0.1, 0, 1.1, 3.83, f);
            }
            for (var i = 0; i < 13; i++)
                House(-114 + i * 19, 92 + Jit(i, 22) * 4, Math.PI);
            for (var i = 0; i < 8; i++)
                House(108 + Jit(i, 23) * 5, -74 + i * 18, -H);
            for (var i = 0; i < 8; i++)
                House(-112 - Jit(i, 24) * 5, -60 + i * 18, H);
            // Trees, most of them on their last leaves.
            for (var i = 0; i < 44; i++)
            {
                double a = ((double)i / 44) * Math.PI * 2;
                double r = 118 + Jit(i, 11) * 60;
                FarTree(b, Math.Cos(a) * r, Math.Sin(a) * r * 0.95 - 6, 1.6 + Jit(i, 12) * 1.3, Jit(i, 13));
            }
            // The rest of the hills, a long way off.
            for (var i = 0; i < 16; i++)
            {
                double a = ((double)i / 16) * Math.PI * 2 + 0.2;
                double s = 34 + Jit(i, 15) * 38;
                b.Add(Toon(i % 2 != 0 ? 0x8a9080 : 0x949484), new SphereGeometry(s, 12, 6, 0, 6.2832, 0, H), Math.Cos(a) * 330, LOW - s * 0.45, Math.Sin(a) * 330);
            }
            var all = Done(b, "dcGrounds");
            all.Add(@out);
            return all;
        }
        public static readonly Table<Func<Table<object>, SetView>> DATA_CENTER_PIECES = new Table<Func<Table<object>,
            SetView>> { ["dcGrounds"] = _ => Grounds(), ["dcBuilding"] = _ => Building(), ["dcRoof"] = _ => Roof(), ["dcCorner"] = _ => Corner(),
            ["dcGenerator"] = a => Generator(a), ["dcChiller"] = _ => Chiller(), ["dcHut"] = _ => Hut(), ["dcCrate"] = _ => Crate() };
    }

    public sealed class All
    {
        public double lift;
        public BufferGeometry geo;
    }

}
