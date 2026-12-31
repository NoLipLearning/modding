using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    public static partial class SignKit
    {
        /// Painted and lit signs for shop fronts: neon-style lettering on a dark board, and striped awning
        /// canvas. Drawn once on a canvas each; the text is level data (`block` props' `params.text`).
        internal static readonly JsMap<string, CanvasTexture> cache = new JsMap<string, CanvasTexture>();
        internal static CanvasTexture CanvasTex(string key, double w, double h, Action<Pen> paint)
        {
            var hit = cache.Get(key);
            if (hit != null)
                return hit;
            var c = new Page();
            c.width = w;
            c.height = h;
            paint(c.GetContext());
            var t = new CanvasTexture(c);
            t.srgb = true;
            t.anisotropy = 4;
            cache.Set(key, t);
            return t;
        }
        internal static string Css(double hex) => $"#{Js.Radix(hex, 16).PadLeft(6, '0')}";
        /// A lit sign board `aspect` times wider than tall: glowing letters (with a halo) on a dark board.
        public static CanvasTexture SignTexture(string text, double glow, double aspect)
        {
            double h = 128;
            double w = Math.Min(2048, Math.Max(128, Js.Round(h * aspect)));
            return CanvasTex($"sign:{text}:{Js.Str(glow)}:{Js.Str(w)}", w, h, x =>
                {
                    x.fillStyle = "#14151c";
                    x.FillRect(0, 0, w, h);
                    x.strokeStyle = Css(glow);
                    x.globalAlpha = 0.55;
                    x.lineWidth = 6;
                    x.StrokeRect(6, 6, w - 12, h - 12);
                    x.globalAlpha = 1;
                    var lines = text.Cut("\n");
                    double size = Math.Floor((h * 0.62) / lines.Count);
                    x.font = $"900 {Js.Str(size)}px \"Arial Black\", Impact, sans-serif";
                    double widest = Js.Max(lines.Map(l => x.MeasureText(l).width));
                    if (widest > w * 0.88)
                        size = Math.Floor((size * w * 0.88) / widest);
                    x.font = $"900 {Js.Str(size)}px \"Arial Black\", Impact, sans-serif";
                    x.textAlign = "center";
                    x.textBaseline = "middle";
                    lines.ForEach((l, i) =>
                        {
                            double y = h / 2 + (i - (double)(lines.Count - 1) / 2) * size * 1.08;
                            x.shadowColor = Css(glow);
                            x.shadowBlur = 18;
                            x.fillStyle = Css(glow);
                            x.FillText(l, w / 2, y);
                            x.shadowBlur = 0;
                            x.fillStyle = "#ffffff";
                            x.globalAlpha = 0.55;
                            x.FillText(l, w / 2, y);
                            x.globalAlpha = 1;
                    });
            });
        }
        /// Letters `aspect` times wider than tall in one flat colour on a clear background (painted on).
        public static CanvasTexture PaintTexture(string text, double color, double aspect)
        {
            double h = 128;
            double w = Math.Min(2048, Math.Max(128, Js.Round(h * aspect)));
            return CanvasTex($"paint:{text}:{Js.Str(color)}:{Js.Str(w)}", w, h, x =>
                {
                    var lines = text.Cut("\n");
                    double size = Math.Floor((h * 0.8) / lines.Count);
                    x.font = $"900 {Js.Str(size)}px \"Arial Black\", Impact, sans-serif";
                    double widest = Js.Max(lines.Map(l => x.MeasureText(l).width));
                    if (widest > w * 0.96)
                        size = Math.Floor((size * w * 0.96) / widest);
                    x.font = $"900 {Js.Str(size)}px \"Arial Black\", Impact, sans-serif";
                    x.textAlign = "center";
                    x.textBaseline = "middle";
                    x.fillStyle = Css(color);
                    lines.ForEach((l, i) => x.FillText(l, w / 2, h / 2 + (i - (double)(lines.Count - 1) / 2) * size * 1.08));
            });
        }
        /// A worn spray-painted border seen from above: a dashed line up the middle, a claim on each side.
        public static CanvasTexture YardLineTexture(string left, string right)
        {
            return CanvasTex($"yard:{left}:{right}", 1024, 512, x =>
                {
                    x.strokeStyle = x.fillStyle = "#f4f0e0";
                    x.lineWidth = 18;
                    x.SetLineDash(new List<double> { 62, 28 });
                    x.BeginPath();
                    x.MoveTo(500, 500);
                    x.LineTo(512, 10);
                    x.Stroke();
                    x.textAlign = "center";
                    x.textBaseline = "middle";
                    x.font = "900 120px \"Arial Black\", Impact, sans-serif";
                    x.FillText(left, 250, 270, 420);
                    var words = right.Cut(" ");
                    for (var i = 0; i < words.Count; i++)
                        x.FillText(words[i], 770, 270 + (i - (words.Count - 1) / 2.0) * 130, 420);
                    // Scuffed by fourteen hours of boots.
                    x.globalCompositeOperation = "destination-out";
                    for (var i = 0; i < 500; i++)
                    {
                        double a = V8.Sin(i * 12.9898) * 43758.5453;
                        double c = Math.Sin(i * 78.233) * 12543.123;
                        double r = 1 + (i % 5);
                        x.FillRect((a - Math.Floor(a)) * 1024, (c - Math.Floor(c)) * 512, r * 2, r);
                    }
            });
        }
        /// Awning canvas: stripes of two colours along the width, with a scalloped edge darker.
        public static CanvasTexture StripeTexture(double a, double b, double stripes)
        {
            return CanvasTex($"stripe:{Js.Str(a)}:{Js.Str(b)}:{Js.Str(stripes)}", 256, 64, x =>
                {
                    double sw = 256 / stripes;
                    for (var i = 0; i < stripes; i++)
                    {
                        x.fillStyle = Css(i % 2 != 0 ? b : a);
                        x.FillRect(i * sw, 0, sw + 1, 64);
                    }
                    x.fillStyle = "rgba(0,0,0,0.25)";
                    x.FillRect(0, 54, 256, 10);
            });
        }
        /// Materials for a box (three's face order +x, -x, +y, -y, +z, -z): the sign on the two biggest
        /// side faces, the plain material elsewhere.
        public static List<Material> SignFaces(double w, double h, double d, Material sign, Material plain)
        {
            var xFaces = d * h >= w * h;
            return new List<Material> { xFaces ? sign : plain, xFaces ? sign : plain, plain, plain, xFaces ? plain : sign, xFaces ? plain : sign };
        }
    }
}
