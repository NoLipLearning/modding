using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using Shape = PaidLeave.Three.Shape;
using Points = PaidLeave.Three.Points;
using static PaidLeave.Town.SignKit;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    using Filter = PaidLeave.Three.Filter;
    /// The trailer court and its shared grill (the grill call): the smoker with THE brisket, the notice
    /// board, the line across the yard, lawn chairs, the cooler, and the dressed ends of the trailers.
    /// Every piece is authored with local +x facing the yard. Nearly all of it is plain colour, so it
    /// merges into the town's shared piles; only the lettering, the coals and the smoke draw on their own.
    public sealed class Extras
    {
        /// Meshes that can't merge (lettering, smoke).
        public Action<Object3D> add;
        /// Runs every frame. `t` is seconds, `lit` is 0 by day and 1 at night.
        public Action<Action<double, double>> tick;
    }

    public static partial class TrailerKit
    {
        internal static MeshToonMaterial Steel() => Toon(0x9aa0aa);
        /// Lettering on an upright surface, facing local +x.
        internal static Mesh Words(BatchFrame f, string text, double color, double w, double h, double x, double y, double z)
        {
            var m = new Mesh(new PlaneGeometry(w, h), new MeshLambertMaterial { map = PaintTexture(text, color, w / h), transparent = true, depthWrite = false });
            double c = Math.Cos(f.ry);
            double s = Math.Sin(f.ry);
            m.position.Set(f.x + x * c + z * s, f.y + y, f.z - x * s + z * c);
            m.rotation.y = f.ry + Math.PI / 2;
            return m;
        }
        /// The drum smoker, lid up, long side to the yard. Its collision box is in the level file.
        public static void Smoker(Batch b, BatchFrame f, Extras ex)
        {
            var red = Toon(0x7a1c14);
            var iron = Toon(0x24262c);
            var wood = Toon(0xa06a3a);
            // Firebox, rim, handle, legs, side shelf and chimney.
            b.Box(red, 0.74, 0.36, 1.4, 0, 0.62, 0, f);
            b.Box(iron, 0.8, 0.05, 1.46, 0, 0.82, 0, f);
            b.Box(Steel(), 0.04, 0.04, 0.6, 0.41, 0.7, 0, f);
            foreach (var x in new List<double> { -0.28, 0.28 })
            {
                foreach (var z in new List<double> { -0.56, 0.56 })
                    b.Box(iron, 0.06, 0.46, 0.06, x, 0.23, z, f);
            }
            b.Box(wood, 0.6, 0.04, 0.3, 0, 0.83, -0.88, f);
            b.Add(iron, new CylinderGeometry(0.06, 0.06, 0.8, 10), -0.05, 1.22, 0.76, new AddOptions { frame = f });
            b.Add(iron, new ConeGeometry(0.11, 0.1, 10), -0.05, 1.68, 0.76, new AddOptions { frame = f });
            // The lid: closed it arches over the firebox from its hinge, then it swings up and back. It is
            // an outer and an inner shell, and its two ends.
            BufferGeometry Lid(BufferGeometry g) => g.RotateX(Math.PI / 2).RotateZ(Math.PI / 2).Translate(0.38, 0, 0).RotateZ(1.3);
            CylinderGeometry Shell(double r) => new CylinderGeometry(r, r, 1.36, 16, 1, true, 0, Math.PI);
            var inner = Shell(0.36).ToNonIndexed();
            var p = inner.attributes["position"];
            for (var i = 0; i < p.count; i++)
                p.SetY(i, -p.GetY(i));
            inner.ComputeVertexNormals();
            b.Add(red, Lid(Shell(0.38)), -0.38, 0.85, 0, new AddOptions { frame = f });
            b.Add(iron, Lid(inner), -0.38, 0.85, 0, new AddOptions { frame = f });
            foreach (var s in new List<double> { -1, 1 })
            {
                var end = new CylinderGeometry(0.38, 0.38, 0.03, 16, 1, false, 0, Math.PI);
                b.Add(red, Lid(end.Translate(0, s * 0.67, 0)), -0.38, 0.85, 0, new AddOptions { frame = f });
            }
            // Coals under the bars.
            var coals = ToonUnique(new ToonOpts { color = 0x401000, emissive = 0xff5a14, emissiveIntensity = 1.5, raw = true });
            b.Box(coals, 0.62, 0.02, 1.28, 0, 0.845, 0, f);
            ex.tick((t, lit) =>
                {
                    coals.emissiveIntensity = (1.4 + Math.Sin(t * 2.1) * 0.25 + Math.Sin(t * 5.3) * 0.12) * (0.45 + 0.55 * lit);
            });
            for (var i = 0; i < 11; i++)
                b.Box(Steel(), 0.66, 0.018, 0.018, 0, 0.875, -0.6 + i * 0.12, f);
            // THE brisket: fourteen hours in, mostly charcoal and principle, with a flag planted in it.
            BufferGeometry Slab(double r, double sx, double sy, double sz) => new SphereGeometry(r, 16, 10).Scale(sx, sy, sz);
            b.Add(Toon(0x2c1a12), Slab(0.3, 0.86, 0.5, 1.5), 0.04, 0.99, 0.02, new AddOptions { frame = f });
            b.Add(Toon(0x4a2c1a), Slab(0.26, 0.82, 0.46, 1.42), 0.03, 1.035, 0.03, new AddOptions { frame = f });
            for (var i = 0; i < 4; i++)
                b.Box(Toon(0xc07a48), 0.24, 0.02, 0.035, 0.06, 1.148 - Math.Abs(i - 1.5) * 0.012, -0.2 + i * 0.13, f, 0.35);
            b.Box(Steel(), 0.014, 0.46, 0.014, 0.17, 1.3, 0.12, f);
            b.Box(Toon(0xf4f0e4), 0.02, 0.2, 0.38, 0.17, 1.43, 0.31, f);
            ex.add(Words(f, "MINE", 0xb01818, 0.34, 0.15, 0.185, 1.43, 0.31));
            // Sauce on the shelf (the tongs are in his hand, see the call's `stage`), and the charcoal ("the charcoal makes it mine") on the ground.
            b.Add(Toon(0xb02a18), new CylinderGeometry(0.04, 0.05, 0.17, 8), -0.12, 0.935, -0.94, new AddOptions { frame = f });
            b.Box(Toon(0xd8b878), 0.24, 0.5, 0.36, 0.05, 0.25, -0.88, f, 0.1);
            b.Box(Toon(0x2a2a2e), 0.25, 0.2, 0.3, 0.052, 0.27, -0.88, f, 0.1);
            Smoke(f, ex);
        }
        internal static readonly double PUFFS = 9;
        /// One lazy column of smoke: a single cloud of soft points, so one draw call.
        internal static void Smoke(BatchFrame f, Extras ex)
        {
            var g = new BufferGeometry();
            var pos = new BufferAttribute(new float[(int)(PUFFS * 3)], 3);
            var col = new BufferAttribute(new float[(int)(PUFFS * 4)], 4);
            g.SetAttribute("position", pos);
            g.SetAttribute("color", col);
            // Fixed, so the moving points never fall out of a stale one.
            g.boundingSphere = new Sphere(new Vector3(0, 1.6, 0), 2.6);
            var mat = new PointsMaterial { map = PuffTexture(), size = 1.1, transparent = true, depthWrite = false, vertexColors = true };
            var cloud = new Points(g, mat);
            cloud.name = "grillSmoke";
            cloud.position.Set(f.x, 1.0, f.z);
            ex.add(cloud);
            void Place(double t, double lit)
            {
                for (var i = 0; i < PUFFS; i++)
                {
                    double u = (i / PUFFS + t * 0.09) % 1;
                    pos.SetXYZ(i, Math.Sin(i * 1.7 + u * 3) * 0.14 - u * 0.7, u * 3, Math.Sin(i * 2.9 + u * 2) * 0.2 - u * 0.3);
                    double shade = 0.85 - lit * 0.25;
                    col.SetXYZW(i, shade, shade, shade, 0.6 * Math.Min(1, u * 6) * (1 - u));
                }
                pos.needsUpdate = col.needsUpdate = true;
            }
            Place(0, 1);
            ex.tick(Place);
        }
        internal static DataTexture puff = null;
        internal static DataTexture PuffTexture()
        {
            if (puff != null)
                return puff;
            double n = 32;
            var d = new byte[(int)(n * n * 4)].Filled(255);
            for (var y = 0; y < n; y++)
            {
                for (var x = 0; x < n; x++)
                {
                    double r = Js.Hypot(x - 15.5, y - 15.5) / 15.5;
                    d[(int)((y * n + x) * 4 + 3)] = (byte)Js.Round(255 * Math.Pow(Math.Max(0, 1 - r), 1.4));
                }
            }
            puff = new DataTexture(d, n, n);
            puff.magFilter = puff.minFilter = Filter.Linear;
            puff.needsUpdate = true;
            return puff;
        }
        /// A cream board on two wooden posts with painted lettering.
        public static void NoticeBoard(Batch b, BatchFrame f, Extras ex, string text)
        {
            var post = Toon(0x7a5230);
            foreach (var z in new List<double> { -0.6, 0.6 })
                b.Box(post, 0.09, 1.85, 0.09, -0.06, 0.925, z, f);
            b.Box(post, 0.06, 0.92, 1.56, 0, 1.4, 0, f);
            b.Box(Toon(0xf2ecd8), 0.02, 0.8, 1.44, 0.035, 1.4, 0, f);
            ex.add(Words(f, text, 0xa01c1c, 1.32, 0.7, 0.055, 1.4, 0));
        }
        /// The border: a dashed line sprayed across the yard with each side's claim (`left\nright`), read
        /// from local +x.
        public static void YardLine(BatchFrame f, Extras ex, string text)
        {
            var all_ = text.Cut("\n");
            var left = all_.MaybeAt(0) ?? "";
            var right = all_.MaybeAt(1) ?? "";
            var m = new Mesh(new PlaneGeometry(3.6, 1.8).RotateX(-Math.PI / 2),
                new MeshLambertMaterial { map = YardLineTexture(left, right), transparent = true, depthWrite = false, polygonOffset = true, polygonOffsetFactor = -4,
                polygonOffsetUnits = -4 });
            m.position.Set(f.x, 0.03, f.z);
            m.rotation.y = f.ry + Math.PI / 2;
            ex.add(m);
        }
        /// A striped folding lawn chair.
        public static void LawnChair(Batch b, BatchFrame f, double color)
        {
            var tube = Toon(0xb0b6be);
            for (var i = 0; i < 4; i++)
            {
                var c = Toon(i % 2 != 0 ? 0xf0ece0 : color);
                double z = -0.2 + i * 0.135;
                b.Box(c, 0.5, 0.03, 0.13, 0, 0.42, z, f);
                b.Add(c, new BoxGeometry(0.03, 0.55, 0.13), -0.29, 0.7, z, new AddOptions { frame = f, rz = 0.2 });
            }
            foreach (var x in new List<double> { -0.22, 0.22 })
            {
                foreach (var z in new List<double> { -0.27, 0.27 })
                    b.Box(tube, 0.03, 0.44, 0.03, x, 0.22, z, f);
            }
            foreach (var z in new List<double> { -0.29, 0.29 })
                b.Box(tube, 0.5, 0.03, 0.04, 0, 0.62, z, f);
        }
        /// The cooler and its eleven empty cans (the call's evidence line counts them).
        public static readonly double EMPTY_CANS = 11;
        public static void Cooler(Batch b, BatchFrame f, double color)
        {
            b.Box(Toon(color), 0.44, 0.38, 0.72, 0, 0.19, 0, f);
            b.Box(Toon(0xf4f4f0), 0.48, 0.09, 0.76, 0, 0.42, 0, f);
            var cans = new List<double> { 0xd8b040, 0xc83838, 0xb8bec8 }.Map(c => Toon(c));
            for (var i = 0; i < EMPTY_CANS; i++)
            {
                var up = i % 3 == 0;
                double a = i * 2.4;
                double r = 0.55 + (i % 4) * 0.2;
                double x = 0.25 + Math.Abs(Math.Cos(a)) * r;
                b.Add(cans[i % 3], new CylinderGeometry(0.045, 0.045, 0.15, 8), x, up ? 0.075 : 0.045, Math.Sin(a) * r, new AddOptions { frame = f, rx = up ? 0 : Math.PI / 2, ry = i });
            }
        }
        /// Which bars of a house number are lit, seven-segment style: top, two uppers, middle, two lowers, bottom.
        internal static readonly Table<string> DIGIT = new Table<string> { ["0"] = "1110111", ["1"] = "0010010", ["2"] = "1011101", ["3"] = "1011011",
            ["4"] = "0111010", ["5"] = "1101011", ["6"] = "1101111", ["7"] = "1010010", ["8"] = "1111111", ["9"] = "1111011" };
        /// The trailer itself: a long box on blocks with ribbed walls, a roof lip, framed windows with half-drawn
        /// curtains, a framed door under a small tin awning, and steps. With a colour it is somebody's home (a skirt
        /// hides the blocks, a stripe runs round it); without one it is a site office.
        public static void TrailerBody(Batch b, BatchFrame f, double? color, Material blocks, Material lit)
        {
            double wall = color ?? 0xe8e6de;
            var rib = Toon(new Color(wall).MultiplyScalar(0.84).GetHex());
            var trim = Toon(0xf0ece0);
            var grey = Toon(0x6a6a70);
            var home = color != null;
            b.Box(Toon(wall), 2.6, 2.5, 8, 0, 1.65, 0, f);
            foreach (var z in new List<double> { -3, 3 })
                b.Box(blocks, 0.5, 0.4, 0.5, 0, 0.2, z, f);
            // Seams between the wall panels, corner posts, and the lip of the roof with its vent.
            foreach (var s in new List<double> { -1, 1 })
            {
                for (int i = -7; i <= 7; i++)
                    b.Box(rib, 0.02, 2.44, 0.035, s * 1.305, 1.65, i * 0.5, f);
                foreach (var z in new List<double> { -3.99, 3.99 })
                    b.Box(trim, 0.1, 2.5, 0.1, s * 1.29, 1.65, z, f);
                b.Box(grey, 0.1, 0.12, 8.2, s * 1.35, 2.9, 0, f);
            }
            b.Box(grey, 2.8, 0.06, 8.2, 0, 2.95, 0, f);
            b.Box(Toon(0xb8bcc2), 0.7, 0.3, 0.9, -0.3, 3.12, 1.4, f);
            b.Box(grey, 0.3, 0.22, 0.3, 0.4, 3.08, -2.4, f);
            // Windows on both long sides.
            var curtain = Toon(home ? 0xe9dcc0 : 0xc9ced6);
            foreach (var (s, zs) in new[] { (1, new[] { -2, 2.2 }), (-1, new[] { -2.6, 0, 2.6 }) })
            {
                foreach (var z in zs)
                {
                    b.Box(trim, 0.07, 1.08, 1.58, s * 1.31, 1.9, z, f);
                    b.Box(lit, 0.06, 0.9, 1.4, s * 1.33, 1.9, z, f);
                    foreach (var e in new List<double> { -1, 1 })
                        b.Box(curtain, 0.03, 0.9, 0.3, s * 1.355, 1.9, z + e * 0.54, f);
                    b.Box(trim, 0.04, 0.9, 0.05, s * 1.36, 1.9, z, f);
                    b.Box(trim, 0.16, 0.06, 1.7, s * 1.38, 1.36, z, f);
                }
            }
            // The door: its frame, a small window, a handle and the awning over it.
            b.Box(trim, 0.06, 2.02, 1.08, 1.31, 1.42, 0.2, f);
            b.Box(Toon(home ? 0x7a4632 : 0x4a6a88), 0.06, 1.9, 0.9, 1.33, 1.4, 0.2, f);
            b.Box(lit, 0.03, 0.45, 0.4, 1.36, 1.95, 0.2, f);
            b.Box(Toon(0xd2a64a), 0.07, 0.07, 0.07, 1.39, 1.35, 0.52, f);
            b.Add(Toon(home ? 0x8a4a3a : 0x9aa0aa), new BoxGeometry(0.75, 0.05, 1.4), 1.66, 2.55, 0.2, new AddOptions { frame = f, rz = -0.28 });
            b.Box(Toon(0x8a6a48), 0.9, 0.2, 1.1, 1.75, 0.3, 0.2, f);
            b.Box(Toon(0x755838), 0.45, 0.2, 1.1, 2.0, 0.1, 0.2, f);
            b.Box(Toon(home ? 0x4a4640 : 0x8d9299), 2.5, 0.42, 7.9, 0, 0.21, 0, f);
            if (!home)
                return;
            b.Box(Toon(0x8a4a3a), 2.66, 0.18, 8.06, 0, 1.12, 0, f);
        }
        /// The end of a mobile home that faces the yard, in the trailer's own frame (the end is at local
        /// z = 4): a lit window with curtains, a flower box, a meter, a lot number, roof lip and skirting.
        public static void TrailerEnd(Batch b, BatchFrame f, Material lit, string lot)
        {
            double n = Js.Or(Js.Number(lot), 0);
            var curtain = Toon(new List<double> { 0x4878a8, 0xc04848, 0x5a8a4a, 0xc89030 }[(int)(n % 4)]);
            var planter = Toon(new List<double> { 0x5a6a3a, 0x7a4a2a }[(int)(n % 2)]);
            var white = Toon(0xf0ece0);
            double z = 4;
            b.Box(white, 1.3, 1.0, 0.05, 0, 1.95, z + 0.02, f);
            b.Box(lit, 1.14, 0.84, 0.03, 0, 1.95, z + 0.045, f);
            foreach (var s in new List<double> { -1, 1 })
            {
                // Curtains drawn back: wide at the top, tied in at the side.
                var c = new Shape();
                c.MoveTo(s * 0.57, 0.42);
                c.LineTo(s * 0.06, 0.42);
                c.QuadraticCurveTo(s * 0.32, 0.1, s * 0.4, -0.42);
                c.LineTo(s * 0.57, -0.42);
                b.Add(curtain, new ShapeGeometry(c, 6), 0, 1.95, z + 0.066, new AddOptions { frame = f });
            }
            b.Box(white, 0.04, 0.84, 0.03, 0, 1.95, z + 0.075, f);
            b.Box(planter, 1.1, 0.22, 0.26, 0, 1.33, z + 0.15, f);
            for (var i = 0; i < 6; i++)
            {
                double x = -0.44 + i * 0.176;
                b.Add(Toon(0x3f8a3c), new SphereGeometry(0.1, 7, 5), x, 1.47, z + 0.16, new AddOptions { frame = f });
                var petal = Toon(new List<double> { 0xe84a5a, 0xf2c030, 0xe070c0 }[(int)((i + n) % 3)]);
                b.Add(petal, new SphereGeometry(0.06, 6, 5), x, 1.56, z + 0.2, new AddOptions { frame = f });
            }
            // The power meter, panel seams, the roof lip and the skirting slats.
            b.Box(Toon(0xb8bcc2), 0.28, 0.38, 0.12, 1.0, 1.55, z + 0.05, f);
            foreach (var x in new List<double> { -0.9, 0.86 })
                b.Box(Toon(0xa8a59a), 0.025, 1.5, 0.02, x, 2.05, z + 0.005, f);
            b.Box(Toon(0x6a6a70), 2.8, 0.08, 0.34, 0, 2.93, z + 0.06, f);
            for (var i = 0; i < 11; i++)
                b.Box(Toon(0xd8d2c0), 0.06, 0.36, 0.03, -1.2 + i * 0.24, 0.2, z + 0.0, f);
            // The lot number, screwed on in brass bars.
            var bars = DIGIT[lot] ?? "";
            var at = new List<(double, double, bool)> { (0, 0.13, true), (-0.07, 0.065, false), (0.07, 0.065, false), (0, 0, true), (-0.07, -0.065, false),
                (0.07, -0.065, false), (0, -0.13, true) };
            at.ForEach((a_, i) =>
                {
                    var (x, y, flat) = a_;
                    if (bars[(int)i].ToString() == "1")
                        b.Box(Toon(0x2c2a28), flat ? 0.16 : 0.035, flat ? 0.035 : 0.15, 0.03, -1.08 + x, 2.5 + y, z + 0.02, f);
            });
        }
    }
}
