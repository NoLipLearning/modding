using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Runtime.InteropServices;
using HarfBuzzSharp;
using SkiaSharp;
using SkiaSharp.HarfBuzz;

namespace PaidLeave
{
    /// Paints what today's game draws on a web canvas, from the orders bridge/page.ts writes down. Nothing in here
    /// knows about Unity, so the same file is checked against a browser, dot by dot (tools/unity/play/hud.mjs).
    public sealed class Painter : IDisposable
    {
        static readonly string[] Orders = {
            "beginPath", "closePath", "moveTo", "lineTo", "quadraticCurveTo", "bezierCurveTo", "arc", "ellipse", "rect", "roundRect",
            "fill", "stroke", "clip", "fillRect", "strokeRect", "clearRect", "save", "restore", "translate", "rotate", "scale",
            "setTransform", "fillText", "strokeText", "putImageData", "drawImage", "size",
            "fillStyle", "strokeStyle", "globalAlpha", "lineWidth", "lineCap", "lineJoin", "shadowColor", "shadowBlur", "shadowOffsetX",
            "shadowOffsetY", "globalCompositeOperation", "font", "textAlign", "textBaseline", "filter", "arcTo", "transform",
            "resetTransform", "setLineDash", "lineDashOffset", "miterLimit" };

        /// Pictures handed over as dots, for `putImageData`.
        public static readonly ConcurrentDictionary<int, byte[]> Images = new();
        /// Another canvas by its number, for `drawImage`.
        public static Func<int, Painter> Other = _ => null;
        /// The same, for this one alone.
        public Func<int, Painter> Near;
        /// Paints what lies under every new sheet.
        public Action<SKCanvas> Under;

        public int Wide { get; private set; }
        public int High { get; private set; }
        /// How many dots one step of the drawing is: 1.5 paints a 1280x720 page on 1920x1080.
        readonly float size;
        readonly SKAlphaType see;
        SKSurface surface;
        IntPtr dots;
        string[] words = Array.Empty<string>();

        /// `glass`: the see-through part is already worked into the colours, which is what mixes rightly on a screen.
        public Painter(float size = 1, bool glass = false) => (this.size, see) = (size, glass ? SKAlphaType.Premul : SKAlphaType.Unpremul);

        public void Dispose()
        {
            lock (door)
            {
                Forget();
                surface?.Dispose();
                (surface, asleep) = (null, null);
                if (dots != IntPtr.Zero) Marshal.FreeHGlobal(dots);
                dots = IntPtr.Zero;
            }
        }

        // Most sheets are painted once and then only looked at, as a copy on the graphics card. Until somebody paints on one again
        // its dots are kept packed, which takes a fraction of the room and loses nothing.
        readonly object door = new();
        byte[] asleep;
        bool running, clipped;
        int stirred;
        SKMatrix stood;

        public bool Asleep => asleep != null;
        /// Nobody has painted on it or copied from it for this many milliseconds.
        public bool Idle(int ms) => surface != null && !running && unchecked(Environment.TickCount - stirred) >= ms;

        /// Packs the dots away, unless somebody has come for them since. On any thread.
        public void Rest(int ms = 0)
        {
            lock (door)
            {
                // `glass` has dots that others read, and how a clip was cut can't be asked back.
                if (!Idle(ms) || dots != IntPtr.Zero || past.Count > 0 || clipped) return;
                var raw = new byte[Wide * High * 4];
                Read(raw, SKColorType.Rgba8888);
                var to = new MemoryStream();
                using (var pack = new DeflateStream(to, CompressionLevel.Fastest, true)) pack.Write(raw, 0, raw.Length);
                stood = surface.Canvas.TotalMatrix;
                asleep = to.ToArray();
                surface.Dispose();
                surface = null;
            }
        }
        void Wake()
        {
            stirred = Environment.TickCount;
            if (asleep == null) return;
            var raw = new byte[Wide * High * 4];
            using (var from = new DeflateStream(new MemoryStream(asleep), CompressionMode.Decompress))
                for (int at = 0, n; at < raw.Length && (n = from.Read(raw, at, raw.Length - at)) > 0;) at += n;
            asleep = null;
            var info = new SKImageInfo(Wide, High, SKColorType.Rgba8888, SKAlphaType.Premul);
            surface = SKSurface.Create(info);
            using var image = SKImage.FromPixelCopy(info, raw, Wide * 4);
            using var p = new SKPaint { BlendMode = SKBlendMode.Src };
            surface.Canvas.DrawImage(image, 0, 0, p);
            surface.Canvas.SetMatrix(in stood);
        }

        /// The finished dots, top row first: red, green, blue, see-through. Good until the next `Run`. Only for `glass`.
        public IntPtr Dots { get { surface?.Canvas.Flush(); return dots; } }

