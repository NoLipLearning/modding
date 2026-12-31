using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.StationKit;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.TimeOfDay;

namespace PaidLeave.Town
{
    public class StationKitStation
    {
        internal readonly Matrix4 m = new Matrix4();
        internal readonly List<BufferGeometry> solid = new List<BufferGeometry>();
        internal readonly List<BufferGeometry> shiny = new List<BufferGeometry>();
        internal readonly List<Pic> pics = new List<Pic>();
        internal readonly List<Mesh> more = new List<Mesh>();
        internal double px = 0;
        internal double py = 0;
        internal double row = 0;
        /// `light`: how much light of its own (`signs`: the signs); `sheet`: how many pixels high their picture is.
        internal readonly double light;
        internal readonly double sheet;
        internal readonly double signs;
        public StationKitStation(double light = 0.42, double sheet = 1024, double signs = 0.6)
        {
            this.light = light;
            this.sheet = sheet;
            this.signs = signs;
        }
        /// Everything `draw` adds stands at `at`, turned `ry`.
        public StationKitStation Put((double, double, double) a_, double ry, Action draw, (double, double)? tiltIn = null)
        {
            var (x, y, z) = a_;
            var tilt = tiltIn ?? (0, 0);
            var was = this.m.Clone();
            this.m.Multiply(new Matrix4().MakeRotationFromEuler(new Euler(tilt.Item1, ry, tilt.Item2, "YXZ")).SetPosition(x, y, z));
            draw();
            this.m.Copy(was);
            return this;
        }
        internal BufferGeometry Tint(BufferGeometry geo, Color c, (double, double, double) at, (double, double, double) d_)
        {
            var (rx, ry, rz) = d_;
            BufferGeometry g = geo.index != null ? geo.ToNonIndexed() : geo;
            foreach (var k in Js.Keys(g.attributes))
            {
                if (k != "position" && k != "normal")
                    g.DeleteAttribute(k);
            }
            g.ApplyMatrix4(new Matrix4().MakeRotationFromEuler(new Euler(rx, ry, rz, "YXZ")).SetPosition(at.Item1, at.Item2, at.Item3)).ApplyMatrix4(this.m);
            double n = g.attributes["position"].count;
            var col = new float[(int)(n * 3)];
            for (var i = 0; i < n; i++)
                col.Set(new List<double> { c.r, c.g, c.b }, i * 3);
            g.SetAttribute("color", new BufferAttribute(col, 3));
            return g;
        }
        public StationKitStation Add(double hex, BufferGeometry geo, (double, double, double)? atIn = null, (double, double, double)? rotIn = null)
        {
            var at = atIn ?? (0, 0, 0);
            var rot = rotIn ?? (0, 0, 0);
            this.solid.Push(this.Tint(geo, Toon(hex).color, at, rot));
            return this;
        }
        /// Standing on `at`: a box `w`, `h`, `d`.
        public StationKitStation Box(double hex, (double, double, double) b_, (double, double, double) c_, (double, double, double)? rot = null)
        {
            var (w, h, d) = b_;
            var (x, y, z) = c_;
            return this.Add(hex, new BoxGeometry(w, h, d), (x, y + h / 2, z), rot);
        }
        /// Standing on `at`: a cylinder or cone, `top` and `bottom` radius and height.
        public StationKitStation Tube(double hex, (double, double, double) b_, (double, double, double) c_, (double, double, double)? rot = null, double seg = 10)
        {
            var (top, bottom, h) = b_;
            var (x, y, z) = c_;
            return this.Add(hex, new CylinderGeometry(top, bottom, h, seg), (x, y + h / 2, z), rot);
        }
        public StationKitStation Ball(double hex, double r, (double, double, double) at, (double, double, double)? scaleIn = null, (double, double, double)? rot = null)
        {
            var scale = scaleIn ?? (1, 1, 1);
            return this.Add(hex, new SphereGeometry(r, 8, 6).Scale(scale.Item1, scale.Item2, scale.Item3), at, rot);
        }
        /// A straight rod from one point to another.
        public StationKitStation Rod(double hex, double r, (double, double, double) a, (double, double, double) b, double seg = 5)
        {
            var (p, q) = (new Vector3(a.Item1, a.Item2, a.Item3), new Vector3(b.Item1, b.Item2, b.Item3));
            var g = new CylinderGeometry(r, r, p.DistanceTo(q), seg);
            g.ApplyQuaternion(new Quaternion().SetFromUnitVectors(new Vector3(0, 1, 0), q.Clone().Sub(p).Normalize()));
            return this.Add(hex, g, ((a.Item1 + b.Item1) / 2, (a.Item2 + b.Item2) / 2, (a.Item3 + b.Item3) / 2));
        }
        /// Everything of a model made elsewhere, in its plain colours: pictures on it are left out.
        public StationKitStation Bake(Object3D model, Func<Mesh, bool> skip = null)
        {
            skip ??= _ => false;
            model.UpdateMatrixWorld(true);
            model.Traverse(o =>
                {
                    var m = o as Mesh;
                    if (!(m is Mesh) || !m.visible || skip(m))
                        return;
                    List<MeshToonMaterial> mats = Js.As<MeshToonMaterial>(m.All());
                    BufferGeometry whole = m.geometry.index != null ? m.geometry.ToNonIndexed() : m.geometry;
                    var at = whole.attributes;
                    var groups = m.materials != null ? whole.groups : new List<BufferGeometry.Part> { new BufferGeometry.Part { start = 0, count = at["position"].count } };
                    foreach (var g in groups)
                    {
                        var mat = mats[g.materialIndex];
                        // Glass and the soft shadow underneath.
                        if (mat.transparent && (mat.map != null || mat.opacity < 0.2))
                            continue;
                        var part = new BufferGeometry();
                        foreach (var k in new List<string> { "position", "normal" })
                            part.SetAttribute(k, new Float32BufferAttribute(at[k].array.Sub(g.start * 3, (g.start + g.count) * 3), 3));
                        part.ApplyMatrix4(m.matrixWorld);
                        this.solid.Push(this.Tint(part, mat.color, (0, 0, 0), (0, 0, 0)));
                    }
            });
            return this;
        }
        /// Something that shines: `bright` over 1 blooms.
        public StationKitStation Glow(double hex, double bright, BufferGeometry geo, (double, double, double) at, (double, double, double)? rotIn = null)
        {
            var rot = rotIn ?? (0, 0, 0);
            this.shiny.Push(this.Tint(geo, new Color(hex).MultiplyScalar(bright), at, rot));
            return this;
        }
        /// A flat picture, its middle at `at`, facing `ry`; `rx` lays it back. `dots`: pixels to the metre.
        public StationKitStation Pic((double, double, double) at, (double, double) b_, double ry, Action<Pen, double, double> draw, double dots = 220, double rx = 0)
        {
            var (w, h) = b_;
            var (pw, ph) = (Js.Round(w * dots), Js.Round(h * dots));
            if (this.px + pw > 2048)
            {
                this.px = 0;
                this.py += this.row + 4;
                this.row = 0;
            }
            var geo = new PlaneGeometry(w, h);
            geo.ApplyMatrix4(new Matrix4().MakeRotationFromEuler(new Euler(rx, ry, 0, "YXZ")).SetPosition(at.Item1, at.Item2, at.Item3)).ApplyMatrix4(this.m);
            this.pics.Push(new Pic { geo = geo, px = (this.px, this.py, pw, ph), draw = draw });
            this.px += pw + 4;
            this.row = Math.Max(this.row, ph);
            return this;
        }
        /// A picture on a board with a rim, hung flat on a wall.
        public StationKitStation Hang((double, double, double) at, (double, double) size, double ry, Action<Pen, double, double> draw, double rim = 0x2a2c34, double? dots = null)
        {
            var (s, c) = (Math.Sin(ry), Math.Cos(ry));
            this.Box(rim, (size.Item1 + 0.07, size.Item2 + 0.07, 0.03), (at.Item1 - s * 0.018, at.Item2 - size.Item2 / 2 - 0.035, at.Item3 - c * 0.018), (0, ry, 0));
            return this.Pic(at, size, ry, draw, dots ?? 220);
        }
        /// A picture with nothing to do with the sheet (a floor that repeats).
        public StationKitStation Own(Mesh mesh)
        {
            this.more.Push(mesh);
            return this;
        }
        /// How much of the sheet is used, down its height. Over 1 and the last signs are cut off.
        public double full
        {
            get
            {
                return (this.py + this.row) / this.sheet;
            }
        }
        public Group Build(string name)
        {
            var group = new Group();
            group.name = name;
            void One(List<BufferGeometry> geos, Material mat, bool shadow)
            {
                if (geos.Count == 0)
                    return;
                var m = new Mesh(BufferGeometry.Merge(geos), mat);
                foreach (var g in geos)
                    g.Dispose();
                m.castShadow = m.receiveShadow = shadow;
                group.Add(m);
            }
            // The camera opens up at night: the same lamps need less then, or the paper on the walls burns out.
            double k = LitLevel() >= 1 ? 0.72 : 1.2;
            One(this.solid, LampPaint(this.light * k), true);
            One(this.shiny, (glowing ??= new MeshBasicMaterial { vertexColors = true, fog = true }), false);
            if (this.pics.Count != 0)
            {
                var c = new Page();
                c.width = 2048;
                c.height = this.sheet;
                var x = c.GetContext();
                foreach (var each_ in this.pics)
                {
                    var geo = each_.geo;
                    var px = each_.px;
                    var draw = each_.draw;
                    x.Save();
                    x.Translate(px.Item1, px.Item2);
                    x.BeginPath();
                    x.Rect(0, 0, px.Item3, px.Item4);
                    x.Clip();
                    draw(x, px.Item3, px.Item4);
                    x.Restore();
                    var uv = geo.attributes["uv"];
                    for (var i = 0; i < uv.count; i++)
                        uv.SetXY(i, (px.Item1 + uv.GetX(i) * px.Item3) / 2048, 1 - (px.Item2 + (1 - uv.GetY(i)) * px.Item4) / this.sheet);
                }
                var map = new CanvasTexture(c);
                map.srgb = true;
                map.anisotropy = 4;
                var mat = SelfLit(ToonUnique(new ToonOpts { map = map, color = 0xffffff, raw = true }), this.signs * (k < 1 ? 0.55 : 1.1));
                One(this.pics.Map(p => (BufferGeometry)p.geo), mat, false);
            }
            foreach (var m in this.more)
                group.Add(m);
            return group;
        }
    }

