using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.RoomKit;

namespace PaidLeave.Town
{
    /// Every sign, poster and clock face of one piece on one sheet, so they are a single draw.
    public class Signs
    {
        internal readonly List<Todo> todo = new List<Todo>();
        internal readonly List<Geo> geos = new List<Geo>();
        internal double x = 0;
        internal double y = 0;
        internal double row = 0;
        public static readonly double W = 2048;
        public static readonly double HT = 1024;
        /// A flat picture `w` by `h` metres, its middle at `at`, turned `ry`; `dots` is pixels to the metre.
        public Signs Put((double, double, double) at, (double, double) b_, double ry, Action<Pen, double, double> draw, double dots = 260)
        {
            var (w, h) = b_;
            var (pw, ph) = (Js.Round(w * dots), Js.Round(h * dots));
            if (this.x + pw > Signs.W)
            {
                this.x = 0;
                this.y += this.row + 4;
                this.row = 0;
            }
            var px = new List<double> { this.x, this.y, pw, ph };
            this.x += pw + 4;
            this.row = Math.Max(this.row, ph);
            this.todo.Push(new Todo { px = px, draw = draw });
            this.geos.Push(new Geo { geo = new PlaneGeometry(w, h), px = px, at = at, ry = ry });
            return this;
        }
        /// How much of the sheet is used, down its height. More than 1 and the last ones are cut off.
        public double full
        {
            get
            {
                return (this.y + this.row) / Signs.HT;
            }
        }
        public Group Build() => Kit().Build("set:bankSigns", false);
        /// The pictures, each still a shape of its own.
        internal PartKit Kit()
        {
            var c = new Page();
            c.width = Signs.W;
            c.height = Signs.HT;
            var x = c.GetContext();
            foreach (var each_ in this.todo)
            {
                var px = each_.px;
                var draw = each_.draw;
                x.Save();
                x.Translate(px[0], px[1]);
                x.BeginPath();
                x.Rect(0, 0, px[2], px[3]);
                x.Clip();
                draw(x, px[2], px[3]);
                x.Restore();
            }
            var map = new CanvasTexture(c);
            map.srgb = true;
            map.anisotropy = 4;
            var mat = new MeshBasicMaterial { map = map, color = 0xe6e2da, fog = true };
            var k = new PartKit();
            foreach (var each_ in this.geos)
            {
                var geo = each_.geo;
                var px = each_.px;
                var at = each_.at;
                var ry = each_.ry;
                var uv = geo.attributes["uv"];
                for (var i = 0; i < uv.count; i++)
                    uv.SetXY(i, (px[0] + uv.GetX(i) * px[2]) / Signs.W, 1 - (px[1] + (1 - uv.GetY(i)) * px[3]) / Signs.HT);
                k.Add(mat, geo, at, (0, ry, 0));
            }
            return k;
        }
    }

    /// Everything in one piece that shines (lamps, bulbs, a camera's red eye), in one draw.
    public class Glow
    {
        internal readonly List<BufferGeometry> geos = new List<BufferGeometry>();
        public Glow Add(double hex, double bright, BufferGeometry geo, (double, double, double) d_)
        {
            var (x, y, z) = d_;
            BufferGeometry g = geo.index != null ? geo.ToNonIndexed() : geo;
            var c = new Color(hex).MultiplyScalar(bright);
            double n = g.attributes["position"].count;
            var col = new float[(int)(n * 3)];
            for (var i = 0; i < n; i++)
                col.Set(new List<double> { c.r, c.g, c.b }, i * 3);
            g.SetAttribute("color", new BufferAttribute(col, 3));
            this.geos.Push(g.Translate(x, y, z));
            return this;
        }
        public Mesh Build() => Build(this.geos);
        internal static Mesh Build(List<BufferGeometry> geos)
        {
            glowing ??= new MeshBasicMaterial { vertexColors = true, fog = true };
            return new Mesh(BufferGeometry.Merge(geos), glowing);
        }
    }

