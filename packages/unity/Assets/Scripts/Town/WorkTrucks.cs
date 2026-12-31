using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using Shape = PaidLeave.Three.Shape;
using static PaidLeave.Town.SignKit;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WorkTrucks;

namespace PaidLeave.Town
{
    public class Truck
    {
        internal readonly Kit k = new Kit();
        internal readonly List<Mesh> signs = new List<Mesh>();
        /// From one corner to the other: x, then y, then z.
        public void Span(double c, (double, double) x, (double, double) y, (double, double) z)
        {
                        this.k.Box($"{Js.Str(c)}", x.Item2 - x.Item1, y.Item2 - y.Item1, z.Item2 - z.Item1, (x.Item1 + x.Item2) / 2, (y.Item1 + y.Item2) / 2, (z.Item1 + z.Item2) / 2);
        }
        public void Box(double c, double w, double h, double d, double x, double y, double z, double rx = 0, double ry = 0, double rz = 0)
        {
            this.k.Box($"{Js.Str(c)}", w, h, d, x, y, z, rx, ry, rz);
        }
        /// The same on both sides.
        public void Pair(double c, double w, double h, double d, double x, double y, double z)
        {
            foreach (var s in new List<double> { -1, 1 })
                this.Box(c, w, h, d, x, y, s * z);
        }
        /// A cylinder standing up; `rx` a quarter turn lays it across, `rz` along the truck.
        public void Rod(double c, double r, double h, double x, double y, double z, double rx = 0, double rz = 0, double seg = 10)
        {
            this.k.Cyl($"{Js.Str(c)}", r, h, seg, x, y, z, rx, 0, rz);
        }
        public void Bar(double c, Vector3 a, Vector3 b, double w, double? dIn = null)
        {
            var d = dIn ?? w;
            this.k.Strut($"{Js.Str(c)}", a, b, w, d);
        }
        public void Shape(double c, BufferGeometry g, double x, double y, double z, double rx = 0, double ry = 0, double rz = 0)
        {
            this.k.Put($"{Js.Str(c)}", g, this.k.Xf(x, y, z, rx, ry, rz));
        }
        public void Pane(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 @out)
        {
            this.k.Quad(GLASS, a, b, c, d, @out);
        }
        public void Wheel(double x, double z, double r, double w = 0.26)
        {
            double q = Math.PI / 2;
            this.Rod(TIRE, r, w, x, r, z, q, 0, 18);
            this.Rod(STEEL, r * 0.62, w + 0.02, x, r, z, q, 0, 18);
            this.Rod(BLACK, r * 0.52, w + 0.035, x, r, z, q, 0, 18);
            for (var i = 0; i < 3; i++)
                this.Box(STEEL, r * 1.1, 0.06, w + 0.05, x, r, z, 0, 0, (i * Math.PI) / 3);
            this.Rod(STEEL, r * 0.17, w + 0.08, x, r, z, q, 0, 10);
        }
        /// A pair of wheels, each under a dark arch in the side of the body (`half` its half width).
        public void Axle(double x, double half, double r, double w = 0.26)
        {
            foreach (var s in new List<double> { -1, 1 })
            {
                var arch = new CylinderGeometry(r + 0.1, r + 0.1, 0.06, 14, 1, false, Math.PI / 2, Math.PI);
                this.Shape(BLACK, arch, x, r, s * (half - 0.015), Math.PI / 2);
                this.Wheel(x, s * (half - w / 2 + 0.05), r, w);
            }
        }
        /// Lamps, bumper and plate on the front (`way` 1) or the back (-1) at `x`.
        public void Face(double x, double way, double half, double y)
        {
            var f = way > 0;
            this.Box(BLACK, 0.16, 0.24, half * 2 + 0.06, x + way * 0.05, y - 0.32, 0);
            this.Box(CREAM, 0.02, 0.15, 0.42, x + way * 0.14, y - 0.32, 0);
            foreach (var s in new List<double> { -1, 1 })
            {
                this.Box(BLACK, 0.05, 0.3, 0.34, x + way * 0.01, y, s * (half - 0.27));
                this.Box(f ? LAMP : RED, 0.05, 0.2, 0.22, x + way * 0.03, y, s * (half - 0.25));
                this.Box(AMBER, 0.05, 0.1, 0.07, x + way * 0.03, y, s * (half - 0.06));
            }
        }
        /// A cab with seats, a wheel and glass all round, from its back wall `x0` to the foot of its windscreen `x1`.
        public void Cab(double c, double x0, double x1, double y0, double belt, double top, double half, double rake = 0.3)
        {
            this.Span(c, (x0, x1), (y0, belt), (-half, half));
            double xt = x1 - rake;
            this.Span(c, (x0, xt + 0.06), (top - 0.1, top), (-half, half));
            this.Span(c, (x0, x0 + 0.08), (belt, top - 0.1), (-half, half));
            var (lo, hi, z) = (belt - 0.02, top - 0.06, half - 0.05);
            foreach (var s in new List<double> { -1, 1 })
            {
                this.Bar(c, V(x1 - 0.05, lo, s * z), V(xt, hi, s * z), 0.1);
                this.Pane(V(x0 + 0.08, lo, s * z), V(x1 - 0.05, lo, s * z), V(xt, hi, s * z), V(x0 + 0.08, hi, s * z), V(0, 0, s));
                // The door: its gaps, handle and mirror.
                foreach (var x in new List<double> { x0 + 0.14, x1 - 0.14 })
                    this.Box(BLACK, 0.025, belt - y0 - 0.2, 0.01, x, (belt + y0) / 2, s * (half + 0.002));
                this.Box(STEEL, 0.18, 0.05, 0.04, x0 + 0.32, belt - 0.14, s * (half + 0.015));
                this.Bar(BLACK, V(x1 - 0.15, belt + 0.12, s * half), V(x1 - 0.1, belt + 0.3, s * (half + 0.16)), 0.03);
                this.Box(BLACK, 0.07, 0.34, 0.18, x1 - 0.1, belt + 0.36, s * (half + 0.18));
                this.Box(SEAT, 0.14, 0.62, 0.5, x0 + 0.28, belt + 0.24, s * half * 0.48, 0, 0, 0.12);
                this.Box(BLACK, 0.12, 0.2, 0.28, x0 + 0.23, belt + 0.64, s * half * 0.48, 0, 0, 0.12);
                this.Box(BLACK, 0.02, 0.03, 0.5, x1 - 0.01, belt + 0.05, s * half * 0.4, 0, 0, 0);
            }
            this.Pane(V(x1 - 0.03, lo, -z), V(x1 - 0.03, lo, z), V(xt + 0.03, hi, z), V(xt + 0.03, hi, -z), V(1, 0.3, 0));
            this.Box(BLACK, 0.34, 0.12, half * 2 - 0.16, x1 - 0.24, belt + 0.05, 0);
            this.Shape(BLACK, new TorusGeometry(0.19, 0.025, 6, 14), x1 - 0.5, belt + 0.18, -half * 0.48, 0, Math.PI / 2, 0);
        }
        /// Words on the side (`side` 1 or -1), or on the back (0).
        public void Sign(string text, double ink, double w, double h, double x, double y, double z, double side)
        {
            if (false)
                return;
            var map = PaintTexture(text, ink, w / h);
            var m = new Mesh(new PlaneGeometry(w, h), new MeshLambertMaterial { map = map, transparent = true, depthWrite = false });
            m.position.Set(x, y, z);
            m.rotation.y = side == 0 ? -Math.PI / 2 : side < 0 ? Math.PI : 0;
            this.signs.Push(m);
        }
        public Group Build(string name)
        {
            var g = new Group();
            g.name = name;
            foreach (var (key, geo) in Js.Entries(this.k.Build()))
            {
                var m = new Mesh(geo, key == GLASS ? (Material)Glass() : Toon(Js.Number(key)));
                m.castShadow = m.receiveShadow = key != GLASS;
                g.Add(m);
            }
            g.Add(this.signs.ToArray());
            return g;
        }
    }

