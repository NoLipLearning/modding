using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.SignKit;

namespace PaidLeave.Town
{
    public static partial class YardKit
    {
        /// Freight for a storage yard: shipping containers and big wooden crates. `params`: `w`, `h`, `d` (the size
        /// of the collision box in the level file, which the piece fills exactly) and `color`; a container's
        /// `text` is painted on its long sides. They stood in the cartel's yard as bare coloured boxes.
        internal static (double, double, double) Size(Table<object> p, double w, double h, double d) => (Js.Number(p["w"] ?? w), Js.Number(p["h"] ?? h), Js.Number(p["d"] ?? d));
        internal static double Shade(double hex, double k) => new Color(hex).MultiplyScalar(k).GetHex();
        /// Built with its long side along x, the doors at +x; turned when the box is longer the other way.
        internal static Group Container(Table<object> p)
        {
            var (w, h, d) = Size(p, 6, 2.6, 2.4);
            var (@long, deep) = (Math.Max(w, d), Math.Min(w, d));
            double color = Js.Number(p["color"] ?? 0x2a4a7a);
            var (dark, rib, steel) = (Shade(color, 0.6), Shade(color, 0.82), (double)0xb4b8c0);
            var k = new PartKit();
            double RIB = 0.05;
            var (hx, hz) = (@long / 2, deep / 2);
            k.Box(color, (@long - 2 * RIB, h - 0.06, deep - 2 * RIB), (0, h / 2, 0));
            // The frame: a post at every corner, a rail along every edge.
            foreach (var s in new List<double> { -1, 1 })
            {
                foreach (var e in new List<double> { -1, 1 })
                    k.Box(dark, (0.16, h, 0.16), (e * (hx - 0.08), h / 2, s * (hz - 0.08)));
                foreach (var y in new List<double> { 0.08, h - 0.07 })
                {
                    k.Box(dark, (@long - 0.3, 0.14, 0.1), (0, y, s * (hz - 0.05)));
                    k.Box(dark, (0.1, 0.14, deep - 0.3), (s * (hx - 0.05), y, 0));
                }
            }
            // Pressed steel sides and back.
            double high = h - 0.3;
            double across = Js.Round((@long - 0.5) / 0.3);
            for (var i = 0; i <= across; i++)
            {
                double x = -hx + 0.25 + (i * (@long - 0.5)) / across;
                foreach (var s in new List<double> { -1, 1 })
                    k.Box(rib, (0.13, high, 0.04), (x, h / 2, s * (hz - RIB + 0.01)));
            }
            for (var i = 0; i < 6; i++)
                k.Box(rib, (0.04, high, 0.13), (-hx + RIB - 0.01, h / 2, -hz + 0.35 + (i * (deep - 0.7)) / 5));
            // Two doors: the gap, the locking bars and their handles.
            k.Box(0x15171c, (0.02, high, 0.03), (hx - RIB + 0.005, h / 2, 0));
            foreach (var z in new List<double> { -0.72, -0.28, 0.28, 0.72 })
            {
                k.Tube(steel, (0.02, 0.02, high), (hx - 0.025, h / 2, (z * deep) / 2.4), (0, 0, 0), 8);
                k.Box(steel, (0.03, 0.04, 0.24), (hx - 0.018, h * 0.42, (z * deep) / 2.4 + 0.1));
            }
            var g = k.Build("set:container");
            if ((p["text"] is string))
            {
                var (tw, th) = (@long * 0.62, h * 0.3);
                var mat = new MeshLambertMaterial { map = PaintTexture((string)p["text"], 0xf0ece0, tw / th), transparent = true, depthWrite = false };
                foreach (var s in new List<double> { -1, 1 })
                {
                    var m = new Mesh(new PlaneGeometry(tw, th), mat);
                    m.position.Set(0, h * 0.62, s * (hz + 0.012));
                    if (s < 0)
                        m.rotation.y = Math.PI;
                    g.Add(m);
                }
            }
            if (d > w)
            {
                foreach (var c in g.children)
                    c.ApplyMatrix4(new Matrix4().MakeRotationY(Math.PI / 2));
            }
            return g;
        }
        /// A nailed-up crate: planks with gaps, a frame round every side and a brace across it.
        internal static Group WoodCrate(Table<object> p)
        {
            var (w, h, d) = Size(p, 1.4, 1.3, 1.4);
            double color = Js.Number(p["color"] ?? 0x9a7448);
            var (gap, frame) = (Shade(color, 0.35), Shade(color, 0.78));
            var k = new PartKit();
            k.Box(gap, (w - 0.12, h - 0.04, d - 0.12), (0, h / 2, 0));
            double rows = Js.Round(h / 0.22);
            double ph = h / rows;
            for (var i = 0; i < rows; i++)
            {
                double tone = Shade(color, new List<double> { 1, 0.92, 1.06 }[i % 3]);
                k.Box(tone, (w - 0.07, ph - 0.025, d - 0.07), (0, (i + 0.5) * ph, 0));
            }
            foreach (var (across, @out, turned) in new List<(double, double, bool)> { (w, d / 2, false), (d, w / 2, true) })
            {
                foreach (var s in new List<double> { -1, 1 })
                {
                    PartKit Put(double len, double tall, double a, double y, double tilt = 0) => turned ? k.Box(frame, (0.035, tall, len), (s * (@out - 0.0175), y, a),
                        (tilt, 0, 0)) : k.Box(frame, (len, tall, 0.035), (a, y, s * (@out - 0.0175)), (0, 0, tilt));
                    foreach (var y in new List<double> { 0.07, h - 0.07 })
                        Put(across, 0.14, 0, y);
                    foreach (var e in new List<double> { -1, 1 })
                        Put(0.14, h - 0.28, e * (across / 2 - 0.07), h / 2);
                    var (run, rise) = (across - 0.28, h - 0.28);
                    Put(Js.Hypot(run, rise) - 0.12, 0.11, 0, h / 2, Math.Atan2(rise, run));
                }
            }
            return k.Build("set:woodCrate");
        }
        /// A steel warehouse with a big roller door in its front (-x). It was a grey box with a blue box for a door.
        internal static Group Depot(Table<object> p)
        {
            var (w, h, d) = Size(p, 10, 6, 15);
            double color = Js.Number(p["color"] ?? 0x6f6a5e);
            double door = Js.Number(p["door"] ?? 0x23252b);
            var (@base, line) = (Shade(color, 0.45), Shade(color, 0.86));
            double steel = 0x8a8f98;
            var k = new PartKit();
            var (hx, hz) = (w / 2, d / 2);
            k.Box(color, (w - 0.1, h, d - 0.1), (0, h / 2, 0));
            // Footing, the cap of the walls, a post at every corner.
            k.Box(@base, (w, 0.7, d), (0, 0.35, 0));
            k.Box(@base, (w + 0.16, 0.3, d + 0.16), (0, h - 0.13, 0));
            foreach (var s in new List<double> { -1, 1 })
            {
                foreach (var e in new List<double> { -1, 1 })
                    k.Box(@base, (0.26, h - 0.3, 0.26), (s * (hx - 0.12), h / 2, e * (hz - 0.12)));
            }
            // Pressed steel walls, all four.
            var (low, high) = (0.7, h - 0.3);
            PartKit Rib(double x, double z, bool along, double? fromIn = null)
            {
                var from = fromIn ?? low;
                return k.Box(line, along ? (0.12, high - from, 0.05) : (0.05, high - from, 0.12), (x, (from + high) / 2, z));
            }
            for (var i = 1; i < Js.Round(w / 0.6); i++)
            {
                foreach (var s in new List<double> { -1, 1 })
                    Rib(-hx + (i * w) / Js.Round(w / 0.6), s * (hz - 0.03), true);
            }
            var (dw, dh) = (4.0, 3.2);
            for (var i = 1; i < Js.Round(d / 0.6); i++)
            {
                double z = -hz + (i * d) / Js.Round(d / 0.6);
                Rib(hx - 0.03, z, false);
                Rib(-hx + 0.03, z, false, Math.Abs(z) < dw / 2 + 0.3 ? dh + 0.3 : low);
            }
            // The roller door: slats in a frame, a handle, posts that take the knocks.
            k.Box(@base, (0.2, dh, dw), (-hx, dh / 2, 0));
            for (var i = 0; i < 10; i++)
                k.Box(Shade(door, 1.7), (0.04, dh / 10 - 0.07, dw - 0.1), (-hx - 0.1, (i + 0.5) * (dh / 10), 0));
            foreach (var s in new List<double> { -1, 1 })
            {
                k.Box(steel, (0.32, dh + 0.2, 0.2), (-hx, dh / 2 + 0.1, s * (dw / 2 + 0.08)));
                k.Tube(0xe0b020, (0.09, 0.09, 0.9), (-hx - 0.3, 0.45, s * (dw / 2 + 0.35)), (0, 0, 0), 10);
            }
            k.Box(steel, (0.36, 0.3, dw + 0.36), (-hx, dh + 0.12, 0));
            k.Box(steel, (0.05, 0.05, 0.5), (-hx - 0.14, 0.5, 0));
            // On the roof: two vents and the cooling.
            foreach (var z in new List<double> { -4, 4 })
                k.Box(steel, (1.1, 0.5, 1.1), (1, h + 0.25, z));
            k.Box(steel, (1.8, 0.8, 1.4), (-1.6, h + 0.4, 0.6));
            return k.Build("set:depot");
        }
        public static readonly Table<Func<Table<object>, SetView>> YARD_PIECES = new Table<Func<Table<object>, SetView>> { ["container"] = p => Container(p), ["woodCrate"] = p => WoodCrate(p), ["depot"] = p => Depot(p) };
    }

}
