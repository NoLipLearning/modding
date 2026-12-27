using System;
using System.Collections.Generic;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using SkiaSharp;
using UnityEngine;

namespace PaidLeave
{
    /// Pictures that today's game paints on a web canvas (faces, badges, signs), painted here from the same orders,
    /// beside the game so that no picture has to wait. See bridge/page.ts for what an order looks like.
    public sealed class Sheet
    {
        static readonly string[] Orders = {
            "beginPath", "closePath", "moveTo", "lineTo", "quadraticCurveTo", "bezierCurveTo", "arc", "ellipse", "rect", "roundRect",
            "fill", "stroke", "clip", "fillRect", "strokeRect", "clearRect", "save", "restore", "translate", "rotate", "scale",
            "setTransform", "fillText", "strokeText", "putImageData", "drawImage", "size",
            "fillStyle", "strokeStyle", "globalAlpha", "lineWidth", "lineCap", "lineJoin", "shadowColor", "shadowBlur", "shadowOffsetX",
            "shadowOffsetY", "globalCompositeOperation", "font", "textAlign", "textBaseline", "filter", "arcTo", "transform",
            "resetTransform", "setLineDash", "lineDashOffset", "miterLimit" };
        /// Read by the painters while the game goes on: more words means a new list, never a longer one.
        public static volatile string[] Words = Array.Empty<string>();
        public static readonly System.Collections.Concurrent.ConcurrentDictionary<int, byte[]> Images = new();
        static readonly Dictionary<int, Sheet> all = new();
        static SKTypeface letters;

        public Texture2D picture;
        readonly bool flip;
        readonly List<double[]> waiting = new();
        Task<byte[]> busy;
        SKSurface surface;
        int w, h;

        struct Pen
        {
            public object fill, stroke;
            public float alpha, width, blur, dx, dy, dash, miter;
            public string cap, join, mix, font, align, line;
            public SKColor shadow;
            public float[] dashes;
        }
        Pen pen;
        readonly Stack<Pen> past = new();
        SKPath path = new();

        public Sheet(int id, int w, int h, bool srgb, bool flip)
        {
            (this.w, this.h, this.flip) = (w, h, flip);
            picture = new Texture2D(w, h, TextureFormat.RGBA32, true, !srgb) { anisoLevel = 4, wrapMode = TextureWrapMode.Clamp };
            if (id > 0) all[id] = this;
        }

        public static void Font(byte[] ttf) => letters ??= SKTypeface.FromStream(new MemoryStream(ttf));
        sealed class MemoryStream : System.IO.MemoryStream { public MemoryStream(byte[] b) : base(b) { } }

        public void Draw(double[] orders) { if (orders.Length > 0) waiting.Add(orders); }

        /// Starts on what is waiting, and shows what is done. True while there is more to come.
        public bool Turn(bool now = false)
        {
            if (busy != null)
            {
                if (now) busy.Wait();
                if (!busy.IsCompleted) return true;
                var got = busy;
                busy = null;
                if (got.IsFaulted) Debug.LogError("canvas: " + got.Exception.InnerException);
                else
                {
                    if (picture.width != w || picture.height != h) picture.Reinitialize(w, h, TextureFormat.RGBA32, true);
                    picture.SetPixelData(got.Result, 0);
                    picture.Apply(true);
                }
            }
            if (waiting.Count == 0) return false;
            var todo = waiting.ToArray();
            waiting.Clear();
            busy = Task.Run(() => { foreach (var o in todo) Run(o); return Read(); });
            return !now || Turn(true);
        }

        byte[] Read()
        {
            var data = new byte[w * h * 4];
            using var shot = surface.Snapshot();
            var pin = GCHandle.Alloc(data, GCHandleType.Pinned);
            try { shot.ReadPixels(new SKImageInfo(w, h, SKColorType.Rgba8888, SKAlphaType.Unpremul), pin.AddrOfPinnedObject(), w * 4, 0, 0); }
            finally { pin.Free(); }
            if (!flip) return data;
            var to = new byte[data.Length];
            for (var y = 0; y < h; y++) Buffer.BlockCopy(data, y * w * 4, to, (h - 1 - y) * w * 4, w * 4);
            return to;
        }

        void Fresh()
        {
            surface?.Dispose();
            surface = SKSurface.Create(new SKImageInfo(w, h, SKColorType.Rgba8888, SKAlphaType.Premul));
            surface.Canvas.Clear(SKColors.Transparent);
            past.Clear();
            path.Reset();
            pen = new Pen { fill = SKColors.Black, stroke = SKColors.Black, alpha = 1, width = 1, cap = "butt", join = "miter", mix = "source-over", font = "10px", align = "start", line = "alphabetic", miter = 10 };
        }