        /// A copy of the dots, top row first.
        public byte[] Read()
        {
            var data = new byte[Wide * High * 4];
            Read(data);
            return data;
        }
        /// The same into room that is there already.
        public void Read(byte[] data)
        {
            lock (door) Wake();
            using var shot = Shot();
            var pin = GCHandle.Alloc(data, GCHandleType.Pinned);
            try { shot.ReadPixels(new SKImageInfo(Wide, High, SKColorType.Rgba8888, see), pin.AddrOfPinnedObject(), Wide * 4, 0, 0); }
            finally { pin.Free(); }
        }

        /// The same into a sheet that is there already.
        public void Read(byte[] to, SKColorType kind)
        {
            using var shot = Shot();
            var pin = GCHandle.Alloc(to, GCHandleType.Pinned);
            try { shot.ReadPixels(new SKImageInfo(Wide, High, kind, SKAlphaType.Premul), pin.AddrOfPinnedObject(), Wide * 4, 0, 0); }
            finally { pin.Free(); }
        }
        public byte[] Png()
        {
            using var shot = Shot();
            using var data = shot.Encode(SKEncodedImageFormat.Png, 100);
            return data.ToArray();
        }

        static float Clamp(float v, float lo, float hi) => v < lo ? lo : v > hi ? hi : v;

        struct Pen
        {
            public object fill, stroke;
            public float alpha, width, blur, dx, dy, dash, miter;
            public string cap, join, mix, font, align, line, filter;
            public SKColor shadow;
            public float[] dashes;
            // What the inks are and where it is cut, each as one number (`Mark`).
            public long fills, strokes, cut;
        }
        Pen pen;
        readonly Stack<Pen> past = new();
        SKPath path = new();

        /// A clean sheet of this many dots, and a pen as new.
        void Fresh(int w, int h)
        {
            Room(w, h);
            New();
            surface.Canvas.RestoreToCount(1);
            surface.Canvas.Clear(SKColors.Transparent);
            surface.Canvas.ResetMatrix();
            Under?.Invoke(surface.Canvas);
            var large = SKMatrix.CreateScale(size, size);
            surface.Canvas.SetMatrix(in large);
        }
        /// Gives true when it is another sheet than before.
        bool Room(int w, int h)
        {
            if (surface != null && w == Wide && h == High) return false;
            Dispose();
            (Wide, High) = (w, h);
            var info = new SKImageInfo(w, h, SKColorType.Rgba8888, SKAlphaType.Premul);
            if (see == SKAlphaType.Premul) surface = SKSurface.Create(info, dots = Marshal.AllocHGlobal(w * h * 4), w * 4);
            else surface = SKSurface.Create(info);
            return true;
        }
        void New()
        {
            past.Clear();
            clipped = false;
            path.Reset();
            route = 0;
            pen = new Pen { fill = SKColors.Black, stroke = SKColors.Black, alpha = 1, width = 1, cap = "butt", join = "miter", mix = "source-over", font = "10px sans-serif", align = "start", line = "alphabetic", miter = 10 };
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
            var a = (byte)Clamp(n.Length > 3 ? N(3) * (n[3].EndsWith("%") ? 2.55f : 255) : 255, 0, 255);
            return s.StartsWith("hsl") ? SKColor.FromHsl(N(0), N(1), N(2), a) : new((byte)Clamp(N(0), 0, 255), (byte)Clamp(N(1), 0, 255), (byte)Clamp(N(2), 0, 255), a);
        }

        object Ink(double[] o, int at, int n)
        {
            if (n >= 0) return Color(words[(int)o[at]]);
            return null;
        }

        /// A shade from one colour to another, along a line (4 numbers) or outwards (6).
        SKShader Shade(double[] o, int at, int line, int n)
        {
            var stops = (n - line) / 2;
            var colors = new SKColor[stops];
            var spots = new float[stops];
            for (var i = 0; i < stops; i++) (spots[i], colors[i]) = ((float)o[at + line + i * 2], Color(words[(int)o[at + line + i * 2 + 1]]));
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
            if (Shadowed && !Plainly(ink))
            {
                // A canvas measures its shadows in dots, whatever the drawing is scaled to.
                var k = MathF.Max(0.001f, Canvas.TotalMatrix.ScaleX / size);
                p.ImageFilter = SKImageFilter.CreateDropShadow(pen.dx / k, pen.dy / k, pen.blur / 2 / k, pen.blur / 2 / k, pen.shadow.WithAlpha((byte)(pen.shadow.Alpha * pen.alpha)));
            }
            return p;
        }