    public static partial class RoomKit
    {
        /// What the insides of public buildings are made of (the bank, the courthouse, the jail): the colours, all the
        /// lettering of a piece on one sheet (`Signs`), everything that shines in one draw (`Glow`), and the panelling,
        /// columns, plants, cameras and frames that go round the walls.
        public static readonly double H = Math.PI / 2;
        public static readonly double WALNUT = 0x5a3520;
        public static readonly double PANEL = 0x74482c;
        public static readonly double DARKWOOD = 0x3a2216;
        public static readonly double MARBLE = 0xe9e0cc;
        public static readonly double VEIN = 0xcfc3a8;
        public static readonly double GREEN = 0x24483a;
        public static readonly double BRASS = 0xc9a24a;
        public static readonly double STEEL = 0xa2a2a0;
        public static readonly double IRON = 0x434342;
        public static readonly double BLACK = 0x181818;
        public static readonly double WHITE = 0xf2efe6;
        public static string Css(double hex) => $"#{Js.Radix(hex, 16).PadLeft(6, '0')}";
        public static readonly string FACE = "\"Arial Black\", Impact, sans-serif";
        public static readonly string SERIF = "Georgia, \"Times New Roman\", serif";
        /// Words centred in a box, as big as fits, one line under the other.
        public static void Words(Pen x, string text, List<double> c_, string color, string face = null)
        {
            var l = c_.At(0);
            var t = c_.At(1);
            var w = c_.At(2);
            var h = c_.At(3);
            face ??= FACE;
            var lines = text.Cut("\n");
            double size = (h / lines.Count) * 0.86;
            x.font = $"900 {Js.Str(size)}px {face}";
            double widest = Js.Max(lines.Map(s => x.MeasureText(s).width));
            if (widest > w)
                size *= w / widest;
            x.font = $"900 {Js.Str(size)}px {face}";
            x.textAlign = "center";
            x.textBaseline = "middle";
            x.fillStyle = color;
            double step = Math.Min(h / lines.Count, size * 1.25);
            lines.ForEach((s, i) => x.FillText(s, l + w / 2, t + h / 2 + (i - (double)(lines.Count - 1) / 2) * step));
        }
        internal static Material glowing;
        /// A printed notice: a heading in a coloured band and the rest under it.
        public static Action<Pen, double, double> Notice(string head, string body, double band, double? paperIn = null, double ink = 0x1d1d20)
        {
            var paper = paperIn ?? WHITE;
            return (x, w, h) =>
            {
                x.fillStyle = Css(paper);
                x.FillRect(0, 0, w, h);
                x.fillStyle = Css(band);
                x.FillRect(0, 0, w, h * 0.34);
                Words(x, head, new List<double> { w * 0.06, h * 0.03, w * 0.88, h * 0.28 }, "#ffffff");
                Words(x, body, new List<double> { w * 0.07, h * 0.38, w * 0.86, h * 0.56 }, Css(ink));
            };
        }
        /// Gold letters on a dark plate.
        public static Action<Pen, double, double> Plate(string text, double back = 0x1c2a24, double ink = 0xf0cf7a) => (x, w, h) =>
        {
            x.fillStyle = Css(back);
            x.FillRect(0, 0, w, h);
            x.strokeStyle = Css(ink);
            x.lineWidth = Math.Max(2, h * 0.03);
            x.StrokeRect(h * 0.06, h * 0.06, w - h * 0.12, h * 0.88);
            Words(x, text, new List<double> { w * 0.05, h * 0.14, w * 0.9, h * 0.72 }, Css(ink), SERIF);
        };
        /// A wall clock's face, showing `hour`:`min`.
        public static Action<Pen, double, double> Dial(double hour, double min) => (x, w, h) =>
        {
            x.fillStyle = Css(WHITE);
            x.FillRect(0, 0, w, h);
            x.Translate(w / 2, h / 2);
            double r = w / 2;
            x.fillStyle = x.strokeStyle = "#1d1d20";
            for (var i = 0; i < 12; i++)
            {
                x.Save();
                x.Rotate(((double)i / 12) * Math.PI * 2);
                x.FillRect(-r * 0.03, -r * 0.92, r * 0.06, r * (i % 3 != 0 ? 0.12 : 0.24));
                x.Restore();
            }
            x.lineCap = "round";
            void Hand(double turn, double len, double wide)
            {
                x.lineWidth = r * wide;
                x.BeginPath();
                x.MoveTo(0, 0);
                x.LineTo(Math.Sin(turn) * r * len, -Math.Cos(turn) * r * len);
                x.Stroke();
            }
            Hand(((hour + min / 60) / 12) * Math.PI * 2, 0.5, 0.1);
            Hand((min / 60) * Math.PI * 2, 0.78, 0.06);
        };
        /// A shape turned to be seen from inside.
        public static BufferGeometry Inward(BufferGeometry geo)
        {
            BufferGeometry g = geo.index != null ? geo.ToNonIndexed() : geo;
            foreach (var a in g.attributes.Values)
            {
                for (var i = 0; i < a.count; i += 3)
                {
                    for (var c = 0; c < a.itemSize; c++)
                    {
                        var (p, q) = (a.GetComponent(i + 1, c), a.GetComponent(i + 2, c));
                        a.SetComponent(i + 1, c, q);
                        a.SetComponent(i + 2, c, p);
                    }
                }
            }
            var n = g.attributes["normal"];
            for (var i = 0; i < n.count; i++)
                n.SetXYZ(i, -n.GetX(i), -n.GetY(i), -n.GetZ(i));
            return g;
        }
        /// Walnut panelling along a stretch of wall, `h` tall: a skirting, raised panels between stiles, and a brass
        /// line and rail on top. `from` is its left end seen from the room, `ry` the way it faces.
        public static void Panelling(PartKit k, (double, double, double) from, double len, double h, double ry)
        {
            var (c, s) = (Math.Cos(ry), Math.Sin(ry));
            PartKit Put(double hex, (double, double, double) dims, double u, double y, double @out) => k.Box(hex, dims,
                (from.Item1 + c * u + s * @out, from.Item2 + y, from.Item3 - s * u + c * @out), (0, ry, 0));
            Put(WALNUT, (len, h, 0.03), len / 2, h / 2, 0.015);
            Put(DARKWOOD, (len, 0.14, 0.06), len / 2, 0.07, 0.03);
            Put(DARKWOOD, (len, 0.07, 0.08), len / 2, h, 0.04);
            Put(BRASS, (len, 0.014, 0.085), len / 2, h - 0.045, 0.0425);
            double n = Math.Max(1, Js.Round(len / 0.72));
            double each = len / n;
            for (var i = 0; i < n; i++)
            {
                double u = (i + 0.5) * each;
                double tall = h - 0.36;
                Put(DARKWOOD, (each - 0.13, tall, 0.012), u, 0.19 + tall / 2, 0.034);
                Put(PANEL, (each - 0.21, tall - 0.08, 0.03), u, 0.19 + tall / 2, 0.036);
            }
        }
        /// A sheet inside a wall that faces away from the sun, `len` long from `x0` at the wall's middle line `z`. The
        /// wall's own shadow falls exactly on its inner face, which shows as stripes there; this one falls well clear.
        public static PartKit Shade(PartKit k, double x0, double len, double z, double h) => k.Box(BLACK, (len, h, 0.004), (x0 + len / 2, h / 2, z - 0.052));
        /// A round marble column with a brass foot and a carved head, floor to `top`.
        public static void Column(PartKit k, double x, double z, double top, double r = 0.2)
        {
            k.Box(GREEN, (r * 2.7, 0.14, r * 2.7), (x, 0.07, z));
            k.Tube(BRASS, (r * 1.18, r * 1.28, 0.07), (x, 0.175, z), (0, 0, 0), 20);
            // Fluted: a ten-sided star turned out into a shaft.
            var flute = new CylinderGeometry(r * 0.9, r, top - 0.5, 40, 1);
            var p = flute.attributes["position"];
            for (var i = 0; i < p.count; i++)
            {
                double a = Math.Atan2(p.GetZ(i), p.GetX(i));
                double cut = 1 - 0.05 * (0.5 + 0.5 * Math.Cos(a * 20));
                p.SetXYZ(i, p.GetX(i) * cut, p.GetY(i), p.GetZ(i) * cut);
            }
            k.Add(Paint(MARBLE), flute, (x, 0.2 + (top - 0.5) / 2, z));
            k.Tube(BRASS, (r, r, 0.04), (x, top - 0.31, z), (0, 0, 0), 20);
            k.Tube(MARBLE, (r * 1.4, r * 0.92, 0.16), (x, top - 0.21, z), (0, 0, 0), 20);
            k.Box(MARBLE, (r * 2.9, 0.13, r * 2.9), (x, top - 0.065, z));
        }
        /// A tall plant in a brass pot.
        public static void Plant(PartKit k, double x, double z, double seed)
        {
            k.Tube(BRASS, (0.2, 0.15, 0.34), (x, 0.17, z), (0, 0, 0), 14);
            k.Tube(0x2a1c12, (0.18, 0.18, 0.02), (x, 0.34, z), (0, 0, 0), 14);
            for (var i = 0; i < 11; i++)
            {
                double a = i * 2.4 + seed;
                double lean = 0.25 + 0.5 * ((i * 0.37 + seed) % 1);
                double len = 0.62 + 0.3 * ((i * 0.61) % 1);
                var leaf = new SphereGeometry(0.5, 7, 6).Scale(0.13, len, 0.03).Translate(0, len / 2, 0);
                k.Add(Paint(i % 3 != 0 ? 0x3f7a44 : 0x2f5f3a), leaf, (x, 0.34, z), (lean, a, 0));
            }
        }
        /// A camera on a bracket, looking the way `ry` faces and a little down.
        public static void Camera(PartKit k, Glow lit, double x, double y, double z, double ry)
        {
            var (s, c) = (Math.Sin(ry), Math.Cos(ry));
            k.Box(IRON, (0.05, 0.05, 0.16), (x + s * 0.05, y + 0.06, z + c * 0.05), (0, ry, 0));
            k.Box(WHITE, (0.12, 0.11, 0.26), (x + s * 0.2, y, z + c * 0.2), (0.3, ry, 0));
            k.Tube(BLACK, (0.04, 0.04, 0.04), (x + s * 0.33, y - 0.042, z + c * 0.33), (H + 0.3, ry, 0), 12);
            lit.Add(0xff2a20, 2, new SphereGeometry(0.012, 6, 5), (x + s * 0.325, y + 0.02, z + c * 0.325));
        }
        /// The frame round a sign on a wall. `ry` is the way it faces, `at` the middle of its face.
        public static void Frame(PartKit k, (double, double, double) at, (double, double) c_, double ry, double? hexIn = null)
        {
            var (w, h) = c_;
            var hex = hexIn ?? BRASS;
            var (s, c) = (Math.Sin(ry), Math.Cos(ry));
            k.Box(hex, (w + 0.07, h + 0.07, 0.03), (at.Item1 - s * 0.019, at.Item2, at.Item3 - c * 0.019), (0, ry, 0));
        }
    }

    public sealed class Todo
    {
        public List<double> px;
        public Action<Pen, double, double> draw;
    }

    public sealed class Geo
    {
        public PlaneGeometry geo;
        public List<double> px;
        public (double, double, double) at;
        public double ry;
    }

}