        static SKColor Color(string s)
        {
            s = s.Trim();
            if (s.StartsWith("#"))
            {
                // On the web the see-through part comes last, here first.
                if (s.Length == 9) s = "#" + s[7..] + s[1..7];
                else if (s.Length == 5) s = $"#{s[4]}{s[1]}{s[2]}{s[3]}";
                return SKColor.TryParse(s, out var c) ? c : SKColors.Black;
            }
            var at = s.IndexOf('(');
            if (at < 0) return s switch { "white" => SKColors.White, "transparent" => SKColors.Transparent, "red" => SKColors.Red, _ => SKColors.Black };
            var n = s[(at + 1)..^1].Split(new[] { ',', ' ', '/' }, StringSplitOptions.RemoveEmptyEntries);
            float N(int i) => float.Parse(n[i].TrimEnd('%'), CultureInfo.InvariantCulture);
            var a = (byte)Mathf.Clamp(n.Length > 3 ? N(3) * (n[3].EndsWith("%") ? 2.55f : 255) : 255, 0, 255);
            return s.StartsWith("hsl") ? SKColor.FromHsl(N(0), N(1), N(2), a) : new((byte)Mathf.Clamp(N(0), 0, 255), (byte)Mathf.Clamp(N(1), 0, 255), (byte)Mathf.Clamp(N(2), 0, 255), a);
        }

        static object Ink(double[] o, int at, int n)
        {
            if (n >= 0) return Color(Words[(int)o[at]]);
            return null;
        }

        /// A shade from one colour to another, along a line (4 numbers) or outwards (6).
        static SKShader Shade(double[] o, int at, int line, int n)
        {
            var stops = (n - line) / 2;
            var colors = new SKColor[stops];
            var spots = new float[stops];
            for (var i = 0; i < stops; i++) (spots[i], colors[i]) = ((float)o[at + line + i * 2], Color(Words[(int)o[at + line + i * 2 + 1]]));
            float N(int i) => (float)o[at + i];
            return line == 4
                ? SKShader.CreateLinearGradient(new(N(0), N(1)), new(N(2), N(3)), colors, spots, SKShaderTileMode.Clamp)
                : SKShader.CreateTwoPointConicalGradient(new(N(0), N(1)), N(2), new(N(3), N(4)), N(5), colors, spots, SKShaderTileMode.Clamp);
        }

        static SKBlendMode Mix(string s) => s switch
        {
            "destination-out" => SKBlendMode.DstOut, "source-atop" => SKBlendMode.SrcATop, "destination-over" => SKBlendMode.DstOver,
            "source-in" => SKBlendMode.SrcIn, "source-out" => SKBlendMode.SrcOut, "destination-in" => SKBlendMode.DstIn, "lighter" => SKBlendMode.Plus,
            "multiply" => SKBlendMode.Multiply, "screen" => SKBlendMode.Screen, "overlay" => SKBlendMode.Overlay, "darken" => SKBlendMode.Darken,
            "lighten" => SKBlendMode.Lighten, "copy" => SKBlendMode.Src, "color" => SKBlendMode.Color, "soft-light" => SKBlendMode.SoftLight, _ => SKBlendMode.SrcOver,
        };

        SKPaint Paint(bool line)
        {
            var p = new SKPaint { IsAntialias = true, BlendMode = Mix(pen.mix), IsStroke = line };
            var ink = line ? pen.stroke : pen.fill;
            if (ink is SKShader s) { p.Shader = s; p.Color = SKColors.White.WithAlpha((byte)(pen.alpha * 255)); }
            else { var c = (SKColor)ink; p.Color = c.WithAlpha((byte)(c.Alpha * pen.alpha)); }
            if (line)
            {
                p.StrokeWidth = pen.width;
                p.StrokeMiter = pen.miter;
                p.StrokeCap = pen.cap switch { "round" => SKStrokeCap.Round, "square" => SKStrokeCap.Square, _ => SKStrokeCap.Butt };
                p.StrokeJoin = pen.join switch { "round" => SKStrokeJoin.Round, "bevel" => SKStrokeJoin.Bevel, _ => SKStrokeJoin.Miter };
                if (pen.dashes is { Length: > 1 } d && d.Length % 2 == 0) p.PathEffect = SKPathEffect.CreateDash(d, pen.dash);
            }
            if (pen.shadow.Alpha > 0 && (pen.blur > 0 || pen.dx != 0 || pen.dy != 0))
            {
                // A canvas measures its shadows in dots, whatever the drawing is scaled to.
                var k = Mathf.Max(0.001f, surface.Canvas.TotalMatrix.ScaleX);
                p.ImageFilter = SKImageFilter.CreateDropShadow(pen.dx / k, pen.dy / k, pen.blur / 2 / k, pen.blur / 2 / k, pen.shadow.WithAlpha((byte)(pen.shadow.Alpha * pen.alpha)));
            }
            return p;
        }