        bool Shadowed => pen.shadow.Alpha > 0 && (pen.blur > 0 || pen.dx != 0 || pen.dy != 0);
        /// One colour, laid over what is there: then its shadow can be painted first, by itself. The blur of a plain shape takes Skia next to no
        /// time, and that of a finished picture as large as a menu page almost a second.
        bool Plainly(object ink) => ink is SKColor && (pen.mix ?? "source-over") == "source-over" && pen.dashes is not { Length: > 1 };
        /// The paint for the shadow under a shape that is about to be painted in `p`, or null when it has none. Goes before the shape:
        /// draw it in this, then `Lifted`. (Not a method that is handed the drawing: that made new memory for every order.)
        SKPaint Shadow(SKPaint p, bool line)
        {
            if (!Shadowed || !Plainly(line ? pen.stroke : pen.fill) || p.Color.Alpha == 0) return null;
            var c = Canvas;
            var k = MathF.Max(0.001f, c.TotalMatrix.ScaleX / size);
            var under = p.Clone();
            under.Color = pen.shadow.WithAlpha((byte)MathF.Round(pen.shadow.Alpha * pen.alpha * p.Color.Alpha / 255));
            using var soft = pen.blur > 0 ? SKMaskFilter.CreateBlur(SKBlurStyle.Normal, pen.blur / 2 / k) : null;
            under.MaskFilter = soft;
            c.Save();
            c.Translate(pen.dx / k, pen.dy / k);
            return under;
        }
        void Lifted(SKPaint under)
        {
            Canvas.Restore();
            under.Dispose();
        }

        /// The path. A box with round corners goes as one: then Skia makes the same soft edge whatever part of the sheet is painted, where
        /// that of any other shape differs a little with the part.
        void Shape(SKCanvas c, SKPaint p)
        {
            if (path.IsRoundRect) { using var box = path.GetRoundRect(); c.DrawRoundRect(box, p); }
            else c.DrawPath(path, p);
        }

        void Write(string s, float x, float y, float widest, bool line)
        {
            var f = Letters.Read(pen.font);
            var wide = f.Shape(s, out var shape);
            var squeeze = widest > 0 && wide > widest ? widest / wide : 1;
            x -= wide * squeeze * pen.align switch { "center" => 0.5f, "right" or "end" => 1, _ => 0 };
            y += pen.line switch { "middle" => f.Middle, "top" => f.Top, "hanging" => f.Top * 0.8f, "bottom" or "ideographic" => f.Top - f.size, _ => 0 };
            using var p = Paint(line);
            var c = Canvas;
            if (rec != null && !shape.IsEmpty)
            {
                var box = shape.Bounds;
                Mark(SKRect.Create(x + box.Left * squeeze, y + box.Top, box.Width * squeeze, box.Height), line, Mixed(Mixed(Mixed(Mixed(Inked(line), Word(s)), Word(pen.font)), x), Mixed(Mixed(3, y), squeeze)));
            }
            if (Shadow(p, line) is { } u)
            {
                c.Save();
                c.Translate(x, y);
                if (squeeze < 1) c.Scale(squeeze, 1);
                c.DrawPath(shape, u);
                c.Restore();
                Lifted(u);
            }
            if (see == SKAlphaType.Premul && squeeze == 1 && Stamped(f, s, shape, x, y, line, p)) return;
            c.Save();
            c.Translate(x, y);
            if (squeeze < 1) c.Scale(squeeze, 1);
            c.DrawPath(shape, p);
            c.Restore();
        }

        readonly struct Stamp { public readonly SKImage image; public readonly int x, y; public Stamp(SKImage i, int x, int y) => (image, this.x, this.y) = (i, x, y); }
        readonly Dictionary<(Letters, string, float, float, int, int), Stamp> stamps = new();