    public static partial class WorkTrucks
    {
        /// The working vehicles parked around town: food truck, ice cream truck, garbage truck, tow truck, school bus,
        /// golf cart and motorbike. They came out of Blender as a handful of blocks each, toys next to the cars, so
        /// they are built here the way the cars are: a cab you can look into, lamps, plates, mirrors, real wheels.
        /// The front is at +x, the serving side at +z, the ground at 0. They never move: `glueProps` merges them.
        internal static readonly double BLACK = 0x23262e;
        internal static readonly double TIRE = 0x1b1d23;
        internal static readonly double STEEL = 0xb9c0c8;
        internal static readonly double GREY = 0x767d88;
        internal static readonly double CREAM = 0xeee6cf;
        internal static readonly double WHITE = 0xf2efe6;
        internal static readonly string GLASS = "glass";
        internal static readonly double LAMP = 0xfff0c0;
        internal static readonly double RED = 0xc81e1e;
        internal static readonly double AMBER = 0xf0a020;
        internal static readonly double SEAT = 0x8a5a34;
        public static Vector3 V(double x, double y, double z) => new Vector3(x, y, z);
        internal static Material pane;
        internal static Material Glass() => (pane ??= ToonUnique(new ToonOpts { color = 0x9cc4d4, transparent = true, opacity = 0.35, depthWrite = false }));
        /// A hollow back with a counter to serve from on its +z side. `x`: where it begins and ends; `hatch`: the opening.
        internal static WorkTrucksKitchen Kitchen(Truck t, double c, (double, double) x, (double, double) y, double half, (double, double) hatch)
        {
            var (x0, x1) = x;
            var (y0, y1) = y;
            var (sill, head) = (1.45, 2.4);
            double T = 0.08;
            t.Span(c, x, (y0, y0 + 0.45), (-half, half));
            t.Span(c, x, (y1 - T, y1), (-half, half));
            t.Span(c, x, (y0, y1), (-half, -half + T));
            foreach (var (a, b) in new List<(double, double)> { (x0, x0 + T), (x1 - T, x1) })
                t.Span(c, (a, b), (y0, y1), (-half, half));
            (double, double) z = (half - T, half);
            t.Span(c, x, (y0, sill), z);
            t.Span(c, x, (head, y1), z);
            t.Span(c, (x0, hatch.Item1), (sill, head), z);
            t.Span(c, (hatch.Item2, x1), (sill, head), z);
            var (mid, wide) = ((hatch.Item1 + hatch.Item2) / 2, hatch.Item2 - hatch.Item1);
            // The frame, the counter out over the pavement and what stands inside.
            foreach (var e in new[] { hatch.Item1, hatch.Item2 })
                t.Box(WHITE, 0.07, head - sill, 0.05, e, (sill + head) / 2, half + 0.01);
            t.Box(STEEL, wide + 0.2, 0.06, 0.36, mid, sill, half + 0.12);
            t.Span(0x3a4048, (x0 + T, x1 - T), (y0 + 0.4, y1 - T), (-half + T, -half + T + 0.03));
            t.Box(STEEL, wide, 0.9, 0.5, mid, 1.2, -half + 0.4);
            t.Box(BLACK, wide * 0.4, 0.3, 0.4, mid - wide * 0.22, 1.8, -half + 0.4);
            t.Box(SEAT, wide * 0.9, 0.05, 0.26, mid, 2.2, -half + 0.24);
            for (var i = 0; i < 6; i++)
                t.Rod(new List<double> { RED, CREAM, AMBER }[i % 3], 0.06, 0.2, mid - wide * 0.36 + i * wide * 0.14, 2.33, -half + 0.26);
            return new WorkTrucksKitchen { mid = mid, wide = wide, sill = sill, head = head };
        }
        /// A striped awning over the hatch, on two stays.
        internal static void Awning(Truck t, double a, double b, double mid, double wide, double y, double z, double @out = 0.7)
        {
            double n = 8;
            double w = (wide + 0.3) / n;
            for (var i = 0; i < n; i++)
            {
                double x = mid - (wide + 0.3) / 2 + (i + 0.5) * w;
                t.Box(i % 2 != 0 ? b : a, w, 0.05, @out, x, y - 0.12, z + @out / 2 - 0.02, 0.36);
                t.Box(i % 2 != 0 ? b : a, w, 0.14, 0.03, x, y - 0.31, z + @out - 0.06);
            }
            foreach (var s in new List<double> { -1, 1 })
                t.Bar(STEEL, V(mid + (s * wide) / 2, y - 0.75, z), V(mid + (s * wide) / 2, y - 0.25, z + @out - 0.12), 0.025);
        }
        /// Two doors in the back wall at `x`.
        internal static void BackDoors(Truck t, double c, double x, (double, double) y, double half)
        {
            double h = y.Item2 - y.Item1;
            t.Box(BLACK, 0.02, h, half * 1.5, x - 0.005, y.Item1 + h / 2, 0);
            foreach (var s in new List<double> { -1, 1 })
            {
                t.Box(c, 0.03, h - 0.05, half * 0.72, x - 0.015, y.Item1 + h / 2, s * half * 0.37);
                t.Box(BLACK, 0.02, 0.4, half * 0.42, x - 0.035, y.Item2 - 0.4, s * half * 0.37);
                t.Box(STEEL, 0.05, 0.24, 0.04, x - 0.045, y.Item1 + h * 0.45, s * 0.08);
            }
        }
        internal static Group FoodTruck()
        {
            var t = new Truck();
            double c = 0xe2701c;
            double h = 1.08;
            var it_1 = Kitchen(t, c, (-2.55, 1.25), (0.5, 2.85), h, (-1.75, 0.35));
            var mid = it_1.mid;
            var wide = it_1.wide;
            var head = it_1.head;
            t.Cab(c, 1.25, 2.55, 0.5, 1.45, 2.55, h);
            t.Face(2.55, 1, h, 0.95);
            t.Box(BLACK, 0.04, 0.24, 1.0, 2.56, 0.95, 0);
            foreach (var y in new List<double> { 0.88, 0.95, 1.02 })
                t.Box(STEEL, 0.06, 0.02, 0.96, 2.56, y, 0);
            t.Face(-2.55, -1, h, 1.0);
            BackDoors(t, c, -2.55, (0.75, 2.5), h);
            t.Pair(CREAM, 3.8, 0.16, 0.02, -0.65, 0.78, h);
            Awning(t, RED, CREAM, mid, wide, head + 0.18, h);
            // The menu, a vent and a hatch on the roof, the gas bottle behind.
            t.Box(BLACK, 0.5, 0.8, 0.03, 0.85, 1.75, h + 0.01);
            for (var i = 0; i < 5; i++)
                t.Box(i % 2 != 0 ? AMBER : WHITE, 0.34, 0.04, 0.02, 0.83, 2.03 - i * 0.13, h + 0.025);
            t.Rod(STEEL, 0.17, 0.3, -1.6, 2.98, -0.3);
            t.Rod(STEEL, 0.25, 0.06, -1.6, 3.15, -0.3);
            t.Box(GREY, 0.9, 0.18, 0.8, 0.1, 2.93, 0);
            t.Axle(1.75, h, 0.44);
            t.Axle(-1.6, h, 0.44);
            t.Box(0xb8231c, 2.9, 0.5, 0.08, mid, 3.1, h - 0.1);
            t.Sign("PROBABLE QUESO", CREAM, 2.8, 0.46, mid, 3.1, h - 0.055, 1);
            t.Sign("PROBABLE QUESO", CREAM, 3.2, 0.7, -0.65, 1.9, -h - 0.012, -1);
            return t.Build("prop:food_truck");
        }
        internal static Group IceCreamTruck()
        {
            var t = new Truck();
            double h = 1.04;
            double PINK = 0xf27aa8;
            var it_2 = Kitchen(t, WHITE, (-2.45, 1.15), (0.5, 2.7), h, (-1.5, 0.3));
            var mid = it_2.mid;
            var wide = it_2.wide;
            var head = it_2.head;
            t.Cab(WHITE, 1.15, 2.5, 0.5, 1.4, 2.45, h);
            t.Face(2.5, 1, h, 0.92);
            t.Box(BLACK, 0.04, 0.22, 0.9, 2.51, 0.92, 0);
            t.Face(-2.45, -1, h, 1.0);
            BackDoors(t, WHITE, -2.45, (0.75, 2.4), h);
            t.Pair(PINK, 4.95, 0.3, 0.02, 0.025, 1.0, h);
            t.Pair(0x6fc7d8, 4.95, 0.08, 0.025, 0.025, 1.2, h);
            Awning(t, PINK, WHITE, mid, wide, head + 0.16, h, 0.55);
            // Pictures of what there is, and the biggest cone in town on the roof.
            foreach (var (i, c) in new List<double> { 0xf27aa8, 0x7a4a2a, 0x8ad0a0 }.Entries())
            {
                t.Box(WHITE, 0.22, 0.4, 0.02, 0.5 + i * 0.24 - 0.02, 1.8, h + 0.008);
                t.Box(0xd9a35a, 0.06, 0.16, 0.02, 0.48 + i * 0.24, 1.72, h + 0.022);
                t.Box(c, 0.13, 0.13, 0.02, 0.48 + i * 0.24, 1.88, h + 0.024, 0, 0, 0.78);
            }
            t.Box(PINK, 0.7, 0.08, 0.7, -0.6, 2.73, 0);
            t.Shape(0xd9a35a, new CylinderGeometry(0.36, 0.1, 0.5, 10), -0.6, 3.0, 0);
            t.Shape(0xc08a44, new CylinderGeometry(0.4, 0.38, 0.09, 10), -0.6, 3.25, 0);
            t.Shape(PINK, new IcosahedronGeometry(0.4, 1), -0.6, 3.45, 0);
            t.Shape(RED, new IcosahedronGeometry(0.1, 1), -0.56, 3.88, 0);
            foreach (var s in new List<double> { -1, 1 })
                t.Shape(STEEL, new CylinderGeometry(0.16, 0.05, 0.26, 10, 1), 1.0, 2.86, s * 0.5, 0, 0, -Math.PI / 2);
            t.Axle(1.65, h, 0.42);
            t.Axle(-1.55, h, 0.42);
            t.Sign("COLD CASE ICE CREAM", 0xd8407a, 3.0, 0.62, -0.65, 1.85, -h - 0.012, -1);
            return t.Build("prop:ice_cream_truck");
        }
        internal static Group GarbageTruck()
        {
            var t = new Truck();
            double c = 0x2f8f4a;
            double h = 1.12;
            t.Cab(WHITE, 1.6, 3.12, 0.6, 1.5, 2.45, h, 0.16);
            t.Face(3.12, 1, h, 1.02);
            t.Box(BLACK, 0.05, 0.36, 1.0, 3.13, 1.06, 0);
            foreach (var y in new List<double> { 0.95, 1.06, 1.17 })
                t.Box(STEEL, 0.07, 0.03, 0.96, 3.13, y, 0);
            foreach (var z in new List<double> { -0.5, 0, 0.5 })
                t.Box(AMBER, 0.12, 0.08, 0.14, 2.8, 2.49, z);
            // Chassis, stack, the box with its ribs, and the sloping hopper behind.
            t.Span(BLACK, (-3.0, 1.7), (0.55, 0.85), (-0.5, 0.5));
            t.Rod(STEEL, 0.07, 2.2, 1.45, 1.75, -0.9);
            t.Span(GREY, (0.4, 1.3), (0.5, 0.85), (0.6, 1.05));
            t.Span(c, (-2.2, 1.3), (0.85, 3.0), (-h, h));
            t.Span(0x277a3f, (-2.25, 1.35), (2.95, 3.08), (-h - 0.03, h + 0.03));
            t.Span(0x277a3f, (-2.25, 1.35), (0.85, 1.0), (-h - 0.03, h + 0.03));
            for (var i = 0; i < 5; i++)
                t.Pair(0x277a3f, 0.12, 2.0, 0.08, -2.1 + i * 0.82, 1.95, h);
            foreach (var s in new List<double> { -1, 1 })
            {
                var cheek = new Shape(new List<Vector2> { new Vector2(-2.2, 0.75), new Vector2(-3.2, 0.75), new Vector2(-3.25, 1.4), new Vector2(-2.6, 3.0), new Vector2(-2.2, 3.0) });
                t.Shape(c, new ExtrudeGeometry(cheek, new ExtrudeOptions { depth = 0.12, bevelEnabled = false }), 0, 0, s > 0 ? h - 0.12 : -h);
                t.Bar(STEEL, V(-2.35, 2.7, s * (h + 0.05)), V(-3.0, 1.5, s * (h + 0.05)), 0.09);
                t.Box(AMBER, 0.1, 0.1, 0.1, -2.68, 2.9, s * 0.8);
                t.Box(STEEL, 0.05, 0.7, 0.05, -3.24, 1.75, s * 0.98, 0, 0, 0.38);
            }
            t.Box(c, 0.1, 1.62, h * 2 - 0.2, -2.93, 2.2, 0, 0, 0, -0.386);
            t.Box(BLACK, 0.7, 0.4, h * 2 - 0.24, -2.75, 1.25, 0);
            t.Span(GREY, (-3.25, -2.2), (0.72, 0.95), (-h + 0.1, h - 0.1));
            // What did not quite make it in, and the striped tail with its step.
            foreach (var (i, z) in new List<double> { -0.6, -0.1, 0.45 }.Entries())
                t.Shape(new List<double> { BLACK, 0x3a4048, 0xe8e4d8 }[(int)i], new IcosahedronGeometry(0.24, 0), -2.95, 1.12, z, i, i * 2);
            for (var i = 0; i < 8; i++)
                t.Box(i % 2 != 0 ? WHITE : RED, 0.04, 0.2, 0.26, -3.27, 0.82, -0.91 + i * 0.26);
            t.Box(BLACK, 0.3, 0.06, 2.0, -3.15, 0.5, 0);
            foreach (var s in new List<double> { -1, 1 })
                t.Box(RED, 0.05, 0.14, 0.16, -3.28, 1.05, s * 1.0);
            t.Axle(2.4, h, 0.5, 0.32);
            foreach (var x in new List<double> { -0.55, -1.7 })
                t.Axle(x, h, 0.5, 0.34);
            foreach (var s in new List<double> { 1, -1 })
                t.Sign("TOWN SANITATION\nWE SAW YOUR TRASH", WHITE, 3.1, 1.15, -0.45, 2.05, s * (h + 0.055), s);
            return t.Build("prop:garbage_truck");
        }
        internal static Group TowTruck()
        {
            var t = new Truck();
            double c = 0xf0b81c;
            double h = 0.94;
            t.Cab(c, 0.75, 2.05, 0.5, 1.3, 2.05, h, 0.42);
            t.Span(c, (2.0, 2.62), (0.5, 1.22), (-h, h));
            t.Box(0xd49e12, 0.5, 0.05, 1.1, 2.3, 1.24, 0);
            t.Face(2.62, 1, h, 0.92);
            t.Box(BLACK, 0.04, 0.26, 0.86, 2.63, 0.92, 0);
            for (var i = 0; i < 6; i++)
                t.Box(STEEL, 0.06, 0.24, 0.04, 2.63, 0.92, -0.36 + i * 0.145);
            // Light bar, bed with side boxes and rails, the boom with its cable and hook.
            t.Box(BLACK, 0.22, 0.05, 1.3, 1.15, 2.08, 0);
            foreach (var z in new List<double> { -0.45, 0, 0.45 })
                t.Box(AMBER, 0.2, 0.12, 0.38, 1.15, 2.15, z);
            t.Span(BLACK, (-2.1, 0.8), (0.55, 0.8), (-0.5, 0.5));
            t.Span(GREY, (-2.2, 0.72), (0.8, 1.0), (-h, h));
            t.Pair(c, 2.86, 0.34, 0.16, -0.73, 1.12, h - 0.08);
            foreach (var x in new List<double> { -0.05, 0.4 })
                t.Pair(0xd49e12, 0.38, 0.22, 0.02, x, 1.12, h + 0.005);
            t.Pair(STEEL, 0.1, 0.03, 0.03, 0.18, 1.12, h + 0.02);
            t.Box(BLACK, 0.08, 1.0, 1.5, 0.66, 1.5, 0);
            foreach (var s in new List<double> { -1, 1 })
            {
                t.Bar(c, V(0.2, 1.05, s * 0.34), V(-1.95, 2.3, s * 0.09), 0.13);
                t.Bar(STEEL, V(-0.9, 1.0, s * 0.3), V(-0.95, 1.75, s * 0.22), 0.08);
                t.Rod(BLACK, 0.13, 0.12, -1.98, 2.32, s * 0.02, Math.PI / 2);
            }
            t.Rod(STEEL, 0.16, 0.5, 0.1, 1.2, 0, Math.PI / 2);
            t.Bar(BLACK, V(0.1, 1.35, 0), V(-1.95, 2.44, 0), 0.03);
            t.Bar(BLACK, V(-2.1, 2.3, 0), V(-2.1, 1.35, 0), 0.03);
            t.Shape(RED, new TorusGeometry(0.1, 0.03, 6, 12, 4.6), -2.1, 1.25, 0, 0, 0, 2.4);
            t.Face(-2.18, -1, h, 0.9);
            t.Axle(2.0, h, 0.42);
            t.Axle(-1.2, h, 0.42);
            foreach (var s in new List<double> { 1, -1 })
                t.Sign("WE SAW YOU PARK", BLACK, 1.0, 0.24, 1.4, 0.98, s * (h + 0.012), s);
            return t.Build("prop:tow_truck");
        }
        internal static Group SchoolBus()
        {
            var t = new Truck();
            double c = 0xf0b010;
            double h = 1.17;
            var (x0, x1, belt, head) = (-4.45, 4.1, 1.85, 2.65);
            t.Span(c, (x0, x1), (0.6, belt), (-h, h));
            t.Span(c, (x0, x1), (head, 2.95), (-h, h));
            t.Span(WHITE, (x0 + 0.15, x1 - 0.15), (2.93, 3.05), (-h + 0.2, h - 0.2));
            // A post between every two windows, a seat behind every window.
            double n = 9;
            double step = (x1 - x0 - 0.1) / n;
            for (var i = 0; i <= n; i++)
                t.Pair(c, 0.14, head - belt + 0.02, 0.08, x0 + 0.05 + i * step, (belt + head) / 2, h - 0.04);
            for (var i = 0; i < n; i++)
            {
                double x = x0 + 0.05 + (i + 0.5) * step;
                if (i < n - 1)
                {
                    foreach (var s in new List<double> { -1, 1 })
                        t.Box(0x2d6a58, 0.12, 0.55, 0.8, x, belt + 0.1, s * 0.62);
                }
                t.Pair(BLACK, step - 0.14, 0.03, 0.03, x, belt + 0.42, h - 0.03);
            }
            foreach (var s in new List<double> { -1, 1 })
                t.Pane(V(x0, belt, s * (h - 0.05)), V(x1, belt, s * (h - 0.05)), V(x1, head, s * (h - 0.05)), V(x0, head, s * (h - 0.05)), V(0, 0, s));
            foreach (var x in new List<double> { x0 + 0.04, x1 - 0.04 })
                t.Pane(V(x, belt, -h), V(x, belt, h), V(x, head, h), V(x, head, -h), V(x, 0, 0));
            t.Box(c, 0.1, head - belt, 0.12, x0 + 0.05, (belt + head) / 2, 0);
            t.Pair(BLACK, x1 - x0, 0.07, 0.02, (x0 + x1) / 2, 1.68, h);
            t.Pair(BLACK, x1 - x0, 0.07, 0.02, (x0 + x1) / 2, 1.2, h);
            t.Pair(BLACK, x1 - x0, 0.07, 0.02, (x0 + x1) / 2, 0.78, h);
            // The hood, its lamps and mirrors on stalks.
            t.Span(c, (x1, 5.5), (0.6, 1.62), (-0.98, 0.98));
            t.Span(BLACK, (x1, 5.4), (1.62, 1.66), (-0.8, 0.8));
            t.Face(5.5, 1, 1.02, 1.05);
            t.Box(BLACK, 0.04, 0.6, 0.9, 5.51, 1.2, 0);
            for (var i = 0; i < 5; i++)
                t.Box(STEEL, 0.06, 0.04, 0.86, 5.51, 0.98 + i * 0.11, 0);
            t.Box(BLACK, 0.3, 0.14, 1.9, x1 - 0.25, belt + 0.04, 0);
            t.Shape(BLACK, new TorusGeometry(0.22, 0.03, 6, 14), x1 - 0.5, belt + 0.2, -0.6, 0, Math.PI / 2, 0);
            foreach (var s in new List<double> { -1, 1 })
            {
                t.Bar(BLACK, V(5.2, 1.6, s * 0.8), V(5.35, 2.0, s * 1.05), 0.03);
                t.Box(BLACK, 0.06, 0.3, 0.2, 5.35, 2.1, s * 1.05);
                // Warning lamps, front and back.
                foreach (var x in new List<double> { x0, x1 })
                {
                    t.Box(BLACK, 0.06, 0.24, 0.62, x, 2.8, s * 0.78);
                    t.Box(RED, 0.1, 0.16, 0.18, x, 2.8, s * 0.93);
                    t.Box(AMBER, 0.1, 0.16, 0.18, x, 2.8, s * 0.64);
                }
            }
            t.Face(x0, -1, h, 1.0);
            t.Box(BLACK, 0.02, 1.15, 0.86, x0 - 0.005, 1.25, 0);
            t.Box(c, 0.03, 1.1, 0.8, x0 - 0.015, 1.25, 0);
            // The folding door on the pavement side, and the stop sign on the other.
            t.Box(BLACK, 0.72, 1.95, 0.02, 3.52, 1.6, h + 0.004);
            foreach (var s in new List<double> { -1, 1 })
                t.Box(0x9cc4d4, 0.28, 1.7, 0.02, 3.52 + s * 0.17, 1.6, h + 0.012);
            t.Shape(RED, new CylinderGeometry(0.24, 0.24, 0.04, 8), 3.3, 1.45, -h - 0.04, Math.PI / 2, 0, Math.PI / 8);
            t.Box(WHITE, 0.3, 0.07, 0.02, 3.3, 1.45, -h - 0.065);
            t.Axle(4.65, 1.02, 0.48, 0.3);
            t.Axle(-2.6, h, 0.48, 0.32);
            foreach (var s in new List<double> { 1, -1 })
                t.Sign("CEDAR SCHOOL · NOBODY LEFT BEHIND (THIS TIME)", BLACK, 5.6, 0.34, -0.9, 1.44, s * (h + 0.012), s);
            return t.Build("prop:school_bus");
        }
        internal static Group GolfCart()
        {
            var t = new Truck();
            double c = 0x2f8f4a;
            t.Span(BLACK, (-0.95, 0.95), (0.28, 0.36), (-0.5, 0.5));
            // The nose, sloping back to the dash; the box under the bench; the bag rack.
            var nose = new Shape(new List<Vector2> { new Vector2(1.08, 0.3), new Vector2(1.08, 0.55), new Vector2(0.72, 0.98), new Vector2(0.6, 0.98), new Vector2(0.55, 0.3) });
            t.Shape(c, new ExtrudeGeometry(nose, new ExtrudeOptions { depth = 1.12, bevelEnabled = false }), 0, 0, -0.56);
            t.Span(c, (-1.05, -0.02), (0.3, 0.62), (-0.56, 0.56));
            t.Box(BLACK, 0.1, 0.12, 1.16, 1.07, 0.34, 0);
            t.Box(BLACK, 0.1, 0.12, 1.16, -1.05, 0.34, 0);
            foreach (var s in new List<double> { -1, 1 })
            {
                t.Box(LAMP, 0.05, 0.1, 0.2, 1.0, 0.66, s * 0.4, 0, 0, 0.7);
                t.Box(RED, 0.04, 0.08, 0.14, -1.06, 0.52, s * 0.44);
                t.Box(CREAM, 0.46, 0.12, 0.5, -0.26, 0.7, s * 0.27);
                t.Box(CREAM, 0.1, 0.42, 0.5, -0.52, 0.97, s * 0.27, 0, 0, 0.16);
                t.Bar(STEEL, V(0.66, 0.95, s * 0.52), V(0.5, 1.86, s * 0.52), 0.045);
                t.Bar(STEEL, V(-0.62, 0.62, s * 0.52), V(-0.7, 1.86, s * 0.52), 0.045);
                t.Bar(STEEL, V(-0.05, 0.86, s * 0.54), V(-0.55, 0.86, s * 0.54), 0.04);
                foreach (var x in new List<double> { 0.76, -0.72 })
                    t.Wheel(x, s * 0.5, 0.22, 0.17);
            }
            t.Pane(V(0.68, 0.98, -0.5), V(0.68, 0.98, 0.5), V(0.52, 1.84, 0.5), V(0.52, 1.84, -0.5), V(1, 0.2, 0));
            t.Bar(BLACK, V(0.62, 0.8, -0.27), V(0.34, 1.0, -0.27), 0.04);
            t.Shape(BLACK, new TorusGeometry(0.15, 0.02, 6, 14), 0.32, 1.02, -0.27, 0, Math.PI / 2, 0.6);
            t.Span(WHITE, (-0.95, 0.75), (1.86, 1.92), (-0.6, 0.6));
            t.Span(c, (-0.97, 0.77), (1.83, 1.87), (-0.62, 0.62));
            // A bag of clubs that is somebody's whole personality.
            t.Rod(0x2a5aa8, 0.14, 0.8, -0.88, 0.98, 0.22, 0, 0.12);
            t.Rod(WHITE, 0.15, 0.06, -0.93, 1.38, 0.22, 0, 0.12);
            foreach (var (i, z) in new List<double> { 0.15, 0.22, 0.29 }.Entries())
            {
                t.Rod(STEEL, 0.012, 0.36, -0.95 + (i % 2) * 0.05, 1.52, z);
                t.Box(new List<double> { BLACK, STEEL, 0x8a5a34 }[(int)i], 0.1, 0.05, 0.05, -0.93, 1.7, z);
            }
            return t.Build("prop:golf_cart");
        }
        internal static Group Motorbike()
        {
            var t = new Truck();
            double c = 0xc4261d;
            double q = Math.PI / 2;
            foreach (var x in new List<double> { 0.72, -0.7 })
            {
                t.Shape(TIRE, new TorusGeometry(0.27, 0.07, 8, 20), x, 0.34, 0);
                t.Shape(STEEL, new TorusGeometry(0.2, 0.018, 6, 20), x, 0.34, 0);
                for (var i = 0; i < 4; i++)
                    t.Box(STEEL, 0.4, 0.018, 0.02, x, 0.34, 0, 0, 0, (i * Math.PI) / 4);
                t.Rod(STEEL, 0.05, 0.14, x, 0.34, 0, q);
                t.Rod(BLACK, 0.12, 0.012, x, 0.34, 0.05, q, 0, 14);
            }
            foreach (var s in new List<double> { -1, 1 })
            {
                t.Bar(STEEL, V(0.72, 0.34, s * 0.1), V(0.42, 0.98, s * 0.1), 0.045);
                t.Bar(BLACK, V(-0.7, 0.34, s * 0.1), V(-0.12, 0.42, s * 0.1), 0.05);
                t.Bar(STEEL, V(-0.62, 0.42, s * 0.12), V(-0.46, 0.76, s * 0.12), 0.05);
                t.Bar(BLACK, V(0.4, 1.0, s * 0.05), V(0.24, 1.06, s * 0.33), 0.035);
                t.Box(BLACK, 0.15, 0.055, 0.055, 0.2, 1.06, s * 0.33, 0, 0, 0.1);
                t.Bar(STEEL, V(0.3, 1.06, s * 0.24), V(0.3, 1.24, s * 0.3), 0.018);
                t.Box(BLACK, 0.03, 0.09, 0.14, 0.3, 1.28, s * 0.32);
                t.Rod(STEEL, 0.03, 0.14, -0.08, 0.33, s * 0.2, q);
            }
            // Frame, engine with its fins, exhaust, tank, seat, tail.
            t.Bar(BLACK, V(0.42, 0.9, 0), V(0.24, 0.34, 0), 0.06);
            t.Bar(BLACK, V(0.26, 0.3, 0), V(-0.2, 0.3, 0), 0.06);
            t.Bar(BLACK, V(0.42, 0.86, 0), V(-0.62, 0.72, 0), 0.06);
            t.Box(GREY, 0.36, 0.24, 0.26, 0.02, 0.42, 0);
            for (var i = 0; i < 4; i++)
                t.Box(STEEL, 0.24, 0.025, 0.24, 0.08, 0.56 + i * 0.045, 0, 0, 0, 0.15);
            t.Rod(STEEL, 0.1, 0.3, -0.06, 0.42, 0, q, 0, 12);
            t.Bar(STEEL, V(0.2, 0.5, 0.15), V(0.1, 0.26, 0.17), 0.05);
            t.Bar(STEEL, V(0.1, 0.26, 0.17), V(-0.86, 0.36, 0.19), 0.08);
            t.Shape(c, new IcosahedronGeometry(0.24, 1).Scale(1.15, 0.62, 0.72), 0.16, 0.92, 0);
            t.Rod(STEEL, 0.04, 0.03, 0.2, 1.07, 0);
            t.Box(BLACK, 0.4, 0.09, 0.27, -0.24, 0.86, 0, 0, 0, 0.05);
            t.Box(BLACK, 0.26, 0.1, 0.22, -0.52, 0.91, 0, 0, 0, -0.12);
            foreach (var x in new List<double> { 0.72, -0.7 })
                t.Shape(c, new CylinderGeometry(0.37, 0.37, 0.17, 10, 1, false, Math.PI * (x > 0 ? 0.75 : 0.7), Math.PI * 0.55), x, 0.35, 0, q);
            t.Box(RED, 0.04, 0.07, 0.12, -1.0, 0.72, 0);
            t.Box(CREAM, 0.02, 0.1, 0.17, -1.03, 0.6, 0);
            t.Rod(BLACK, 0.1, 0.12, 0.54, 0.94, 0, 0, q, 12);
            t.Rod(LAMP, 0.085, 0.13, 0.55, 0.94, 0, 0, q, 12);
            t.Bar(BLACK, V(-0.14, 0.32, -0.08), V(-0.22, 0.02, -0.3), 0.03);
            return t.Build("prop:motorbike");
        }
        /// By the name the level files call them.
        public static readonly Table<Func<Group>> WORK_TRUCKS = new Table<Func<Group>> { ["food_truck"] = FoodTruck, ["ice_cream_truck"] = IceCreamTruck,
            ["garbage_truck"] = GarbageTruck, ["tow_truck"] = TowTruck, ["school_bus"] = SchoolBus, ["golf_cart"] = GolfCart, ["motorbike"] = Motorbike };
    }

    public sealed class WorkTrucksKitchen
    {
        public double mid;
        public double wide;
        public double sill;
        public double head;
    }

}