        void Write(string s, float x, float y, float widest, bool line)
        {
            var at = pen.font.IndexOf("px", StringComparison.Ordinal);
            var from = at;
            while (from > 0 && (char.IsDigit(pen.font[from - 1]) || pen.font[from - 1] == '.')) from--;
            var size = at > 0 ? float.Parse(pen.font[from..at], CultureInfo.InvariantCulture) : 10;
            using var font = new SKFont(letters, size) { Subpixel = true };
            var wide = font.MeasureText(s);
            if (widest > 0 && wide > widest) { font.ScaleX = widest / wide; wide = widest; }
            x -= pen.align switch { "center" => wide / 2, "right" or "end" => wide, _ => 0 };
            y += pen.line switch { "middle" => size * 0.35f, "top" or "hanging" => size * 0.75f, "bottom" => -size * 0.2f, _ => 0 };
            using var p = Paint(line);
            surface.Canvas.DrawText(s, x, y, SKTextAlign.Left, font, p);
        }

        void Round(float x, float y, float rx, float ry, float turn, float from, float to, bool back)
        {
            var sweep = to - from;
            const float All = Mathf.PI * 2;
            if (!back) { if (sweep >= All) sweep = All; else sweep = Mathf.Repeat(sweep, All); }
            else { if (-sweep >= All) sweep = -All; else sweep = -Mathf.Repeat(-sweep, All); }
            using var part = new SKPath();
            var box = new SKRect(-rx, -ry, rx, ry);
            // A whole round in one go draws nothing, so it goes in two halves.
            part.ArcTo(box, from * Mathf.Rad2Deg, sweep / 2 * Mathf.Rad2Deg, true);
            part.ArcTo(box, (from + sweep / 2) * Mathf.Rad2Deg, sweep / 2 * Mathf.Rad2Deg, false);
            var where = SKMatrix.CreateRotation(turn).PostConcat(SKMatrix.CreateTranslation(x, y));
            part.Transform(in where);
            path.AddPath(part, path.IsEmpty ? SKPathAddMode.Append : SKPathAddMode.Extend);
        }