        /// Most words on the display are there for seconds. Shaped letters are slow to paint, so each line is painted once
        /// as a stamp and put down again in its colour. False when it is turned or has a glow: then it is painted afresh.
        bool Stamped(Letters f, string s, SKPath shape, float x, float y, bool line, SKPaint p)
        {
            var m = Canvas.TotalMatrix;
            if (m.SkewX != 0 || m.SkewY != 0 || m.ScaleX != m.ScaleY || m.ScaleX <= 0 || p.ImageFilter != null || p.PathEffect != null || shape.IsEmpty) return false;
            // To an eighth of a dot: closer than anybody can see.
            const int Part = 8;
            var (ax, ay) = ((int)MathF.Round((m.TransX + x * m.ScaleX) * Part), (int)MathF.Round((m.TransY + y * m.ScaleX) * Part));
            var (bx, by) = ((ax % Part + Part) % Part, (ay % Part + Part) % Part);
            var key = (f, s, m.ScaleX, line ? pen.width : 0, bx, by);
            if (!stamps.TryGetValue(key, out var got))
            {
                if (stamps.Count > 500) Forget();
                var box = shape.Bounds;
                var edge = line ? pen.width * m.ScaleX * 3 + 2 : 2;
                var (left, top) = ((int)MathF.Floor(box.Left * m.ScaleX - edge), (int)MathF.Floor(box.Top * m.ScaleX - edge));
                var (w, h) = ((int)MathF.Ceiling(box.Right * m.ScaleX + edge) - left + 1, (int)MathF.Ceiling(box.Bottom * m.ScaleX + edge) - top + 1);
                using var on = SKSurface.Create(new SKImageInfo(w, h, SKColorType.Alpha8, SKAlphaType.Premul));
                if (on == null) return false;
                on.Canvas.Clear(SKColors.Transparent);
                on.Canvas.Translate(bx / (float)Part - left, by / (float)Part - top);
                on.Canvas.Scale(m.ScaleX);
                using var full = p.Clone();
                (full.Shader, full.Color, full.BlendMode) = (null, SKColors.White, SKBlendMode.SrcOver);
                on.Canvas.DrawPath(shape, full);
                stamps[key] = got = new Stamp(on.Snapshot(), left, top);
            }
            var c = Canvas;
            c.Save();
            c.ResetMatrix();
            c.DrawImage(got.image, (ax - bx) / Part + got.x, (ay - by) / Part + got.y, p);
            c.Restore();
            return true;
        }

        void Forget()
        {
            foreach (var one in stamps.Values) one.image.Dispose();
            stamps.Clear();
        }

        void Round(float x, float y, float rx, float ry, float turn, float from, float to, bool back)
        {
            var sweep = to - from;
            const float All = MathF.PI * 2, Deg = 180 / MathF.PI;
            static float Repeat(float v, float n) => Clamp(v - MathF.Floor(v / n) * n, 0, n);
            if (!back) { if (sweep >= All) sweep = All; else sweep = Repeat(sweep, All); }
            else { if (-sweep >= All) sweep = -All; else sweep = -Repeat(-sweep, All); }
            using var part = new SKPath();
            var box = new SKRect(-rx, -ry, rx, ry);
            // A whole round in one go draws nothing, so it goes in two halves.
            part.ArcTo(box, from * Deg, sweep / 2 * Deg, true);
            part.ArcTo(box, (from + sweep / 2) * Deg, sweep / 2 * Deg, false);
            var where = SKMatrix.CreateRotation(turn).PostConcat(SKMatrix.CreateTranslation(x, y));
            part.Transform(in where);
            path.AddPath(part, path.IsEmpty ? SKPathAddMode.Append : SKPathAddMode.Extend);
        }

        // ---- Only what changed ----
        // A sheet for the whole screen is ordered anew for every small thing on it: a button under the mouse, a second of a clock. On the screen of
        // Eric's Mac (3024 dots wide) painting all of it took up to a second, and the menu lagged as far behind the mouse. So its orders are
        // first written down, each with the place it takes and a number that says all that makes it look as it does. What the last picture on this
        // sheet had too stays as it is. The rest is painted, in pieces beside each other.

        struct Done { public long what; public SKRectI where; }
        List<Done> did, doing;
        // Kept from one picture to the next: the display is painted up to 60 times a second, and in Unity everybody waits while memory is swept.
        List<Done> free;
        bool[] old = Array.Empty<bool>(), stays = Array.Empty<bool>();
        int[] same = Array.Empty<int>();
        readonly Dictionary<(long, SKRectI), int> first = new();
        SKCanvas rec;
        /// Where orders go: onto the sheet, or into the list of them.
        SKCanvas Canvas => rec ?? surface.Canvas;
        /// The line that is being made, and what is on this sheet as a whole, each as a number.
        long route, print;
        static long lone;
        /// How much of the sheet was painted the last time, 0 to 1.
        public double Part { get; private set; } = 1;
        /// For a check: follows its orders one by one on the whole sheet, as a canvas that is added to does.
        public static bool Plain;
        /// Which orders add to a line.
        static readonly bool[] Lines = Array.ConvertAll(Orders, o => o is "closePath" or "moveTo" or "lineTo" or "quadraticCurveTo" or "bezierCurveTo" or "arc" or "ellipse" or "arcTo" or "rect" or "roundRect");

