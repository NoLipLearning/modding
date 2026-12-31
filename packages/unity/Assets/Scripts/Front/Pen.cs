using System;
using System.Collections.Generic;

namespace PaidLeave.Front
{
    /// The words the drawing orders speak of by number (bridge/page.ts `Book`).
    public sealed class Book
    {
        readonly Dictionary<string, int> known = new Dictionary<string, int>(StringComparer.Ordinal);
        public readonly List<string> List = new List<string>();
        public int Word(string s)
        {
            if (!known.TryGetValue(s, out var n))
            {
                known[s] = n = List.Count;
                List.Add(s);
            }
            return n;
        }
        public void Empty()
        {
            known.Clear();
            List.Clear();
        }
    }

    /// What a pen can be told, numbered as `ORDERS` in bridge/page.ts and as Hud/Painter.cs reads them.
    public enum Order
    {
        beginPath, closePath, moveTo, lineTo, quadraticCurveTo, bezierCurveTo, arc, ellipse, rect, roundRect,
        fill, stroke, clip, fillRect, strokeRect, clearRect, save, restore, translate, rotate, scale,
        setTransform, fillText, strokeText, putImageData, drawImage, size,
        fillStyle, strokeStyle, globalAlpha, lineWidth, lineCap, lineJoin, shadowColor, shadowBlur, shadowOffsetX,
        shadowOffsetY, globalCompositeOperation, font, textAlign, textBaseline, filter, arcTo, transform,
        resetTransform, setLineDash, lineDashOffset, miterLimit,
    }

    /// A colour that runs. `Line`: four numbers from here to there, or six for circles.
    public sealed class Gradient
    {
        public readonly double[] Line;
        public readonly List<(double at, string color)> Stops = new List<(double, string)>();
        public Gradient(params double[] line) => Line = line;
        public void AddColorStop(double at, string color) => Stops.Add((at, color));
    }

    /// Paint for `fillStyle` and `strokeStyle`: a colour or a gradient.
    public readonly struct Paint
    {
        public readonly string Color;
        public readonly Gradient Runs;
        Paint(string c, Gradient g) => (Color, Runs) = (c, g);
        public static implicit operator Paint(string c) => new Paint(c, null);
        public static implicit operator Paint(Gradient g) => new Paint(null, g);
    }

    /// A canvas that draws nothing: it writes down what it was asked, in the very numbers the browser game's canvas does
    /// (bridge/page.ts), and Hud/Painter.cs paints them. So the old and the new display can be laid side by side, number by number.
    public sealed class Sheet
    {
        static int sheets;
        public readonly int Id = ++sheets;
        public readonly Book Book;
        public List<double> Orders = new List<double>();
        public readonly Pen Pen;
        double w = 300, h = 150;
        public Sheet(Book book = null)
        {
            Book = book ?? Shared;
            Pen = new Pen(this);
        }
        public static readonly Book Shared = new Book();
        public double Width { get => w; set { w = value; Blank(); } }
        public double Height { get => h; set { h = value; Blank(); } }
        internal void Blank()
        {
            Orders = new List<double>();
            Pen?.Put(Order.size, w, h);
        }
    }

    /// `CanvasRenderingContext2D`, by the same names with a capital.
    public sealed class Pen
    {
        public readonly Sheet Sheet;
        internal Pen(Sheet s) => Sheet = s;

        struct State
        {
            public Paint fill, stroke;
            public double alpha, lineWidth, blur, offX, offY, dash, miter;
            public string cap, join, shadow, mix, font, align, baseline, filter;
        }
        State s = new State
        {
            fill = "#000000", stroke = "#000000", alpha = 1, lineWidth = 1, cap = "butt", join = "miter",
            shadow = "rgba(0,0,0,0)", mix = "source-over", font = "10px sans-serif", align = "start", baseline = "alphabetic",
            filter = "none", miter = 10,
        };
        readonly Stack<State> past = new Stack<State>();
        // How big a sheet is on the canvas right now, for as long as only `SetTransform` has had a say in it.
        double[] turn = { 1, 0, 0, 1, 0, 0 };
        bool plain = true;