        void Run(double[] o)
        {
            if (surface == null) Fresh();
            for (var i = 0; i < o.Length;)
            {
                var name = Orders[(int)o[i]];
                var n = (int)o[i + 1];
                var at = i + 2;
                var c = surface.Canvas;
                float N(int k) => (float)o[at + k];
                switch (name)
                {
                    case "fillStyle":
                    case "strokeStyle":
                    {
                        // One word is a plain colour; more is a shade: a line is 4 numbers and an even number of the rest.
                        object ink;
                        if (n == 1) ink = Ink(o, at, 1);
                        else { var line = (int)-o[at]; ink = Shade(o, at + 1, line, n - 1); }
                        if (name == "fillStyle") pen.fill = ink; else pen.stroke = ink;
                        break;
                    }
                    case "size": (w, h) = ((int)o[at], (int)o[at + 1]); Fresh(); break;
                    case "beginPath": path.Reset(); break;
                    case "closePath": path.Close(); break;
                    case "moveTo": path.MoveTo(N(0), N(1)); break;
                    case "lineTo": if (path.IsEmpty) path.MoveTo(N(0), N(1)); else path.LineTo(N(0), N(1)); break;
                    case "quadraticCurveTo": path.QuadTo(N(0), N(1), N(2), N(3)); break;
                    case "bezierCurveTo": path.CubicTo(N(0), N(1), N(2), N(3), N(4), N(5)); break;
                    case "arc": Round(N(0), N(1), N(2), N(2), 0, N(3), N(4), n > 5 && N(5) > 0); break;
                    case "ellipse": Round(N(0), N(1), N(2), N(3), N(4), N(5), N(6), n > 7 && N(7) > 0); break;
                    case "arcTo": path.ArcTo(N(0), N(1), N(2), N(3), N(4)); break;
                    case "rect": path.AddRect(SKRect.Create(N(0), N(1), N(2), N(3))); break;
                    case "roundRect": path.AddRoundRect(SKRect.Create(N(0), N(1), N(2), N(3)), N(4), N(4)); break;
                    case "fill": path.FillType = N(0) > 0 ? SKPathFillType.EvenOdd : SKPathFillType.Winding; using (var p = Paint(false)) c.DrawPath(path, p); break;
                    case "stroke": using (var p = Paint(true)) c.DrawPath(path, p); break;
                    case "clip": path.FillType = N(0) > 0 ? SKPathFillType.EvenOdd : SKPathFillType.Winding; c.ClipPath(path, SKClipOperation.Intersect, true); break;
                    case "fillRect": using (var p = Paint(false)) c.DrawRect(SKRect.Create(N(0), N(1), N(2), N(3)), p); break;
                    case "strokeRect": using (var p = Paint(true)) c.DrawRect(SKRect.Create(N(0), N(1), N(2), N(3)), p); break;
                    case "clearRect": using (var p = new SKPaint { BlendMode = SKBlendMode.Clear }) c.DrawRect(SKRect.Create(N(0), N(1), N(2), N(3)), p); break;
                    case "save": c.Save(); past.Push(pen); break;
                    case "restore": if (past.Count > 0) { c.Restore(); pen = past.Pop(); } break;
                    case "translate": c.Translate(N(0), N(1)); break;
                    case "rotate": c.RotateRadians(N(0)); break;
                    case "scale": c.Scale(N(0), N(1)); break;
                    case "resetTransform": c.ResetMatrix(); break;
                    case "setTransform": { var m = Matrix(N(0), N(1), N(2), N(3), N(4), N(5)); c.SetMatrix(in m); break; }
                    case "transform": { var m = Matrix(N(0), N(1), N(2), N(3), N(4), N(5)); c.Concat(in m); break; }
                    case "fillText": Write(Words[(int)o[at]], N(1), N(2), N(3), false); break;
                    case "strokeText": Write(Words[(int)o[at]], N(1), N(2), N(3), true); break;
                    case "putImageData": Put(Images[(int)o[at]], (int)N(1), (int)N(2), N(3), N(4)); break;
                    case "drawImage": Copy(o, at, n); break;
                    case "globalAlpha": pen.alpha = Mathf.Clamp01(N(0)); break;
                    case "lineWidth": pen.width = N(0); break;
                    case "lineCap": pen.cap = Words[(int)o[at]]; break;
                    case "lineJoin": pen.join = Words[(int)o[at]]; break;
                    case "shadowColor": pen.shadow = Color(Words[(int)o[at]]); break;
                    case "shadowBlur": pen.blur = N(0); break;
                    case "shadowOffsetX": pen.dx = N(0); break;
                    case "shadowOffsetY": pen.dy = N(0); break;
                    case "globalCompositeOperation": pen.mix = Words[(int)o[at]]; break;
                    case "font": pen.font = Words[(int)o[at]]; break;
                    case "textAlign": pen.align = Words[(int)o[at]]; break;
                    case "textBaseline": pen.line = Words[(int)o[at]]; break;
                    case "setLineDash": pen.dashes = new float[n]; for (var k = 0; k < n; k++) pen.dashes[k] = N(k); break;
                    case "lineDashOffset": pen.dash = N(0); break;
                    case "miterLimit": pen.miter = N(0); break;
                }
                i = at + n;
            }
        }

        static SKMatrix Matrix(float a, float b, float c, float d, float e, float f) => new(a, c, e, b, d, f, 0, 0, 1);

        void Put(byte[] data, int wide, int high, float x, float y)
        {
            using var image = SKImage.FromPixelCopy(new SKImageInfo(wide, high, SKColorType.Rgba8888, SKAlphaType.Unpremul), data, wide * 4);
            var was = surface.Canvas.TotalMatrix;
            surface.Canvas.ResetMatrix();
            using var p = new SKPaint { BlendMode = SKBlendMode.Src };
            surface.Canvas.DrawImage(image, x, y, p);
            surface.Canvas.SetMatrix(in was);
        }

        void Copy(double[] o, int at, int n)
        {
            if (!all.TryGetValue((int)o[at], out var from) || from.surface == null) return;
            float N(int k) => (float)o[at + k];
            using var image = from.surface.Snapshot();
            using var p = Paint(false);
            var whole = SKRect.Create(0, 0, from.w, from.h);
            if (n >= 9) surface.Canvas.DrawImage(image, SKRect.Create(N(1), N(2), N(3), N(4)), SKRect.Create(N(5), N(6), N(7), N(8)), p);
            else surface.Canvas.DrawImage(image, whole, SKRect.Create(N(1), N(2), n >= 5 ? N(3) : from.w, n >= 5 ? N(4) : from.h), p);
        }
    }
}