        static long Mixed(long a, long b)
        {
            unchecked
            {
                var h = ((ulong)a ^ (ulong)b + 0x9E3779B97F4A7C15UL + ((ulong)a << 6) + ((ulong)a >> 2)) * 0xBF58476D1CE4E5B9UL;
                return (long)(h ^ h >> 29);
            }
        }
        static long Mixed(long a, double b) => Mixed(a, BitConverter.DoubleToInt64Bits(b));
        static long Word(string s) => s == null ? 1 : (long)s.GetHashCode() << 20 ^ s.Length;
        /// With how the sheet is turned at the moment.
        long Placed(long a)
        {
            var m = Canvas.TotalMatrix;
            return Mixed(Mixed(Mixed(Mixed(Mixed(Mixed(a, m.ScaleX), m.SkewX), m.TransX), m.SkewY), m.ScaleY), m.TransY);
        }
        /// All of the pen that an order depends on.
        long Inked(bool line)
        {
            var h = Mixed(Mixed(Mixed(Placed(pen.cut), line ? pen.strokes : pen.fills), pen.alpha), Word(pen.mix));
            if (pen.shadow.Alpha > 0) h = Mixed(Mixed(Mixed(Mixed(h, (long)(uint)pen.shadow), pen.blur), pen.dx), pen.dy);
            if (!line) return h;
            h = Mixed(Mixed(Mixed(Mixed(h, pen.width), Word(pen.cap)), Word(pen.join)), pen.miter);
            if (pen.dashes is { Length: > 1 } d) { h = Mixed(h, pen.dash); foreach (var x in d) h = Mixed(h, x); }
            return h;
        }
        /// An order that paints within `box` of the drawing, without its edge and its shadow.
        void Mark(SKRect box, bool line, long what)
        {
            var m = Canvas.TotalMatrix;
            if (line) { var e = pen.width * (pen.join == "miter" ? MathF.Max(1.5f, pen.miter / 2) : 1.5f); box.Inflate(e, e); }
            var to = m.MapRect(box);
            if (Shadowed)
            {
                // (As `Paint` makes it.)
                var k = MathF.Sqrt(m.ScaleX * m.ScaleX + m.SkewY * m.SkewY) / MathF.Max(0.001f, m.ScaleX / size);
                var far = (pen.blur * 1.5f + MathF.Max(MathF.Abs(pen.dx), MathF.Abs(pen.dy))) * k;
                to.Inflate(far, far);
            }
            Seen(to, what);
        }
        void Seen(SKRect to, long what)
        {
            to.Inflate(2, 2);
            var where = SKRectI.Ceiling(to, true);
            where.Intersect(Canvas.DeviceClipBounds);
            if (!where.IsEmpty) doing.Add(new Done { what = what, where = where });
        }

        /// What is on it now as a picture. `lent`: only until its dots are painted on again.
        SKImage Shot(bool lent = false)
        {
            if (dots == IntPtr.Zero) return surface.Snapshot();
            surface.Canvas.Flush();
            var info = new SKImageInfo(Wide, High, SKColorType.Rgba8888, SKAlphaType.Premul);
            return lent ? SKImage.FromPixels(info, dots, Wide * 4) : SKImage.FromPixelCopy(info, dots, Wide * 4);
        }

        /// Begins with what is on `other`, a sheet of the same size, unless it has something of its own already.
        public void Like(Painter other)
        {
            if (did != null || other?.did == null || other.dots == IntPtr.Zero || other.size != size) return;
            Room(other.Wide, other.High);
            using var image = other.Shot(true);
            using var p = new SKPaint { BlendMode = SKBlendMode.Src };
            surface.Canvas.ResetMatrix();
            surface.Canvas.DrawImage(image, 0, 0, p);
            surface.Canvas.Flush();
            did = new List<Done>(other.did);
        }

        // Whoever keeps the other canvases is asked for each of them once a picture.
        readonly Dictionary<int, Painter> asked = new();
        Painter Asked(int id) => asked.TryGetValue(id, out var p) ? p : asked[id] = Other(id);

        /// False: these orders are not a whole sheet, and have to be followed one by one.
        bool Changes(double[] o, string[] words)
        {
            asked.Clear();
            if (Plain || see != SKAlphaType.Premul || Under != null || o.Length < 4 || Orders[(int)o[0]] != "size") return false;
            for (var i = 2 + (int)o[1]; i < o.Length; i += 2 + (int)o[i + 1]) if (Orders[(int)o[i]] == "size") return false;
            var other = Room((int)MathF.Round((float)o[2] * size), (int)MathF.Round((float)o[3] * size));
            if (other) did = null;
            var was = did;
            (did, doing, free) = (null, free ?? new List<Done>(256), null);
            doing.Clear();
            using var writes = new SKPictureRecorder();
            SKPicture all;
            rec = writes.BeginRecording(SKRect.Create(0, 0, Wide, High), true);
            try
            {
                New();
                var large = SKMatrix.CreateScale(size, size);
                rec.SetMatrix(in large);
                Follow(o, words, 2 + (int)o[1]);
                rec.RestoreToCount(1);
                all = writes.EndRecording();
            }
            finally { rec = null; }
            using (all) Paint(all, was);
            (did, free) = (doing, was);
            print = 0;
            foreach (var d in did) print = Mixed(Mixed(print, d.what), Mixed(Mixed(d.where.Left, (long)d.where.Top), Mixed(d.where.Right, (long)d.where.Bottom)));
            return true;
        }