    public static partial class StationKit
    {
        public static readonly double H = Math.PI / 2;
        public static string Css(double hex) => $"#{Js.Radix(hex, 16).PadLeft(6, '0')}";
        public static readonly string HEAVY = "\"Arial Black\", Impact, sans-serif";
        public static readonly string PLAIN = "Arial, Helvetica, sans-serif";
        public static readonly string HAND = "\"Marker Felt\", \"Comic Sans MS\", \"Chalkboard SE\", cursive";
        /// The same small spread every time for the same thing.
        public static double Wob(double i, double k = 0)
        {
            double v = V8.Sin(i * 127.1 + k * 311.7) * 43758.5453;
            return v - Math.Floor(v);
        }
        /// Adds `k` of a material's own colour as light, whatever the time of day (`dimLit` can't turn it off).
        public static MeshToonMaterial SelfLit(MeshToonMaterial m, double k)
        {
            k = Js.Number(Js.Fixed(k, 3)); // (The browser writes it into its shader with three decimals.)
            m.self = m.vertexColors ? new[] { 0, 0, k, 0, 0 } : new[] { 0, 0, 0, k, 0 };
            return m;
        }
        internal static readonly JsMap<double, Material> paints = new JsMap<double, Material>();
        internal static Material LampPaint(double k)
        {
            var m = paints.Get(k);
            if (m == null)
            {
                var made = ToonUnique(new ToonOpts { color = 0xffffff, raw = true });
                made.vertexColors = true;
                paints.Set(k, (m = SelfLit(made, k)));
            }
            return m;
        }
        internal static Material glowing;
        /// Words centred in a box, as big as fits, one line under the other.
        public static void Words(Pen x, string text, (double, double, double, double) c_, string color, string face = null, double weight = 900)
        {
            var (l, t, w, h) = c_;
            face ??= HEAVY;
            var lines = text.Cut("\n");
            double size = (h / lines.Count) * 0.86;
            x.font = $"{Js.Str(weight)} {Js.Str(size)}px {face}";
            double widest = Js.Max(lines.Map(s => x.MeasureText(s).width));
            if (widest > w)
                size *= w / widest;
            x.font = $"{Js.Str(weight)} {Js.Str(size)}px {face}";
            x.textAlign = "center";
            x.textBaseline = "middle";
            x.fillStyle = color;
            double step = Math.Min(h / lines.Count, size * 1.2);
            lines.ForEach((s, i) => x.FillText(s, l + w / 2, t + h / 2 + (i - (double)(lines.Count - 1) / 2) * step));
        }
        public static void Fill(Pen x, double w, double h, double hex)
        {
            x.fillStyle = Css(hex);
            x.FillRect(0, 0, w, h);
        }
        /// A sheet of office paper with something typed or scrawled on it.
        public static Action<Pen, double, double> Paper(string text, double ink = 0x22242c, string face = null, double back = 0xf6f3ea)
        {
            face ??= HEAVY;
            return (x, w, h) =>
            {
                Fill(x, w, h, back);
                Words(x, text, (w * 0.07, h * 0.08, w * 0.86, h * 0.84), Css(ink), face);
            };
        }
    }

    public sealed class Pic
    {
        public PlaneGeometry geo;
        public (double, double, double, double) px;
        public Action<Pen, double, double> draw;
    }

    public sealed class StationKitThing
    {
        public double start;
        public double count;
        public double materialIndex;
    }

}
