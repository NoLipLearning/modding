using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// Who paints the pictures of the page (Menus/MenuSheet.cs). The lists are the painter's to keep. Words come in one text with
    /// `\u0001` between them.
    public interface IPainter
    {
        /// The font the newspaper is set in on this computer.
        string Paper { get; }
        /// One picture. `more` are new words for the end of its list; `fresh`: the list starts over with them.
        void Picture(double[] orders, string more, bool fresh);
        /// What lies under it, on a sheet of its own with this number. It is only sent when it is another one.
        void Under(int id, double[] orders, string words);
        /// A picture in the page, painted `size` times as large; no orders: it is gone.
        void Art(int id, double[] orders, string words, double size);
        /// Where the films are in the pictures with this number in them, as JSON: `[film, x, y, w, h, and the part you see]`.
        void Places(int id, string places);
    }

    /// Paints what Layout.cs laid out, with the same drawing orders the on-screen display uses, so Unity needs one painter for
    /// both (Hud/Painter.cs). The things a browser draws by itself (a slider, the arrow of a list, the ring round what the keyboard
    /// is on) are drawn here to look like Chrome's (bridge/ui/paint.ts).
    public static class Painting
    {
        public static IPainter Host;
        static readonly Sheet sheet = new Sheet(new Book());
        /// The board everything hangs on, with its wide soft shadows: most of the work, and it hardly ever changes.
        static readonly Sheet board = new Sheet(new Book());
        static Pen ctx = sheet.Pen;
        /// The boxes that are painted on the board: those with only one thing in them, from the page down.
        static readonly List<PageBox> under = new List<PageBox>();
        /// Things in the style sheet that nobody here can paint.
        public static readonly HashSet<string> Unpainted = new HashSet<string>();
        const double Sqrt2 = 1.4142135623730951;

        /// What the painter takes apart of a look, once.
        internal sealed class Dress
        {
            public string[] Radius, Pictures, TextShadow;
            public string[][] Shadows;
            public readonly Dictionary<string, Letters> Spaced = new Dictionary<string, Letters>(StringComparer.Ordinal);
            public int SpacedAt = -1;
        }
        /// A word of which every letter stands by itself: how wide it is up to and with each, and how wide each is.
        internal sealed class Letters { public string[] All; public double[] To, Own; }
        static Dress Of(Look s) => s.Dress ??= new Dress();
        static double Size(string v, Look s, double whole = 0) => Css.Length(v, Css.Em(s))(whole);
        static bool Numeric(string v)
        {
            var i = v.Length > 0 && v[0] == '-' ? 1 : 0;
            return i < v.Length && (v[i] >= '0' && v[i] <= '9' || v[i] == '.');
        }
        /// `Math.hypot`, as a browser's engine does it.
        static double Hypot(double a, double b)
        {
            (a, b) = (Math.Abs(a), Math.Abs(b));
            var most = Math.Max(a, b);
            if (most == 0 || double.IsNaN(most) || double.IsInfinity(most)) return most;
            var one = a / most * (a / most);
            var two = b / most * (b / most);
            return Math.Sqrt(one + two) * most;
        }

        // ---- Colours ----
        /// What `filter` does to the colours of what is being painted now, the innermost first.
        sealed class Tint
        {
            public bool Light;
            public double By;
            public Tint Next;
        }
        static Tint tints;
        static readonly Regex Filters = new Regex(@"^(brightness|saturate|grayscale)\(([\d.]+)\)\z", RegexOptions.ECMAScript);
        /// False: nobody here can do it. A `filter` that does nothing gives none.
        static bool Tinted(string filter, out Tint t)
        {
            t = null;
            if (string.IsNullOrEmpty(filter) || filter == "none") return true;
            var m = Filters.Match(filter);
            if (!m.Success) return false;
            var n = Js.Num(m.Groups[2].Value);
            t = new Tint { Light = m.Groups[1].Value == "brightness", By = m.Groups[1].Value == "grayscale" ? 1 - n : n, Next = tints };
            return true;
        }
        static readonly Dictionary<string, double[]> known = new Dictionary<string, double[]>(StringComparer.Ordinal);
        static readonly Dictionary<string, string> inks = new Dictionary<string, string>(StringComparer.Ordinal);
        static string Ink(string c)
        {
            if (string.IsNullOrEmpty(c) || c == "transparent") return "rgba(0,0,0,0)";
            if (tints == null && inks.TryGetValue(c, out var ink)) return ink;
            var n = Numbers(c);
            if (n == null) return c;
            var (r, g, b) = (n[0], n[1], n[2]);
            for (var t = tints; t != null; t = t.Next)
            {
                if (t.Light) { (r, g, b) = (r * t.By, g * t.By, b * t.By); continue; }
                var grey = 0.213 * r + 0.715 * g + 0.072 * b;
                (r, g, b) = (grey + (r - grey) * t.By, grey + (g - grey) * t.By, grey + (b - grey) * t.By);
            }
            string One(double v) => Js.Str(Math.Max(0, Math.Min(255, Js.Round(v))));
            ink = $"rgba({One(r)},{One(g)},{One(b)},{Js.Str(n[3])})";
            if (tints != null) return ink;
            if (inks.Count > 2000) inks.Clear();
            return inks[c] = ink;
        }
        static readonly Regex Hex = new Regex(@"^#([\da-fA-F]{3,8})\z", RegexOptions.ECMAScript), Rgb = new Regex(@"^rgba?\(([^)]*)\)\z"), Commas = new Regex(@"[\s,/]+");
        /// Red, green, blue and how much of it there is; null: nobody here knows this colour.
        static double[] Numbers(string c)
        {
            if (known.TryGetValue(c, out var n)) return n;
            if (known.Count > 2000) known.Clear();
            return known[c] = Read(c);
        }
        static double[] Read(string c)
        {
            if (Hex.Match(c) is { Success: true } m)
            {
                var hex = m.Groups[1].Value;
                double Two(int i, double or)
                {
                    var s = hex.Length < 6 ? i < hex.Length ? new string(hex[i], 2) : null : i * 2 + 1 < hex.Length ? hex.Substring(i * 2, 2) : null;
                    return s == null ? or : Convert.ToInt32(s, 16);
                }
                return new[] { Two(0, 0), Two(1, 0), Two(2, 0), Two(3, 255) / 255 };
            }
            if (Rgb.Match(c) is { Success: true } all)
            {
                var n = Commas.Split(all.Groups[1].Value).Select(Js.Num).ToArray();
                double At(int i, double or) => i < n.Length ? n[i] : or;
                return new[] { At(0, double.NaN), At(1, double.NaN), At(2, double.NaN), At(3, 1) };
            }
            return c == "transparent" ? new double[] { 0, 0, 0, 0 } : c == "white" ? new double[] { 255, 255, 255, 1 } : c == "black" ? new double[] { 0, 0, 0, 1 } : null;
        }
        static bool Seen(string c) => !string.IsNullOrEmpty(c) && (Numbers(c) is { } n ? n[3] > 0 : true);

        readonly struct Rect
        {
            public readonly double X, Y, W, H;
            public Rect(double x, double y, double w, double h) => (X, Y, W, H) = (x, y, w, h);
        }
        /// How many dots of the screen one step of the page is: edges sit on whole dots, as they do in a browser.
        static double dots = 1;
        static double Snap(double v) => Js.Round(v * dots) / dots;
        static Rect Whole(double x, double y, double w, double h) => new Rect(Snap(x), Snap(y), Snap(x + w) - Snap(x), Snap(y + h) - Snap(y));
        /// The room inside the borders.
        static Rect Inner(PageBox b, in Rect r) => new Rect(r.X + b.B[3], r.Y + b.B[0], r.W - b.B[1] - b.B[3], r.H - b.B[0] - b.B[2]);

        /// Which corners of the box being painted are round, clockwise from the top left; unless it is all of them.
        static readonly bool[] round = new bool[4];
        static bool some;
        static void Shape(in Rect at, double r)
        {
            var (x, y, w, h) = (at.X, at.Y, at.W, at.H);
            if (r > 0 && some)
            {
                double Corner(int i) => round[i] ? Math.Min(Math.Min(r, w / 2), h / 2) : 0;
                var a = Corner(0);
                ctx.MoveTo(x + a, y);
                ctx.ArcTo(x + w, y, x + w, y + h, Corner(1));
                ctx.ArcTo(x + w, y + h, x, y + h, Corner(2));
                ctx.ArcTo(x, y + h, x, y, Corner(3));
                ctx.ArcTo(x, y, x + w, y, a);
                ctx.ClosePath();
            }
            else if (r > 0) ctx.RoundRect(x, y, Math.Max(0, w), Math.Max(0, h), Math.Min(Math.Min(r, w / 2), h / 2));
            else ctx.Rect(x, y, w, h);
        }
        static double Radius(PageBox b)
        {
            var v = b.S[Its.Radius];
            some = false;
            if (string.IsNullOrEmpty(v)) return 0;
            var says = Of(b.S).Radius ??= Css.Four(v);
            var small = Math.Min(b.W, b.H);
            double most = double.NegativeInfinity;
            for (var i = 0; i < 4; i++) most = Math.Max(most, Size(says[i], b.S, small));
            for (var i = 0; i < 4; i++)
            {
                var one = Size(says[i], b.S, small);
                round[i] = one > 0;
                if (one == most) continue;
                some = true;
                if (one != 0) Unpainted.Add($"border-radius: {v}");
            }
            return most;
        }

        // ---- Backgrounds ----
        struct Stop { public string C; public double At; }
        /// A `...-gradient(...)` taken apart. `Shape`: what a round one says before its colours; `Turn` is for a straight one.
        sealed class Runs
        {
            public bool Again, Straight;
            public double Turn = 180;
            public string Shape = "";
            public string[] At = { "50%", "50%" };
            /// Each colour with where it is, which may be nowhere or in more than one place.
            public string[][] Parts;
        }
        static readonly Dictionary<string, Runs> gradients = new Dictionary<string, Runs>(StringComparer.Ordinal);
        static readonly Regex IsGradient = new Regex(@"^(repeating-)?(linear|radial)-gradient\(([\s\S]*)\)\z"), Shaped = new Regex(@"^(circle|ellipse|[\d.]+(%|px)|at )", RegexOptions.ECMAScript),
            Where = new Regex(@"\s*\bat\s+");
        static Runs Gradient(string layer)
        {
            if (gradients.TryGetValue(layer, out var g)) return g;
            if (gradients.Count > 1000) gradients.Clear();
            var m = IsGradient.Match(layer);
            if (!m.Success) return gradients[layer] = null;
            var parts = Css.Split(m.Groups[3].Value, ',');
            g = new Runs { Again = m.Groups[1].Success, Straight = m.Groups[2].Value == "linear" };
            var first = parts[0];
            if (g.Straight)
            {
                if (first.EndsWith("deg", StringComparison.Ordinal)) g.Turn = Js.ParseFloat(first);
                else if (first.StartsWith("to ", StringComparison.Ordinal)) g.Turn = first.Substring(3) switch { "top" => 0, "right" => 90, "left" => 270, _ => 180 };
                else first = null;
            }
            else if (Shaped.IsMatch(first))
            {
                var two = Where.Split(first);
                g.Shape = two[0].Trim();
                if (two.Length > 1 && two[1] != "") g.At = Css.Split(two[1], ' ').Concat(new[] { "50%" }).Take(2).ToArray();
            }
            else first = null;
            if (first != null) parts.RemoveAt(0);
            g.Parts = parts.Select(p => Css.Split(p, ' ').ToArray()).ToArray();
            return gradients[layer] = g;
        }
        /// Colour stops, `line` long: those without a place are spread between the others.
        static List<Stop> StopsOf(string[][] parts, double line, Look s)
        {
            var all = new List<Stop>();
            foreach (var p in parts)
            {
                if (p.Length == 1) all.Add(new Stop { C = p[0], At = double.NaN });
                for (var i = 1; i < p.Length; i++) all.Add(new Stop { C = p[0], At = Size(p[i], s, line) });
            }
            void Put(int i, double at) => all[i] = new Stop { C = all[i].C, At = at };
            if (all.Count > 0 && double.IsNaN(all[0].At)) Put(0, 0);
            if (all.Count > 0 && double.IsNaN(all[all.Count - 1].At)) Put(all.Count - 1, line);
            for (int i = 1, last = 0; i < all.Count; i++)
            {
                if (double.IsNaN(all[i].At)) continue;
                for (var k = last + 1; k < i; k++) Put(k, all[last].At + (all[i].At - all[last].At) * (k - last) / (i - last));
                Put(i, Math.Max(all[i].At, all[last].At));
                last = i;
            }
            // To nothing means to nothing of the same colour; a canvas would go by way of black.
            string before = null;
            for (var i = 0; i < all.Count; i++)
            {
                var c = all[i].C;
                if (c == "transparent")
                {
                    var near = Numbers(before ?? all[i + 1].C) ?? new double[3];
                    all[i] = new Stop { C = $"rgba({Js.Str(near[0])},{Js.Str(near[1])},{Js.Str(near[2])},0)", At = all[i].At };
                }
                before = c;
            }
            return all;
        }
        static void Pour(Gradient g, List<Stop> stops, double line)
        {
            foreach (var s in stops) g.AddColorStop(Math.Max(0, Math.Min(1, s.At / line)), Ink(s.C));
            ctx.FillStyle = g;
        }
        static void Gradient(string layer, PageBox b, in Rect box)
        {
            var g = Gradient(layer);
            if (g == null)
            {
                Unpainted.Add(Js.Head(layer, 40));
                return;
            }
            var (x, y, w, h) = (box.X, box.Y, box.W, box.H);
            if (g.Straight)
            {
                var a = g.Turn * Math.PI / 180;
                var (dx, dy) = (Math.Sin(a), -Math.Cos(a));
                var line = Math.Abs(w * dx) + Math.Abs(h * dy);
                var stops = StopsOf(g.Parts, line, b.S);
                if (g.Again)
                {
                    var (from, to) = (stops[0].At, stops[stops.Count - 1].At);
                    var all = new List<Stop>();
                    for (var n = Math.Floor(-from / (to - from)); from + n * (to - from) < line; n++) foreach (var s in stops) all.Add(new Stop { C = s.C, At = s.At + n * (to - from) });
                    stops = all.Where((s, i) => (i + 1 < all.Count ? all[i + 1].At : 0) >= 0 && (i > 0 ? all[i - 1].At : 0) <= line).ToList();
                }
                var (mx, my) = (x + w / 2, y + h / 2);
                Pour(ctx.CreateLinearGradient(mx - dx * line / 2, my - dy * line / 2, mx + dx * line / 2, my + dy * line / 2), stops, line);
                ctx.Fill();
                return;
            }
            var (cx, cy) = (x + Size(g.At[0], b.S, w), y + Size(g.At[1], b.S, h));
            var (rx, ry) = (Math.Max(cx - x, x + w - cx), Math.Max(cy - y, y + h - cy));
            if (g.Shape != "" && g.Shape[0] != '-' && Numeric(g.Shape))
            {
                var p = Css.Split(g.Shape, ' ');
                (rx, ry) = (Size(p[0], b.S, w), Size(p[p.Count > 1 ? 1 : 0], b.S, h));
            }
            else if (g.Shape.StartsWith("circle", StringComparison.Ordinal)) rx = ry = Hypot(rx, ry);
            else (rx, ry) = (rx * Sqrt2, ry * Sqrt2);
            ctx.Save();
            ctx.Clip();
            ctx.Translate(cx, cy);
            ctx.Scale(1, ry / rx);
            Pour(ctx.CreateRadialGradient(0, 0, 0, 0, 0, rx), StopsOf(g.Parts, rx, b.S), rx);
            ctx.FillRect(x - cx - w, (y - cy - h) * rx / ry, w * 3, h * 3 * rx / ry);
            ctx.Restore();
        }

        static void Background(PageBox b, in Rect box, double r)
        {
            if (Seen(b.S[Its.Ground]))
            {
                ctx.BeginPath();
                Shape(box, r);
                ctx.FillStyle = Ink(b.S[Its.Ground]);
                ctx.Fill();
            }
            var pictures = b.S[Its.Pictures];
            if (string.IsNullOrEmpty(pictures) || pictures == "none") return;
            var inside = Inner(b, box);
            // The first in the list lies on top.
            var all = Of(b.S).Pictures ??= Css.Split(pictures, ',').ToArray();
            for (var i = all.Length - 1; i >= 0; i--)
            {
                ctx.BeginPath();
                Shape(box, r);
                Gradient(all[i], b, inside);
            }
        }
        static readonly Regex Colour = new Regex("^(#|rgb|transparent|white|black)");
        static void Shadows(PageBox b, in Rect box, double r, bool inner)
        {
            var v = b.S[Its.Shadow];
            if (string.IsNullOrEmpty(v) || v == "none") return;
            var says = Of(b.S).Shadows ??= Css.Split(v, ',').Select(one => Css.Split(one, ' ').ToArray()).ToArray();
            for (var i = says.Length - 1; i >= 0; i--)
            {
                var all = says[i];
                if (Array.IndexOf(all, "inset") >= 0 != inner) continue;
                var c = Array.Find(all, x => Colour.IsMatch(x)) ?? b.S[Its.Color];
                var (dx, dy, blur, spread, n) = (0d, 0d, 0d, 0d, 0);
                foreach (var x in all)
                {
                    if (!Numeric(x)) continue;
                    var one = Size(x, b.S);
                    if (n == 0) dx = one;
                    else if (n == 1) dy = one;
                    else if (n == 2) blur = one;
                    else if (n == 3) spread = one;
                    n++;
                }
                var at = inner ? Inner(b, box) : box;
                var far = blur * 2 + Math.Abs(dx) + Math.Abs(dy) + Math.Abs(spread) + 10;
                var around = new Rect(at.X - far, at.Y - far, at.W + far * 2, at.H + far * 2);
                ctx.Save();
                ctx.BeginPath();
                // Only outside the box, or only inside it: a box that is a little see-through does not show its own shadow.
                if (!inner) ctx.Rect(around.X, around.Y, around.W, around.H);
                Shape(at, inner ? Math.Max(0, r - b.B[0]) : r);
                ctx.Clip(true);
                ctx.ShadowColor = Ink(c);
                // These do not follow the page's own scale, neither in a browser nor in the painter.
                ctx.ShadowBlur = blur * scale;
                ctx.ShadowOffsetX = dx * scale;
                ctx.ShadowOffsetY = dy * scale;
                ctx.FillStyle = "#000";
                ctx.BeginPath();
                if (inner)
                {
                    ctx.Rect(around.X, around.Y, around.W, around.H);
                    Shape(new Rect(at.X + spread, at.Y + spread, at.W - spread * 2, at.H - spread * 2), Math.Max(0, r - b.B[0] - spread));
                    ctx.Fill(true);
                }
                else
                {
                    Shape(new Rect(at.X - spread, at.Y - spread, at.W + spread * 2, at.H + spread * 2), r != 0 ? r + spread : 0);
                    ctx.Fill();
                }
                ctx.Restore();
            }
        }
        /// A broken line along each side, with a piece at both ends, in Chrome's measures.
        static void Dashes(PageBox b, in Rect r)
        {
            var (x, y, w, h) = (r.X, r.Y, r.W, r.H);
            for (var i = 0; i < 4; i++)
            {
                var wide = b.B[i];
                if (wide == 0) continue;
                var (p, q, u, v) = i == 0 ? (x, y + wide / 2, x + w, y + wide / 2) : i == 1 ? (x + w - wide / 2, y, x + w - wide / 2, y + h)
                    : i == 2 ? (x, y + h - wide / 2, x + w, y + h - wide / 2) : (x + wide / 2, y, x + wide / 2, y + h);
                var length = Hypot(u - p, v - q);
                var dash = wide * (wide >= 3 ? 2 : 3);
                var least = Math.Floor((length + dash) / (dash * 2));
                var (more, less) = ((length - least * dash) / (least - 1), (length - (least + 1) * dash) / least);
                ctx.SetLineDash(dash, less <= 0 || Math.Abs(more - dash) < Math.Abs(less - dash) ? more : less);
                ctx.LineWidth = wide;
                ctx.StrokeStyle = Ink(b.S[Its.BorderColor[i]]);
                ctx.BeginPath();
                ctx.MoveTo(p, q);
                ctx.LineTo(u, v);
                ctx.Stroke();
            }
            ctx.SetLineDash();
        }
        static void Border(PageBox b, in Rect r, double radius)
        {
            var (t, e, d, l) = (b.B[0], b.B[1], b.B[2], b.B[3]);
            if (t == 0 && e == 0 && d == 0 && l == 0) return;
            var most = Math.Max(Math.Max(Math.Max(t, e), d), l);
            var (first, ink, kind) = (true, "", "");
            var (oneInk, oneKind, odd) = (true, true, false);
            for (var i = 0; i < 4; i++)
            {
                if (b.B[i] == 0) continue;
                var (c, k) = (b.S[Its.BorderColor[i]], b.S[Its.BorderStyle[i]]);
                if (first) (first, ink, kind) = (false, c, k);
                oneInk &= c == ink;
                oneKind &= k == kind;
                // Two thin lines need three dots; with less, a browser draws one as well.
                odd |= !(k == "solid" || k == "double" && most < 3);
            }
            if (oneKind && kind == "dashed") { Dashes(b, r); return; }
            if (odd) Unpainted.Add("a border that is not solid");
            var (x, y, w, h) = (r.X, r.Y, r.W, r.H);
            if (oneInk)
            {
                if (!Seen(ink)) return;
                ctx.BeginPath();
                Shape(r, radius);
                if (w - l - e > 0 && h - t - d > 0) Shape(new Rect(x + l, y + t, w - l - e, h - t - d), Math.Max(0, radius - Math.Min(Math.Min(Math.Min(t, e), d), l)));
                ctx.FillStyle = Ink(ink);
                ctx.Fill(true);
                return;
            }
            for (var i = 0; i < 4; i++)
            {
                if (b.B[i] == 0) continue;
                ctx.FillStyle = Ink(b.S[Its.BorderColor[i]]);
                if (i == 0) ctx.FillRect(x, y, w, t);
                else if (i == 1) ctx.FillRect(x + w - e, y, e, h);
                else if (i == 2) ctx.FillRect(x, y + h - d, w, d);
                else ctx.FillRect(x, y, l, h);
            }
        }

        // ---- Pictures ----
        /// What Unity was sent last, by number, and whether that is in this picture.
        sealed class Sent
        {
            public int Id;
            public double Size;
            public string Tint;
            public double[] Orders;
            public bool Used;
        }
        static readonly List<Sent> sent = new List<Sent>();
        internal static bool Same(List<double> a, double[] b)
        {
            if (b == null || a.Count != b.Length) return false;
            for (var i = 0; i < b.Length; i++) if (!a[i].Equals(b[i]) && a[i] != b[i]) return false;
            return true;
        }
        static void Hang(Sheet c, double x, double y, double w, double h, double size = 1)
        {
            if (c.Orders.Count == 0) return;
            var was = sent.Find(s => s.Id == c.Id);
            if (was == null) sent.Add(was = new Sent { Id = c.Id });
            was.Used = true;
            var tint = tints != null ? Ink("#c84") : "";
            if (was.Size != size || was.Tint != tint || !Same(c.Orders, was.Orders))
            {
                (was.Size, was.Tint, was.Orders) = (size, tint, c.Orders.ToArray());
                // Its own words, by the numbers it knows them by; those of the 3D's signs in between are left empty.
                var book = c.Book.List;
                var most = -1;
                foreach (var n in was.Orders) if (n > most && n < book.Count && n == Math.Floor(n)) most = (int)n;
                var words = new string[most + 1];
                foreach (var n in was.Orders)
                    // Colours are the only words that a filter changes.
                    if (n >= 0 && n <= most && n == Math.Floor(n)) words[(int)n] ??= tints != null && Numbers(book[(int)n]) != null ? Ink(book[(int)n]) : book[(int)n];
                Host.Art(c.Id, (double[])was.Orders.Clone(), string.Join("\u0001", words), size);
                hung++;
            }
            ctx.DrawImage(c, x, y, w, h);
        }

        /// Where the films are in this picture, in parts of the whole; what is cut off around them now; and that for Unity.
        static readonly List<double[]> places = new List<double[]>();
        static readonly List<Rect> cuts = new List<Rect>();
        static string placed = "[]";
        static int place = 1;
        static double sheetW = 1, sheetH = 1;
        /// The page is left open here: the film is behind it.
        static void Open(Film e, PageBox b, in Rect at)
        {
            if (e.Roll == 0 || ctx.GlobalAlpha == 0) return;
            var (x, y, w, h) = (at.X, at.Y, at.W, at.H);
            var (l, t, r, d) = (x, y, x + w, y + h);
            foreach (var c in cuts) (l, t, r, d) = (Math.Max(l, c.X), Math.Max(t, c.Y), Math.Min(r, c.X + c.W), Math.Min(d, c.Y + c.H));
            if (r <= l || d <= t) return;
            ctx.Save();
            ctx.BeginPath();
            Shape(at, Radius(b));
            ctx.Clip();
            ctx.ClearRect(x, y, w, h);
            ctx.Restore();
            double Part(double v, double whole) => Js.Round(v / whole * 1e6) / 1e6;
            places.Add(new[]
            {
                e.Roll, Part(x, sheetW), Part(y, sheetH), Part(w, sheetW), Part(h, sheetH), Part(l, sheetW), Part(t, sheetH), Part(r - l, sheetW), Part(d - t, sheetH),
            });
        }

        /// A picture from a file, as large as `object-fit` makes it.
        static void Photo(Still e, PageBox b, in Rect at)
        {
            if (e.NaturalWidth == 0) return;
            var (x, y, w, h) = (at.X, at.Y, at.W, at.H);
            var (byW, byH) = (w / e.NaturalWidth, h / e.NaturalHeight);
            var fit = b.S[Its.Fit];
            var k = fit == "cover" ? Math.Max(byW, byH) : fit == "contain" ? Math.Min(byW, byH) : 0;
            var (pw, ph) = k != 0 ? (e.NaturalWidth * k, e.NaturalHeight * k) : (w, h);
            ctx.Save();
            ctx.BeginPath();
            Shape(at, Radius(b));
            ctx.Clip();
            Hang(e.Sheet, x + (w - pw) / 2, y + (h - ph) / 2, pw, ph);
            ctx.Restore();
        }
        static readonly Regex Steps = new Regex("([a-zA-Z])([^a-zA-Z]*)"), Figure = new Regex(@"-?[\d.]+", RegexOptions.ECMAScript),
            Drop = new Regex(@"^drop-shadow\((\S+) (\S+) (\S+) (.+)\)\z");
        static readonly Dictionary<string, (string name, double[] n)[]> paths = new Dictionary<string, (string, double[])[]>(StringComparer.Ordinal);
        /// The lines of an `svg`: only `path`, with the few letters the game writes in one.
        static void LineArt(El e, PageBox b, in Rect at)
        {
            var (x, y, w, h) = (at.X, at.Y, at.W, at.H);
            var view = Commas.Split(e.GetAttribute("viewBox") ?? "").Where(v => v != "").Select(Js.Num).ToArray();
            double View(int i, double or) => i < view.Length ? view[i] : or;
            var (vx, vy, vw, vh) = (View(0, 0), View(1, 0), View(2, w), View(3, h));
            var k = Math.Min(w / vw, h / vh);
            ctx.Save();
            ctx.Translate(x + (w - vw * k) / 2 - vx * k, y + (h - vh * k) / 2 - vy * k);
            ctx.Scale(k, k);
            foreach (var p in e.Children)
            {
                var s = Css.Of(p, b.S);
                if (p.Tag != "path" || s == null)
                {
                    Unpainted.Add($"svg: {p.Tag}");
                    continue;
                }
                ctx.BeginPath();
                var way = p.GetAttribute("d") ?? "";
                if (!paths.TryGetValue(way, out var steps))
                {
                    if (paths.Count > 500) paths.Clear();
                    paths[way] = steps = Steps.Matches(way).Cast<Match>()
                        .Select(m => (m.Groups[1].Value, Figure.Matches(m.Groups[2].Value).Cast<Match>().Select(f => Js.Num(f.Value)).ToArray())).ToArray();
                }
                foreach (var (name, n) in steps)
                {
                    double N(int i) => i < n.Length ? n[i] : double.NaN;
                    if (name == "M") ctx.MoveTo(N(0), N(1));
                    else if (name == "L") ctx.LineTo(N(0), N(1));
                    else if (name == "Q") ctx.QuadraticCurveTo(N(0), N(1), N(2), N(3));
                    else if (name == "C") ctx.Put(Order.bezierCurveTo, n);
                    else if (name == "Z" || name == "z") ctx.ClosePath();
                    else Unpainted.Add($"svg path: {name}");
                }
                ctx.Save();
                if (Drop.Match(s[Its.Filter] ?? "") is { Success: true } shade)
                {
                    ctx.ShadowColor = Ink(shade.Groups[4].Value);
                    // Here a filter counts its blur twice as wide as a shadow of a box does.
                    ctx.ShadowBlur = Size(shade.Groups[3].Value, s) * 2 * scale;
                    ctx.ShadowOffsetX = Size(shade.Groups[1].Value, s) * scale;
                    ctx.ShadowOffsetY = Size(shade.Groups[2].Value, s) * scale;
                }
                if (!string.IsNullOrEmpty(s[Its.Fill]) && s[Its.Fill] != "none")
                {
                    ctx.FillStyle = Ink(s[Its.Fill]);
                    ctx.Fill();
                }
                if (!string.IsNullOrEmpty(s[Its.Stroke]) && s[Its.Stroke] != "none")
                {
                    ctx.StrokeStyle = Ink(s[Its.Stroke]);
                    ctx.LineWidth = Js.ParseFloat(s[Its.StrokeWidth] ?? "1");
                    ctx.LineCap = s[Its.StrokeCap] ?? "butt";
                    ctx.Stroke();
                }
                ctx.Restore();
            }
            ctx.Restore();
        }

        // ---- Words ----
        static void Write(string text, Look s, double x, double y)
        {
            var c = s[Its.Color];
            var shade = s[Its.TextShadow];
            if (string.IsNullOrEmpty(shade) || shade == "none")
            {
                Put(text, s, x, y, c);
                return;
            }
            ctx.Save();
            var all = Of(s).TextShadow ??= Css.Split(Css.Split(shade, ',')[0], ' ').ToArray();
            var (dx, dy, blur, n) = (0d, 0d, 0d, 0);
            string ink = null;
            foreach (var v in all)
            {
                if (!Numeric(v))
                {
                    ink ??= v;
                    continue;
                }
                if (n == 0) dx = Size(v, s);
                else if (n == 1) dy = Size(v, s);
                else if (n == 2) blur = Size(v, s);
                n++;
            }
            ctx.ShadowColor = Ink(ink ?? c);
            ctx.ShadowBlur = blur * scale;
            ctx.ShadowOffsetX = dx * scale;
            ctx.ShadowOffsetY = dy * scale;
            Put(text, s, x, y, c);
            ctx.Restore();
        }
        static readonly double Slant = Math.Tan(14 * Math.PI / 180);
        /// One at a time, each where it would stand in the whole word.
        static Letters Spaced(string text, Look s)
        {
            var d = Of(s);
            if (d.SpacedAt != Layout.Rulers || d.Spaced.Count > 100) d.Spaced.Clear();
            d.SpacedAt = Layout.Rulers;
            if (d.Spaced.TryGetValue(text, out var l)) return l;
            var all = new List<string>();
            for (var i = 0; i < text.Length; i++)
            {
                var two = char.IsHighSurrogate(text[i]) && i + 1 < text.Length && char.IsLowSurrogate(text[i + 1]);
                all.Add(text.Substring(i, two ? 2 : 1));
                if (two) i++;
            }
            l = new Letters { All = all.ToArray(), To = new double[all.Count], Own = new double[all.Count] };
            var to = 0;
            for (var i = 0; i < all.Count; i++)
            {
                to += all[i].Length;
                if (all[i] == " ") continue;
                l.To[i] = Layout.Ruler(s.Font, text.Substring(0, to));
                l.Own[i] = Layout.Ruler(s.Font, all[i]);
            }
            return d.Spaced[text] = l;
        }
        static void Put(string text, Look s, double x, double y, string c)
        {
            ctx.Font = s.Font;
            ctx.FillStyle = Ink(c);
            var line = Snap(y);
            if (s.Pushed)
            {
                // As far over as Chrome pushes a font that has no italics.
                ctx.Save();
                ctx.Transform(1, 0, -Slant, 1, line * Slant, 0);
                Put(text, s.With(Its.FontStyle, "normal"), x, y, c);
                ctx.Restore();
                return;
            }
            var gap = s.Gap;
            if (Layout.Even(text, s))
            {
                // Digits that are all as wide as each other, each in the middle of its place.
                for (var i = 0; i < text.Length;)
                {
                    var from = i++;
                    if (!char.IsDigit(text[from]) || text[from] > '9') while (i < text.Length && !(text[i] >= '0' && text[i] <= '9')) i++;
                    var t = text.Substring(from, i - from);
                    var room = Layout.Wide(t, s);
                    ctx.FillText(t, x + (room - Layout.Ruler(s.Font, t)) / 2, line);
                    x += room;
                }
            }
            else if (gap == 0 || double.IsNaN(gap)) ctx.FillText(text, x, line);
            else
            {
                var l = Spaced(text, s);
                for (var i = 0; i < l.All.Length; i++) if (l.All[i] != " ") ctx.FillText(l.All[i], x + l.To[i] - l.Own[i] + gap * i, line);
            }
            if (s[Its.Decoration]?.Contains("underline") != true) return;
            ctx.FillStyle = Ink(c);
            var em = Css.Em(s);
            ctx.FillRect(Snap(x), line + Math.Max(1, Js.Round(em * 0.1)), Snap(Layout.Wide(text, s)), Math.Max(1, Js.Round(em / 18)));
        }

        // ---- What a browser draws by itself ----
        /// Where the typing goes on, in the field that has the keyboard: letters from the start.
        public static class Caret { public static int At; public static bool Shown = true; }
        internal static string From(string s, int i) => i >= s.Length ? "" : s.Substring(Math.Max(0, i));
        /// What stands in an empty field, or what was typed in it.
        static Look Typed(El e, Look s) => e.Value != "" ? s : s.With(Its.Color, Css.Of(e, s, "placeholder")?[Its.Color] ?? "#757575");
        static void Input(PageBox b, in Rect at)
        {
            var e = b.El;
            var (up, down, _) = Layout.Tall(b.S);
            var (x, w) = (at.X + b.B[3] + b.P[3], at.W - b.B[1] - b.B[3] - b.P[1] - b.P[3]);
            var (y, h) = (at.Y + b.B[0] + b.P[0], at.H - b.B[0] - b.B[2] - b.P[0] - b.P[2]);
            var line = y + (h - up - down) / 2 + up;
            var typed = Layout.Spoken(e.Value, b.S);
            var s = Typed(e, b.S);
            var text = typed != "" ? typed : Layout.Spoken(e.Placeholder, b.S);
            var full = Layout.Wide(text, b.S);
            var mid = b.S[Its.TextAlign] == "center";
            var from = x + (mid ? Math.Max(0, (w - full) / 2) : 0);
            var has = Doc.Focus == e;
            var on = has ? Layout.Wide(Js.Head(typed, Caret.At), b.S) : 0;
            // A long name slides along under the place where you type.
            if (has && on > w) from -= on - w + 1;
            ctx.Save();
            ctx.BeginPath();
            ctx.Rect(x, at.Y, w + 1, at.H);
            ctx.Clip();
            Write(text, s, from, line);
            if (has && Caret.Shown)
            {
                ctx.FillStyle = Ink(b.S[Its.Color]);
                ctx.FillRect(Snap(typed != "" || !mid ? from + on : x + w / 2), Snap(line - up), Math.Max(1 / dots, 1), up + down);
            }
            ctx.Restore();
        }
        static void Choice(PageBox b, in Rect at)
        {
            var (x, y, w, h) = (at.X, at.Y, at.W, at.H);
            var (up, down, _) = Layout.Tall(b.S);
            var value = b.El.Value;
            var o = b.El.Options.Find(k => k.Value == value);
            var left = x + b.B[3] + b.P[3] + 4;
            ctx.Save();
            ctx.BeginPath();
            ctx.Rect(left, y, w - (left - x) - 20, h);
            ctx.Clip();
            Write(string.Join(" ", (o?.TextContent ?? "").Split((char[])null, StringSplitOptions.RemoveEmptyEntries)), b.S, left, y + (h - up - down) / 2 + up);
            ctx.Restore();
            // The arrow.
            var (cx, cy) = (x + w - b.B[1] - 9, y + h / 2);
            ctx.StrokeStyle = Ink(b.S[Its.Color]);
            ctx.LineWidth = 2;
            ctx.BeginPath();
            ctx.MoveTo(cx - 4, cy - 2);
            ctx.LineTo(cx, cy + 2);
            ctx.LineTo(cx + 4, cy - 2);
            ctx.Stroke();
        }
        public const double Thumb = 16;
        internal static double Or(string s, double or) => string.IsNullOrEmpty(s) ? or : Js.Num(s);
        static void Slider(PageBox b, in Rect at)
        {
            var (x, w) = (at.X + 1, at.W - 2);
            var e = b.El;
            var (min, max) = (Or(e.Min, 0), Or(e.Max, 100));
            var whole = max - min;
            var part = Math.Max(0, Math.Min(1, (Js.Num(e.Value) - min) / (whole == 0 || double.IsNaN(whole) ? 1 : whole)));
            var on = x + Thumb / 2 + part * (w - Thumb);
            var mid = at.Y + at.H / 2;
            var c = e.Disabled ? "#5b5b5b" : b.S[Its.Accent] ?? "#99c8ff";
            void Line(double from, double to, string ink)
            {
                ctx.BeginPath();
                Shape(new Rect(from, mid - 4, to - from, 8), 4);
                ctx.FillStyle = Ink(ink);
                ctx.Fill();
            }
            Line(x, x + w, "#3b3b3b");
            ctx.BeginPath();
            Shape(new Rect(x + 0.5, mid - 3.5, w - 1, 7), 3.5);
            ctx.StrokeStyle = "#858585";
            ctx.LineWidth = 1;
            ctx.Stroke();
            Line(x, on, c);
            ctx.BeginPath();
            ctx.Arc(on, mid, Thumb / 2, 0, Math.PI * 2);
            ctx.FillStyle = Ink(c);
            ctx.Fill();
        }
        /// A box to tick, or one of the round ones.
        static void Tick(PageBox b, in Rect at)
        {
            if (b.S[Its.Appearance] == "none") return;
            var (x, y, w, h) = (at.X, at.Y, at.W, at.H);
            var e = b.El;
            var (radio, on) = (e.Type == "radio", e.Checked);
            var c = e.Disabled ? "#5b5b5b" : b.S[Its.Accent] ?? "#99c8ff";
            var r = radio ? w / 2 : 2.5;
            ctx.BeginPath();
            Shape(at, r);
            ctx.FillStyle = Ink(on && !radio ? c : "#3b3b3b");
            ctx.Fill();
            if (!on || radio)
            {
                ctx.BeginPath();
                Shape(new Rect(x + 0.5, y + 0.5, w - 1, h - 1), r - 0.5);
                ctx.LineWidth = 1;
                ctx.StrokeStyle = Ink(on ? c : "#858585");
                ctx.Stroke();
            }
            if (!on) return;
            ctx.BeginPath();
            if (radio)
            {
                ctx.Arc(x + w / 2, y + h / 2, w * 0.3, 0, Math.PI * 2);
                ctx.FillStyle = Ink(c);
                ctx.Fill();
                return;
            }
            ctx.MoveTo(x + w * 0.22, y + h * 0.52);
            ctx.LineTo(x + w * 0.42, y + h * 0.72);
            ctx.LineTo(x + w * 0.79, y + h * 0.27);
            ctx.LineWidth = w * 0.15;
            ctx.StrokeStyle = "#3b3b3b";
            ctx.Stroke();
        }
        static string TrimEnd(string s)
        {
            var n = s.Length;
            while (n > 0 && Layout.White(s[n - 1])) n--;
            return s.Substring(0, n);
        }
        /// A field with more than one line.
        static void Area(PageBox b, in Rect at)
        {
            var (x, y, w, h) = (at.X, at.Y, at.W, at.H);
            var e = b.El;
            var (up, down, _) = Layout.Tall(b.S);
            var says = b.S[Its.LineHeight];
            var lh = says == "normal" ? up + down : Js.Num(says) * Css.Em(b.S);
            if (lh == 0 || double.IsNaN(lh)) lh = up + down;
            var room = w - b.B[1] - b.B[3] - b.P[1] - b.P[3];
            var left = x + b.B[3] + b.P[3];
            var has = Doc.Focus == e;
            var value = e.Value;
            var s = Typed(e, b.S);
            // Each line with where it starts in the whole text.
            var lines = new List<(string text, int at)>();
            var from = 0;
            foreach (var para in (value != "" ? value : e.Placeholder).Split('\n'))
            {
                var (start, end) = (0, 0);
                while (end < para.Length)
                {
                    // One word and the blanks behind it.
                    var next = end;
                    while (next < para.Length && !Layout.White(para[next])) next++;
                    while (next < para.Length && Layout.White(para[next])) next++;
                    if (end > start && Layout.Wide(TrimEnd(para.Substring(start, next - start)), b.S) > room)
                    {
                        lines.Add((para.Substring(start, end - start), from + start));
                        start = end;
                    }
                    end = next;
                }
                lines.Add((para.Substring(start), from + start));
                from += para.Length + 1;
            }
            var on = has ? lines.Count(l => l.at <= Caret.At) - 1 : 0;
            var high = h - b.B[0] - b.B[2] - b.P[0] - b.P[2];
            var over = Math.Max(0, (on + 1) * lh - high);
            ctx.Save();
            ctx.BeginPath();
            ctx.Rect(x, y + b.B[0], w, h - b.B[0] - b.B[2]);
            ctx.Clip();
            for (var i = 0; i < lines.Count; i++)
            {
                var (text, begins) = lines[i];
                var line = y + b.B[0] + b.P[0] + i * lh + (lh - up - down) / 2 + up - over;
                Write(text, s, left, line);
                if (!has || i != on || !Caret.Shown) continue;
                ctx.FillStyle = Ink(b.S[Its.Color]);
                var typed = value != "" ? Layout.Wide(Js.Head(text, Caret.At - begins), b.S) : 0;
                ctx.FillRect(Snap(left + typed), Snap(line - up), Math.Max(1 / dots, 1), up + down);
            }
            ctx.Restore();
        }
        static double Or(double v, double or) => double.IsNaN(v) ? or : v;
        /// The number before a line of a list, or the little dot.
        static void Marker(PageBox b)
        {
            var kind = b.S[Its.Marker];
            var line = b.Y + Or(b.First, Or(b.Base, Layout.Tall(b.S).up));
            if (kind == "decimal")
            {
                var n = 0;
                if (b.Up?.El != null)
                    foreach (var e in b.Up.El.Children)
                    {
                        if (e.Tag == "li") n++;
                        if (e == b.El) break;
                    }
                var text = $"{Js.Str(n)}. ";
                var s = b.S.With(Its.Digits, "tabular-nums");
                Write(text, s, b.X - Layout.Wide(text, s), line);
            }
            if (kind != "disc") return;
            // As big, and as far from the words, as Chrome makes it.
            var up = Js.Round(Layout.Tall(b.S).up);
            var far = Math.Floor(up * 2 / 3);
            var size = Math.Floor((far + 1) / 2);
            ctx.BeginPath();
            ctx.Arc(b.X - far - 8 + size / 2, line - up + Math.Floor(3 * (up - far) / 2) + size / 2, size / 2, 0, Math.PI * 2);
            ctx.FillStyle = Ink(b.S[Its.Color]);
            ctx.Fill();
        }
        /// The arrow of `summary`. It stands in the line, so Layout.cs leaves this much room for it.
        static void Arrow(PageBox b)
        {
            if (b.Runs.Count == 0) return;
            var size = Css.Em(b.S) * 0.66;
            var x = b.Runs[0].X - Css.Em(b.S) * Layout.Arrow;
            var y = b.Runs[0].Y - Layout.Tall(b.S).up / 2 - size / 2 + 3;
            ctx.FillStyle = Ink(b.S[Its.Color]);
            ctx.BeginPath();
            if (b.S[Its.Marker] == "disclosure-open")
            {
                ctx.MoveTo(x, y + size * 0.07);
                ctx.LineTo(x + size, y + size * 0.07);
                ctx.LineTo(x + size / 2, y + size * 0.93);
            }
            else
            {
                ctx.MoveTo(x + size * 0.07, y);
                ctx.LineTo(x + size * 0.93, y + size / 2);
                ctx.LineTo(x + size * 0.07, y + size);
            }
            ctx.ClosePath();
            ctx.Fill();
        }

        // ---- One box, and everything in it ----
        /// What was lifted out of the page in `b`, the lowest `z-index` first; the same ones in the order of the page. Null: nothing.
        internal static List<PageBox> Lifted(PageBox b)
        {
            List<PageBox> all = null;
            foreach (var k in b.Kids)
            {
                if (!k.S.Lifted) continue;
                all ??= new List<PageBox>();
                var i = all.Count;
                while (i > 0 && all[i - 1].S.Layer > k.S.Layer) i--;
                all.Insert(i, k);
            }
            return all;
        }
        static double scale = 1;
        static void Clothe(PageBox b, double x, double y, double w, double h)
        {
            if (ctx == sheet.Pen && b.OnBoard) return;
            var box = Whole(x, y, w, h);
            var r = Radius(b);
            Shadows(b, box, r, false);
            Background(b, box, r);
            Shadows(b, box, r, true);
            Border(b, box, r);
        }
        static void One(PageBox b)
        {
            if (b.Text != null || b.S[Its.Visibility] == "hidden") return;
            var (alpha, tint) = (ctx.GlobalAlpha, tints);
            var moved = Layout.Turned(b);
            if (moved != null)
            {
                ctx.Save();
                ctx.Transform(moved.A, moved.B, moved.C, moved.D, moved.E, moved.F);
            }
            if (!string.IsNullOrEmpty(b.S[Its.Opacity])) ctx.GlobalAlpha = alpha * Js.Num(b.S[Its.Opacity]);
            if (!Tinted(b.S[Its.Filter], out var own)) Unpainted.Add($"filter: {b.S[Its.Filter]}");
            else if (own != null) tints = own;
            var (e, tag) = (b.El, b.El?.Tag);
            // What lies behind a menu is the game, not the page.
            var behind = tag == "html" || tag == "body";
            if (b.Marks.Count > 0) foreach (var m in b.Marks) Clothe(b, m.X, m.Y, m.W, m.H);
            else if (!behind && (b.Display != "inline" || b.Field || b.Art)) Clothe(b, b.X, b.Y, b.W, b.H);
            var box = Whole(b.X, b.Y, b.W, b.H);
            if (e is Film film) Open(film, b, box);
            else if (e is Art art) Hang(art.Sheet, box.X, box.Y, box.W, box.H);
            else if (e is Still still) Photo(still, b, box);
            else if (tag == "svg") LineArt(e, b, box);
            else if (tag == "textarea") Area(b, box);
            else if (tag == "input")
            {
                var type = e.Type;
                if (type == "range") Slider(b, box);
                else if (type == "checkbox" || type == "radio") Tick(b, box);
                else if (type != "file") Input(b, box);
            }
            else if (tag == "select") Choice(b, box);
            else if (tag == "summary") Arrow(b);
            else if (tag == "li" && b.Display == "list-item") Marker(b);
            var cut = b.S.Cuts;
            if (cut)
            {
                ctx.Save();
                ctx.BeginPath();
                Shape(Inner(b, box), Math.Max(0, Radius(b) - b.B[0]));
                ctx.Clip();
                cuts.Add(box);
            }
            // First what lies in the page, then the words, and on top what was lifted out of it.
            foreach (var k in b.Kids) if (!k.S.Lifted) One(k);
            var full = ctx.GlobalAlpha;
            foreach (var r in b.Runs)
            {
                // An element in the line may be fainter than the line.
                double faint = 1;
                for (var u = r.Box; u != null && u != b; u = u.Up) faint *= u.S.Num(Its.Opacity, 1);
                if (faint != 1) ctx.GlobalAlpha = full * faint;
                Write(r.Text, r.S, r.X, r.Y);
                if (faint != 1) ctx.GlobalAlpha = full;
            }
            if (Lifted(b) is { } lifted) foreach (var k in lifted) One(k);
            if (cut)
            {
                cuts.RemoveAt(cuts.Count - 1);
                ctx.Restore();
                if (b.S.Scrolls) Bar(b, box);
            }
            if (Doc.Ring && e != null && Doc.Focus == e) Ring(b, box);
            if (moved != null) ctx.Restore();
            ctx.GlobalAlpha = alpha;
            tints = tint;
        }
        /// A thin bar at the side of something that is longer than it can show.
        static void Bar(PageBox b, in Rect at)
        {
            var all = b.Inside + b.P[0] + b.P[2];
            var room = at.H - b.B[0] - b.B[2];
            if (all <= room + 1) return;
            var tall = Math.Max(30, room * room / all);
            var on = (b.El?.ScrollTop ?? 0) / (all - room) * (room - tall);
            ctx.BeginPath();
            Shape(new Rect(at.X + at.W - b.B[1] - 10, at.Y + b.B[0] + on + 2, 7, tall - 4), 3.5);
            ctx.FillStyle = "rgba(233,235,240,0.35)";
            ctx.Fill();
        }
        static void Ring(PageBox b, in Rect at)
        {
            var own = b.S[Its.OutlineStyle];
            if (own == "none") return;
            var says = !string.IsNullOrEmpty(own);
            var wide = says ? Js.ParseFloat(b.S[Its.OutlineWidth]) : 2;
            var off = says ? b.S.Px(Its.OutlineOffset, 0) : 0;
            ctx.BeginPath();
            var o = off + wide / 2;
            var r = Radius(b) + o;
            Shape(new Rect(at.X - o, at.Y - o, at.W + o * 2, at.H + o * 2), r);
            ctx.StrokeStyle = Ink(says ? b.S[Its.OutlineColor] : "#fff");
            ctx.LineWidth = wide;
            ctx.Stroke();
        }

        static int told, boards, hung;
        static bool asked, fresh = true;
        static double boardSharp;
        static double[] boardOrders;
        static string boardWords;
        static void Start(Sheet on, double w, double h, double zoom)
        {
            if (on.Width != w || on.Height != h)
            {
                on.Width = w;
                on.Height = h;
            }
            ctx = on.Pen;
            ctx.SetTransform(1, 0, 0, 1, 0, 0);
            ctx.GlobalAlpha = 1;
            ctx.TextBaseline = "alphabetic";
            ctx.TextAlign = "left";
            ctx.ClearRect(0, 0, w, h);
            ctx.Save();
            ctx.Scale(zoom, zoom);
        }
        static string Words(List<string> list, int from) => from == 0 ? string.Join("\u0001", list) : string.Join("\u0001", list.Skip(from));
        /// Is there anything on it, and not only its size?
        static bool Shows(List<double> orders)
        {
            for (var i = 0; i + 1 < orders.Count; i += 2 + (int)orders[i + 1])
                if ((Order)(int)orders[i] is Order.fill or Order.stroke or Order.fillRect or Order.strokeRect or Order.fillText or Order.strokeText or Order.drawImage or Order.putImageData) return true;
            return false;
        }
        /// One picture of `top`, on a page of `w` by `h`; null: an empty one. `zoom`: the size of the menus; `sharp`: dots of the
        /// screen for each step of the page. `below`: the on-screen display, when it is seen behind the page.
        public static void Draw(PageBox top, double w, double h, double zoom, double sharp, Sheet below = null)
        {
            if (Host == null) return;
            if (!asked)
            {
                asked = true;
                if (Host.Paper != "Georgia") Layout.Times();
            }
            scale = zoom;
            dots = zoom * sharp;
            foreach (var b in under) b.OnBoard = false;
            under.Clear();
            for (var b = top; b != null && string.IsNullOrEmpty(b.S[Its.Transform]) && string.IsNullOrEmpty(b.S[Its.Opacity]) && string.IsNullOrEmpty(b.S[Its.Filter]);)
            {
                under.Add(b);
                b.OnBoard = true;
                PageBox only = null;
                var n = 0;
                foreach (var k in b.Kids)
                {
                    if (k.Text != null || k.El != null && k.El.ClassList.Contains("pickList")) continue;
                    only = k;
                    n++;
                }
                b = n == 1 ? only : null;
            }
            board.Book.Empty();
            Start(board, w, h, zoom);
            foreach (var b in under) if (b.El?.Tag != "html" && b.El?.Tag != "body") Clothe(b, b.X, b.Y, b.W, b.H);
            ctx.Restore();
            var words = Words(board.Book.List, 0);
            if (boardOrders == null || sharp != boardSharp || words != boardWords || !Same(board.Orders, boardOrders))
            {
                (boardSharp, boardWords, boardOrders) = (sharp, words, board.Orders.ToArray());
                boards++;
                Host.Under(board.Id, (double[])boardOrders.Clone(), words);
            }

            if (sheet.Book.List.Count > 4000)
            {
                sheet.Book.Empty();
                told = 0;
                fresh = true;
            }
            Start(sheet, w, h, zoom);
            // Says nothing to the painter, but makes this picture another one when only the board has changed.
            ctx.LineDashOffset = boards;
            ctx.Save();
            ctx.SetTransform(1, 0, 0, 1, 0, 0);
            // (With no call there is nothing on the display.)
            if (below != null && Shows(below.Orders))
            {
                var fit = Math.Min(w / below.Width, h / below.Height);
                var (bw, bh) = (below.Width * fit, below.Height * fit);
                Hang(below, (w - bw) / 2, (h - bh) / 2, bw, bh, fit * sharp);
            }
            if (top != null) ctx.DrawImage(board, 0, 0, w, h);
            ctx.Restore();
            places.Clear();
            cuts.Clear();
            (sheetW, sheetH) = (w / zoom, h / zoom);
            if (top != null) One(top);
            ctx.Restore();
            // A page with the same orders is not painted again, and the pictures hung in it are not in its orders: this says so.
            ctx.LineDashOffset = hung;
            // The painter asks for a canvas with this number, which there is not: so Unity knows which places go with the picture.
            var where = places.Count == 0 ? "[]" : $"[{string.Join(",", places.Select(p => $"[{string.Join(",", p.Select(Js.Str))}]"))}]";
            if (where != placed) Host.Places(++place, placed = where);
            ctx.Put(Order.drawImage, -place, 0, 0, 1, 1);
            for (var i = 0; i < sent.Count; i++)
            {
                if (sent[i].Used) { sent[i].Used = false; continue; }
                Host.Art(sent[i].Id, null, "", 1);
                sent.RemoveAt(i--);
            }
            Host.Picture(sheet.Orders.ToArray(), Words(sheet.Book.List, told), fresh);
            told = sheet.Book.List.Count;
            fresh = false;
        }
    }
}