        internal void Put(Order o, params double[] a)
        {
            var to = Sheet.Orders;
            to.Add((int)o);
            to.Add(a.Length);
            to.AddRange(a);
        }
        void Word(Order o, string w) => Put(o, Sheet.Book.Word(w));
        void Color(Order o, Paint p)
        {
            if (p.Runs == null) { Word(o, p.Color); return; }
            var to = Sheet.Orders;
            to.Add((int)o);
            var g = p.Runs;
            to.Add(1 + g.Line.Length + g.Stops.Count * 2);
            to.Add(-g.Line.Length);
            to.AddRange(g.Line);
            foreach (var (at, c) in g.Stops)
            {
                to.Add(at);
                to.Add(Sheet.Book.Word(c));
            }
        }

        public Paint FillStyle { get => s.fill; set { s.fill = value; Color(Order.fillStyle, value); } }
        public Paint StrokeStyle { get => s.stroke; set { s.stroke = value; Color(Order.strokeStyle, value); } }
        public double GlobalAlpha { get => s.alpha; set { s.alpha = value; Put(Order.globalAlpha, value); } }
        public double LineWidth { get => s.lineWidth; set { s.lineWidth = value; Put(Order.lineWidth, value); } }
        public string LineCap { get => s.cap; set { s.cap = value; Word(Order.lineCap, value); } }
        public string LineJoin { get => s.join; set { s.join = value; Word(Order.lineJoin, value); } }
        public string ShadowColor { get => s.shadow; set { s.shadow = value; Word(Order.shadowColor, value); } }
        public double ShadowBlur { get => s.blur; set { s.blur = value; Put(Order.shadowBlur, value); } }
        public double ShadowOffsetX { get => s.offX; set { s.offX = value; Put(Order.shadowOffsetX, value); } }
        public double ShadowOffsetY { get => s.offY; set { s.offY = value; Put(Order.shadowOffsetY, value); } }
        public string GlobalCompositeOperation { get => s.mix; set { s.mix = value; Word(Order.globalCompositeOperation, value); } }
        public string Font { get => s.font; set { s.font = value; Word(Order.font, value); } }
        public string TextAlign { get => s.align; set { s.align = value; Word(Order.textAlign, value); } }
        public string TextBaseline { get => s.baseline; set { s.baseline = value; Word(Order.textBaseline, value); } }
        public string Filter { get => s.filter; set { s.filter = value; Word(Order.filter, value); } }
        public double LineDashOffset { get => s.dash; set { s.dash = value; Put(Order.lineDashOffset, value); } }
        public double MiterLimit { get => s.miter; set { s.miter = value; Put(Order.miterLimit, value); } }

        public void BeginPath() => Put(Order.beginPath);
        public void ClosePath() => Put(Order.closePath);
        public void MoveTo(double x, double y) => Put(Order.moveTo, x, y);
        public void LineTo(double x, double y) => Put(Order.lineTo, x, y);
        public void QuadraticCurveTo(double a, double b, double x, double y) => Put(Order.quadraticCurveTo, a, b, x, y);
        public void BezierCurveTo(double a, double b, double c, double d, double x, double y) => Put(Order.bezierCurveTo, a, b, c, d, x, y);
        public void Arc(double x, double y, double r, double from, double to) => Put(Order.arc, x, y, r, from, to);
        public void Arc(double x, double y, double r, double from, double to, bool back) => Put(Order.arc, x, y, r, from, to, back ? 1 : 0);
        public void ArcTo(double a, double b, double c, double d, double r) => Put(Order.arcTo, a, b, c, d, r);
        public void Ellipse(double x, double y, double rx, double ry, double turn, double from, double to) => Put(Order.ellipse, x, y, rx, ry, turn, from, to);
        public void Rect(double x, double y, double w, double h) => Put(Order.rect, x, y, w, h);
        public void RoundRect(double x, double y, double w, double h, double r = 0) => Put(Order.roundRect, x, y, w, h, r);
        public void Fill(bool evenOdd = false) => Put(Order.fill, evenOdd ? 1 : 0);
        public void Stroke() => Put(Order.stroke);
        public void Clip(bool evenOdd = false) => Put(Order.clip, evenOdd ? 1 : 0);
        public void FillRect(double x, double y, double w, double h) => Put(Order.fillRect, x, y, w, h);
        public void StrokeRect(double x, double y, double w, double h) => Put(Order.strokeRect, x, y, w, h);
        public void Translate(double x, double y) { Moved(); Put(Order.translate, x, y); }
        public void Rotate(double a) { Moved(); Put(Order.rotate, a); }
        public void Scale(double x, double y) { Moved(); Put(Order.scale, x, y); }
        public void Transform(double a, double b, double c, double d, double e, double f) { Moved(); Put(Order.transform, a, b, c, d, e, f); }
        void Moved() { if (past.Count == 0) plain = false; }
        public void SetTransform(double a, double b, double c, double d, double e, double f)
        {
            turn = new[] { a, b, c, d, e, f };
            plain = b == 0 && c == 0 && e == 0 && f == 0;
            Put(Order.setTransform, turn);
        }
        public void ResetTransform() => Put(Order.resetTransform);
        public void Save() { past.Push(s); Put(Order.save); }
        public void Restore() { if (past.Count > 0) s = past.Pop(); Put(Order.restore); }
        public void SetLineDash(params double[] d) => Put(Order.setLineDash, d);
        public Gradient CreateLinearGradient(double x0, double y0, double x1, double y1) => new Gradient(x0, y0, x1, y1);
        public Gradient CreateRadialGradient(double x0, double y0, double r0, double x1, double y1, double r1) => new Gradient(x0, y0, r0, x1, y1, r1);
        public void FillText(string t, double x, double y, double most = 0) => Put(Order.fillText, Sheet.Book.Word(t), x, y, most);
        public void StrokeText(string t, double x, double y, double most = 0) => Put(Order.strokeText, Sheet.Book.Word(t), x, y, most);

