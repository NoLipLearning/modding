using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using Shape = PaidLeave.Three.Shape;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WorldTex;

namespace PaidLeave.Town
{
    using Side = PaidLeave.Three.Side;
    public static partial class TicketPlace
    {
        public static Vector3 V(double x, double y, double z) => new Vector3(x, y, z);
        internal static double Jit(double i, double k)
        {
            double v = V8.Sin(i * 127.1 + k * 311.7) * 43758.5453;
            return v - Math.Floor(v);
        }
        internal static double Num(object v, double @or) => ((v is double) ? ((double)v) : @or);
        internal static readonly JsMap<string, Texture> textures = new JsMap<string, Texture>();
        /// A picture painted once; `metres` makes it repeat at that size. (Tests have no canvas: no picture.)
        public static Texture Tex(string key, double w, double h, double metres, Action<Pen> draw)
        {
            var hit = textures.Get(key);
            if (hit != null)
                return hit;
            CanvasTexture t = null;
            if (true)
            {
                var c = new Page();
                c.width = w;
                c.height = h;
                draw(c.GetContext());
                t = new CanvasTexture(c);
                t.srgb = true;
                t.anisotropy = 8;
                if (metres != 0)
                {
                    t.wrapS = t.wrapT = Wrap.Repeat;
                    t.repeat.Set(1 / metres, 1 / metres);
                }
            }
            textures.Set(key, t);
            return t;
        }
        /// Brick courses, half-lapped. A tile is 0.96 m.
        internal static Texture BrickTex() => Tex("brick", 256, 256, 0.96, x =>
            {
                x.fillStyle = "#8f8a80";
                x.FillRect(0, 0, 256, 256);
                for (var r = 0; r < 12; r++)
                {
                    for (int i = -1; i < 4; i++)
                    {
                        double v = 188 + Math.Floor(Jit(r * 5 + i, 3) * 60);
                        x.fillStyle = $"rgb({Js.Str(v)},{Js.Str(v - 8)},{Js.Str(v - 14)})";
                        x.FillRect(i * 64 + (r % 2 != 0 ? 32 : 0) + 2, r * 21.33 + 2, 60, 18);
                    }
                }
        });
        /// Ribbed sheet metal. A tile is 0.9 m.
        internal static Texture RibTex() => Tex("rib", 96, 8, 0.9, x =>
            {
                x.fillStyle = "#e6e6e6";
                x.FillRect(0, 0, 96, 8);
                for (var i = 0; i < 3; i++)
                {
                    x.fillStyle = "#fff";
                    x.FillRect(i * 32, 0, 6, 8);
                    x.fillStyle = "#8c8c8c";
                    x.FillRect(i * 32 + 6, 0, 3, 8);
                }
        });
        /// A sign: lines of lettering on a flat board.
        public static MeshToonMaterial SignMat(string text, string ink, string board, double w, double h)
        {
            var map = Tex($"sign|{text}|{ink}|{board}", 1024, Js.Round((1024 * h) / w), 0, x => DrawSign(x, text, ink, board));
            return map != null ? Toon(0xffffff, new ToonOpts { raw = true, map = map }) : Toon(0xffffff);
        }
        /// The lettering of a sign, over the whole of a canvas or a `width` x `height` piece of one.
        public static void DrawSign(Pen x, string text, string ink, string board, double? widthIn = null, double? heightIn = null)
        {
            var width = widthIn ?? x.canvas.width;
            var height = heightIn ?? x.canvas.height;
            x.fillStyle = board;
            x.FillRect(0, 0, width, height);
            x.strokeStyle = ink;
            x.lineWidth = width / 102;
            double edge = width / 73;
            x.StrokeRect(edge, edge, width - 2 * edge, height - 2 * edge);
            var lines = text.Cut("\n");
            string Font(double s) => (x.font = $"900 {Js.Str(s)}px \"Arial Black\", Impact, sans-serif");
            double size = (height * 0.76) / lines.Count / 1.1;
            Font(size);
            double wide = Js.Max(lines.Map(l => x.MeasureText(l).width));
            if (wide > width * 0.88)
                Font((size *= (width * 0.88) / wide));
            x.fillStyle = ink;
            x.textAlign = "center";
            x.textBaseline = "middle";
            lines.ForEach((l, i) => x.FillText(l, width / 2, height / 2 + (i - (double)(lines.Count - 1) / 2) * size * 1.1));
        }
        internal static readonly double BRICK = 0x7a4630;
        internal static readonly double RED_BRICK = 0x6a2c24;
        internal static MeshToonMaterial Brick(double hex) => Toon(hex, new ToonOpts { map = BrickTex() });
        public static MeshToonMaterial Shingle(double hex) => Toon(hex, new ToonOpts { map = ShingleTex() });
        internal static MeshToonMaterial Rib(double hex) => Toon(hex, new ToonOpts { map = RibTex() });
        internal static MeshToonMaterial White() => Toon(0xe8e6de);
        internal static MeshToonMaterial Glass() => Toon(0x1c2833);
        public static Group Done(Batch b, string name)
        {
            var g = new Group();
            g.name = $"set:{name}";
            b.Flush(g, true);
            return g;
        }
        /// A gable roof whose ridge runs along z: `w` across, `d` long, from `eave` up to `ridge`, overhanging by `o`.
        public static void Gable(Batch b, Material m, double w, double d, double eave, double ridge, double o)
        {
            double slope = (ridge - eave) / (w / 2);
            double hx = w / 2 + o;
            double y0 = eave - slope * o;
            double hz = d / 2 + o;
            var edge = Toon(0x4a3a2e);
            foreach (var s in new List<double> { -1, 1 })
            {
                b.Add(m, QuadGeo(V(s * hx, y0 + 0.16, -hz), V(s * hx, y0 + 0.16, hz), V(0, ridge + 0.16, hz), V(0, ridge + 0.16, -hz), V(s * slope, 1, 0)), 0, 0, 0);
                // The underside, the gutter board and the sloping boards at both ends.
                b.Add(edge, QuadGeo(V(s * hx, y0, -hz), V(s * hx, y0, hz), V(0, ridge, hz), V(0, ridge, -hz), V(-s * slope, -1, 0)), 0, 0, 0);
                b.Box(edge, 0.06, 0.24, hz * 2, s * hx, y0 + 0.06, 0);
                foreach (var z in new List<double> { -hz, hz })
                    b.Add(edge, new BoxGeometry(Js.Hypot(hx, ridge - y0), 0.26, 0.07), (s * hx) / 2, (y0 + ridge) / 2 + 0.07, z, new AddOptions { rz = -s * Math.Atan(slope) });
            }
        }
        internal static Group BrickChurch()
        {
            // A wide, low brick gable end to the road with a dark cross on it, a brown roof, and a white
            // steeple standing up out of the roof behind the front.
            var b = new Batch();
            double W = 22;
            double D = 15;
            double EAVE = 3.4;
            double RIDGE = 8;
            var wall = Brick(BRICK);
            var wood = Toon(0x2e1c14);
            b.Mbox(wall, W, EAVE, D, 0, EAVE / 2, 0);
            foreach (var s in new List<double> { -1, 1 })
                b.Add(wall, TriGeo(V(-W / 2, EAVE, (s * D) / 2), V(W / 2, EAVE, (s * D) / 2), V(0, RIDGE, (s * D) / 2), V(0, 0, s)), 0, 0, 0);
            Gable(b, Shingle(0x5e4c3c), W, D, EAVE, RIDGE, 0.9);
            double f = D / 2;
            // The cross, on a paler brick panel.
            b.Mbox(Brick(0x94593c), 4.4, 6.0, 0.12, 0, 3.0, f + 0.05);
            b.Box(wood, 0.34, 3.4, 0.16, 0, 4.0, f + 0.16);
            b.Box(wood, 1.9, 0.34, 0.16, 0, 4.7, f + 0.16);
            // Double doors under a flat porch at the side, tall narrow windows.
            b.Box(White(), 4.2, 0.22, 2.4, 6.4, 2.9, f + 1.1);
            foreach (var x in new List<double> { 4.6, 8.2 })
                b.Box(White(), 0.2, 2.8, 0.2, x, 1.4, f + 2.1);
            b.Box(wood, 2.0, 2.3, 0.1, 6.4, 1.15, f + 0.04);
            b.Box(White(), 0.06, 2.3, 0.12, 6.4, 1.15, f + 0.05);
            b.Box(Toon(0xa9a49a), 4.4, 0.12, 2.6, 6.4, 0.06, f + 1.2);
            foreach (var x in new List<double> { -8.6, -6.6, -4.6 })
            {
                b.Box(White(), 0.9, 2.2, 0.08, x, 2.0, f + 0.03);
                b.Box(Glass(), 0.7, 2.0, 0.1, x, 2.0, f + 0.05);
            }
            foreach (var s in new List<double> { -1, 1 })
            {
                foreach (var z in new List<double> { -5, -1.6, 1.8, 5.2 })
                {
                    b.Box(White(), 0.08, 2.0, 1.1, s * (W / 2 + 0.02), 1.9, z);
                    b.Box(Glass(), 0.1, 1.8, 0.9, s * (W / 2 + 0.04), 1.9, z);
                }
            }
            // Steeple: base on the ridge, louvred box, thin octagon spire, cross. 16 m to the top.
            double z2 = 2.6;
            b.Box(White(), 2.3, 2.2, 2.3, 0, 8.6, z2);
            b.Box(White(), 2.6, 0.16, 2.6, 0, 9.75, z2);
            b.Box(White(), 1.7, 1.5, 1.7, 0, 10.5, z2);
            foreach (var (dx, dz) in new List<(double, double)> { (0.86, 0), (-0.86, 0), (0, 0.86), (0, -0.86) })
                b.Box(Toon(0x8a939c), dx != 0 ? 0.04 : 0.8, 1.0, dz != 0 ? 0.04 : 0.8, dx, 10.5, z2 + dz);
            b.Box(White(), 2.0, 0.14, 2.0, 0, 11.3, z2);
            b.Add(White(), new CylinderGeometry(0.62, 0.72, 0.6, 8), 0, 11.65, z2);
            b.Add(White(), new ConeGeometry(0.6, 3.4, 8), 0, 13.6, z2);
            b.Box(Toon(0xc8a040), 0.07, 0.9, 0.07, 0, 15.55, z2);
            b.Box(Toon(0xc8a040), 0.5, 0.07, 0.07, 0, 15.68, z2);
            return Done(b, "brickChurch");
        }
        internal static Group RoadsideHall()
        {
            // The church's low hall, right beside the parking bays: long tan roof over a tan and brick front.
            var b = new Batch();
            double W = 13;
            double D = 12;
            double f = D / 2;
            b.Mbox(Brick(BRICK), W, 1.1, D, 0, 0.55, 0);
            b.Mbox(Rib(0xb7a78c), W - 0.1, 1.4, D - 0.1, 0, 1.8, 0);
            var roof = Shingle(0x6e6456);
            double H0 = 2.45;
            // A hip roof, long side to the road.
            double hx = W / 2 + 1;
            double hz = D / 2 + 1;
            double r = W / 2 - 3.6;
            double T = 3.6;
            b.Add(roof, QuadGeo(V(-hx, H0, hz), V(hx, H0, hz), V(r, T, 0), V(-r, T, 0), V(0, 1, 1)), 0, 0, 0);
            b.Add(roof, QuadGeo(V(hx, H0, -hz), V(-hx, H0, -hz), V(-r, T, 0), V(r, T, 0), V(0, 1, -1)), 0, 0, 0);
            foreach (var s in new List<double> { -1, 1 })
                b.Add(roof, TriGeo(V(s * hx, H0, s * hz), V(s * hx, H0, -s * hz), V(s * r, T, 0), V(s, 1, 0), V(0, 0, 1), V(-s * 0.95, 0.3, 0)), 0, 0, 0);
            b.Box(Toon(0x5a4636), hx * 2, 0.22, hz * 2, 0, H0 - 0.08, 0);
            foreach (var x in new List<double> { -4.8, -2.6, 2.8, 5.0 })
            {
                b.Box(White(), 1.3, 1.0, 0.08, x, 1.65, f + 0.02);
                b.Box(Glass(), 1.14, 0.84, 0.1, x, 1.65, f + 0.03);
            }
            b.Box(Toon(0x4a3426), 1.0, 2.1, 0.1, 0.1, 1.05, f + 0.03);
            b.Box(Toon(0xa9a49a), 11, 0.1, 1.3, 0, 0.05, f + 0.75);
            foreach (var x in new List<double> { -6, 6 })
                b.Box(White(), 0.14, 2.4, 0.14, x, 1.2, f + 0.85);
            // Two shrubs and an air conditioner that has given up.
            foreach (var (x, s) in new List<(double, double)> { (-1.3, 0.42), (1.5, 0.36), (4, 0.4) })
                b.Add(Toon(0x2f5a2a), new IcosahedronGeometry(s, 1), x, s, f + 0.3);
            b.Box(Toon(0xb8bab8), 0.9, 0.8, 0.8, -W / 2 - 0.6, 0.4, -2);
            return Done(b, "roadsideHall");
        }
        internal static Group ChurchSign(Table<object> p)
        {
            var b = new Batch();
            var face = SignMat(Js.Str(p["text"] ?? "FIRST CHURCH OF\nTHE DEDUCTIBLE\nGOD SEES YOUR TAILLIGHT"), "#2a1c14", "#f0ece0", 3.2, 1.7);
            b.Mbox(Brick(BRICK), 3.8, 0.7, 0.6, 0, 0.35, 0);
            foreach (var x in new List<double> { -1.75, 1.75 })
                b.Mbox(Brick(BRICK), 0.4, 2.7, 0.5, x, 1.35, 0);
            b.Box(Toon(0x4a3a2e), 4.1, 0.14, 0.7, 0, 2.76, 0);
            b.Box(White(), 3.2, 1.8, 0.2, 0, 1.75, 0);
            foreach (var s in new List<double> { 1, -1 })
                b.Add(face, new PlaneGeometry(3.1, 1.65), 0, 1.75, s * 0.11, new AddOptions { ry = s > 0 ? 0 : Math.PI });
            return Done(b, "churchSign");
        }
        internal static Group ParkingSign(Table<object> p)
        {
            var b = new Batch();
            b.Add(Toon(0xd8d4c4), new CylinderGeometry(0.16, 0.2, 0.7, 10), 0, 0.35, 0);
            b.Add(Toon(0x9aa0a6), new CylinderGeometry(0.03, 0.03, 2.1, 6), 0, 1.05, 0);
            b.Box(White(), 0.46, 0.64, 0.025, 0, 1.85, 0.035);
            var text = Js.Str(p["text"] ?? "CHURCH\nPARKING\nSINNERS\n2 HR MAX");
            // Pale letters on a dark board: headlights blow a white one out and its writing goes with it.
            b.Add(SignMat(text, "#f2f0e8", "#0e2c1c", 0.44, 0.62), new PlaneGeometry(0.44, 0.62), 0, 1.85, 0.05);
            return Done(b, "parkingSign");
        }
        internal static Group YardShop(Table<object> p)
        {
            // Low and long, dark red, pale metal roof, white double doors, a pipe rail along the front.
            var b = new Batch();
            double W = 24;
            double D = 12;
            double f = D / 2;
            var wall = Brick(RED_BRICK);
            b.Mbox(wall, W, 2.6, D, 0, 1.3, 0);
            var roof = Rib(0xb4b2a8);
            double R = 3.4;
            double o = 0.8;
            foreach (var s in new List<double> { -1, 1 })
                b.Add(roof, QuadGeo(V(-W / 2 - o, 2.5, s * (f + o)), V(W / 2 + o, 2.5, s * (f + o)), V(W / 2 + o, R, 0), V(-W / 2 - o, R, 0), V(0, 1, s * 0.2)), 0, 0, 0);
            foreach (var s in new List<double> { -1, 1 })
                b.Add(wall, TriGeo(V((s * W) / 2, 2.6, -f), V((s * W) / 2, 2.6, f), V((s * W) / 2, R - 0.04, 0), V(s, 0, 0)), 0, 0, 0);
            b.Box(Toon(0xcfccc0), W + o * 2, 0.18, 0.06, 0, 2.46, f + o);
            b.Box(Toon(0x3a2a24), W + o * 2, 0.04, D + o * 2, 0, 2.44, 0);
            // Doors towards one end, windows with bars, the notice.
            foreach (var x in new List<double> { 5.6, 6.6 })
            {
                b.Box(White(), 0.94, 2.1, 0.08, x, 1.05, f + 0.03);
                b.Box(Toon(0x8a8f94), 0.06, 0.14, 0.06, x + (x < 6 ? 0.34 : -0.34), 1.02, f + 0.09);
            }
            foreach (var x in new List<double> { -9.4, -3, 1.6, 9.6 })
            {
                b.Box(Toon(0x3c1a16), 1.7, 0.9, 0.06, x, 1.5, f + 0.02);
                b.Box(Glass(), 1.5, 0.7, 0.08, x, 1.5, f + 0.03);
            }
            var text = Js.Str(p["text"] ?? "MILLBROOK\nCO-OP YARD\nNO TRESPASSING\nWE KNOW IT WAS YOU");
            b.Box(White(), 1.7, 1.1, 0.05, -6.2, 1.65, f + 0.03);
            b.Add(SignMat(text, "#7a1c18", "#f2f0ea", 1.6, 1.0), new PlaneGeometry(1.6, 1.0), -6.2, 1.65, f + 0.065);
            var pipe = Toon(0xc9c4b4);
            for (double x = -11; x <= 3.4; x += 2.4)
                b.Box(pipe, 0.08, 0.6, 0.08, x, 0.3, f + 1.1);
            b.Box(pipe, 14.5, 0.08, 0.08, -3.8, 0.58, f + 1.1);
            foreach (var x in new List<double> { -7, 0.5, 8 })
                b.Add(Toon(0x8a8f94), new CylinderGeometry(0.12, 0.12, 0.7, 8), x, 3.35, 2.4);
            b.Box(Toon(0xa9a49a), 3.4, 0.1, 1.4, 6.1, 0.05, f + 0.75);
            return Done(b, "yardShop");
        }
        internal static Group YardShed(Table<object> p)
        {
            var b = new Batch();
            double w = Num(p["w"], 10);
            double d = Num(p["d"], 8);
            double h = Num(p["h"], 3.6);
            double col = Num(p["color"], 0x8a3428);
            b.Mbox(Rib(col), w, h, d, 0, h / 2, 0);
            Gable(b, Rib(0xa8a69c), w, d, h, h + w * 0.1, 0.3);
            foreach (var s in new List<double> { -1, 1 })
                b.Add(Rib(col), TriGeo(V(-w / 2, h, (s * d) / 2), V(w / 2, h, (s * d) / 2), V(0, h + w * 0.1, (s * d) / 2), V(0, 0, s)), 0, 0, 0);
            // Two sliding doors on a rail, trim on every corner, a footing, a small window either side.
            var trim = Toon(0xcfccc0);
            var steel = Toon(0x8a8f94);
            var (dw, dh, f) = (w * 0.42, h * 0.78, d / 2);
            b.Mbox(Rib(0xc9c4b8), dw, dh, 0.08, 0, dh / 2, f + 0.03);
            foreach (var x in new List<double> { -dw / 2, 0, dw / 2 })
                b.Box(trim, 0.12, dh, 0.06, x, dh / 2, f + 0.09);
            foreach (var y in new List<double> { 0.06, dh - 0.06 })
                b.Box(trim, dw, 0.12, 0.06, 0, y, f + 0.085);
            b.Box(steel, dw * 1.5, 0.1, 0.16, 0, dh + 0.07, f + 0.08);
            foreach (var x in new List<double> { -0.2, 0.2 })
                b.Box(steel, 0.05, 0.3, 0.06, x, 1.1, f + 0.12);
            foreach (var sx in new List<double> { -1, 1 })
            {
                foreach (var sz in new List<double> { -1, 1 })
                    b.Box(trim, 0.16, h, 0.16, sx * (w / 2 - 0.05), h / 2, sz * (f - 0.05));
                b.Box(trim, 0.9, 0.7, 0.06, sx * w * 0.36, h * 0.52, f + 0.02);
                b.Box(Glass(), 0.74, 0.54, 0.08, sx * w * 0.36, h * 0.52, f + 0.03);
            }
            b.Box(Toon(0x8d897e), w + 0.1, 0.25, d + 0.1, 0, 0.125, 0);
            return Done(b, "yardShed");
        }
        internal static Group YardFence(Table<object> p)
        {
            // Chain link along x, posts every 3 m, three slack wires over the top.
            var b = new Batch();
            double len = Num(p["len"], 24);
            var steel = Toon(0x8f949c);
            var link = Toon(0xb8bcc2, new ToonOpts { map = ChainTexOrNone(), alphaTest = 0.5, side = Side.Double });
            double n = Math.Max(1, Js.Round(len / 3));
            for (var i = 0; i <= n; i++)
            {
                double x = -len / 2 + (len * i) / n;
                b.Add(steel, new CylinderGeometry(0.035, 0.035, 1.95, 6), x, 0.97, 0);
                b.Add(steel, new BoxGeometry(0.03, 0.4, 0.03), x, 2.08, 0.12, new AddOptions { rx = 0.6 });
            }
            b.Box(steel, len, 0.04, 0.04, 0, 1.86, 0);
            foreach (var (y, z) in new List<(double, double)> { (2.0, 0.07), (2.12, 0.15), (2.24, 0.23) })
                b.Box(steel, len, 0.015, 0.015, 0, y, z);
            b.Add(link, QuadGeo(V(-len / 2, 0.05, 0), V(len / 2, 0.05, 0), V(len / 2, 1.85, 0), V(-len / 2, 1.85, 0), V(0, 0, 1)), 0, 0, 0);
            return Done(b, "yardFence");
        }
        internal static Texture ChainTexOrNone() => (ChainTex());
        internal static Group YardPole(Table<object> p)
        {
            var b = new Batch();
            double h = Num(p["h"], 10);
            b.Add(Toon(0x7d8288), new CylinderGeometry(0.06, 0.11, h, 8), 0, h / 2, 0);
            b.Box(Toon(0x7d8288), 1.1, 0.07, 0.07, 0, h - 0.1, 0);
            foreach (var x in new List<double> { -0.45, 0.45 })
                b.Box(Toon(0x3a3d42), 0.34, 0.26, 0.3, x, h + 0.08, 0.06);
            return Done(b, "yardPole");
        }
        /// A flat shape on the ground with a ragged outline. `edge` is how ragged, 0 to 1.
        public static BufferGeometry Patch(double w, double d, double seed, double edge, double n = 26)
        {
            var pts = new List<Vector2>();
            for (var i = 0; i < n; i++)
            {
                double a = (i / n) * Math.PI * 2;
                double k = 1 - edge * Jit(i + seed * 13, 4);
                pts.Push(new Vector2(((Math.Cos(a) * w) / 2) * k, ((Math.Sin(a) * d) / 2) * k));
            }
            return new ShapeGeometry(new Shape(pts)).RotateX(-Math.PI / 2);
        }
        /// A layer of the ground, the higher `lift` on top of the lower. The layers are painted one after the other
        /// before anything else is drawn (`GROUND_ORDER` first), because millimetres apart is too close for the depth to
        /// tell. They used to be pulled towards the camera instead, up to 13 pixels of it, and that covered people's
        /// feet: everybody seemed to float, with the shadow lying apart from them.
        public static Material Flat(double hex, double lift, ToonOpts more = null)
        {
            more ??= new ToonOpts();
            var m = Toon(hex, Js.With(more.Copy(), it => { it.overAll = true; it.name = $"ground {Js.Str(lift)}"; }));
            m.userData["order"] = GROUND_ORDER + 1 + lift;
            return m;
        }
        /// Things painted or spread on the ground throw no shadow.
        public static Group Ground(Group g)
        {
            foreach (var o in g.children)
            {
                o.castShadow = false;
                // Batches leave see-through parts out of the shadows, so people stood on the clay as if floating.
                o.receiveShadow = true;
            }
            return g;
        }
        /// Crushed grey stone, one picture for the whole yard. A tile is 2.6 m.
        internal static Texture GravelTex() => Tex("gravel", 512, 512, 2.6, x =>
            {
                x.fillStyle = "#aaa59c";
                x.FillRect(0, 0, 512, 512);
                for (var i = 0; i < 5200; i++)
                {
                    double v = 140 + Math.Floor(Math.Pow(Jit(i, 41), 1.2) * 96);
                    double warm = Jit(i, 42) > 0.86 ? 16 : 3;
                    double r = 1.6 + Jit(i, 43) * 3.6;
                    double px = Jit(i, 44) * 512;
                    double py = Jit(i, 45) * 512;
                    // Drawn again across the seam, so the tiles meet.
                    foreach (var ox in px < 8 ? new List<double> { 0, 512 } : px > 504 ? new List<double> { 0, -512 } : new List<double> { 0 })
                    {
                        foreach (var oy in py < 8 ? new List<double> { 0, 512 } : py > 504 ? new List<double> { 0, -512 } : new List<double> { 0 })
                        {
                            x.fillStyle = "rgba(70,65,58,0.5)";
                            x.FillRect(px + ox - r + 1, py + oy - r * 0.6 + 1.6, r * 2, r * 1.5);
                            x.fillStyle = $"rgb({Js.Str(v + warm)},{Js.Str(v + warm * 0.4)},{Js.Str(v - warm * 0.5)})";
                            x.BeginPath();
                            x.Ellipse(px + ox, py + oy, r, r * (0.55 + Jit(i, 46) * 0.4), Jit(i, 47) * 3, 0, 7);
                            x.Fill();
                        }
                    }
                }
        });
        /// A ragged bald patch: thick in the middle, broken into crumbs at the rim.
        internal static Texture BaldTex() => Tex("bald", 256, 256, 0, x =>
            {
                for (var i = 0; i < 2600; i++)
                {
                    double a = Jit(i, 51) * Math.PI * 2;
                    double rim = 0.62 + 0.24 * Math.Sin(a * 3 + 1) + 0.14 * Math.Sin(a * 7);
                    double q = Math.Pow(Jit(i, 52), 0.62) * rim;
                    double v = Math.Floor(Jit(i, 53) * 40);
                    x.fillStyle = $"rgba({Js.Str(206 + v)},{Js.Str(206 + v)},{Js.Str(206 + v)},{Js.Str(0.34 * (1 - q * 0.7))})";
                    double r = 2 + (1 - q) * 8 * Jit(i, 54);
                    x.BeginPath();
                    x.Ellipse(128 + Math.Cos(a) * q * 120, 128 + Math.Sin(a) * q * 120, r, r * 0.7, a, 0, 7);
                    x.Fill();
                }
        });
        internal static Material Bald(double hex, double lift) => Flat(hex, lift, new ToonOpts { map = BaldTex(), blending = Blending.Custom, depthWrite = false });
        internal static Group DirtLot(Table<object> p)
        {
            // Grey gravel, rust-red clay showing where tyres have worn it off, dusty pale sweeps, loose stones.
            var b = new Batch();
            double w = Num(p["w"], 43);
            double d = Num(p["d"], 40);
            double seed = Num(p["seed"], 1);
            var @base = new PlaneGeometry(w, d).RotateX(-Math.PI / 2);
            var uv = @base.attributes["uv"];
            for (var i = 0; i < uv.count; i++)
                uv.SetXY(i, uv.GetX(i) * w, uv.GetY(i) * d);
            var map = GravelTex();
            b.Add(Flat(map != null ? 0xffffff : 0x77736b, 2, new ToonOpts { map = map }), @base, 0, 0.01, 0);
            var dust = Bald(0xa39d92, 3);
            var clay = Bald(0x8c7566, 4);
            double spots = Js.Round((w * d) / 15);
            for (var i = 0; i < spots; i++)
            {
                var red = i % 4 < 3;
                double s = red ? 2 + Jit(i, seed + 1) * 4 : 5 + Jit(i, seed + 1) * 5;
                b.Add(red ? clay : dust, new PlaneGeometry(s, s * (red ? 0.55 : 0.8)).RotateX(-Math.PI / 2), (Jit(i, seed + 2) - 0.5) * (w - s),
                    0.012 + (i % 5) * 0.0008, (Jit(i, seed + 3) - 0.5) * (d - s), new AddOptions { ry = Jit(i, 9) * 6 });
            }
            double loose = Math.Min(600, Js.Round(w * d * 0.35));
            var grey = new List<MeshToonMaterial> { Toon(0x8a867e), Toon(0x67635c) };
            for (var i = 0; i < loose; i++)
            {
                double s = 0.018 + Jit(i, seed + 5) * 0.035;
                b.Add(grey[i % 2], new TetrahedronGeometry(s), (Jit(i, seed + 6) - 0.5) * w, s * 0.4, (Jit(i, seed + 7) - 0.5) * d, new AddOptions { ry = i, rx = i * 1.3 });
            }
            return Ground(Done(b, "dirtLot"));
        }
        internal static Group TanPad(Table<object> p)
        {
            var b = new Batch();
            double w = Num(p["w"], 18);
            double d = Num(p["d"], 16);
            b.Box(Flat(0xd6cab2, 8), w, 0.06, d, 0, 0.0, 0);
            var crack = Flat(0x7a7062, 10);
            var joint = Flat(0x968c7a, 9);
            b.Add(joint, new PlaneGeometry(w, 0.05).RotateX(-Math.PI / 2), 0, 0.033, 0);
            b.Add(joint, new PlaneGeometry(0.05, d).RotateX(-Math.PI / 2), 0, 0.033, 0);
            for (var c = 0; c < 4; c++)
            {
                double x = (Jit(c, 21) - 0.5) * w * 0.8;
                double z = (Jit(c, 22) - 0.5) * d * 0.8;
                double a = Jit(c, 23) * 6;
                for (var i = 0; i < 7; i++)
                {
                    a += (Jit(i + c * 9, 24) - 0.5) * 1.4;
                    double nx = x + Math.Cos(a) * 0.7;
                    double nz = z + Math.Sin(a) * 0.7;
                    if (Math.Abs(nx) < w / 2 - 0.2 && Math.Abs(nz) < d / 2 - 0.2)
                        b.Add(crack, new PlaneGeometry(0.74, 0.025).RotateX(-Math.PI / 2), (x + nx) / 2, 0.034, (z + nz) / 2, new AddOptions { ry = -a });
                    x = nx;
                    z = nz;
                }
            }
            return Ground(Done(b, "tanPad"));
        }
        internal static Group ParkingBays(Table<object> p)
        {
            // Lines across x, one every 2.75 m along z, faded where tyres cross them.
            var b = new Batch();
            double len = Num(p["len"], 44);
            double deep = Num(p["deep"], 5.2);
            double n = Math.Floor(len / 2.75);
            var paint = Flat(0xd8d6cc, 4);
            for (var i = 0; i <= n; i++)
            {
                double z = -((n * 2.75) / 2) + i * 2.75;
                double x = -deep / 2;
                for (var k = 0; x < deep / 2 - 0.1; k++)
                {
                    double run = Math.Min(0.5 + Jit(i * 7 + k, 31) * 1.8, deep / 2 - x);
                    b.Add(paint, new PlaneGeometry(run, 0.11).RotateX(-Math.PI / 2), x + run / 2, 0.014, z);
                    x += run + 0.06 + Jit(i * 7 + k, 32) * 0.22;
                }
            }
            return Ground(Done(b, "parkingBays"));
        }
        internal static Group RoadEdge(Table<object> p)
        {
            // Where the asphalt gives up: a ragged band of orange dirt along z, with cracks running into it.
            var b = new Batch();
            double len = Num(p["len"], 60);
            double w = Num(p["w"], 2.4);
            double n = Math.Ceiling(len / 1.5);
            var s = new Shape();
            s.MoveTo(w / 2, -len / 2);
            s.LineTo(w / 2, len / 2);
            for (var i = 0; i <= n; i++)
                s.LineTo(-w / 2 + Jit(i, 41) * Math.Min(1.3, w * 0.55), len / 2 - (i / n) * len);
            b.Add(Flat(Num(p["color"], 0x9c8c78), 3), new ShapeGeometry(s).RotateX(-Math.PI / 2), 0, 0.012, 0);
            var tar = Flat(0x24262a, 4);
            for (var i = 0; i < n; i++)
            {
                if (Jit(i, 42) < 0.4)
                    continue;
                double L = 0.4 + Jit(i, 43) * 1.1;
                b.Add(tar, new PlaneGeometry(L, 0.03).RotateX(-Math.PI / 2), -w / 2 - 0.1 - Jit(i, 45) * 0.6, 0.014, ((i + 0.5) / n - 0.5) * len, new AddOptions { ry = Jit(i, 44) * 3 });
            }
            return Ground(Done(b, "roadEdge"));
        }
        internal static Group Field(Table<object> p)
        {
            // Sun-dried grass: a flat sheet with paler and greener sweeps. `plain` is one flat colour (worn asphalt).
            var b = new Batch();
            double w = Num(p["w"], 100);
            double d = Num(p["d"], 100);
            b.Add(Flat(Num(p["color"], 0x7c8058), 1), new PlaneGeometry(w, d).RotateX(-Math.PI / 2), 0, 0, 0);
            var tones = new List<Material> { Flat(0x8a8a62, 2), Flat(0x6f7a50, 2) };
            double n = Js.Truthy(p["plain"]) ? 0 : Math.Min(90, Js.Round((w * d) / 220));
            for (var i = 0; i < n; i++)
            {
                double s = Math.Min(w * 0.4, 6 + Jit(i, 62) * 14);
                (double, double) at = ((Jit(i, 63) - 0.5) * (w - s), (Jit(i, 64) - 0.5) * (d - s * 1.6));
                b.Add(tones[i % 2], Patch(s, s * 1.5, i + 70, 0.4, 14), at.Item1, 0.002, at.Item2);
            }
            return Ground(Done(b, "field"));
        }
        internal static Group TallGrass(Table<object> p)
        {
            // A verge of waist-high grass along x. Many blades, one draw.
            var b = new Batch();
            double len = Num(p["len"], 30);
            double d = Num(p["d"], 2.4);
            double h = Num(p["h"], 0.8);
            // Dry by default; `green` is a verge that gets its rain.
            List<MeshToonMaterial> greens = Js.Truthy(p["green"]) ? new List<MeshToonMaterial> { Toon(0x24401c), Toon(0x2e4e20),
                Toon(0x3a5c26) } : new List<MeshToonMaterial> { Toon(0x5a6e2c), Toon(0x74803a), Toon(0x8c8a48) };
            double n = Math.Min(900, Js.Round(len * d * (Js.Truthy(p["green"]) ? 16 : 7)));
            double thin = Js.Truthy(p["green"]) ? Math.Min(1, h * 0.75) : 1;
            for (var i = 0; i < n; i++)
            {
                double t = h * (0.55 + Jit(i, 51) * 0.6);
                b.Add(greens[i % 3], new ConeGeometry((0.09 + Jit(i, 52) * 0.07) * thin, t, 3, 1, true), (Jit(i, 53) - 0.5) * len, t / 2 + 0.02,
                    (Jit(i, 54) - 0.5) * d, new AddOptions { ry = i, rx = (Jit(i, 55) - 0.5) * 0.5, rz = (Jit(i, 56) - 0.5) * 0.5 });
            }
            return Ground(Done(b, "tallGrass"));
        }
        /// Every piece of the ticket stop's place, by the name a map or a call uses.
        public static readonly Table<Func<Table<object>, SetView>> TICKET_PIECES = new Table<Func<Table<object>,
            SetView>> { ["brickChurch"] = _ => BrickChurch(), ["roadsideHall"] = _ => RoadsideHall(), ["churchSign"] = a => ChurchSign(a), ["parkingSign"] = a => ParkingSign(a),
            ["yardShop"] = a => YardShop(a), ["yardShed"] = a => YardShed(a), ["yardFence"] = a => YardFence(a), ["yardPole"] = a => YardPole(a), ["dirtLot"] = a => DirtLot(a),
            ["tanPad"] = a => TanPad(a), ["parkingBays"] = a => ParkingBays(a), ["roadEdge"] = a => RoadEdge(a), ["field"] = a => Field(a), ["tallGrass"] = a => TallGrass(a) };
    }
}