        /// Side of the squares the sheet is looked at in, and how large a piece one thread paints.
        const int Square = 64, Across = 1536, Down = 384;
        void Paint(SKPicture all, List<Done> was)
        {
            var (wide, high) = ((Wide + Square - 1) / Square, (High + Square - 1) / Square);
            if (old.Length != wide * high) old = new bool[wide * high];
            void Spoil(in SKRectI r)
            {
                for (var y = r.Top / Square; y <= (r.Bottom - 1) / Square; y++)
                    for (var x = r.Left / Square; x <= (r.Right - 1) / Square; x++) old[y * wide + x] = true;
            }
            if (was == null) Array.Fill(old, true);
            else
            {
                // What both have, in the same order, stays. Whatever only one of them has spoils its place.
                // `first` is where an order comes first, `same` where it comes again after that.
                first.Clear();
                if (same.Length < was.Count) (same, stays) = (new int[was.Count * 2], new bool[was.Count * 2]);
                Array.Clear(stays, 0, was.Count);
                for (var i = was.Count - 1; i >= 0; i--)
                {
                    var key = (was[i].what, was[i].where);
                    same[i] = first.TryGetValue(key, out var then) ? then : -1;
                    first[key] = i;
                }
                var next = 0;
                foreach (var d in doing)
                {
                    var key = (d.what, d.where);
                    if (!first.TryGetValue(key, out var i)) i = -1;
                    while (i >= 0 && i < next) i = same[i];
                    if (i < 0) { Spoil(d.where); continue; }
                    (next, stays[i], first[key]) = (i + 1, true, same[i]);
                }
                for (var i = 0; i < was.Count; i++) if (!stays[i]) Spoil(was[i].where);
            }
            // Pieces of them: along a row, and down as long as the row below is the same.
            var jobs = new List<SKRectI>();
            var many = 0;
            for (var y = 0; y < high; y++)
                for (var x = 0; x < wide; x++)
                {
                    if (!old[y * wide + x]) continue;
                    var (x2, y2) = (x, y + 1);
                    while (x2 < wide && x2 - x < Across / Square && old[y * wide + x2]) x2++;
                    bool Row(int r) { for (var k = x; k < x2; k++) if (!old[r * wide + k]) return false; return true; }
                    while (y2 < high && y2 - y < Down / Square && Row(y2)) y2++;
                    for (var r = y; r < y2; r++) for (var k = x; k < x2; k++) old[r * wide + k] = false;
                    var job = new SKRectI(x * Square, y * Square, Math.Min(Wide, x2 * Square), Math.Min(High, y2 * Square));
                    jobs.Add(job);
                    many += job.Width * job.Height;
                }
            Part = many / (double)(Wide * High);
            void One(SKRectI r)
            {
                using var on = SKSurface.Create(new SKImageInfo(r.Width, r.Height, SKColorType.Rgba8888, SKAlphaType.Premul), dots + (r.Top * Wide + r.Left) * 4, Wide * 4);
                on.Canvas.Clear(SKColors.Transparent);
                on.Canvas.Translate(-r.Left, -r.Top);
                on.Canvas.DrawPicture(all);
                on.Canvas.Flush();
            }
            // A little one is done sooner than others are called. Half of the processors stay for the game.
            if (jobs.Count < 2 || many < 400_000) foreach (var j in jobs) One(j);
            else System.Threading.Tasks.Parallel.ForEach(jobs, new System.Threading.Tasks.ParallelOptions { MaxDegreeOfParallelism = Math.Max(2, Environment.ProcessorCount / 2) }, One);
        }

