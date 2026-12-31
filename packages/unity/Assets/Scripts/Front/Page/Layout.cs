using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// The names of the style sheet that the layout and the painter ask for, by number.
    static class Its
    {
        static int N(string s) => Look.Id(s);
        static int[] Four(string before, string after = "") => new[] { N($"{before}top{after}"), N($"{before}right{after}"), N($"{before}bottom{after}"), N($"{before}left{after}") };
        public static readonly int[] Margin = Four("margin-"), Padding = Four("padding-"), Border = Four("border-", "-width"), BorderStyle = Four("border-", "-style"),
            BorderColor = Four("border-", "-color");
        public static readonly int
            Display = N("display"), Position = N("position"), Width = N("width"), Height = N("height"), MinWidth = N("min-width"), MaxWidth = N("max-width"),
            MinHeight = N("min-height"), MaxHeight = N("max-height"), BoxSizing = N("box-sizing"), AspectRatio = N("aspect-ratio"), Overflow = N("overflow"),
            OverflowY = N("overflow-y"), Direction = N("flex-direction"), Wrap = N("flex-wrap"), Grow = N("flex-grow"), Shrink = N("flex-shrink"), Basis = N("flex-basis"),
            Rows = N("row-gap"), Columns = N("column-gap"), AlignItems = N("align-items"), AlignSelf = N("align-self"), JustifyItems = N("justify-items"),
            JustifySelf = N("justify-self"), JustifyContent = N("justify-content"), AlignContent = N("align-content"), Tracks = N("grid-template-columns"),
            GridColumn = N("grid-column"), GridRow = N("grid-row"), Top = N("top"), Right = N("right"), Bottom = N("bottom"), Left = N("left"), Content = N("content"),
            WhiteSpace = N("white-space"), TextAlign = N("text-align"), TextWrap = N("text-wrap"), Vertical = N("vertical-align"), LineHeight = N("line-height"),
            Family = N("font-family"), Weight = N("font-weight"), FontStyle = N("font-style"), Digits = N("font-variant-numeric"), Spacing = N("letter-spacing"),
            Case = N("text-transform"), Transform = N("transform"), Opacity = N("opacity"), Filter = N("filter"), Visibility = N("visibility"), Color = N("color"),
            Pointer = N("pointer-events"), Layer = N("z-index"), Radius = N("border-radius"), Shadow = N("box-shadow"), TextShadow = N("text-shadow"),
            Ground = N("background-color"), Pictures = N("background-image"), Fit = N("object-fit"), Decoration = N("text-decoration"), Accent = N("accent-color"),
            Appearance = N("appearance"), Marker = N("list-style-type"), OutlineStyle = N("outline-style"), OutlineWidth = N("outline-width"),
            OutlineOffset = N("outline-offset"), OutlineColor = N("outline-color"), Fill = N("fill"), Stroke = N("stroke"), StrokeWidth = N("stroke-width"),
            StrokeCap = N("stroke-linecap");
    }

    /// A text taken apart into words and spaces, in one look.
    sealed class Spelled
    {
        public struct Bit { public string Text; public double W; public bool Space; }
        public Bit[] Bits;
        readonly List<(int from, int to, string text)> joined = new List<(int, int, string)>();
        /// These bits after each other.
        public string Join(int from, int to)
        {
            if (from == to) return Bits[from].Text;
            foreach (var (f, t, text) in joined) if (f == from && t == to) return text;
            var s = new StringBuilder();
            for (var i = from; i <= to; i++) s.Append(Bits[i].Text);
            if (joined.Count > 40) joined.Clear();
            joined.Add((from, to, s.ToString()));
            return joined[joined.Count - 1].text;
        }
    }

    /// The half of a look that the layout works out of it, each thing the first time somebody asks.
    public sealed partial class Look
    {
        static readonly Func<double, double> Nothing = _ => 0;
        Func<double, double>[] sizes;
        int sizesAt = -1;
        /// `length(s[name] ?? '0')`
        internal double Px(int id, double whole)
        {
            if (sizesAt != Css.Turn) (sizes, sizesAt) = (new Func<double, double>[all.Length], Css.Turn);
            if (id >= sizes.Length) return 0;
            return (sizes[id] ??= this[id] is { } v ? Css.Length(v, Css.Em(this)) : Nothing)(whole);
        }
        /// `Number(s[name] ?? or)`
        internal double Num(int id, double or) => this[id] is { } v ? v == "1" ? 1 : v == "0" ? 0 : Js.Num(v) : or;

        // ---- Edges ----
        // As long as none of them is a part of what it is in, they are always the same.
        internal double[] Edges;
        internal bool Loose;
        internal int EdgesAt = -1, EdgesTurn = -1;

        // ---- Letters ----
        internal int MeasuredAt = -1;
        internal double Up, Down, Ex, Over, Under;
        string font;
        internal string Font => font ??= Family.StartsWith("Georgia", StringComparison.Ordinal)
            ? $"{this[Its.Weight]} {Js.Str(Css.Em(this))}px \"Newspaper{(Slanted ? " Italic" : "")}\""
            : $"{this[Its.Weight]} {Js.Str(Css.Em(this))}px {Family}";
        internal string Family => this[Its.Family];
        internal bool Slanted => this[Its.FontStyle] == "italic";
        internal bool Pushed => Slanted && !Family.StartsWith("Georgia", StringComparison.Ordinal);
        static readonly Regex Plex = new Regex("^['\"]?IBM Plex Mono");
        int mono;
        internal bool Mono => (mono != 0 ? mono : mono = Plex.IsMatch(Family) ? 1 : 2) == 1;
        double gap = double.NaN;
        internal double Gap => double.IsNaN(gap) ? gap = this[Its.Spacing] == "normal" ? 0 : Js.ParseFloat(this[Its.Spacing]) : gap;
        static readonly Regex Up_ = new Regex(@"^-?[\d.]+(px|em)$");
        double raised = double.NaN;
        /// How far above the line `vertical-align: 2px` puts words in it.
        internal double Raised => double.IsNaN(raised) ? raised = this[Its.Vertical] is { } v && Up_.IsMatch(v) ? Px(Its.Vertical, 0) : 0 : raised;

        readonly Dictionary<string, Spelled> texts = new Dictionary<string, Spelled>(StringComparer.Ordinal);
        int textsAt = -1;
        internal Dictionary<string, Spelled> Texts
        {
            get
            {
                if (textsAt != Layout.Rulers || texts.Count > 100) texts.Clear();
                textsAt = Layout.Rulers;
                return texts;
            }
        }

        // ---- Other looks made out of this one ----
        static readonly Regex NotHanded = new Regex("^(display|position|width|height|(min|max)-|margin|padding|border|background|flex|transform|opacity|box-shadow|overflow|vertical-align|content|zoom|top|left|right|bottom|align|justify|row-gap|column-gap|filter|outline)");
        static bool[] goes = Array.Empty<bool>();
        Look plain;
        /// Words only have what is handed down to them.
        internal Look Plain
        {
            get
            {
                if (plain != null) return plain;
                if (goes.Length < names.Count) goes = names.Select(n => !NotHanded.IsMatch(n)).ToArray();
                var l = Copy();
                for (var i = 0; i < l.all.Length && i < goes.Length; i++) if (!goes[i]) l.all[i] = null;
                return plain = l;
            }
        }
        List<(int id, string v, Look l)> others;
        /// `{ ...s, name: v }`
        internal Look With(int id, string v)
        {
            others ??= new List<(int, string, Look)>();
            foreach (var (i, x, o) in others) if (i == id && x == v) return o;
            var l = Copy();
            l[id] = v;
            others.Add((id, v, l));
            return l;
        }

        // ---- Things that are asked of every box ----
        int away, scrolls, lifted;
        internal bool Away => (away != 0 ? away : away = this[Its.Position] == "absolute" || this[Its.Position] == "fixed" ? 1 : 2) == 1;
        internal bool Scrolls => (scrolls != 0 ? scrolls : scrolls = (this[Its.OverflowY] ?? this[Its.Overflow] ?? "") is var o && (o.Contains("auto") || o.Contains("scroll")) ? 1 : 2) == 1;
        internal bool Cuts => this[Its.Overflow] is { } o && o != "visible";
        internal bool Lifted => (lifted != 0 ? lifted : lifted = !string.IsNullOrEmpty(this[Its.Position]) && this[Its.Position] != "static"
            || !string.IsNullOrEmpty(this[Its.Transform]) && this[Its.Transform] != "none" ? 1 : 2) == 1;
        double layer = double.NaN;
        internal double Layer
        {
            get
            {
                if (!double.IsNaN(layer)) return layer;
                var v = this[Its.Layer] is { } z ? Js.Num(z) : 0;
                return layer = double.IsNaN(v) ? 0 : v;
            }
        }
        double[] ratio;
        /// `aspect-ratio`: two numbers; NaN is none.
        internal double[] Ratio => ratio ??= Css.Split(this[Its.AspectRatio] ?? "", ' ', '/').Select(Js.Num).Concat(new[] { double.NaN, double.NaN }).Take(2).ToArray();
        internal List<(string name, string says, string[] all)> Moves;
        internal Layout.Column[] Columns;
        internal string Says;
        /// What the painter works out of it (Paint.cs).
        internal Painting.Dress Dress;
    }

    public struct Mark { public double X, Y, W, H; }
    /// A bit of a line: words, all in one style. `Y` is the line they stand on.
    public struct Run
    {
        internal Spelled of;
        internal int from, to;
        internal string own;
        public string Text => own ?? of.Join(from, to);
        public double X, Y, W;
        public Look S;
        public PageBox Box;
    }
    /// One box of the page. They are used again by the next layout. A number that is not there (`null`) is NaN here.
    public sealed class PageBox
    {
        public El El;
        public Look S;
        public PageBox Up;
        public readonly List<PageBox> Kids = new List<PageBox>();
        /// Words, if that is all it is.
        public string Text;
        /// Its `display`, as it came to be where it stands. Null for words.
        public string Display;
        /// From outside it is a box in the line, whatever it is inside.
        internal bool InLine;
        internal bool Field, Art;
        /// Border box: beside what it is in while working, and from the corner of the page once `Settle` is done.
        public double X, Y, W, H;
        /// Top, right, bottom, left. A margin of NaN is `auto`.
        public readonly double[] M = new double[4], P = new double[4], B = new double[4];
        /// Margins above and below, once those of what is inside have run together with them.
        internal double Over, Under;
        /// The line its last words stand on, from its top, and the same for its first words.
        public double Base, First;
        public readonly List<Run> Runs = new List<Run>();
        /// An inline element: the pieces of it, one a line.
        public readonly List<Mark> Marks = new List<Mark>();
        /// How high its inside is, for scrolling.
        public double Inside;
        // How wide it would like to be, once somebody asked: at its widest and at its narrowest.
        internal double Most, Least;
        /// The painter has this one on the board.
        internal bool OnBoard;
    }

    /// Where everything on a menu goes, worked out the way a browser does: blocks under each other, lines of words, `flex` and
    /// `grid` (bridge/ui/layout.ts). Only what the menus use; anything else in the style sheet is reported by the check (`Unknown`).
    public static class Layout
    {
        const double None = double.NaN;
        static bool No(double v) => double.IsNaN(v);
        static double Or(double v, double or) => double.IsNaN(v) ? or : v;
        static double Or0(double v) => double.IsNaN(v) ? 0 : v;

        /// Dots of the screen for each step of the page: a line is never less than one, and never a part of one.
        public static double Dots
        {
            get => dots;
            set
            {
                if (dots == value) return;
                dots = value;
                measures++;
            }
        }
        static double dots = 1;
        // Counts up when letters or lines have another height, and when texts have another width.
        static int measures;
        internal static int Rulers { get; private set; }
        static double Thin(double w) => w > 0 ? Math.Max(1, Math.Floor(w * dots + 1e-6)) / dots : 0;
        /// Things in the style sheet that this file does not know how to do.
        public static readonly HashSet<string> Unknown = new HashSet<string>();

        // ---- Boxes, used again every time ----
        static readonly List<PageBox> boxes = new List<PageBox>();
        static int used;
        static PageBox Make(El el, Look s, PageBox up, string text = null)
        {
            if (used == boxes.Count) boxes.Add(new PageBox());
            var b = boxes[used++];
            (b.El, b.S, b.Up, b.Text, b.Display) = (el, s, up, text, null);
            b.InLine = b.Field = b.Art = b.OnBoard = false;
            b.X = b.Y = b.W = b.H = b.Over = b.Under = b.Inside = 0;
            b.Base = b.First = b.Most = b.Least = None;
            for (var i = 0; i < 4; i++) b.M[i] = b.P[i] = b.B[i] = 0;
            b.Kids.Clear();
            b.Runs.Clear();
            b.Marks.Clear();
            return b;
        }

        // ---- From elements to boxes ----
        static readonly HashSet<string> Shown = new HashSet<string> { "block", "inline", "inline-block", "flex", "grid", "list-item", "none" };
        static bool IsField(string tag) => tag == "input" || tag == "select" || tag == "textarea";
        static bool IsArt(string tag) => tag == "canvas" || tag == "img" || tag == "video" || tag == "svg";
        /// Something that is an item of a `flex` or `grid`, or stands apart, is always a box of its own.
        static void Whole(PageBox b)
        {
            b.Display = b.S[Its.Display] ?? "inline";
            var up = b.Up?.Display;
            // As in a browser: from outside it is a box in the line, inside a `flex` like any other.
            if (b.Display == "inline-flex") (b.Display, b.InLine) = ("flex", true);
            if (!b.S.Away && up != "flex" && up != "grid") return;
            b.InLine = false;
            if (b.Display.StartsWith("inline", StringComparison.Ordinal)) b.Display = "block";
        }
        static readonly Regex Quoted = new Regex(@"^['""]([^\n\r\u2028\u2029]*)['""]\z"), Sign = new Regex(@"\\([\da-fA-F]{1,6}) ?");
        static void Part(El e, PageBox b, string name)
        {
            var t = Css.Of(e, b.S, name);
            var says = t?[Its.Content];
            if (string.IsNullOrEmpty(says) || says == "none" || t[Its.Display] == "none") return;
            var p = Make(null, t, b);
            Whole(p);
            var words = t.Says ??= Quoted.Match(says) is { Success: true } m
                ? Sign.Replace(m.Groups[1].Value, x => char.ConvertFromUtf32(int.Parse(x.Groups[1].Value, NumberStyles.HexNumber, CultureInfo.InvariantCulture))) : "";
            if (words != "") p.Kids.Add(Make(null, t.Plain, p, words));
            b.Kids.Add(p);
        }
        public static PageBox Grow(El e, PageBox up)
        {
            var s = Css.Of(e, up?.S);
            if (s == null || s[Its.Display] == "none") return null;
            var b = Make(e, s, up);
            Whole(b);
            if (!Shown.Contains(b.Display)) Unknown.Add($"display: {b.Display}");
            (b.Field, b.Art) = (IsField(e.Tag), IsArt(e.Tag));
            if (b.Field || b.Art) return b;
            Part(e, b, "before");
            for (var i = 0; i < e.ChildNodes.Count; i++)
            {
                var n = e.ChildNodes[i];
                if (n is Words w) b.Kids.Add(Make(null, s.Plain, b, w.Data));
                else if (Grow((El)n, b) is { } k) b.Kids.Add(k);
            }
            Part(e, b, "after");
            if (b.Display == "flex" || b.Display == "grid") Wrap(b);
            return b;
        }
        /// In a `flex` or `grid` every loose bit of text counts as if it were in an element of its own.
        static void Wrap(PageBox b)
        {
            PageBox loose = null;
            var to = 0;
            for (var i = 0; i < b.Kids.Count; i++)
            {
                var k = b.Kids[i];
                if (k.Text == null)
                {
                    loose = null;
                    b.Kids[to++] = k;
                }
                else if (loose != null || !Blank(k.Text))
                {
                    if (loose == null)
                    {
                        loose = Make(null, b.S.Plain, b);
                        (loose.Display, loose.InLine) = ("block", b.InLine);
                        b.Kids[to++] = loose;
                    }
                    loose.Kids.Add(k);
                    k.Up = loose;
                }
            }
            b.Kids.RemoveRange(to, b.Kids.Count - to);
        }

        // ---- Letters ----
        /// What JavaScript takes for a blank.
        internal static bool White(char c) => c == ' ' || c >= '\t' && c <= '\r' || c == '\u00a0' || c == '\u1680' || c >= '\u2000' && c <= '\u200a' || c == '\u2028' || c == '\u2029'
            || c == '\u202f' || c == '\u205f' || c == '\u3000' || c == '\ufeff';
        internal static bool Blank(string s)
        {
            foreach (var c in s) if (!White(c)) return false;
            return true;
        }
        /// `[...text].length`
        internal static int Signs(string s)
        {
            var n = s.Length;
            for (var i = 1; i < s.Length; i++) if (char.IsLowSurrogate(s[i]) && char.IsHighSurrogate(s[i - 1])) n--;
            return n;
        }
        static bool times;
        /// What stands in for the newspaper's Georgia where a computer has none: Times, which is a little smaller, with some air under the line.
        public static void Times()
        {
            times = true;
            measures++;
        }
        static void Measure(Look s)
        {
            if (s.MeasuredAt == measures) return;
            s.MeasuredAt = measures;
            var em = Css.Em(s);
            var (up, down, x) = s.Mono ? (1.025, 0.275, 0.516) : !s.Family.StartsWith("Georgia", StringComparison.Ordinal) ? (1d, 0.2, 0.51) : times ? (0.891, 0.258, 0.459) : (0.917, 0.219, 0.481);
            (s.Up, s.Down, s.Ex) = (Js.Round(up * em * dots) / dots, Js.Round(down * em * dots) / dots, x * em);
            // The same with the air a `line-height` puts around it.
            var lh = s[Its.LineHeight];
            if (lh == "normal") { (s.Over, s.Under) = (s.Up, s.Down); return; }
            var h = lh.Length > 0 && lh.All(c => c >= '0' && c <= '9' || c == '.') ? Js.Num(lh) * em : Css.Length(lh, em)(em);
            s.Over = s.Up + Math.Floor((h - s.Up - s.Down) / 2 * dots) / dots;
            s.Under = h - s.Over;
        }
        /// Above and below the line, as a browser rounds them, and how high a small letter is.
        internal static (double up, double down, double x) Tall(Look s)
        {
            Measure(s);
            return (s.Up, s.Down, s.Ex);
        }
        static double Raised(PageBox b, PageBox line)
        {
            double by = 0;
            for (var k = b; k != null && k != line; k = k.Up) by += k.S.Raised;
            return by;
        }
        static bool Digit(char c) => c >= '0' && c <= '9';
        /// Does it have digits that should all be as wide as each other, and are not by themselves?
        internal static bool Even(string text, Look s)
        {
            if (s[Its.Digits] != "tabular-nums" || s.Mono) return false;
            foreach (var c in text) if (Digit(c)) return true;
            return false;
        }
        static readonly Dictionary<(string, string), double> widths = new Dictionary<(string, string), double>();
        static Func<string, string, double> ruler;
        /// Another way to measure: the old widths no longer count.
        static void Forget()
        {
            ruler = Pen.Wide;
            widths.Clear();
            Rulers++;
        }
        /// How wide a line is, in Unity's fonts.
        internal static double Ruler(string font, string s)
        {
            if (ruler != Pen.Wide) Forget();
            if (widths.TryGetValue((font, s), out var w)) return w;
            if (widths.Count > 5000) widths.Clear();
            return widths[(font, s)] = Pen.Wide(font, s);
        }
        /// How wide such a digit is in Barlow, in letters.
        const double DigitWide = 0.527;
        public static double Wide(string text, Look s)
        {
            if (string.IsNullOrEmpty(text)) return 0;
            var gaps = s.Gap * Signs(text);
            if (!Even(text, s)) return Ruler(s.Font, text) + gaps;
            var (digits, from, words) = (0, 0, 0d);
            for (var i = 0; i <= text.Length; i++)
            {
                if (i < text.Length && !Digit(text[i])) continue;
                if (i < text.Length) digits++;
                if (i > from) words += Ruler(s.Font, text.Substring(from, i - from));
                from = i + 1;
            }
            return gaps + digits * DigitWide * Css.Em(s) + words;
        }
        /// Signs that are more than one when they are large, or that C# leaves as they are.
        static readonly (string small, string large)[] Odd =
        {
            ("ß", "SS"), ("ı", "I"), ("ſ", "S"), ("ŉ", "ʼN"), ("ǰ", "J̌"), ("ﬀ", "FF"), ("ﬁ", "FI"), ("ﬂ", "FL"), ("ﬃ", "FFI"), ("ﬄ", "FFL"), ("ﬅ", "ST"), ("ﬆ", "ST"),
        };
        public static string Spoken(string text, Look s)
        {
            var how = s[Its.Case];
            if (how == "lowercase") return text.ToLowerInvariant().Replace("İ", "i̇");
            if (how != "uppercase") return text;
            text = text.ToUpperInvariant();
            foreach (var c in text)
                if (c > 126)
                {
                    foreach (var (small, large) in Odd) text = text.Replace(small, large);
                    break;
                }
            return text;
        }

        // ---- Measures ----
        static void Edges(PageBox b, double whole)
        {
            var s = b.S;
            if (s.EdgesAt != measures || s.EdgesTurn != Css.Turn)
            {
                (s.EdgesAt, s.EdgesTurn) = (measures, Css.Turn);
                s.Loose = false;
                s.Edges = new double[12];
                for (var i = 0; i < 4; i++)
                {
                    s.Loose |= s[Its.Margin[i]]?.IndexOf('%') >= 0 || s[Its.Padding[i]]?.IndexOf('%') >= 0;
                    s.Edges[i] = s[Its.Margin[i]] == "auto" ? None : s.Px(Its.Margin[i], 0);
                    s.Edges[4 + i] = s.Px(Its.Padding[i], 0);
                    var line = s[Its.BorderStyle[i]];
                    s.Edges[8 + i] = line == null || line == "none" || line == "hidden" ? 0 : Thin(s.Px(Its.Border[i], 0));
                }
            }
            for (var i = 0; i < 4; i++)
            {
                (b.M[i], b.P[i], b.B[i]) = (s.Edges[i], s.Edges[4 + i], s.Edges[8 + i]);
                if (!s.Loose) continue;
                if (!No(b.M[i])) b.M[i] = s.Px(Its.Margin[i], whole);
                b.P[i] = s.Px(Its.Padding[i], whole);
            }
        }
        static double Across(PageBox b) => b.P[1] + b.P[3] + b.B[1] + b.B[3];
        static double Upright(PageBox b) => b.P[0] + b.P[2] + b.B[0] + b.B[2];
        static double Sides(PageBox b) => Or0(b.M[1]) + Or0(b.M[3]);
        internal static bool IsSet(string v) => !string.IsNullOrEmpty(v) && v != "auto" && v != "none" && v != "normal";
        /// A width or height from the style sheet, borders and all; NaN: it says nothing.
        static double Said(PageBox b, int name, double whole, bool upright = false)
        {
            var v = b.S[name];
            if (!IsSet(v) || No(whole) && v.IndexOf('%') >= 0) return None;
            var own = upright ? Upright(b) : Across(b);
            var n = b.S.Px(name, Or0(whole));
            return b.S[Its.BoxSizing] == "border-box" ? Math.Max(n, own) : n + own;
        }
        static double ClampW(PageBox b, double v, double whole) => Math.Max(Or0(Said(b, Its.MinWidth, whole)), Math.Min(v, Or(Said(b, Its.MaxWidth, whole), double.PositiveInfinity)));
        static double ClampH(PageBox b, double v, double whole) =>
            Math.Max(Or0(Said(b, Its.MinHeight, whole, true)), Math.Min(v, Or(Said(b, Its.MaxHeight, whole, true), double.PositiveInfinity)));

        static bool Away(PageBox b) => b.S.Away;
        static bool Inline(PageBox b) => b.Text != null || b.InLine || b.Display.StartsWith("inline", StringComparison.Ordinal);
        static bool IsRow(PageBox b) => b.Display == "flex" && !(b.S[Its.Direction]?.StartsWith("column", StringComparison.Ordinal) ?? false);
        static bool IsGrid(PageBox b) => b.Display == "grid";
        static bool Stacked(PageBox b) => b.Display == "flex" && !IsRow(b);
        /// What has a size of its own: how wide a field is when nobody says.
        const double Range = 129;
        /// The arrow of a `summary` and the air behind it, in letters.
        internal const double Arrow = 1.06;
        /// How big such a thing is by itself.
        static (double w, double h) Own(PageBox b)
        {
            var e = b.El;
            if (e is Art a) return (a.Width, a.Height);
            if (e is Still p) return (p.NaturalWidth, p.NaturalHeight);
            if (e.Tag == "svg") return (300, 150);
            var (up, down, _) = Tall(b.S);
            var type = e.Type;
            if (type == "range") return (Range, 16);
            if (type == "checkbox" || type == "radio") return (13, 13);
            if (e.Tag == "textarea") return (182, (up + down) * (e.GetAttribute("rows") is { } rows ? Js.Num(rows) : 2));
            if (e.Tag != "select") return (170, up + down);
            double most = 0;
            foreach (var o in e.Options) most = Math.Max(most, Wide(o.TextContent, b.S));
            return (most + 20, up + down + 2);
        }

        /// The border box at its widest (`max`: nothing breaks) or narrowest. What it says stays true until the next layout.
        static double Wish(PageBox b, bool max)
        {
            var known = max ? b.Most : b.Least;
            if (No(known))
            {
                known = Work(b, max);
                if (max) b.Most = known;
                else b.Least = known;
            }
            Edges(b, 0);
            return known;
        }
        static double Work(PageBox b, bool max)
        {
            Edges(b, 0);
            var part = b.S[Its.Width]?.IndexOf('%') >= 0;
            var set = part ? None : Said(b, Its.Width, 0);
            if (!No(set)) return ClampW(b, set, 0);
            double w = 0;
            var f = b.Field || b.Art;
            // Something `width: 100%` goes along with whatever room there is.
            if (f && !max && part) return ClampW(b, 0, 0);
            if (f) w = Own(b).w;
            else if (IsGrid(b))
            {
                w = -GapX(b);
                foreach (var x in Columns(b, Places(b, Tracks(b, 0)), 0, max)) w += x;
            }
            else if (IsRow(b))
            {
                var wrap = !max && b.S[Its.Wrap] == "wrap";
                var n = 0;
                foreach (var k in b.Kids) if (!Away(k)) n++;
                if (!wrap) w = Math.Max(0, n - 1) * b.S.Px(Its.Columns, 0);
                foreach (var k in b.Kids)
                {
                    if (Away(k)) continue;
                    var one = Wish(k, max) + Sides(k);
                    w = wrap ? Math.Max(w, one) : w + one;
                }
            }
            else if (Stacked(b))
            {
                foreach (var k in b.Kids) if (!Away(k)) w = Math.Max(w, Wish(k, max) + Sides(k));
            }
            else
            {
                var from = -1;
                for (var i = 0; i <= b.Kids.Count; i++)
                {
                    var k = i < b.Kids.Count ? b.Kids[i] : null;
                    if (k != null && Away(k)) continue;
                    if (k != null && Inline(k))
                    {
                        if (from < 0) from = i;
                        continue;
                    }
                    if (from >= 0)
                    {
                        var (p, l, o) = (pieces, lines, order);
                        Pieces(b, from, i, max, None);
                        Lines(p, pieces, max ? double.PositiveInfinity : 0);
                        for (var j = l; j < lines; j++) w = Math.Max(w, line[j].W);
                        (pieces, lines, order) = (p, l, o);
                        from = -1;
                    }
                    if (k != null) w = Math.Max(w, Wish(k, max) + Sides(k));
                }
            }
            Edges(b, 0);
            return ClampW(b, w + Across(b), 0);
        }

        // ---- Lines of words ----
        struct Piece
        {
            public double W, Mark;
            public PageBox Box;
            public Spelled Of;
            public int Bit, Edge;
            /// `Stop`: a `<br>`, the line ends here.
            public bool Text, Space, Atom, Glue, Stop;
        }
        struct Line { public double W; public int From, To; }
        // Whoever needs some puts them on top and takes them off again: a line can have boxes in it with lines of their own.
        static Piece[] piece = new Piece[512];
        static Line[] line = new Line[64];
        static int[] at = new int[512];
        static int pieces, lines, order;
        static T[] Room<T>(T[] all, int n)
        {
            if (n > all.Length) Array.Resize(ref all, Math.Max(n, all.Length * 2));
            return all;
        }
        static void Add(in Piece p)
        {
            piece = Room(piece, pieces + 1);
            piece[pieces++] = p;
        }
        static bool Gap(char c) => c == ' ' || c == '\t' || c == '\r' || c == '\n';
        static bool Letter(char c) => c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z';
        static readonly List<Spelled.Bit> bits = new List<Spelled.Bit>();
        static Spelled Apart(string raw, Look s, bool hold)
        {
            if (ruler != Pen.Wide) Forget();
            var known = s.Texts;
            if (known.TryGetValue(raw, out var told)) return told;
            var text = Spoken(raw, s);
            bits.Clear();
            void One(int from, int to) => bits.Add(new Spelled.Bit { Text = text.Substring(from, to - from), W = Wide(text.Substring(from, to - from), s) });
            for (var i = 0; i < text.Length;)
            {
                var (from, gap) = (i, Gap(text[i]));
                var blank = true;
                for (; i < text.Length && Gap(text[i]) == gap; i++) blank &= White(text[i]);
                if (blank)
                {
                    bits.Add(new Spelled.Bit { Text = " ", W = Wide(" ", s), Space = true });
                    continue;
                }
                // A line may also break after the dash in "4-letter".
                if (!hold)
                    for (var k = from + 1; k + 2 < i; k++)
                        if (text[k + 1] == '-' && (Letter(text[k]) || Digit(text[k])) && Letter(text[k + 2]))
                        {
                            One(from, k + 2);
                            from = k + 2;
                            k = from;
                        }
                One(from, i);
            }
            return known[raw] = new Spelled { Bits = bits.ToArray() };
        }
        /// Takes a run of inline boxes (`from` up to `to` of what is in `b`) apart into words, spaces, whole boxes and the edges of elements.
        static void Pieces(PageBox b, int from, int to, bool max, double whole)
        {
            var space = true;
            for (var i = from; i < to; i++) if (!Away(b.Kids[i])) Walk(b.Kids[i], max, whole, ref space);
        }
        static void Walk(PageBox b, bool max, double whole, ref bool space)
        {
            var hold = b.S[Its.WhiteSpace] == "nowrap" || b.S[Its.WhiteSpace] == "pre";
            if (b.Text != null)
            {
                var told = Apart(b.Text, b.S, hold);
                for (var i = 0; i < told.Bits.Length; i++)
                {
                    var is_ = told.Bits[i].Space;
                    if (!is_ || !space) Add(new Piece { W = told.Bits[i].W, Box = b, Of = told, Bit = i, Text = true, Space = is_, Glue = hold });
                    space = is_;
                }
                return;
            }
            if (b.El?.Tag == "br")
            {
                Add(new Piece { Box = b, Space = true, Stop = true });
                space = true;
                return;
            }
            if (b.Display == "inline" && !b.Field && !b.Art)
            {
                Edges(b, Or0(whole));
                b.Marks.Clear();
                Add(new Piece { W = Or0(b.M[3]) + b.B[3] + b.P[3], Box = b, Edge = 1, Glue = true });
                foreach (var k in b.Kids) if (!Away(k)) Walk(k, max, whole, ref space);
                Add(new Piece { W = Or0(b.M[1]) + b.B[1] + b.P[1], Box = b, Edge = -1, Glue = true });
                return;
            }
            space = false;
            double w;
            if (No(whole)) w = Wish(b, max);
            else
            {
                Lay(b, whole, None, Fit(b, whole));
                w = b.W;
            }
            Add(new Piece { W = w + Sides(b), Box = b, Atom = true, Glue = hold });
        }
        /// As wide as what is in it, but no wider than there is room.
        static double Fit(PageBox b, double whole)
        {
            Edges(b, whole);
            var set = Said(b, Its.Width, whole);
            if (!No(set)) return ClampW(b, set, whole);
            var room = whole - Sides(b);
            return ClampW(b, Math.Min(Wish(b, true), Math.Max(room, Wish(b, false))), whole);
        }
        /// Does `q` have to stay on the line of `p`, which it comes after?
        static bool Stuck(in Piece p, in Piece q) =>
            p.Edge == 1 ||
            q.Edge == -1 ||
            !p.Space && !q.Space && p.Edge == -1 && !q.Atom ||
            p.Glue && q.Glue && p.Edge == 0 && q.Edge == 0 ||
            !p.Space && !p.Atom && q.Edge == 1 ||
            p.Text && q.Text && !p.Space && !q.Space && p.Box != q.Box;
        static void End(ref int start, ref double w)
        {
            // A space at the end of a line takes no room.
            for (var n = order - 1; n >= start && (piece[at[n]].Space || piece[at[n]].Edge != 0); n--)
            {
                if (!piece[at[n]].Space) continue;
                w -= piece[at[n]].W;
                Array.Copy(at, n + 1, at, n, order - n - 1);
                order--;
            }
            if (order > start) Row(w, start);
            start = order;
            w = 0;
        }
        static void Row(double w, int start)
        {
            line = Room(line, lines + 1);
            line[lines++] = new Line { W = w, From = start, To = order };
        }
        /// Puts these pieces in lines, on top of `line`; what is in each is in `at`.
        static void Lines(int from, int to, double room)
        {
            var start = order;
            double w = 0;
            // Is there anything on this line but edges, and anything but edges and spaces?
            var (any, solid) = (false, false);
            for (var i = from; i < to;)
            {
                if (piece[i].Stop)
                {
                    if (order > start) End(ref start, ref w);
                    else Row(0, start);
                    (any, solid) = (false, false);
                    i++;
                    continue;
                }
                // What has to stay together: up to the next space, or the next piece a line may break before.
                var next = i + 1;
                while (next < to && !piece[next].Space && Stuck(piece[next - 1], piece[next])) next++;
                double more = 0;
                for (var k = i; k < next; k++) more += piece[k].W;
                var first = i;
                i = next;
                if (piece[first].Space)
                {
                    if (!any) continue;
                }
                else if (solid && w + more > room + 0.01)
                {
                    End(ref start, ref w);
                    (any, solid) = (false, false);
                }
                at = Room(at, order + next - first);
                for (var k = first; k < next; k++)
                {
                    at[order++] = k;
                    any |= piece[k].Edge == 0;
                    solid |= piece[k].Edge == 0 && !piece[k].Space;
                }
                w += more;
            }
            End(ref start, ref w);
        }
        static readonly List<(PageBox box, double from)> open = new List<(PageBox, double)>();
        static void Mark_(PageBox b, PageBox o, double from, double line, double to)
        {
            var (up, down, _) = Tall(o.S);
            var over = up + o.P[0] + o.B[0];
            o.Marks.Add(new Mark { X = from, Y = line - over - Raised(o, b), W = to - from, H = over + down + o.P[2] + o.B[2] });
        }
        /// Puts a run of inline boxes in lines from `top` down. Says how high they are together.
        static double Write(PageBox b, int kidFrom, int kidTo, double left, double top, double room)
        {
            var y = top;
            var (p0, l0, o0) = (pieces, lines, order);
            Pieces(b, kidFrom, kidTo, true, room);
            Lines(p0, pieces, room);
            var n = lines - l0;
            if (b.S[Its.TextWrap] == "balance" && n > 1)
            {
                // As narrow as it can be without needing another line, so that the last one is not a lonely word.
                var (least, most) = (0d, room);
                while (most - least > 0.5)
                {
                    var w = (least + most) / 2;
                    (lines, order) = (l0, o0);
                    Lines(p0, pieces, w);
                    if (lines - l0 > n) least = w;
                    else most = w;
                }
                (lines, order) = (l0, o0);
                Lines(p0, pieces, most);
            }
            open.Clear();
            Measure(b.S);
            var mid = b.S.Ex / 2;
            var align = b.S[Its.TextAlign];
            for (var j = l0; j < lines; j++)
            {
                var l = line[j];
                var (up, down) = (b.S.Over, b.S.Under);
                for (var i = l.From; i < l.To; i++)
                {
                    ref var p = ref piece[at[i]];
                    var k = p.Box;
                    if (p.Atom)
                    {
                        var h = k.H + Or0(k.M[0]) + Or0(k.M[2]);
                        var over = k.S[Its.Vertical] == "middle" ? h / 2 + mid : No(k.Base) ? h : k.Base + Or0(k.M[0]);
                        up = Math.Max(up, over);
                        down = Math.Max(down, h - over);
                        p.Mark = over;
                    }
                    else
                    {
                        Measure(k.S);
                        var by = Raised(k, b);
                        up = Math.Max(up, k.S.Over + by);
                        down = Math.Max(down, k.S.Under - by);
                    }
                }
                var on = y + up;
                var x = left + (align == "center" ? Math.Max(0, (room - l.W) / 2) : align == "right" || align == "end" ? room - l.W : 0);
                for (var i = 0; i < open.Count; i++) open[i] = (open[i].box, x);
                for (var i = l.From; i < l.To; i++)
                {
                    ref var p = ref piece[at[i]];
                    var k = p.Box;
                    if (p.Edge == 1) open.Add((k, x + Or0(k.M[3])));
                    if (p.Edge == -1)
                        for (var o = 0; o < open.Count; o++)
                            if (open[o].box == k)
                            {
                                Mark_(b, k, open[o].from, on, x + p.W - Or0(k.M[1]));
                                open.RemoveAt(o);
                                break;
                            }
                    if (p.Atom)
                    {
                        k.X = x + Or0(k.M[3]);
                        k.Y = on - p.Mark + Or0(k.M[0]);
                    }
                    if (p.Text)
                    {
                        var stand = on - Raised(k, b);
                        var last = b.Runs.Count > 0 ? b.Runs[b.Runs.Count - 1] : default;
                        if (last.Box == k && last.Y == stand)
                        {
                            if (last.own == null && last.to + 1 == p.Bit) last.to = p.Bit;
                            else last.own = last.Text + p.Of.Bits[p.Bit].Text;
                            last.W += p.W;
                            b.Runs[b.Runs.Count - 1] = last;
                        }
                        else b.Runs.Add(new Run { of = p.Of, from = p.Bit, to = p.Bit, X = x, Y = stand, W = p.W, S = k.S, Box = k });
                    }
                    x += p.W;
                }
                foreach (var (k, from) in open) Mark_(b, k, from, on, x);
                y = on + down;
                b.Base = on;
                if (No(b.First)) b.First = on;
            }
            (pieces, lines, order) = (p0, l0, o0);
            return y - top;
        }

        // ---- Boxes ----
        /// Its own room for margins: those of what is inside do not run out of it.
        static bool Walled(PageBox b) =>
            b.Up == null || b.Display == "flex" || b.Display == "grid" || b.Display == "inline-block" || b.Up.Display == "flex" || b.Up.Display == "grid" || Away(b) || b.S.Cuts;
        static double Join(double a, double b) => Math.Max(Math.Max(a, b), 0) + Math.Min(Math.Min(a, b), 0);

        /// Lays out one box, with `whole` as the width of what it is in. `w` and `h`: somebody else decides them. NaN: nobody says.
        static void Lay(PageBox b, double whole, double high, double w = None, double h = None)
        {
            Edges(b, whole);
            b.Runs.Clear();
            b.Base = b.First = None;
            b.W = No(w) ? ClampW(b, Or(Said(b, Its.Width, whole), whole - Sides(b)), whole) : w;
            var left = b.B[3] + b.P[3];
            var top = b.B[0] + b.P[0];
            var cw = Math.Max(0, b.W - Across(b));
            var set = No(h) ? Said(b, Its.Height, high, true) : h;
            var ch = No(set) ? None : Math.Max(0, set - Upright(b));
            (b.Over, b.Under) = (Or0(b.M[0]), Or0(b.M[2]));
            double inside;
            if (b.Field || b.Art)
            {
                var (wide, own) = Own(b);
                // A picture that is made wider gets higher with it.
                inside = b.Art && wide != 0 ? own * cw / wide : own;
                var type = b.El.Type;
                var ticks = type == "checkbox" || type == "radio";
                if (!b.Art && type != "range" && !ticks) b.Base = b.First = top + Tall(b.S).up + (No(ch) || b.El.Tag == "textarea" ? 0 : (ch - inside) / 2);
                // A box to tick stands on the line itself, without the air below it.
                if (ticks) b.Base = b.First = Or(ch, inside);
            }
            else if (IsGrid(b)) inside = Grid(b, cw, ch, left, top);
            else if (IsRow(b)) inside = Beside(b, cw, ch, left, top);
            else if (Stacked(b)) inside = Stack(b, cw, ch, left, top, Or0(Said(b, Its.MinHeight, high, true)) - Upright(b));
            else inside = Flow(b, cw, ch, left, top);
            b.Inside = inside;
            var ratio = b.S.Ratio;
            var by = No(ratio[0]) || ratio[0] == 0 ? None : b.W * Or(ratio[1], 1) / ratio[0];
            b.H = ClampH(b, Or(set, Or(by, inside + Upright(b))), high);
            // What a button says stands in the middle of it.
            var spare = b.H - Upright(b) - inside;
            if (b.El?.Tag == "button" && spare > 0) Shift(b, spare / 2);
            // Where what stands apart would be, if it says nothing about that itself.
            if (b.Display != "block") foreach (var k in b.Kids) if (Away(k)) (k.X, k.Y) = (left, top);
        }
        static void Lift(PageBox b, double dy)
        {
            for (var i = 0; i < b.Marks.Count; i++)
            {
                var m = b.Marks[i];
                m.Y += dy;
                b.Marks[i] = m;
            }
            foreach (var k in b.Kids) Lift(k, dy);
        }
        static void Slide(PageBox b, double dx, double dy)
        {
            for (var i = 0; i < b.Runs.Count; i++)
            {
                var r = b.Runs[i];
                r.X += dx;
                r.Y += dy;
                b.Runs[i] = r;
            }
        }
        static void Shift(PageBox b, double dy)
        {
            foreach (var k in b.Kids) k.Y += dy;
            foreach (var k in b.Kids) if (Inline(k)) Lift(k, dy);
            Slide(b, 0, dy);
            b.Base += dy;
            b.First += dy;
        }
        static double Flow(PageBox b, double cw, double ch, double left, double top)
        {
            var (y, wait) = (0d, 0d);
            var fresh = true;
            var walled = Walled(b);
            var openTop = !walled && b.B[0] == 0 && b.P[0] == 0;
            var openEnd = !walled && b.B[2] == 0 && b.P[2] == 0 && No(ch);
            var from = -1;
            for (var i = 0; i <= b.Kids.Count; i++)
            {
                var k = i < b.Kids.Count ? b.Kids[i] : null;
                if (k != null && Away(k))
                {
                    (k.X, k.Y) = (left, top + y + wait);
                    continue;
                }
                if (k != null && Inline(k))
                {
                    if (from < 0) from = i;
                    continue;
                }
                if (from >= 0)
                {
                    var real = false;
                    for (var j = from; j < i && !real; j++) real = !Away(b.Kids[j]) && (b.Kids[j].Text == null || !Blank(b.Kids[j].Text));
                    if (real)
                    {
                        y += wait;
                        wait = 0;
                        var arrow = b.El?.Tag == "summary" ? Arrow * Css.Em(b.S) : 0;
                        var h = Write(b, from, i, left + arrow, top + y, cw - arrow);
                        if (h != 0) fresh = false;
                        y += h;
                    }
                    from = -1;
                }
                if (k == null) break;
                Lay(k, cw, ch);
                if (fresh && openTop)
                {
                    b.Over = Join(b.Over, k.Over);
                    wait = 0;
                }
                else wait = Join(wait, k.Over);
                y += wait;
                var free = cw - k.W - Sides(k);
                k.X = left + Or(k.M[3], No(k.M[1]) ? Math.Max(0, free / 2) : Math.Max(0, free));
                k.Y = top + y;
                y += k.H;
                if (!No(k.Base)) b.Base = k.Y + k.Base;
                if (!No(k.First) && No(b.First)) b.First = k.Y + k.First;
                if (k.H != 0) fresh = false;
                wait = k.Under;
            }
            if (openEnd) b.Under = Join(b.Under, wait);
            else y += wait;
            return y;
        }
        struct Item { public PageBox K; public double Base, W, Min, Grow, Shrink; public int Row; public bool Loose; }
        // On top of each other, like the pieces: an item can have items of its own.
        static Item[] item = new Item[128];
        static int items;
        static int Take(PageBox b)
        {
            var from = items;
            foreach (var k in b.Kids)
            {
                if (Away(k)) continue;
                item = Room(item, items + 1);
                item[items++] = new Item { K = k };
            }
            return from;
        }
        static string How(PageBox b, PageBox k, int self, int all) => k.S[self] is { } own && IsSet(own) ? own : b.S[all] ?? "normal";
        static bool Fills(string how) => how == "stretch" || how == "normal";
        static bool Ends(string how) => how.EndsWith("end", StringComparison.Ordinal);
        static double WideOf(PageBox b, PageBox k, double cw) => No(k.M[1]) || No(k.M[3]) || !Fills(How(b, k, Its.AlignSelf, Its.AlignItems)) ? Fit(k, cw) : None;
        /// A `flex` that goes down the page. `least`: how high its inside has to be, when nobody says how high it is.
        static double Stack(PageBox b, double cw, double ch, double left, double top, double least)
        {
            var from = Take(b);
            var to = items;
            var n = to - from;
            var gap = b.S.Px(Its.Rows, 0);
            for (var i = from; i < to; i++)
            {
                var k = item[i].K;
                Edges(k, cw);
                Lay(k, cw, ch, WideOf(b, k, cw));
                // `flex: 1` in something as high as it likes comes to the same as its own height.
                var own = !No(ch) && IsSet(k.S[Its.Basis]) ? Math.Max(Upright(k), k.S.Px(Its.Basis, ch)) : k.H;
                item[i].Base = own;
            }
            var around = gap * Math.Max(0, n - 1);
            var (all, growing, giving) = (0d, 0d, 0d);
            var autos = 0;
            for (var i = from; i < to; i++)
            {
                ref var it = ref item[i];
                var k = it.K;
                around = around + Or0(k.M[0]) + Or0(k.M[2]);
                all += it.Base;
                it.Grow = k.S.Num(Its.Grow, 0);
                it.Shrink = k.S.Scrolls || k.S[Its.Overflow] == "hidden" ? k.S.Num(Its.Shrink, 1) * it.Base : 0;
                growing += it.Grow;
                giving += it.Shrink;
            }
            var used = around + all;
            var spare = Math.Max(0, Math.Max(Or0(ch), least) - used);
            var over = No(ch) ? 0 : used - ch;
            for (var i = from; i < to; i++)
            {
                var it = item[i];
                var k = it.K;
                var h = it.Base;
                if (spare != 0 && it.Grow != 0) h += spare * it.Grow / Math.Max(1, growing);
                // Only what can scroll gets smaller than what is in it.
                if (over > 0 && it.Shrink != 0) h -= over * it.Shrink / giving;
                if (Math.Abs(h - k.H) > 0.01)
                {
                    var w = WideOf(b, k, cw);
                    Lay(k, cw, ch, w, ClampH(k, Math.Max(h, Upright(k)), ch));
                }
                autos += (No(k.M[0]) ? 1 : 0) + (No(k.M[2]) ? 1 : 0);
            }
            if (growing != 0) spare = Math.Max(0, spare * (1 - growing));
            var way = autos != 0 ? "autos" : b.S[Its.JustifyContent] ?? "normal";
            var between = way == "space-between" && n > 1 ? spare / (n - 1) : 0;
            var y = top + (way == "center" ? spare / 2 : Ends(way) ? spare : 0);
            for (var i = from; i < to; i++)
            {
                var k = item[i].K;
                var free = cw - k.W - Sides(k);
                var al = How(b, k, Its.AlignSelf, Its.AlignItems);
                k.X = left + Or(k.M[3], No(k.M[1]) ? Math.Max(0, free / 2) : Math.Max(0, free)) +
                    (No(k.M[1]) || No(k.M[3]) ? 0 : al == "center" ? free / 2 : Ends(al) ? free : 0);
                y += Or(k.M[0], spare / autos);
                k.Y = y;
                if (!No(k.First) && No(b.First)) b.First = k.Y + k.First;
                y += k.H + Or(k.M[2], spare / autos) + (i < to - 1 ? gap + between : 0);
            }
            b.Base = b.First;
            items = from;
            return Math.Max(0, y - top);
        }
        /// How far under the top of its margin its first words stand.
        static double Rise(PageBox k) => Or0(k.M[0]) + Or(k.First, k.H);
        static double Highest(PageBox k, string how, double lead) => k.H + Or0(k.M[0]) + Or0(k.M[2]) + (how == "baseline" ? lead - Rise(k) : 0);

        // ---- Grids ----
        /// A column: the least it is (NaN: what is in it), the most (NaN: what is in it), and its share of what is left over.
        struct Track { public double Min, Max, Share; }
        /// The same as the style sheet has it. `Times`: how often, 0 for as many as there is room for.
        internal sealed class Column
        {
            public int Times = 1;
            public bool Fits;
            public (Func<double, double> min, Func<double, double> max, double share)[] Some;
        }
        static readonly Regex Two = new Regex(@"^minmax\(([\s\S]*)\)\z"), Often = new Regex(@"^repeat\(([^,]+),([\s\S]*)\)\z");
        static double GapX(PageBox b) => b.S.Px(Its.Columns, 0);
        static Column[] Template(Look s)
        {
            Func<double, double> Size(string v) => Css.Length(v, Css.Em(s));
            (Func<double, double>, Func<double, double>, double) Read(string v)
            {
                var two = Two.Match(v) is { Success: true } m ? Css.Split(m.Groups[1].Value, ',') : new List<string> { v.EndsWith("fr") ? "auto" : v, v };
                var share = two[1].EndsWith("fr") ? Js.ParseFloat(two[1]) : 0;
                return (two[0] == "auto" ? null : Size(two[0]), share != 0 || two[1] == "auto" ? null : Size(two[1]), share);
            }
            var says = s[Its.Tracks];
            return Css.Split(string.IsNullOrEmpty(says) || says == "none" ? "auto" : says, ' ').Select(v =>
            {
                var m = Often.Match(v);
                if (!m.Success) return new Column { Some = new[] { Read(v) } };
                var n = Js.Num(m.Groups[1].Value);
                return new Column { Some = Css.Split(m.Groups[2].Value, ' ').Select(Read).ToArray(), Times = No(n) ? 0 : (int)n, Fits = m.Groups[1].Value == "auto-fit" };
            }).ToArray();
        }
        static Track[] Tracks(PageBox b, double cw)
        {
            var says = b.S.Columns ??= Template(b.S);
            var all = new List<Track>();
            foreach (var c in says)
            {
                var n = c.Times;
                if (n == 0)
                {
                    // As many as there is room for; the empty ones at the end of `auto-fit` take none.
                    var gap = GapX(b);
                    n = (int)Math.Max(1, Math.Floor((cw + gap + 0.01) / ((c.Some[0].min?.Invoke(cw) ?? 0) + gap)));
                    if (c.Fits)
                    {
                        var kids = 0;
                        foreach (var k in b.Kids) if (!Away(k)) kids++;
                        n = Math.Min(n, Math.Max(1, kids));
                    }
                }
                for (; n > 0; n--)
                    foreach (var (min, max, share) in c.Some) all.Add(new Track { Min = min?.Invoke(cw) ?? None, Max = max?.Invoke(cw) ?? None, Share = share });
            }
            return all.ToArray();
        }
        struct Spot { public PageBox K; public int Col, Row, Wide, High; }
        struct Plan { public List<Spot> All; public Track[] Cols; public int Rows; }
        static readonly HashSet<(int, int)> taken = new HashSet<(int, int)>();
        /// Where from (-1: it does not say) and how many of a `grid-column` or `grid-row`.
        static (int at, int wide) Span(string v, int all)
        {
            if (!IsSet(v)) return (-1, 1);
            var p = Css.Split(v, '/');
            var (a, z) = (p[0], p.Count > 1 ? p[1] : "");
            var first = Js.Num(a);
            var on = first > 0 ? (int)first - 1 : -1;
            if (z.StartsWith("span", StringComparison.Ordinal)) return (on, (int)Js.Num(z.Substring(4)));
            if (a.StartsWith("span", StringComparison.Ordinal)) return (-1, (int)Js.Num(a.Substring(4)));
            if (z == "") return (on, 1);
            var last = (int)Js.Num(z);
            return (on, (last < 0 ? all + 2 + last : last) - 1 - Math.Max(0, on));
        }
        /// Who stands where: first those that say so, then the others in the holes, along the rows.
        static Plan Places(PageBox b, Track[] cols)
        {
            taken.Clear();
            var n = cols.Length;
            var all = new List<Spot>();
            void Put(PageBox k, int col, int row, int wide, int high)
            {
                for (var x = 0; x < wide; x++) for (var y = 0; y < high; y++) taken.Add((col + x, row + y));
                all.Add(new Spot { K = k, Col = col, Row = row, Wide = wide, High = high });
            }
            bool Free(int col, int row, int wide, int high)
            {
                for (var x = 0; x < wide; x++) for (var y = 0; y < high; y++) if (taken.Contains((col + x, row + y))) return false;
                return col + wide <= n;
            }
            foreach (var k in b.Kids)
            {
                if (Away(k)) continue;
                var r = Span(k.S[Its.GridRow], 1);
                if (r.at < 0) continue;
                var c = Span(k.S[Its.GridColumn], n);
                var to = Math.Max(0, c.at);
                while (c.at < 0 && !Free(to, r.at, c.wide, r.wide) && to < n) to++;
                Put(k, to, r.at, c.wide, r.wide);
            }
            var (col, row) = (0, 0);
            foreach (var k in b.Kids)
            {
                if (Away(k)) continue;
                var r = Span(k.S[Its.GridRow], 1);
                if (r.at >= 0) continue;
                var c = Span(k.S[Its.GridColumn], n);
                var wide = Math.Min(c.wide, n);
                if (c.at >= 0)
                {
                    if (c.at < col) row++;
                    col = c.at;
                    while (!Free(col, row, wide, r.wide)) row++;
                }
                else
                    while (!Free(col, row, wide, r.wide))
                        if (++col + wide > n)
                        {
                            col = 0;
                            row++;
                        }
                Put(k, col, row, wide, r.wide);
                col += wide;
            }
            var rows = 0;
            foreach (var p in all) rows = Math.Max(rows, p.Row + p.High);
            return new Plan { All = all, Cols = cols, Rows = rows };
        }
        static double Need(Plan plan, int i, bool most)
        {
            double all = 0;
            foreach (var p in plan.All)
            {
                if (p.Col != i || p.Wide != 1) continue;
                var k = p.K;
                Edges(k, 0);
                var least = most || !(IsSet(k.S[Its.MinWidth]) || k.S.Scrolls) ? None : Said(k, Its.MinWidth, 0);
                if (No(least)) least = Wish(k, most);
                Edges(k, 0);
                all = Math.Max(all, least + Sides(k));
            }
            return all;
        }
        /// How wide the columns are, each with the gap after it. `max` null: in `room`; else what they would like (`Wish`).
        static double[] Columns(PageBox b, Plan plan, double room, bool? max)
        {
            var (cols, n, gap) = (plan.Cols, plan.Cols.Length, GapX(b));
            var least = new double[n];
            for (var i = 0; i < n; i++) least[i] = No(cols[i].Min) ? Need(plan, i, false) : cols[i].Min;
            var w = (double[])least.Clone();
            var most = new double[n];
            for (var i = 0; i < n; i++) most[i] = cols[i].Share != 0 ? w[i] : Math.Max(w[i], No(cols[i].Max) ? Need(plan, i, true) : cols[i].Max);
            if (max != null)
            {
                if (max == true)
                {
                    double unit = 0;
                    for (var i = 0; i < n; i++) if (cols[i].Share != 0) unit = Math.Max(unit, Math.Max(w[i], Need(plan, i, true)) / cols[i].Share);
                    for (var i = 0; i < n; i++) w[i] = cols[i].Share != 0 ? unit * cols[i].Share : most[i];
                }
                for (var i = 0; i < n; i++) w[i] += gap;
                return w;
            }
            double all = 0;
            foreach (var x in w) all += x;
            var left = room - gap * (n - 1) - all;
            // First everybody gets what is in it, as far as there is room.
            var some = new bool[n];
            var count = 0;
            for (var i = 0; i < n; i++) if (some[i] = most[i] > w[i]) count++;
            while (count > 0 && left > 0.01)
            {
                var each = left / count;
                for (var i = 0; i < n; i++) if (some[i]) each = Math.Min(each, most[i] - w[i]);
                for (var i = 0; i < n; i++) if (some[i]) w[i] += each;
                left -= each * count;
                count = 0;
                for (var i = 0; i < n; i++) if (some[i] = some[i] && most[i] - w[i] > 0.001) count++;
            }
            // Then the shares, but never less than what is in it.
            count = 0;
            for (var i = 0; i < n; i++) if (some[i] = cols[i].Share != 0) count++;
            if (count > 0)
                while (count > 0)
                {
                    var (held, shares) = (gap * (n - 1), 0d);
                    for (var i = 0; i < n; i++) held += some[i] ? 0 : w[i];
                    for (var i = 0; i < n; i++) if (some[i]) shares += cols[i].Share;
                    var unit = (room - held) / shares;
                    var stuck = false;
                    for (var i = 0; i < n; i++)
                        if (some[i] && unit * cols[i].Share < least[i] - 0.001)
                        {
                            (stuck, some[i], w[i]) = (true, false, least[i]);
                            count--;
                        }
                    if (stuck) continue;
                    for (var i = 0; i < n; i++) if (some[i]) w[i] = unit * cols[i].Share;
                    break;
                }
            else if (left > 0 && !IsSet(b.S[Its.JustifyContent]))
            {
                foreach (var c in cols) if (No(c.Max)) count++;
                // A share has no most of its own either, but then we are not here.
                for (var i = 0; i < n; i++) if (No(cols[i].Max)) w[i] += left / count;
            }
            for (var i = 0; i < n; i++) w[i] += gap;
            return w;
        }
        static double Sum(double[] all, int from, int n)
        {
            double sum = 0;
            for (var i = from; i < from + n && i < all.Length; i++) sum += all[i];
            return sum;
        }
        static double Grid(PageBox b, double cw, double ch, double left, double top)
        {
            var plan = Places(b, Tracks(b, cw));
            var w = Columns(b, plan, cw, null);
            var (gap, between) = (GapX(b), b.S.Px(Its.Rows, 0));
            double Room_(in Spot p) => Sum(w, p.Col, p.Wide) - gap;
            double WideFor(in Spot p) => No(p.K.M[1]) || No(p.K.M[3]) || !Fills(How(b, p.K, Its.JustifySelf, Its.JustifyItems)) ? Fit(p.K, Room_(p)) : None;
            foreach (var p in plan.All)
            {
                Edges(p.K, Room_(p));
                Lay(p.K, Room_(p), ch, WideFor(p));
            }
            var leads = new double[plan.Rows];
            var h = new double[plan.Rows];
            for (var i = 0; i < h.Length; i++)
            {
                foreach (var p in plan.All) if (p.Row == i && p.High == 1 && How(b, p.K, Its.AlignSelf, Its.AlignItems) == "baseline") leads[i] = Math.Max(leads[i], Rise(p.K));
                foreach (var p in plan.All) if (p.Row == i && p.High == 1) h[i] = Math.Max(h[i], Highest(p.K, How(b, p.K, Its.AlignSelf, Its.AlignItems), leads[i]));
                h[i] += between;
            }
            foreach (var p in plan.All)
            {
                var more = p.K.H + Or0(p.K.M[0]) + Or0(p.K.M[2]) - (Sum(h, p.Row, p.High) - between);
                if (p.High > 1 && more > 0) for (var i = 0; i < p.High; i++) h[p.Row + i] += more / p.High;
            }
            var used = Math.Max(0, Sum(h, 0, h.Length) - between);
            // What has a `min-height` of its own only gets the room there is, and the rest hangs out of it.
            if (!No(ch))
                for (var j = 0; j < plan.All.Count; j++)
                {
                    var p = plan.All[j];
                    if (used <= ch || p.High > 1 || !(IsSet(p.K.S[Its.MinHeight]) || p.K.S.Scrolls)) continue;
                    var less = Math.Min(used - ch, h[p.Row] - between - Or0(Said(p.K, Its.MinHeight, ch, true)));
                    if (less <= 0) continue;
                    var alone = true;
                    for (var o = 0; o < plan.All.Count; o++) alone &= o == j || plan.All[o].Row != p.Row;
                    if (!alone) continue;
                    h[p.Row] -= less;
                    used -= less;
                }
            if (!No(ch) && ch > used && !IsSet(b.S[Its.AlignContent])) for (var i = 0; i < h.Length; i++) h[i] += (ch - used) / h.Length;
            foreach (var p in plan.All)
            {
                var k = p.K;
                var high = Sum(h, p.Row, p.High) - between;
                var (mt, mb) = (Or0(k.M[0]), Or0(k.M[2]));
                var (al, ju) = (How(b, k, Its.AlignSelf, Its.AlignItems), How(b, k, Its.JustifySelf, Its.JustifyItems));
                var auto = No(k.M[0]) || No(k.M[2]);
                // A picture keeps its shape, unless somebody says otherwise.
                var fills = al == "stretch" || al == "normal" && !k.Art;
                if (!auto && fills && !IsSet(k.S[Its.Height]) && k.H != high - mt - mb) Lay(k, Room_(p), high, WideFor(p), high - mt - mb);
                var (fx, fy) = (Room_(p) - k.W - Sides(k), high - k.H - mt - mb);
                var autoX = No(k.M[1]) ? No(k.M[3]) ? fx / 2 : 0 : No(k.M[3]) ? fx : None;
                var autoY = No(k.M[2]) ? No(k.M[0]) ? fy / 2 : 0 : No(k.M[0]) ? fy : None;
                k.X = left + Sum(w, 0, p.Col) + Or0(k.M[3]) + Or(autoX, ju == "center" ? fx / 2 : Ends(ju) ? fx : 0);
                k.Y = top + Sum(h, 0, p.Row) + mt + Or(autoY, al == "baseline" ? leads[p.Row] - Rise(k) : al == "center" ? fy / 2 : Ends(al) ? fy : 0);
                if (p.Row == 0 && !No(k.First) && No(b.First)) b.First = k.Y + k.First;
            }
            b.Base = b.First;
            return Math.Max(0, Sum(h, 0, h.Length) - between);
        }

        /// A `flex` that goes along the line.
        static double Beside(PageBox b, double cw, double ch, double left, double top)
        {
            var gap = b.S.Px(Its.Columns, 0);
            var from = Take(b);
            var to = items;
            for (var i = from; i < to; i++)
            {
                var k = item[i].K;
                var narrow = Wish(k, false);
                Edges(k, cw);
                var own = Said(k, Its.Width, cw);
                var wants = IsSet(k.S[Its.Basis]) ? k.S.Px(Its.Basis, cw) + (k.S[Its.BoxSizing] == "border-box" ? 0 : Across(k)) : No(own) ? Wish(k, true) : own;
                Edges(k, cw);
                // Never narrower than its longest word, unless the style sheet says so.
                var min = IsSet(k.S[Its.MinWidth]) || k.S[Its.Overflow] == "hidden" ? Or(Said(k, Its.MinWidth, cw), Across(k)) : Math.Min(Or(own, double.PositiveInfinity), narrow);
                ref var it = ref item[i];
                (it.Base, it.Min) = (wants, min);
                it.W = Math.Max(min, Math.Min(Math.Max(wants, Across(k)), Or(Said(k, Its.MaxWidth, cw), double.PositiveInfinity)));
                (it.Grow, it.Shrink) = (k.S.Num(Its.Grow, 0), k.S.Num(Its.Shrink, 1));
            }
            var (rows, last) = (1, from);
            double w = 0;
            var wrap = b.S[Its.Wrap] == "wrap";
            for (var i = from; i < to; i++)
            {
                var more = item[i].W + Sides(item[i].K);
                if (wrap && i > last && w + gap + more > cw + 0.01)
                {
                    rows++;
                    last = i;
                    w = 0;
                }
                w += more + (i > last ? gap : 0);
                item[i].Row = rows - 1;
            }
            var y = top;
            var between = b.S.Px(Its.Rows, 0);
            for (int r = 0, a = from, z; r < rows; r++, a = z)
            {
                for (z = a; z < to && item[z].Row == r;) z++;
                var n = z - a;
                var gaps = gap * Math.Max(0, n - 1);
                var (sides, all) = (0d, 0d);
                for (var i = a; i < z; i++)
                {
                    sides += Sides(item[i].K);
                    all += item[i].W;
                }
                var room = cw - gaps - sides;
                var growing = all < room;
                // Whoever hits the least it may be stays there, and the others share the rest.
                var loose = 0;
                for (var i = a; i < z; i++) if (item[i].Loose = (growing ? item[i].Grow : item[i].Shrink) > 0) loose++;
                for (var t = 0; t <= n && loose > 0; t++)
                {
                    var (sum, share) = (0d, 0d);
                    for (var i = a; i < z; i++)
                    {
                        sum += item[i].Loose ? item[i].Base : item[i].W;
                        if (item[i].Loose) share += growing ? item[i].Grow : item[i].Shrink * item[i].Base;
                    }
                    var free = room - sum;
                    if (share == 0 || No(share)) share = 1;
                    var stuck = false;
                    for (var i = a; i < z; i++)
                    {
                        ref var it = ref item[i];
                        if (!it.Loose) continue;
                        var want = it.Base + free * (growing ? it.Grow : it.Shrink * it.Base) / share;
                        it.W = Math.Max(want, it.Min);
                        if (!(want < it.Min)) continue;
                        it.Loose = false;
                        loose--;
                        stuck = true;
                    }
                    if (!stuck) break;
                }
                for (var i = a; i < z; i++) Lay(item[i].K, cw, ch, item[i].W);
                var (tallest, lead) = (0d, 0d);
                for (var i = a; i < z; i++) if (How(b, item[i].K, Its.AlignSelf, Its.AlignItems) == "baseline") lead = Math.Max(lead, Rise(item[i].K));
                for (var i = a; i < z; i++) tallest = Math.Max(tallest, Highest(item[i].K, How(b, item[i].K, Its.AlignSelf, Its.AlignItems), lead));
                var line = rows == 1 && !No(ch) ? ch : tallest;
                all = 0;
                var autos = 0;
                for (var i = a; i < z; i++)
                {
                    all += item[i].W;
                    autos += (No(item[i].K.M[1]) ? 1 : 0) + (No(item[i].K.M[3]) ? 1 : 0);
                }
                var spare = Math.Max(0, room - all);
                var how = b.S[Its.JustifyContent] ?? "normal";
                var x = left + (how == "center" ? spare / 2 : Ends(how) ? spare : 0);
                if (autos != 0) x = left;
                var extra = how == "space-between" && n > 1 && autos == 0 ? spare / (n - 1) : 0;
                for (var i = a; i < z; i++)
                {
                    var (k, wide) = (item[i].K, item[i].W);
                    var (mt, mb) = (Or0(k.M[0]), Or0(k.M[2]));
                    var al = How(b, k, Its.AlignSelf, Its.AlignItems);
                    if (Fills(al) && !IsSet(k.S[Its.Height]) && k.H != line - mt - mb) Lay(k, cw, ch, wide, line - mt - mb);
                    k.X = x + Or(k.M[3], spare / autos);
                    var free = line - k.H - mt - mb;
                    k.Y = y + mt + (al == "baseline" ? lead - Rise(k) : al == "center" ? free / 2 : Ends(al) ? free : 0);
                    if (!No(k.First) && No(b.First)) b.First = k.Y + k.First;
                    x = k.X + wide + Or(k.M[1], spare / autos) + gap + extra;
                }
                y += line + between;
            }
            b.Base = b.First;
            items = from;
            return to > from ? y - top - between : 0;
        }

        // ---- The whole page ----
        static readonly List<PageBox> later = new List<PageBox>();
        /// From "beside what it is in" to "from the corner of the page", and scrolled.
        static void Settle(PageBox b, double x, double y)
        {
            b.X += x;
            b.Y += y;
            if (b.El != null)
            {
                var room = b.H - b.B[0] - b.B[2];
                var most = b.S.Scrolls ? Math.Max(0, b.Inside + b.P[0] + b.P[2] - room) : 0;
                b.El.ScrollTop = Math.Max(0, Math.Min(most, b.El.ScrollTop));
            }
            var down = b.Y - (b.El?.ScrollTop ?? 0);
            Slide(b, b.X, down);
            foreach (var k in b.Kids)
            {
                if (Away(k))
                {
                    k.X += b.X;
                    k.Y += down;
                    later.Add(k);
                }
                else if (Inline(k) && k.Text == null && k.Display == "inline" && !k.Field && !k.Art) Follow(k, b.X, down);
                else Settle(k, b.X, down);
            }
        }
        /// An element inside a line: its pieces, and whole boxes in it.
        static void Follow(PageBox b, double x, double y)
        {
            for (var i = 0; i < b.Marks.Count; i++)
            {
                var m = b.Marks[i];
                m.X += x;
                m.Y += y;
                b.Marks[i] = m;
            }
            if (b.Marks.Count > 0) (b.X, b.Y, b.W, b.H) = (b.Marks[0].X, b.Marks[0].Y, b.Marks[0].W, b.Marks[0].H);
            foreach (var k in b.Kids)
            {
                if (Away(k))
                {
                    (k.X, k.Y) = (b.X, b.Y);
                    later.Add(k);
                }
                else if (k.Display == "inline" && !k.Field && !k.Art) Follow(k, x, y);
                else if (k.Text == null) Settle(k, x, y);
            }
        }
        static readonly Regex Move = new Regex(@"(\w+)\(([^)]*)\)", RegexOptions.ECMAScript);
        /// What `transform` does to a box, as a canvas counts it; null: nothing.
        internal static Matrix Turned(PageBox b)
        {
            if (!IsSet(b.S[Its.Transform])) return null;
            var (m, n, o, p, q, r) = (1d, 0d, 0d, 1d, b.X + b.W / 2, b.Y + b.H / 2);
            void Put(double a, double c, double d, double e, double x, double y) =>
                (m, n, o, p, q, r) = (m * a + o * c, n * a + p * c, m * d + o * e, n * d + p * e, m * x + o * y + q, n * x + p * y + r);
            double Size(string v, double whole) => Css.Length(v ?? "0", Css.Em(b.S))(whole);
            b.S.Moves ??= Move.Matches(b.S[Its.Transform]).Cast<Match>().Select(x => (x.Groups[1].Value, x.Groups[2].Value, Css.Split(x.Groups[2].Value, ',').ToArray())).ToList();
            foreach (var (name, v, all) in b.S.Moves)
            {
                var (one, two) = (all.Length > 0 ? all[0] : null, all.Length > 1 ? all[1] : null);
                if (name == "rotate")
                {
                    var a = Js.ParseFloat(v) * Math.PI / 180;
                    Put(Math.Cos(a), Math.Sin(a), -Math.Sin(a), Math.Cos(a), 0, 0);
                }
                else if (name == "translateY") Put(1, 0, 0, 1, 0, Size(v, b.H));
                else if (name == "translateX") Put(1, 0, 0, 1, Size(v, b.W), 0);
                else if (name == "translate") Put(1, 0, 0, 1, Size(one, b.W), Size(two, b.H));
                else if (name == "scale") Put(Js.Num(one), 0, 0, Js.Num(two ?? one), 0, 0);
                else Unknown.Add($"transform: {name}");
            }
            Put(1, 0, 0, 1, -b.X - b.W / 2, -b.Y - b.H / 2);
            return new Matrix(m, n, o, p, q, r);
        }
        static void Shove(PageBox b, double dy)
        {
            b.Y += dy;
            for (var i = 0; i < b.Marks.Count; i++)
            {
                var m = b.Marks[i];
                m.Y += dy;
                b.Marks[i] = m;
            }
            Slide(b, 0, dy);
            foreach (var k in b.Kids) Shove(k, dy);
        }
        /// What sticks to an edge of what it scrolls in, but never leaves the box it is in.
        static void Stick(PageBox b)
        {
            if (b.S[Its.Position] == "sticky" && b.Up != null)
            {
                var on = b.Up;
                while (on.Up != null && !on.S.Scrolls) on = on.Up;
                var (from, to) = (on.Y + on.B[0] + on.P[0], on.Y + on.H - on.B[2] - on.P[2]);
                var room = b.Up.Y + b.Up.B[0] + b.Up.P[0];
                if (IsSet(b.S[Its.Bottom]))
                {
                    var by = to - b.S.Px(Its.Bottom, to - from) - (b.Y + b.H);
                    if (by < 0) Shove(b, Math.Max(by, Math.Min(0, room - b.Y)));
                }
                else Unknown.Add("position: sticky, not at the bottom");
            }
            foreach (var k in b.Kids) Stick(k);
        }
        /// Every element hears where it is.
        static void Tell(PageBox b)
        {
            if (b.El != null)
            {
                // An element in more than one line: round all of them.
                var (x, y, e, d) = (b.X, b.Y, b.X + b.W, b.Y + b.H);
                for (var i = 0; i < b.Marks.Count; i++)
                {
                    var m = b.Marks[i];
                    if (i == 0) (x, y, e, d) = (m.X, m.Y, m.X + m.W, m.Y + m.H);
                    else (x, y, e, d) = (Math.Min(x, m.X), Math.Min(y, m.Y), Math.Max(e, m.X + m.W), Math.Max(d, m.Y + m.H));
                }
                b.El.Box = new Place(x, y, e - x, d - y, Turned(b));
                b.El.Laid = b;
            }
            foreach (var k in b.Kids) Tell(k);
        }
        /// Everything in `e`, on a page this big. The boxes of the last time are gone with it.
        public static PageBox Arrange(El e, double wide, double high)
        {
            Doc.Stale = false;
            var last = used;
            used = pieces = lines = order = items = 0;
            later.Clear();
            var top = Grow(e, null);
            // Nothing of an element that is gone stays behind in a box nobody needs now.
            var now = used;
            while (used < last) Make(null, null, null);
            used = now;
            if (top == null) return null;
            Doc.Turn++;
            Lay(top, wide, high, wide, high);
            Settle(top, 0, 0);
            for (var i = 0; i < later.Count; i++)
            {
                var b = later[i];
                // It hangs on the nearest thing that has a `position` or a `transform` of its own.
                var on = top;
                if (b.S[Its.Position] == "absolute")
                    for (var u = b.Up; u != null; u = u.Up)
                        if (IsSet(u.S[Its.Transform]) || !string.IsNullOrEmpty(u.S[Its.Position]) && u.S[Its.Position] != "static")
                        {
                            on = u;
                            break;
                        }
                var (x, y) = (on.X + on.B[3], on.Y + on.B[0]);
                var (w, h) = (on.W - on.B[1] - on.B[3], on.H - on.B[0] - on.B[2]);
                double At(int side, double whole) => IsSet(b.S[side]) ? b.S.Px(side, whole) : None;
                var (t, r, d, l) = (At(Its.Top, h), At(Its.Right, w), At(Its.Bottom, h), At(Its.Left, w));
                Edges(b, w);
                var stretch = !No(l) && !No(r) && !IsSet(b.S[Its.Width]) ? w - l - r - Sides(b) : None;
                var tallness = !No(t) && !No(d) && !IsSet(b.S[Its.Height]) ? h - t - d - Or0(b.M[0]) - Or0(b.M[2]) : None;
                Lay(b, w, h, No(stretch) ? Fit(b, w) : stretch, tallness);
                b.X = !No(l) ? l + Or0(b.M[3]) : !No(r) ? w - r - b.W - Or0(b.M[1]) : b.X - x + Or0(b.M[3]);
                b.Y = !No(t) ? t + Or0(b.M[0]) : !No(d) ? h - d - b.H - Or0(b.M[2]) : b.Y - y + Or0(b.M[0]);
                Settle(b, x, y);
            }
            Stick(top);
            Tell(top);
            return top;
        }
    }
}
