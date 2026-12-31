using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// How something looks: names of the style sheet and what they come to. A name that is not there is null.
    public sealed class Look
    {
        readonly Dictionary<string, string> all = new Dictionary<string, string>(StringComparer.Ordinal);
        public string this[string name]
        {
            get => all.TryGetValue(name, out var v) ? v : null;
            set => all[name] = value;
        }
        public IEnumerable<string> Names => all.Keys;
        public Look Copy()
        {
            var l = new Look();
            foreach (var p in all) l.all[p.Key] = p.Value;
            return l;
        }
    }

    /// The browser game's own style sheet, worked out for the elements of Dom.cs: which rules count, and what they come to
    /// (bridge/ui/css.ts). The sheet itself stays what it was, a style sheet.
    public static class Css
    {
        /// Splits at any of `by`, but not inside brackets or quotes. A blank means any white space.
        public static List<string> Split(string s, params char[] by)
        {
            var all = new List<string>();
            var (deep, quote, now) = (0, '\0', new StringBuilder());
            void Done()
            {
                var t = now.ToString().Trim();
                if (t != "") all.Add(t);
                now.Clear();
            }
            foreach (var c in s)
            {
                if (quote != '\0') quote = c == quote ? '\0' : quote;
                else if (c == '"' || c == '\'') quote = c;
                else if (c == '(' || c == '[') deep++;
                else if (c == ')' || c == ']') deep--;
                if (deep == 0 && quote == '\0' && by.Any(b => b == c || b == ' ' && char.IsWhiteSpace(c))) Done();
                else now.Append(c);
            }
            Done();
            return all;
        }
        static Regex R(string s) => new Regex(s, RegexOptions.CultureInvariant);

        // ---- Selectors ----
        sealed class Selector { public Func<El, bool> Test; public int Weight; public string Part = ""; }
        /// What the mouse and the keyboard are on; Window.cs keeps it.
        public static Func<El, bool> Hover = _ => false, Ringed = _ => false, Within = _ => false;
        static readonly Dictionary<string, Func<El, bool>> States = new Dictionary<string, Func<El, bool>>
        {
            ["hover"] = e => Hover(e),
            ["focus-visible"] = e => Ringed(e),
            ["focus"] = e => Ringed(e),
            ["root"] = e => e == Doc.Root,
            ["disabled"] = e => e.HasAttribute("disabled"),
            ["checked"] = e => e.Checked,
            ["empty"] = e => e.ChildNodes.Count == 0,
            ["first-child"] = e => e.Parent?.FirstElementChild == e,
            ["focus-within"] = e => Within(e),
            ["last-of-type"] = e => e.Parent?.Children.LastOrDefault(k => k.Tag == e.Tag) == e,
            ["last-child"] = e => e.Parent?.LastElementChild == e,
        };
        static readonly Regex Nth = R(@"^(?:([+-]?\d*)n)?([+-]?\d+)?$");
        /// `2n`, `-n + 2`, `3`, `odd`.
        static Func<El, bool> Count(string says)
        {
            var s = says == "odd" ? "2n+1" : says == "even" ? "2n" : says.Replace(" ", "");
            var m = Nth.Match(s);
            if (!m.Success) throw new FormatException($"cannot count {says}");
            var g = m.Groups[1];
            var a = !g.Success ? 0 : g.Value.Any(char.IsDigit) ? int.Parse(g.Value) : g.Value == "-" ? -1 : 1;
            var b = m.Groups[2].Success ? int.Parse(m.Groups[2].Value) : 0;
            return e =>
            {
                var i = (e.Parent == null ? -1 : e.Parent.Children.TakeWhile(k => k != e).Count()) + 1 - b;
                return i + b > 0 && (a != 0 ? i % a == 0 && i / a >= 0 : i == 0);
            };
        }
        static readonly Regex Piece = R(
            @"^(?:([\w-]+|\*)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:([\^$*]?)=['""]?([^'""\]]*)['""]?)?\]|::([\w-]+)|:not\(([\s\S]*?)\)(?![^(]*\))|:([\w-]+)(?:\(([^)]*)\))?)");
        static Selector One(string s)
        {
            var tests = new List<Func<El, bool>>();
            var (weight, part) = (0, "");
            while (s != "")
            {
                var m = Piece.Match(s);
                if (!m.Success) throw new FormatException($"cannot read the selector {s}");
                s = s.Substring(m.Length);
                string G(int i) => m.Groups[i].Success ? m.Groups[i].Value : null;
                if (G(1) is { } tag)
                {
                    if (tag == "*") continue;
                    weight++;
                    tests.Add(e => e.Tag == tag);
                }
                else if (G(2) is { } id)
                {
                    weight += 10000;
                    tests.Add(e => e.GetAttribute("id") == id);
                }
                else if (G(3) is { } cls)
                {
                    weight += 100;
                    tests.Add(e => e.ClassList.Contains(cls));
                }
                else if (G(4) is { } attr)
                {
                    weight += 100;
                    var (how, v) = (G(5), G(6));
                    tests.Add(e =>
                    {
                        var has = e.GetAttribute(attr);
                        if (has == null || v == null) return has != null;
                        return how == "^" ? has.StartsWith(v, StringComparison.Ordinal) : how == "$" ? has.EndsWith(v, StringComparison.Ordinal)
                            : how == "*" ? has.Contains(v) : has == v;
                    });
                }
                else if (G(7) is { } pseudo)
                {
                    weight++;
                    part = pseudo;
                }
                else if (G(8) is { } not)
                {
                    var none = Split(not, ',').Select(Read).ToArray();
                    weight += none.Max(n => n.Weight);
                    tests.Add(e => !none.Any(n => n.Test(e)));
                }
                else
                {
                    var state = G(9);
                    var test = state == "nth-child" ? Count(G(10)) : States.TryGetValue(state, out var t) ? t : throw new FormatException($"does not know :{state}");
                    weight += 100;
                    tests.Add(test);
                }
            }
            var all = tests.ToArray();
            return new Selector
            {
                Weight = weight, Part = part,
                Test = all.Length == 1 ? all[0] : e =>
                {
                    foreach (var t in all) if (!t(e)) return false;
                    return true;
                },
            };
        }
        static readonly Regex Steps = R(@"\s*([>+~])\s*(?![^(\[]*[)\]])");
        static Selector Read(string sel)
        {
            var steps = new Queue<string>(Split(Steps.Replace(sel, " $1 "), ' '));
            var all = One(steps.Dequeue());
            while (steps.Count > 0)
            {
                var how = steps.Peek() is ">" or "+" or "~" ? steps.Dequeue() : " ";
                var (before, last) = (all.Test, One(steps.Dequeue()));
                bool Near(El e)
                {
                    if (how == ">") return e.Parent != null && before(e.Parent);
                    if (how == " ")
                    {
                        for (var p = e.Parent; p != null; p = p.Parent) if (before(p)) return true;
                        return false;
                    }
                    var kin = e.Parent == null ? new List<El>() : e.Parent.Children.TakeWhile(k => k != e).ToList();
                    return how == "+" ? kin.Count > 0 && before(kin[kin.Count - 1]) : kin.Any(before);
                }
                all = new Selector { Test = e => last.Test(e) && Near(e), Weight = all.Weight + last.Weight, Part = last.Part };
            }
            return all;
        }
        static readonly Dictionary<string, Selector[]> known = new Dictionary<string, Selector[]>(StringComparer.Ordinal);
        public static bool Matches(El e, string sel)
        {
            if (!known.TryGetValue(sel, out var all)) known[sel] = all = Split(sel, ',').Select(Read).ToArray();
            foreach (var s in all) if (s.Part == "" && s.Test(e)) return true;
            return false;
        }

        // ---- Shorthands ----
        static readonly string[] Sides = { "top", "right", "bottom", "left" };
        /// One to four values, clockwise from the top.
        public static string[] Four(string v)
        {
            var p = Split(v, ' ');
            var a = p.Count > 0 ? p[0] : null;
            var b = p.Count > 1 ? p[1] : a;
            return new[] { a, b, p.Count > 2 ? p[2] : a, p.Count > 3 ? p[3] : b };
        }
        static readonly Regex Line = R("^(none|hidden|solid|dashed|dotted|double|outset|inset)$"), Digit = R(@"^[\d.]"), Pair = R("^(margin|padding)-(block|inline)$"),
            Edge = R("^border-(top|right|bottom|left)$"), EdgeAll = R("^border-(width|style|color)$"), Unit = R("[a-z%]"), Picture = R(@"gradient\(|url\("), Bold = R(@"\d+|bold"),
            Font = R(@"^((?:[a-z]+ |\d+ )*)([\d.]+(?:px|r?em|%)|(?:clamp|min|max|calc)\([^/]*\))(?:\s*/\s*([\d.]+[a-z%]*))?\s+([\s\S]+)$");
        static (string, string)[] Border(string name, string v)
        {
            var all = Split(v, ' ');
            return new[]
            {
                (name + "-width", all.Find(x => Digit.IsMatch(x)) ?? "3px"),
                (name + "-style", all.Find(x => Line.IsMatch(x)) ?? "none"),
                (name + "-color", all.Find(x => !Line.IsMatch(x) && !Digit.IsMatch(x)) ?? "currentColor"),
            };
        }
        static readonly Dictionary<(string, string), (string name, string value)[]> longs = new Dictionary<(string, string), (string, string)[]>();
        /// A short form taken apart: `margin` is four.
        static (string name, string value)[] Long(string name, string v)
        {
            if (longs.TryGetValue((name, v), out var l)) return l;
            if (longs.Count > 20000) longs.Clear();
            return longs[(name, v)] = Apart(name, v);
        }
        static (string, string)[] Two(string v, string first, string second)
        {
            var p = Split(v, ' ');
            var a = p.Count > 0 ? p[0] : null;
            return new[] { (first, a), (second, p.Count > 1 ? p[1] : a) };
        }
        static (string, string)[] Apart(string name, string v)
        {
            if (name == "margin" || name == "padding") return Four(v).Select((x, i) => ($"{name}-{Sides[i]}", x)).ToArray();
            if (name == "inset") return Four(v).Select((x, i) => (Sides[i], x)).ToArray();
            if (Pair.Match(name) is { Success: true } pair)
            {
                var block = pair.Groups[2].Value == "block";
                return Two(v, $"{pair.Groups[1].Value}-{(block ? "top" : "left")}", $"{pair.Groups[1].Value}-{(block ? "bottom" : "right")}");
            }
            if (name == "border") return Sides.SelectMany(s => Border("border-" + s, v)).ToArray();
            if (name == "outline" || Edge.IsMatch(name)) return Border(name, v);
            if (EdgeAll.Match(name) is { Success: true } edge) return Four(v).Select((x, i) => ($"border-{Sides[i]}-{edge.Groups[1].Value}", x)).ToArray();
            if (name == "gap") return Two(v, "row-gap", "column-gap");
            if (name == "place-items") return Two(v, "align-items", "justify-items");
            if (name == "flex")
            {
                var all = v == "none" ? new List<string> { "0", "0", "auto" } : v == "auto" ? new List<string> { "1", "1", "auto" }
                    : v == "initial" ? new List<string> { "0", "1", "auto" } : Split(v, ' ');
                var size = all.Find(x => Unit.IsMatch(x));
                var n = all.Where(x => x != size).ToList();
                return new[] { ("flex-grow", n.Count > 0 ? n[0] : "1"), ("flex-shrink", n.Count > 1 ? n[1] : "1"), ("flex-basis", size ?? "0px") };
            }
            if (name == "background")
            {
                var layers = Split(v, ',');
                var ink = layers[layers.Count - 1];
                var picture = Picture.IsMatch(ink);
                var under = string.Join(", ", layers.Take(layers.Count - 1));
                return new[] { ("background-image", picture ? v : under != "" ? under : "none"), ("background-color", picture || ink == "none" ? "transparent" : ink) };
            }
            if (name == "font")
            {
                // `inherit`, or `italic 600 18px/1.4 Barlow, Arial`.
                var m = Font.Match(v);
                string G(int i) => m.Groups[i].Success ? m.Groups[i].Value : v;
                var before = G(1);
                return new[]
                {
                    ("font-family", G(4)), ("font-size", G(2)),
                    ("font-weight", !m.Success ? v : Bold.Match(before) is { Success: true } b ? b.Value.Replace("bold", "700") : "400"),
                    ("font-style", !m.Success ? v : before.Contains("italic") ? "italic" : "normal"),
                    ("line-height", m.Success && string.IsNullOrEmpty(m.Groups[3].Value) ? "normal" : G(3)),
                };
            }
            if (name == "list-style") return new[] { ("list-style-type", Split(v, ' ').Find(x => x != "inside" && x != "outside") ?? "disc") };
            return new[] { (name, v) };
        }

        // ---- What counts for one element ----
        sealed class Rule
        {
            public Selector Of;
            public int Weight, Order;
            public string Media;
            public (string name, string value, bool must)[] Says;
        }
        static List<Rule> rules = new List<Rule>();
        /// Rules nobody here can follow, by selector: for the check, so that nothing goes missing in silence.
        public static readonly List<string> Skipped = new List<string>();
        /// The window, in the page's own units, and the size of a letter at the top of the page (`rem`).
        public static class View { public static double W = 1280, H = 720, Rem = 18; }
        static readonly Regex Ask = R(@"\(\s*([\w-]+)\s*(?::\s*([^)]+))?\)"), And = R(@"\band\b");
        static bool Fits(string media)
        {
            if (string.IsNullOrEmpty(media)) return true;
            foreach (var part in And.Split(media))
            {
                var m = Ask.Match(part);
                var v = m.Groups[2].Value;
                var px = Js.ParseFloat(v);
                var ok = m.Groups[1].Value switch
                {
                    "max-width" => View.W <= px,
                    "min-width" => View.W >= px,
                    "max-height" => View.H <= px,
                    "min-height" => View.H >= px,
                    "hover" => true,
                    "pointer" => v == "fine",
                    _ => false,
                };
                if (!ok) return false;
            }
            return true;
        }
        /// How an animation ends, by its name. Nothing moves here: what a browser leaves standing like that is so at once.
        static readonly Dictionary<string, (string name, string value, bool must)[]> ends = new Dictionary<string, (string, string, bool)[]>();
        /// Every sheet as a list of [selectors, @media, [name, value, !important][]]. The first is what a browser does by itself.
        public static void Use(Json sheets)
        {
            var all = new List<Rule>();
            ends.Clear();
            Skipped.Clear();
            var order = 0;
            var first = sheets.Items[0].Items.Count;
            foreach (var r in sheets.Items.SelectMany(s => s.Items))
            {
                var says = r.Items[2].Items.Select(d => (d.Items[0].Text, d.Items[1].Text, d.Items[2].IsTrue)).ToArray();
                var sel = r.Items[0].Text;
                if (sel.StartsWith("@keyframes ")) ends[sel.Substring(11)] = says;
                else
                    foreach (var s in Split(sel, ','))
                        try
                        {
                            var of = Read(s);
                            // Any rule of the game wins over the first sheet.
                            all.Add(new Rule { Of = of, Weight = of.Weight + (order >= first ? 10000000 : 0), Order = order, Media = r.Items[1].Text, Says = says });
                        }
                        catch (FormatException e) { Skipped.Add($"{s}: {e.Message}"); }
                order++;
            }
            rules = all.OrderBy(r => r.Weight).ThenBy(r => r.Order).ToList();
        }
        static readonly string[] HandedDown =
        {
            "color", "font-family", "font-size", "font-weight", "font-style", "letter-spacing", "line-height", "text-align", "text-transform",
            "white-space", "list-style-type", "visibility", "cursor", "font-variant-numeric", "text-shadow", "pointer-events",
        };
        static readonly Dictionary<string, string> First = new Dictionary<string, string>
        {
            ["color"] = "#000", ["font-family"] = "Barlow", ["font-size"] = "16px", ["font-weight"] = "400", ["letter-spacing"] = "normal", ["line-height"] = "normal",
            ["text-align"] = "left", ["text-transform"] = "none", ["white-space"] = "normal", ["list-style-type"] = "disc", ["visibility"] = "visible",
            ["cursor"] = "auto", ["font-style"] = "normal", ["font-variant-numeric"] = "normal", ["text-shadow"] = "none", ["pointer-events"] = "auto",
        };
        static readonly Regex Var = R(@"var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)"), Run = R(@"^(\S+) .*\b(both|forwards)\b");
        static string Fill(string v, Look s)
        {
            for (var i = 0; i < 9 && v.Contains("var("); i++) v = Var.Replace(v, m => s[m.Groups[1].Value] ?? m.Groups[2].Value, 1);
            return v;
        }
        /// How `e` looks (or its `::before` and so on), given how what it is in looks. Null: no rule makes such a part.
        public static Look Of(El e, Look up, string part = "")
        {
            var said = new Dictionary<string, string>(StringComparer.Ordinal);
            var loud = new Dictionary<string, string>(StringComparer.Ordinal);
            var any = false;
            foreach (var r in rules)
            {
                if (r.Of.Part != part || !r.Of.Test(e) || !Fits(r.Media)) continue;
                any = true;
                foreach (var (name, v, must) in r.Says) (must ? loud : said)[name] = v;
                // A later short form undoes an earlier long one, so they are taken apart in the order they come.
                foreach (var (name, v, must) in r.Says)
                    if (!v.Contains("var(")) foreach (var (n, x) in Long(name, v)) (must ? loud : said)[n] = x;
                foreach (var (name, v, must) in r.Says)
                    if (v.Contains("var(")) foreach (var (n, _) in Long(name, v)) if (n != name) (must ? loud : said)[n] = $"\u0001{name}\u0001{v}";
            }
            if (part != "" && !any) return null;
            if (part == "") foreach (var (n, v) in e.Style.Own) foreach (var (k, x) in Long(n, v)) said[k] = x;
            if (said.TryGetValue("animation", out var a) && Run.Match(a) is { Success: true } run && ends.TryGetValue(run.Groups[1].Value, out var end))
                foreach (var (n, v, _) in end) foreach (var (k, x) in Long(n, v)) said[k] = x;
            foreach (var p in loud) said[p.Key] = p.Value;
            var s = new Look();
            foreach (var n in HandedDown) s[n] = up?[n] ?? First[n];
            if (up != null) foreach (var n in up.Names) if (n.StartsWith("--", StringComparison.Ordinal)) s[n] = up[n];
            foreach (var p in said) if (p.Key.StartsWith("--", StringComparison.Ordinal)) s[p.Key] = p.Value;
            foreach (var p in said)
            {
                var (n, v) = (p.Key, p.Value);
                if (n.StartsWith("--", StringComparison.Ordinal)) continue;
                if (v.Length > 0 && v[0] == '\u0001')
                {
                    var bits = v.Split('\u0001');
                    v = Long(bits[1], Fill(bits[2], s)).FirstOrDefault(x => x.name == n).value ?? "";
                }
                else v = Fill(v, s);
                if (v == "inherit") v = up?[n] ?? (First.TryGetValue(n, out var f) ? f : "");
                s[n] = v;
            }
            // Sizes given in letters go by the letters of what it is in.
            var was = Js.ParseFloat(up?["font-size"] ?? "16");
            s["font-size"] = Js.Str(Length(s["font-size"], was)(was)) + "px";
            if (s["letter-spacing"].EndsWith("em")) s["letter-spacing"] = Js.Str(Length(s["letter-spacing"], Em(s))(0)) + "px";
            foreach (var n in s.Names.ToArray()) if (s[n] == "currentColor") s[n] = s["color"];
            return s;
        }
        public static double Em(Look s) => Js.ParseFloat(s["font-size"]);

        // ---- Lengths ----
        static readonly Dictionary<(string, double, double, double), Func<double, double>> lengths = new Dictionary<(string, double, double, double), Func<double, double>>();
        /// `12px`, `50%`, `min(560px, 100%)`, `calc(100% - 2em)`: how much it is, when a hundred percent is `whole`.
        public static Func<double, double> Length(string s, double letter)
        {
            var key = (s, letter, View.W, View.H);
            if (!lengths.TryGetValue(key, out var f))
            {
                if (lengths.Count > 20000) lengths.Clear();
                lengths[key] = f = Work(s.Trim(), letter);
            }
            return f;
        }
        static readonly Regex Call = R(@"^(min|max|clamp|calc|env|)\(([\s\S]*)\)$"), Size = R(@"^(-?[\d.]+(?:e-?\d+)?)(px|em|rem|%|vw|vh|fr)?$");
        static Func<double, double> Work(string s, double letter)
        {
            if (Call.Match(s) is { Success: true } call)
            {
                var name = call.Groups[1].Value;
                if (name == "env") return _ => 0;
                var all = Split(call.Groups[2].Value, ',').Select(x => Sum(x, letter)).ToArray();
                if (name == "calc" || name == "") return all[0];
                if (name == "min") return w => all.Min(f => f(w));
                if (name == "max") return w => all.Max(f => f(w));
                return w => Math.Max(all[0](w), Math.Min(all[1](w), all[2](w)));
            }
            var m = Size.Match(s);
            if (!m.Success) return _ => 0;
            var v = Js.ParseFloat(m.Groups[1].Value);
            var unit = m.Groups[2].Value;
            if (unit == "%") return w => v / 100 * w;
            var k = unit == "em" ? letter : unit == "rem" ? View.Rem : unit == "vw" ? View.W / 100 : unit == "vh" ? View.H / 100 : 1;
            return _ => v * k;
        }
        /// `100% - 16px`, `8px + (100% - 16px) * 0.4`: times and divided by go first.
        static Func<double, double> Sum(string s, double letter)
        {
            var parts = Split(s, ' ');
            var all = new List<(bool less, Func<double, double> f)> { (false, Work(parts[0], letter)) };
            for (var i = 1; i + 1 < parts.Count; i += 2)
            {
                var (how, b) = (parts[i], Work(parts[i + 1], letter));
                if (how == "+" || how == "-") { all.Add((how == "-", b)); continue; }
                var (less, a) = all[all.Count - 1];
                all[all.Count - 1] = (less, how == "*" ? (Func<double, double>)(w => a(w) * b(w)) : w => a(w) / b(w));
            }
            if (all.Count == 1) return all[0].f;
            return w =>
            {
                double n = 0;
                foreach (var (less, f) in all) n = less ? n - f(w) : n + f(w);
                return n;
            };
        }
    }
}