        /// Paints a list of orders. `words` is the list its words are numbers in.
        public void Run(double[] o, string[] words)
        {
            lock (door) { Wake(); running = true; }
            try { if (!Changes(o, words)) { did = null; print = System.Threading.Interlocked.Increment(ref lone); Follow(o, words); } }
            finally { lock (door) { running = false; stirred = Environment.TickCount; } }
        }
        void Follow(double[] o, string[] words, int first = 0)
        {
            this.words = words;
            if (surface == null) Fresh(300, 150);
            for (var i = first; i < o.Length;)
            {
                var name = Orders[(int)o[i]];
                var n = (int)o[i + 1];
                var at = i + 2;
                var c = Canvas;
                float N(int k) => (float)o[at + k];
                // The line that is being made, as one number.
                if (name == "beginPath") route = 0;
                else if (Lines[(int)o[i]]) { route = Mixed(route, o[i]); for (var k = 0; k < n; k++) route = Mixed(route, o[at + k]); }
                switch (name)
                {
                    case "fillStyle":
                    case "strokeStyle":
                    {
                        // One word is a plain colour; more is a shade: a line is 4 numbers and an even number of the rest.
                        object ink;
                        var key = (long)n;
                        if (n == 1) { ink = Ink(o, at, 1); key = Word(words[(int)o[at]]); }
                        else
                        {
                            var line = (int)-o[at];
                            ink = Shade(o, at + 1, line, n - 1);
                            for (var k = 1; k < n; k++) key = k > line && (k - line) % 2 == 0 ? Mixed(key, Word(words[(int)o[at + k]])) : Mixed(key, o[at + k]);
                        }
                        if (name == "fillStyle") (pen.fill, pen.fills) = (ink, key); else (pen.stroke, pen.strokes) = (ink, key);
                        break;
                    }
                    case "size": Fresh((int)MathF.Round(N(0) * size), (int)MathF.Round(N(1) * size)); break;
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
                    case "fill": path.FillType = N(0) > 0 ? SKPathFillType.EvenOdd : SKPathFillType.Winding; if (rec != null) Mark(path.Bounds, false, Mixed(Mixed(Inked(false), route), N(0))); using (var p = Paint(false)) { if (Shadow(p, false) is { } u) { Shape(c, u); Lifted(u); } c.DrawPath(path, p); } break;
                    case "stroke": if (rec != null) Mark(path.Bounds, true, Mixed(Inked(true), route)); using (var p = Paint(true)) { if (Shadow(p, true) is { } u) { Shape(c, u); Lifted(u); } c.DrawPath(path, p); } break;
                    case "clip": path.FillType = N(0) > 0 ? SKPathFillType.EvenOdd : SKPathFillType.Winding; c.ClipPath(path, SKClipOperation.Intersect, true); pen.cut = Mixed(Mixed(Placed(pen.cut), route), N(0)); clipped |= past.Count == 0; break;
                    case "fillRect": if (rec != null) Mark(SKRect.Create(N(0), N(1), N(2), N(3)), false, Mixed(Mixed(Mixed(Mixed(Mixed(Inked(false), N(0)), N(1)), N(2)), N(3)), 5)); using (var p = Paint(false)) { var box = SKRect.Create(N(0), N(1), N(2), N(3)); if (Shadow(p, false) is { } u) { c.DrawRect(box, u); Lifted(u); } c.DrawRect(box, p); } break;
                    case "strokeRect": if (rec != null) Mark(SKRect.Create(N(0), N(1), N(2), N(3)), true, Mixed(Mixed(Mixed(Mixed(Mixed(Inked(true), N(0)), N(1)), N(2)), N(3)), 5)); using (var p = Paint(true)) { var box = SKRect.Create(N(0), N(1), N(2), N(3)); if (Shadow(p, true) is { } u) { c.DrawRect(box, u); Lifted(u); } c.DrawRect(box, p); } break;
                    case "clearRect": if (rec != null) Mark(SKRect.Create(N(0), N(1), N(2), N(3)), false, Mixed(Mixed(Mixed(Mixed(Mixed(Inked(false), N(0)), N(1)), N(2)), N(3)), 7)); using (var p = new SKPaint { BlendMode = SKBlendMode.Clear }) c.DrawRect(SKRect.Create(N(0), N(1), N(2), N(3)), p); break;
                    case "save": c.Save(); past.Push(pen); break;
                    case "restore": if (past.Count > 0) { c.Restore(); pen = past.Pop(); } break;
                    case "translate": c.Translate(N(0), N(1)); break;
                    case "rotate": c.RotateRadians(N(0)); break;
                    case "scale": c.Scale(N(0), N(1)); break;
                    case "resetTransform": { var m = SKMatrix.CreateScale(size, size); c.SetMatrix(in m); break; }
                    case "setTransform": { var m = Matrix(N(0), N(1), N(2), N(3), N(4), N(5)).PostConcat(SKMatrix.CreateScale(size, size)); c.SetMatrix(in m); break; }
                    case "transform": { var m = Matrix(N(0), N(1), N(2), N(3), N(4), N(5)); c.Concat(in m); break; }
                    case "fillText": Write(words[(int)o[at]], N(1), N(2), N(3), false); break;
                    case "strokeText": Write(words[(int)o[at]], N(1), N(2), N(3), true); break;
                    case "putImageData": Put(Images[(int)o[at]], (int)N(1), (int)N(2), N(3), N(4)); break;
                    case "drawImage": Copy(o, at, n); break;
                    case "filter": pen.filter = words[(int)o[at]]; break;
                    case "globalAlpha": pen.alpha = Clamp(N(0), 0, 1); break;
                    case "lineWidth": pen.width = N(0); break;
                    case "lineCap": pen.cap = words[(int)o[at]]; break;
                    case "lineJoin": pen.join = words[(int)o[at]]; break;
                    case "shadowColor": pen.shadow = Color(words[(int)o[at]]); break;
                    case "shadowBlur": pen.blur = N(0); break;
                    case "shadowOffsetX": pen.dx = N(0); break;
                    case "shadowOffsetY": pen.dy = N(0); break;
                    case "globalCompositeOperation": pen.mix = words[(int)o[at]]; break;
                    case "font": pen.font = words[(int)o[at]]; break;
                    case "textAlign": pen.align = words[(int)o[at]]; break;
                    case "textBaseline": pen.line = words[(int)o[at]]; break;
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
            // The same dots may be others by now, so this counts as new every time.
            if (rec != null) Seen(SKRect.Create(x, y, wide, high), System.Threading.Interlocked.Increment(ref lone));
            var was = Canvas.TotalMatrix;
            Canvas.ResetMatrix();
            using var p = new SKPaint { BlendMode = SKBlendMode.Src };
            Canvas.DrawImage(image, x, y, p);
            Canvas.SetMatrix(in was);
        }

        /// `blur(18px) brightness(0.4)`: all the game asks for, and only for pictures.
        static float Of(string s, string name, float none) => s.IndexOf(name + "(", StringComparison.Ordinal) is >= 0 and var i
            ? float.Parse(s[(i + name.Length + 1)..s.IndexOf(')', i)].Replace("px", ""), CultureInfo.InvariantCulture) : none;
        static float Soft(string s) => Of(s, "blur", 0);
        static SKImageFilter Filter(string s)
        {
            var (blur, k) = (Soft(s), Of(s, "brightness", 1));
            var soft = blur > 0 ? SKImageFilter.CreateBlur(blur, blur) : null;
            return k == 1 ? soft : SKImageFilter.CreateColorFilter(SKColorFilter.CreateColorMatrix(new[] { k, 0, 0, 0, 0, 0, k, 0, 0, 0, 0, 0, k, 0, 0, 0, 0, 0, 1, 0 }), soft);
        }
        void Copy(double[] o, int at, int n)
        {
            var from = Near == null && see == SKAlphaType.Premul ? Asked((int)o[at]) : (Near ?? Other)((int)o[at]);
            if (from == null) return;
            float N(int k) => (float)o[at + k];
            SKImage seen;
            lock (from.door)
            {
                from.Wake();
                if (from.surface == null) return;
                seen = from.Shot(rec != null);
            }
            using var image = seen;
            using var p = Paint(false);
            // Of the ink only `globalAlpha` counts for a picture, not how see-through the colour before it was.
            p.Shader = null;
            p.FilterQuality = SKFilterQuality.Medium;
            p.Color = SKColors.Black.WithAlpha((byte)MathF.Round(pen.alpha * 255));
            if (pen.filter is { } f && f != "none") p.ImageFilter = Filter(f);
            var whole = SKRect.Create(0, 0, from.Wide, from.High);
            if (rec != null)
            {
                var onto = n >= 9 ? SKRect.Create(N(5), N(6), N(7), N(8)) : SKRect.Create(N(1), N(2), n >= 5 ? N(3) : from.Wide, n >= 5 ? N(4) : from.High);
                var key = Mixed(Mixed(Inked(false), from.print), pen.filter == null ? 0 : Word(pen.filter));
                for (var k = 1; k < n; k++) key = Mixed(key, o[at + k]);
                if (p.ImageFilter != null) onto.Inflate(Soft(pen.filter) * 3, Soft(pen.filter) * 3);
                Mark(onto, false, key);
                // As large as it is or larger: nothing to shrink, which for a whole screen takes longer than painting it.
                var (many, m) = (n >= 9 ? N(3) : from.Wide, Canvas.TotalMatrix);
                if (from.dots != IntPtr.Zero && many <= onto.Width * MathF.Sqrt(m.ScaleX * m.ScaleX + m.SkewY * m.SkewY) * 1.02f) p.FilterQuality = SKFilterQuality.Low;
            }
            if (n >= 9) Canvas.DrawImage(image, SKRect.Create(N(1), N(2), N(3), N(4)), SKRect.Create(N(5), N(6), N(7), N(8)), p);
            else Canvas.DrawImage(image, whole, SKRect.Create(N(1), N(2), n >= 5 ? N(3) : from.Wide, n >= 5 ? N(4) : from.High), p);
        }
    }
}
