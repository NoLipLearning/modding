using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Three
{
    /// A sheet of paper that draws nothing: it writes down what it was asked to draw, in the very numbers that
    /// bridge/page.ts writes, and Canvas.cs draws them.
    public sealed class Page
    {
        internal enum Do
        {
            beginPath, closePath, moveTo, lineTo, quadraticCurveTo, bezierCurveTo, arc, ellipse, rect, roundRect,
            fill, stroke, clip, fillRect, strokeRect, clearRect, save, restore, translate, rotate, scale,
            setTransform, fillText, strokeText, putImageData, drawImage, size,
            fillStyle, strokeStyle, globalAlpha, lineWidth, lineCap, lineJoin, shadowColor, shadowBlur, shadowOffsetX,
            shadowOffsetY, globalCompositeOperation, font, textAlign, textBaseline, filter, arcTo, transform,
            resetTransform, setLineDash, lineDashOffset, miterLimit,
        }
        public static int Order(string name) => (int)Enum.Parse(typeof(Do), name);
        static int made;
        public readonly int id = System.Threading.Interlocked.Increment(ref made);
        public List<double> orders = new List<double>();
        /// The words the orders speak of by number, shared by every sheet.
        public static readonly List<string> Words = new List<string>();
        static int dotted;
        /// Made dot by dot for this sheet, by number, until they are handed over.
        public readonly Dictionary<int, byte[]> images = new Dictionary<int, byte[]>();
        internal int Image(byte[] dots) { images[dotted] = dots; return dotted++; }
        static readonly Dictionary<string, int> known = new Dictionary<string, int>();
        internal static int Word(string s)
        {
            if (known.TryGetValue(s, out var n)) return n;
            Words.Add(s);
            return known[s] = Words.Count - 1;
        }
        double w = 300, h = 150;
        public double width { get => w; set { w = value; Size(); } }
        public double height { get => h; set { h = value; Size(); } }
        void Size() { orders.Clear(); Put(Do.size, w, h); }
        /// The orders have been handed over. A sheet that is drawn again and again (a face) keeps its room for the next ones.
        internal void Told() { if (again) orders.Clear(); else (orders, again) = (new List<double>(), true); }
        internal bool again;
        Pen pen;
        public Pen GetContext() => pen ??= new Pen(this);
        internal void Put(Do what) { orders.Add((int)what); orders.Add(0); }
        internal void Put(Do what, double a) { orders.Add((int)what); orders.Add(1); orders.Add(a); }
        internal void Put(Do what, double a, double b) { orders.Add((int)what); orders.Add(2); orders.Add(a); orders.Add(b); }
        internal void Put(Do what, double a, double b, double c) { orders.Add((int)what); orders.Add(3); orders.Add(a); orders.Add(b); orders.Add(c); }
        internal void Put(Do what, double a, double b, double c, double d) { orders.Add((int)what); orders.Add(4); orders.Add(a); orders.Add(b); orders.Add(c); orders.Add(d); }
        internal void Put(Do what, params double[] a) { orders.Add((int)what); orders.Add(a.Length); orders.AddRange(a); }
    }

    public sealed class Gradient
    {
        internal readonly double[] line;
        internal readonly List<(double at, string color)> stops = new List<(double, string)>();
        internal Gradient(double[] line) { this.line = line; }
        public void AddColorStop(double at, string color) => stops.Add((at, color));
    }
    public sealed class ImageData { public int width, height; public byte[] data; }
    public struct TextSize { public double width, actualBoundingBoxAscent, actualBoundingBoxDescent; }
    /// What a shape is filled with: a colour by name, or a run of colours.
    public readonly struct Ink
    {
        internal readonly string word;
        internal readonly Gradient run;
        Ink(string w, Gradient g) { word = w; run = g; }
        public static implicit operator Ink(string s) => new Ink(s, null);
        public static implicit operator Ink(Gradient g) => new Ink(null, g);
    }

    public sealed class Pen
    {
        public readonly Page canvas;
        internal Pen(Page canvas) { this.canvas = canvas; }

        /// What the pen is set to. Kept and put back by value: a face saves and restores it a dozen times.
        struct State
        {
            public Ink fillStyle, strokeStyle;
            public double globalAlpha, lineWidth, shadowBlur, shadowOffsetX, shadowOffsetY, lineDashOffset, miterLimit;
            public string lineCap, lineJoin, shadowColor, globalCompositeOperation, font, textAlign, textBaseline, filter;
        }
        State state = new State
        {
            fillStyle = "#000000", strokeStyle = "#000000", globalAlpha = 1, lineWidth = 1, lineCap = "butt", lineJoin = "miter", shadowColor = "rgba(0,0,0,0)",
            globalCompositeOperation = "source-over", font = "10px sans-serif", textAlign = "start", textBaseline = "alphabetic", filter = "none", miterLimit = 10,
        };
        readonly Stack<State> past = new Stack<State>();
        void Put(Page.Do what, Ink ink)
        {
            if (!(ink.run is { } g)) { canvas.Put(what, Page.Word(ink.word)); return; }
            // How long the line is goes first, below nothing, so nobody takes it for a word.
            var a = new List<double> { -g.line.Length };
            a.AddRange(g.line);
            foreach (var (at, c) in g.stops) { a.Add(at); a.Add(Page.Word(c)); }
            canvas.Put(what, a.ToArray());
        }
        void Put(Page.Do what, string word) => canvas.Put(what, Page.Word(word));
        public Ink fillStyle { get => state.fillStyle; set { state.fillStyle = value; Put(Page.Do.fillStyle, value); } }
        public Ink strokeStyle { get => state.strokeStyle; set { state.strokeStyle = value; Put(Page.Do.strokeStyle, value); } }
        public double globalAlpha { get => state.globalAlpha; set { state.globalAlpha = value; canvas.Put(Page.Do.globalAlpha, value); } }
        public double lineWidth { get => state.lineWidth; set { state.lineWidth = value; canvas.Put(Page.Do.lineWidth, value); } }
        public string lineCap { get => state.lineCap; set { state.lineCap = value; Put(Page.Do.lineCap, value); } }
        public string lineJoin { get => state.lineJoin; set { state.lineJoin = value; Put(Page.Do.lineJoin, value); } }
        public string shadowColor { get => state.shadowColor; set { state.shadowColor = value; Put(Page.Do.shadowColor, value); } }
        public double shadowBlur { get => state.shadowBlur; set { state.shadowBlur = value; canvas.Put(Page.Do.shadowBlur, value); } }
        public double shadowOffsetX { get => state.shadowOffsetX; set { state.shadowOffsetX = value; canvas.Put(Page.Do.shadowOffsetX, value); } }
        public double shadowOffsetY { get => state.shadowOffsetY; set { state.shadowOffsetY = value; canvas.Put(Page.Do.shadowOffsetY, value); } }
        public string globalCompositeOperation { get => state.globalCompositeOperation; set { state.globalCompositeOperation = value; Put(Page.Do.globalCompositeOperation, value); } }
        public string font { get => state.font; set { state.font = value; Put(Page.Do.font, value); } }
        public string textAlign { get => state.textAlign; set { state.textAlign = value; Put(Page.Do.textAlign, value); } }
        public string textBaseline { get => state.textBaseline; set { state.textBaseline = value; Put(Page.Do.textBaseline, value); } }
        public string filter { get => state.filter; set { state.filter = value; Put(Page.Do.filter, value); } }
        public double lineDashOffset { get => state.lineDashOffset; set { state.lineDashOffset = value; canvas.Put(Page.Do.lineDashOffset, value); } }
        public double miterLimit { get => state.miterLimit; set { state.miterLimit = value; canvas.Put(Page.Do.miterLimit, value); } }

        public void BeginPath() => canvas.Put(Page.Do.beginPath);
        public void ClosePath() => canvas.Put(Page.Do.closePath);
        public void MoveTo(double x, double y) => canvas.Put(Page.Do.moveTo, x, y);
        public void LineTo(double x, double y) => canvas.Put(Page.Do.lineTo, x, y);
        public void QuadraticCurveTo(double a, double b, double x, double y) => canvas.Put(Page.Do.quadraticCurveTo, a, b, x, y);
        public void BezierCurveTo(double a, double b, double c, double d, double x, double y) => canvas.Put(Page.Do.bezierCurveTo, a, b, c, d, x, y);
        public void Arc(double x, double y, double r, double from, double to) => canvas.Put(Page.Do.arc, x, y, r, from, to);
        public void Arc(double x, double y, double r, double from, double to, bool back) => canvas.Put(Page.Do.arc, x, y, r, from, to, back ? 1 : 0);
        public void ArcTo(double a, double b, double c, double d, double r) => canvas.Put(Page.Do.arcTo, a, b, c, d, r);
        public void Ellipse(double x, double y, double rx, double ry, double turn, double from, double to) => canvas.Put(Page.Do.ellipse, x, y, rx, ry, turn, from, to);
        public void Rect(double x, double y, double w, double h) => canvas.Put(Page.Do.rect, x, y, w, h);
        public void RoundRect(double x, double y, double w, double h, double r = 0) => canvas.Put(Page.Do.roundRect, x, y, w, h, r);
        public void RoundRect(double x, double y, double w, double h, List<double> r) => canvas.Put(Page.Do.roundRect, x, y, w, h, r.Count > 0 ? r[0] : 0);
        public void Fill(string rule = null) => canvas.Put(Page.Do.fill, rule == "evenodd" ? 1 : 0);
        public void Clip(string rule = null) => canvas.Put(Page.Do.clip, rule == "evenodd" ? 1 : 0);
        public void Stroke() => canvas.Put(Page.Do.stroke);
        public void FillRect(double x, double y, double w, double h) => canvas.Put(Page.Do.fillRect, x, y, w, h);
        public void StrokeRect(double x, double y, double w, double h) => canvas.Put(Page.Do.strokeRect, x, y, w, h);
        public void SetLineDash(IEnumerable<double> d) => canvas.Put(Page.Do.setLineDash, d.ToArray());

        /// How big the sheet is right now, for as long as only `SetTransform` has had a say in it.
        double[] turn = { 1, 0, 0, 1, 0, 0 };
        bool plain = true;
        void Moved() { if (past.Count == 0) plain = false; }
        public void Translate(double x, double y) { Moved(); canvas.Put(Page.Do.translate, x, y); }
        public void Rotate(double a) { Moved(); canvas.Put(Page.Do.rotate, a); }
        public void Scale(double x, double y) { Moved(); canvas.Put(Page.Do.scale, x, y); }
        public void Transform(double a, double b, double c, double d, double e, double f) { Moved(); canvas.Put(Page.Do.transform, a, b, c, d, e, f); }
        public void ResetTransform() => canvas.Put(Page.Do.resetTransform);
        public void SetTransform(double a, double b, double c, double d, double e, double f)
        {
            turn = new[] { a, b, c, d, e, f };
            plain = b == 0 && c == 0 && e == 0 && f == 0;
            canvas.Put(Page.Do.setTransform, turn);
        }
        public void Save() { past.Push(state); canvas.Put(Page.Do.save); }
        public void Restore() { if (past.Count > 0) state = past.Pop(); canvas.Put(Page.Do.restore); }
        public void ClearRect(double x, double y, double w, double h)
        {
            // A clean sheet: whatever nobody has drawn yet need not be drawn at all.
            if (plain && x <= 0 && y <= 0 && w * turn[0] >= canvas.width - 1 && h * turn[3] >= canvas.height - 1 && past.Count == 0)
            {
                canvas.height = canvas.height;
                canvas.Put(Page.Do.setTransform, turn);
                fillStyle = state.fillStyle; strokeStyle = state.strokeStyle; globalAlpha = state.globalAlpha; lineWidth = state.lineWidth; lineCap = state.lineCap; lineJoin = state.lineJoin;
                shadowColor = state.shadowColor; shadowBlur = state.shadowBlur; shadowOffsetX = state.shadowOffsetX; shadowOffsetY = state.shadowOffsetY; globalCompositeOperation = state.globalCompositeOperation;
                font = state.font; textAlign = state.textAlign; textBaseline = state.textBaseline; filter = state.filter; lineDashOffset = state.lineDashOffset; miterLimit = state.miterLimit;
                return;
            }
            canvas.Put(Page.Do.clearRect, x, y, w, h);
        }
        public Gradient CreateLinearGradient(double a, double b, double c, double d) => new Gradient(new[] { a, b, c, d });
        public Gradient CreateRadialGradient(double a, double b, double c, double d, double e, double f) => new Gradient(new[] { a, b, c, d, e, f });
        double Px() { var m = Regex.Match(font, @"([\d.]+)px"); return m.Success ? double.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture) : 10; }
        /// How wide words are in a font (`700 18px "Barlow"`), from whoever paints them; any thread may ask. Until it is set, a guess.
        public static Func<string, string, double> Wide;
        static readonly System.Collections.Concurrent.ConcurrentDictionary<(string, string), double> widths = new System.Collections.Concurrent.ConcurrentDictionary<(string, string), double>();
        static readonly Regex Size = new Regex(@"[\d.]+px");
        /// Signs try many sizes of the same letters, so they are measured once, at 100 dots.
        double Across(string s)
        {
            if (Wide == null) return s.Length * Px() * 0.5;
            return widths.GetOrAdd((Size.Replace(font, "100px", 1), s), k => Wide(k.Item1, k.Item2)) * Px() / 100;
        }
        public TextSize MeasureText(string s) => new TextSize { width = Across(s), actualBoundingBoxAscent = Px() * 0.7, actualBoundingBoxDescent = Px() * 0.2 };
        public void FillText(string s, double x, double y, double w = 0) => canvas.Put(Page.Do.fillText, Page.Word(s), x, y, w);
        public void StrokeText(string s, double x, double y, double w = 0) => canvas.Put(Page.Do.strokeText, Page.Word(s), x, y, w);
        public ImageData CreateImageData(double w, double h) => new ImageData { width = (int)w, height = (int)h, data = new byte[(int)w * (int)h * 4] };
        public void PutImageData(ImageData i, double x, double y) { canvas.Put(Page.Do.putImageData, canvas.Image(i.data), i.width, i.height, x, y); }
        public void DrawImage(Page from, params double[] a) => canvas.Put(Page.Do.drawImage, a.Prepend(from.id).ToArray());
        /// A number as a browser's list of dots keeps it: rounded (halves to the even one) and held between 0 and 255.
        public static byte Dot(double v) => (byte)Math.Max(0, Math.Min(255, Math.Round(v, MidpointRounding.ToEven)));
    }
}
