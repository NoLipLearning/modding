using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    using Filter = PaidLeave.Three.Filter;
    public static partial class WorldTex
    {
        /// Small repeating textures for the world (siding, shingles, paving slabs, painted lines, chain link),
        /// each built once and shared. Texture coordinates are in metres and each texture's `repeat` turns a
        /// tile into its real size, so the geometry stays plain.
        internal static double aniso = 4;
        /// Sets the anisotropy new textures get (the renderer's maximum, passed in by the level builder).
        public static void SetWorldAniso(double a)
        {
            aniso = a;
        }
        internal static readonly JsMap<string, Texture> cache = new JsMap<string, Texture>();
        internal static Texture Once(string key, Func<Texture> make)
        {
            var t = cache.Get(key);
            if (t == null)
                cache.Set(key, (t = make()));
            return t;
        }
        internal static CanvasTexture CanvasTex(double w, double h, double tile, Action<Pen> paint)
        {
            var c = new Page();
            c.width = w;
            c.height = h;
            paint(c.GetContext());
            var t = new CanvasTexture(c);
            t.wrapS = t.wrapT = Wrap.Repeat;
            t.srgb = true;
            t.anisotropy = aniso;
            t.repeat.Set(1 / tile, 1 / tile);
            return t;
        }
        /// Lap siding: boards 0.2 m tall, lit on top, shadowed under the lip. Tile is 0.8 m.
        public static Texture SidingTex()
        {
            return Once("siding", () => CanvasTex(128, 128, 0.8, x =>
                {
                    for (var i = 0; i < 4; i++)
                    {
                        double y = i * 32;
                        var g = x.CreateLinearGradient(0, y, 0, y + 32);
                        g.AddColorStop(0, "#ffffff");
                        g.AddColorStop(0.7, "#e2e2e2");
                        g.AddColorStop(0.88, "#b4b4b4");
                        g.AddColorStop(1, "#7c7c7c");
                        x.fillStyle = g;
                        x.FillRect(0, y, 128, 32);
                        x.fillStyle = "rgba(40,40,40,.5)";
                        x.FillRect(0, y + 29, 128, 3);
                        x.fillStyle = "rgba(60,60,60,.3)";
                        x.FillRect(((i * 53) % 100) + 14, y, 2, 29);
                    }
            }));
        }
        /// Roof shingles: four courses of staggered tabs. Tile is 0.8 m.
        public static Texture ShingleTex()
        {
            return Once("shingle", () => CanvasTex(128, 128, 0.8, x =>
                {
                    x.fillStyle = "#d4d4d4";
                    x.FillRect(0, 0, 128, 128);
                    for (var row = 0; row < 4; row++)
                    {
                        double y = row * 32;
                        double off = row % 2 != 0 ? 32 : 0;
                        for (int k = -1; k < 3; k++)
                        {
                            double tone = 205 + ((row * 7 + k * 13 + 40) % 5) * 11;
                            x.fillStyle = $"rgb({Js.Str(tone)},{Js.Str(tone)},{Js.Str(tone)})";
                            x.FillRect(off + k * 64 + 1, y, 62, 29);
                            x.fillStyle = "rgba(30,30,30,.55)";
                            x.FillRect(off + k * 64, y, 2, 30);
                        }
                        x.fillStyle = "rgba(20,20,20,.6)";
                        x.FillRect(0, y + 29, 128, 3);
                    }
            }));
        }
        /// Concrete paving slabs with joints on two edges. Tile is 1.5 m.
        public static Texture SlabTex()
        {
            return Once("slab", () => CanvasTex(128, 128, 1.5, x =>
                {
                    x.fillStyle = "#e4e2dc";
                    x.FillRect(0, 0, 128, 128);
                    double R(double n) => (((V8.Sin(n * 91.7) * 43758.5) % 1) + 1) % 1;
                    for (var i = 0; i < 90; i++)
                    {
                        x.fillStyle = $"rgba(90,86,80,{Js.Str(0.05 + R(i) * 0.07)})";
                        x.FillRect(R(i + 3) * 128, R(i + 7) * 128, 2 + R(i + 9) * 4, 2);
                    }
                    x.fillStyle = "#8d8a84";
                    x.FillRect(0, 0, 128, 4);
                    x.FillRect(0, 0, 4, 128);
                    x.fillStyle = "rgba(255,255,255,.35)";
                    x.FillRect(4, 4, 124, 2);
            }));
        }
        /// Chain-link diamonds on transparent. Tile is 0.16 m.
        public static Texture ChainTex()
        {
            return Once("chain", () => CanvasTex(32, 32, 0.16, x =>
                {
                    x.ClearRect(0, 0, 32, 32);
                    x.strokeStyle = "#d6dadf";
                    x.lineWidth = 3;
                    x.BeginPath();
                    x.MoveTo(0, 0);
                    x.LineTo(32, 32);
                    x.MoveTo(32, 0);
                    x.LineTo(0, 32);
                    x.Stroke();
            }));
        }
        /// A painted line across a 0.5 m strip, white with alpha so mip-mapping fades it out with distance
        /// (a hairline plane aliases into bright dashes otherwise). `dash` paints half of each 6 m.
        public static Texture LineTex(bool dash)
        {
            return Once(dash ? "dash" : "line", () =>
                {
                    double w = 16;
                    double h = 64;
                    var data = new byte[(int)(w * h * 4)];
                    for (var y = 0; y < h; y++)
                    {
                        for (var x = 0; x < w; x++)
                        {
                            var on = !dash || y < h / 2;
                            double a = on ? (x >= 6 && x < 10 ? 255 : x == 5 || x == 10 ? 110 : 0) : 0;
                            var at = (int)(y * w + x) * 4;
                            data[at] = data[at + 1] = data[at + 2] = 255;
                            data[at + 3] = (byte)a;
                        }
                    }
                    var t = new DataTexture(data, w, h);
                    t.wrapS = t.wrapT = Wrap.Repeat;
                    t.minFilter = Filter.LinearMipmapLinear;
                    t.magFilter = Filter.Linear;
                    t.generateMipmaps = true;
                    t.anisotropy = aniso;
                    t.needsUpdate = true;
                    return t;
            });
        }
        /// A line texture clone repeating every 6 m over `len` metres of strip.
        public static Texture LineRun(bool dash, double len)
        {
            var t = LineTex(dash).Clone();
            t.repeat.Set(1, len / 6);
            t.needsUpdate = true;
            return t;
        }
    }
}