        /// Another canvas on this one: `(x, y)`, `(x, y, w, h)` or a piece of it, `(sx, sy, sw, sh, x, y, w, h)`.
        public void DrawImage(Sheet from, params double[] a)
        {
            var all = new double[a.Length + 1];
            all[0] = from.Id;
            a.CopyTo(all, 1);
            Put(Order.drawImage, all);
        }
        /// Dots that are in the book already (`Book.Image`), at x, y.
        public void PutImageData(int image, double w, double h, double x, double y) => Put(Order.putImageData, image, w, h, x, y);

        public void ClearRect(double x, double y, double w, double h)
        {
            // A clean sheet: whatever nobody has drawn yet need not be drawn at all.
            if (plain && x <= 0 && y <= 0 && w * turn[0] >= Sheet.Width - 1 && h * turn[3] >= Sheet.Height - 1 && past.Count == 0)
            {
                Sheet.Blank();
                Put(Order.setTransform, turn);
                // Everything once more, in the order bridge/page.ts keeps it.
                FillStyle = s.fill; StrokeStyle = s.stroke; GlobalAlpha = s.alpha; LineWidth = s.lineWidth; LineCap = s.cap; LineJoin = s.join;
                ShadowColor = s.shadow; ShadowBlur = s.blur; ShadowOffsetX = s.offX; ShadowOffsetY = s.offY; GlobalCompositeOperation = s.mix;
                Font = s.font; TextAlign = s.align; TextBaseline = s.baseline; Filter = s.filter; LineDashOffset = s.dash; MiterLimit = s.miter;
                return;
            }
            Put(Order.clearRect, x, y, w, h);
        }

        /// How wide a text is in a font. Hud/Letters.cs answers it in the game (`HudSheet.Wide`).
        public static Func<string, string, double> Wide = (font, text) => text.Length * Size(font) * 0.5;
        static double Size(string font)
        {
            var at = font.IndexOf("px", StringComparison.Ordinal);
            if (at <= 0) return 10;
            var from = at;
            while (from > 0 && (char.IsDigit(font[from - 1]) || font[from - 1] == '.')) from--;
            return from == at ? 10 : Js.ParseFloat(font.Substring(from, at - from));
        }
        static readonly Dictionary<(string, string), double> widths = new Dictionary<(string, string), double>();
        public double MeasureText(string t)
        {
            var key = (s.font, t);
            if (!widths.TryGetValue(key, out var w))
            {
                if (widths.Count > 5000) widths.Clear();
                widths[key] = w = Wide(s.font, t);
            }
            return w;
        }
        /// After another `Wide`: the old widths no longer count.
        public static void Forget() => widths.Clear();
    }
}
