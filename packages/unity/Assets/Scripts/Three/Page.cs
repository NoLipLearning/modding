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
        static readonly string[] Orders =
        {
            "beginPath", "closePath", "moveTo", "lineTo", "quadraticCurveTo", "bezierCurveTo", "arc", "ellipse", "rect", "roundRect",
            "fill", "stroke", "clip", "fillRect", "strokeRect", "clearRect", "save", "restore", "translate", "rotate", "scale",
            "setTransform", "fillText", "strokeText", "putImageData", "drawImage", "size",
            "fillStyle", "strokeStyle", "globalAlpha", "lineWidth", "lineCap", "lineJoin", "shadowColor", "shadowBlur", "shadowOffsetX",
            "shadowOffsetY", "globalCompositeOperation", "font", "textAlign", "textBaseline", "filter", "arcTo", "transform",
            "resetTransform", "setLineDash", "lineDashOffset", "miterLimit",
        };
        static readonly Dictionary<string, int> Number = Orders.Select((s, i) => (s, i)).ToDictionary(q => q.s, q => q.i);
        internal static int Order(string name) => Number[name];
        static int made;
        public readonly int id = ++made;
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
        void Size() => orders = new List<double> { Number["size"], 2, w, h };
        Pen pen;
        public Pen GetContext() => pen ??= new Pen(this);
        internal void Put(string name, params double[] a) { orders.Add(Number[name]); orders.Add(a.Length); orders.AddRange(a); }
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

        sealed class State
        {
            public readonly Dictionary<string, object> all = new Dictionary<string, object>
            {
                ["fillStyle"] = (Ink)"#000000", ["strokeStyle"] = (Ink)"#000000", ["globalAlpha"] = 1.0, ["lineWidth"] = 1.0, ["lineCap"] = "butt", ["lineJoin"] = "miter",
                ["shadowColor"] = "rgba(0,0,0,0)", ["shadowBlur"] = 0.0, ["shadowOffsetX"] = 0.0, ["shadowOffsetY"] = 0.0, ["globalCompositeOperation"] = "source-over",
                ["font"] = "10px sans-serif", ["textAlign"] = "start", ["textBaseline"] = "alphabetic", ["filter"] = "none", ["lineDashOffset"] = 0.0, ["miterLimit"] = 10.0,
            };
            public State() { }
            public State(State s) { foreach (var k in s.all.Keys.ToArray()) all[k] = s.all[k]; }
        }
        State state = new State();
        readonly Stack<State> past = new Stack<State>();
        void Set(string k, object v)
        {
            state.all[k] = v;
            if (v is Ink { run: { } g })
            {
                var a = new List<double>(g.line);
                foreach (var (at, c) in g.stops) { a.Add(at); a.Add(Page.Word(c)); }
                // How long the line is goes first, below nothing, so nobody takes it for a word.
                canvas.Put(k, a.Prepend(-g.line.Length).ToArray());
            }
            else canvas.Put(k, v switch { Ink i => Page.Word(i.word), string s => Page.Word(s), _ => (double)v });
        }
        public Ink fillStyle { get => (Ink)state.all["fillStyle"]; set => Set("fillStyle", value); }
        public Ink strokeStyle { get => (Ink)state.all["strokeStyle"]; set => Set("strokeStyle", value); }
        public double globalAlpha { get => (double)state.all["globalAlpha"]; set => Set("globalAlpha", value); }
        public double lineWidth { get => (double)state.all["lineWidth"]; set => Set("lineWidth", value); }
        public string lineCap { get => (string)state.all["lineCap"]; set => Set("lineCap", value); }
        public string lineJoin { get => (string)state.all["lineJoin"]; set => Set("lineJoin", value); }
        public string shadowColor { get => (string)state.all["shadowColor"]; set => Set("shadowColor", value); }
        public double shadowBlur { get => (double)state.all["shadowBlur"]; set => Set("shadowBlur", value); }
        public double shadowOffsetX { get => (double)state.all["shadowOffsetX"]; set => Set("shadowOffsetX", value); }
        public double shadowOffsetY { get => (double)state.all["shadowOffsetY"]; set => Set("shadowOffsetY", value); }
        public string globalCompositeOperation { get => (string)state.all["globalCompositeOperation"]; set => Set("globalCompositeOperation", value); }
        public string font { get => (string)state.all["font"]; set => Set("font", value); }
        public string textAlign { get => (string)state.all["textAlign"]; set => Set("textAlign", value); }
        public string textBaseline { get => (string)state.all["textBaseline"]; set => Set("textBaseline", value); }
        public string filter { get => (string)state.all["filter"]; set => Set("filter", value); }
        public double lineDashOffset { get => (double)state.all["lineDashOffset"]; set => Set("lineDashOffset", value); }
        public double miterLimit { get => (double)state.all["miterLimit"]; set => Set("miterLimit", value); }

        public void BeginPath() => canvas.Put("beginPath");
        public void ClosePath() => canvas.Put("closePath");
        public void MoveTo(double x, double y) => canvas.Put("moveTo", x, y);
        public void LineTo(double x, double y) => canvas.Put("lineTo", x, y);
        public void QuadraticCurveTo(double a, double b, double x, double y) => canvas.Put("quadraticCurveTo", a, b, x, y);
        public void BezierCurveTo(double a, double b, double c, double d, double x, double y) => canvas.Put("bezierCurveTo", a, b, c, d, x, y);
        public void Arc(double x, double y, double r, double from, double to) => canvas.Put("arc", x, y, r, from, to);
        public void Arc(double x, double y, double r, double from, double to, bool back) => canvas.Put("arc", x, y, r, from, to, back ? 1 : 0);
        public void ArcTo(double a, double b, double c, double d, double r) => canvas.Put("arcTo", a, b, c, d, r);
        public void Ellipse(double x, double y, double rx, double ry, double turn, double from, double to) => canvas.Put("ellipse", x, y, rx, ry, turn, from, to);
        public void Rect(double x, double y, double w, double h) => canvas.Put("rect", x, y, w, h);
        public void RoundRect(double x, double y, double w, double h, double r = 0) => canvas.Put("roundRect", x, y, w, h, r);
        public void RoundRect(double x, double y, double w, double h, List<double> r) => canvas.Put("roundRect", x, y, w, h, r.Count > 0 ? r[0] : 0);
        public void Fill(string rule = null) => canvas.Put("fill", rule == "evenodd" ? 1 : 0);
        public void Clip(string rule = null) => canvas.Put("clip", rule == "evenodd" ? 1 : 0);
        public void Stroke() => canvas.Put("stroke");
        public void FillRect(double x, double y, double w, double h) => canvas.Put("fillRect", x, y, w, h);
        public void StrokeRect(double x, double y, double w, double h) => canvas.Put("strokeRect", x, y, w, h);
        public void SetLineDash(IEnumerable<double> d) => canvas.Put("setLineDash", d.ToArray());

        /// How big the sheet is right now, for as long as only `SetTransform` has had a say in it.
        double[] turn = { 1, 0, 0, 1, 0, 0 };
        bool plain = true;
        void Moved() { if (past.Count == 0) plain = false; }
        public void Translate(double x, double y) { Moved(); canvas.Put("translate", x, y); }
        public void Rotate(double a) { Moved(); canvas.Put("rotate", a); }
        public void Scale(double x, double y) { Moved(); canvas.Put("scale", x, y); }
        public void Transform(double a, double b, double c, double d, double e, double f) { Moved(); canvas.Put("transform", a, b, c, d, e, f); }
        public void ResetTransform() => canvas.Put("resetTransform");
        public void SetTransform(double a, double b, double c, double d, double e, double f)
        {
            turn = new[] { a, b, c, d, e, f };
            plain = b == 0 && c == 0 && e == 0 && f == 0;
            canvas.Put("setTransform", turn);
        }
        public void Save() { past.Push(new State(state)); canvas.Put("save"); }
        public void Restore() { if (past.Count > 0) state = past.Pop(); canvas.Put("restore"); }
        public void ClearRect(double x, double y, double w, double h)
        {
            // A clean sheet: whatever nobody has drawn yet need not be drawn at all.
            if (plain && x <= 0 && y <= 0 && w * turn[0] >= canvas.width - 1 && h * turn[3] >= canvas.height - 1 && past.Count == 0)
            {
                canvas.height = canvas.height;
                canvas.Put("setTransform", turn);
                foreach (var k in state.all.Keys.ToArray()) Set(k, state.all[k]);
                return;
            }
            canvas.Put("clearRect", x, y, w, h);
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
        public void FillText(string s, double x, double y, double w = 0) => canvas.Put("fillText", Page.Word(s), x, y, w);
        public void StrokeText(string s, double x, double y, double w = 0) => canvas.Put("strokeText", Page.Word(s), x, y, w);
        public ImageData CreateImageData(double w, double h) => new ImageData { width = (int)w, height = (int)h, data = new byte[(int)w * (int)h * 4] };
        public void PutImageData(ImageData i, double x, double y) { canvas.Put("putImageData", canvas.Image(i.data), i.width, i.height, x, y); }
        public void DrawImage(Page from, params double[] a) => canvas.Put("drawImage", a.Prepend(from.id).ToArray());
        /// A number as a browser's list of dots keeps it: rounded (halves to the even one) and held between 0 and 255.
        public static byte Dot(double v) => (byte)Math.Max(0, Math.Min(255, Math.Round(v, MidpointRounding.ToEven)));
    }
}
