using System;
using System.Collections.Generic;
using System.Globalization;
using System.Numerics;
using System.Text;

namespace PaidLeave.Front
{
    /// The small print of JavaScript that shows on the screen or in a save: how a number is written, rounded and cut.
    /// Everything in this folder uses these rather than C#'s own, or the menus would say 84.5 where the old ones say 85.
    public static class Js
    {
        static readonly CultureInfo Inv = CultureInfo.InvariantCulture;

        /// `${n}`: the shortest digits that are still this number.
        public static string Str(double v)
        {
            if (double.IsNaN(v)) return "NaN";
            if (double.IsInfinity(v)) return v > 0 ? "Infinity" : "-Infinity";
            if (v == 0) return "0";
            if (Math.Abs(v) < 1e15 && v == Math.Floor(v)) return ((long)v).ToString(Inv);
            string e = null;
            for (var digits = Math.Abs(v) < 2.3e-308 ? 0 : 14; digits <= 16; digits++)
            {
                e = v.ToString("E" + digits, Inv);
                if (double.Parse(e, NumberStyles.Float, Inv) == v) break;
            }
            var minus = e[0] == '-' ? "-" : "";
            if (minus != "") e = e.Substring(1);
            var at = e.IndexOf('E');
            var d = e.Substring(0, at).Replace(".", "").TrimEnd('0');
            var n = int.Parse(e.Substring(at + 1), NumberStyles.AllowLeadingSign, Inv) + 1;
            if (n > 21 || n < -5)
                return $"{minus}{d[0]}{(d.Length > 1 ? "." + d.Substring(1) : "")}e{(n > 0 ? "+" : "-")}{Math.Abs(n - 1).ToString(Inv)}";
            if (n <= 0) return minus + "0." + new string('0', -n) + d;
            return minus + (d.Length <= n ? d.PadRight(n, '0') : d.Substring(0, n) + "." + d.Substring(n));
        }
        public static string Str(bool v) => v ? "true" : "false";

        /// `n.toFixed(places)`: exact, halves away from zero.
        public static string Fixed(double v, int places)
        {
            if (double.IsNaN(v) || double.IsInfinity(v) || Math.Abs(v) >= 1e21) return Str(v);
            var bits = BitConverter.DoubleToInt64Bits(Math.Abs(v));
            var power = (int)(bits >> 52);
            var m = new BigInteger(power == 0 ? bits & 0xfffffffffffffL : bits & 0xfffffffffffffL | 1L << 52);
            var shift = Math.Max(power, 1) - 1075;
            m *= BigInteger.Pow(10, places);
            if (shift >= 0) m <<= shift;
            else m = ((m << 1) + (BigInteger.One << -shift)) >> (1 - shift);
            var s = m.ToString(Inv).PadLeft(places + 1, '0');
            if (places > 0) s = s.Substring(0, s.Length - places) + "." + s.Substring(s.Length - places);
            return v < 0 ? "-" + s : s;
        }

        /// `Math.round`: a half always goes up.
        public static double Round(double v)
        {
            if (double.IsNaN(v) || Math.Abs(v) >= 4503599627370496) return v;
            var f = Math.Floor(v);
            return v - f >= 0.5 ? f + 1 : f;
        }

        /// `parseFloat`: the number a text starts with, else NaN.
        public static double ParseFloat(string s)
        {
            if (s == null) return double.NaN;
            s = s.Trim();
            var i = 0;
            if (i < s.Length && (s[i] == '-' || s[i] == '+')) i++;
            if (string.CompareOrdinal(s, i, "Infinity", 0, 8) == 0) return s[0] == '-' ? double.NegativeInfinity : double.PositiveInfinity;
            var from = i;
            while (i < s.Length && Digit(s[i])) i++;
            var digits = i - from;
            if (i < s.Length && s[i] == '.')
            {
                var dot = i++;
                while (i < s.Length && Digit(s[i])) i++;
                digits += i - dot - 1;
            }
            if (digits == 0) return double.NaN;
            if (i < s.Length && (s[i] == 'e' || s[i] == 'E'))
            {
                var j = i + 1;
                if (j < s.Length && (s[j] == '-' || s[j] == '+')) j++;
                if (j < s.Length && Digit(s[j]))
                {
                    while (j < s.Length && Digit(s[j])) j++;
                    i = j;
                }
            }
            return double.Parse(s.Substring(0, i), NumberStyles.Float, Inv);
        }
        static bool Digit(char c) => c >= '0' && c <= '9';

        /// `Number(text)`: the whole text or NaN; empty is 0.
        public static double Num(string s)
        {
            if (s == null) return 0;
            s = s.Trim();
            if (s == "") return 0;
            foreach (var c in s) if (!(Digit(c) || c == '.' || c == '-' || c == '+' || c == 'e' || c == 'E')) return s.EndsWith("Infinity") ? ParseFloat(s) : double.NaN;
            return double.TryParse(s, NumberStyles.Float, Inv, out var v) ? v : double.NaN;
        }

        /// `s.slice(0, n)`, also when it is shorter.
        public static string Head(string s, int n) => s.Length <= n ? s : s.Substring(0, n);
    }

    /// A value as JSON knows it, kept the way JavaScript keeps it: names stay in the order they came, whatever this build
    /// does not know stays in, and it is written back to the same letter. A save goes through this, so nothing in it is lost.
    public sealed class Json
    {
        public enum Kind { Null, Bool, Number, Text, List, Object }
        public readonly Kind Is;
        readonly double number;
        readonly string text;
        readonly List<Json> list;
        readonly List<string> names;
        readonly Dictionary<string, Json> fields;

        public static readonly Json Null = new Json(Kind.Null), True = new Json(1, Kind.Bool), False = new Json(0, Kind.Bool);
        Json(Kind k)
        {
            Is = k;
            if (k == Kind.List) list = new List<Json>();
            if (k == Kind.Object) (names, fields) = (new List<string>(), new Dictionary<string, Json>(StringComparer.Ordinal));
        }
        Json(double v, Kind k) => (number, Is) = (v, k);
        Json(string s) => (text, Is) = (s, Kind.Text);
        public static implicit operator Json(double v) => new Json(v, Kind.Number);
        public static implicit operator Json(bool v) => v ? True : False;
        public static implicit operator Json(string s) => s == null ? Null : new Json(s);
        public static Json List(IEnumerable<Json> of = null)
        {
            var j = new Json(Kind.List);
            if (of != null) j.list.AddRange(of);
            return j;
        }
        /// `Json.Object(("a", 1), ("b", "two"))`. A C# null value is left out, like `undefined`.
        public static Json Object(params (string name, Json value)[] of)
        {
            var j = new Json(Kind.Object);
            foreach (var (n, v) in of) if (!(v is null)) j[n] = v;
            return j;
        }

        public bool IsObject => Is == Kind.Object;
        public bool IsList => Is == Kind.List;
        public bool IsNumber => Is == Kind.Number;
        public bool IsText => Is == Kind.Text;
        /// `=== true`
        public bool IsTrue => Is == Kind.Bool && number != 0;
        public bool IsFalse => Is == Kind.Bool && number == 0;
        public double Number => number;
        /// The text, or null when it is none.
        public string Text => text;
        public IReadOnlyList<Json> Items => list ?? (IReadOnlyList<Json>)Array.Empty<Json>();
        public void Add(Json v) => list.Add(v ?? Null);

        /// JavaScript gives names that are whole numbers first, by size, and then the others as they came.
        public IEnumerable<string> Names
        {
            get
            {
                if (names == null) yield break;
                List<string> whole = null;
                foreach (var n in names) if (Index(n)) (whole ??= new List<string>()).Add(n);
                if (whole != null)
                {
                    whole.Sort((a, b) => a.Length != b.Length ? a.Length - b.Length : string.CompareOrdinal(a, b));
                    foreach (var n in whole) yield return n;
                }
                foreach (var n in names) if (whole == null || !Index(n)) yield return n;
            }
        }
        static bool Index(string n)
        {
            if (n.Length == 0 || n.Length > 10 || n.Length > 1 && n[0] == '0') return false;
            foreach (var c in n) if (c < '0' || c > '9') return false;
            return ulong.Parse(n, CultureInfo.InvariantCulture) < 4294967295;
        }
        /// A field, or C# null when there is none (`undefined`).
        public Json this[string name]
        {
            get => fields != null && fields.TryGetValue(name, out var v) ? v : null;
            set
            {
                if (!fields.ContainsKey(name)) names.Add(name);
                fields[name] = value ?? Null;
            }
        }
        public bool Remove(string name) => fields != null && fields.Remove(name) && names.Remove(name);
        /// `{ ...this }`
        public Json Copy()
        {
            var j = new Json(Kind.Object);
            foreach (var n in Names) j[n] = this[n];
            return j;
        }

        // ---- Text ----
        public override string ToString() => Write(0);
        /// `JSON.stringify(this, null, indent)`
        public string Write(int indent)
        {
            var s = new StringBuilder();
            Write(s, indent, 0);
            return s.ToString();
        }
        void Write(StringBuilder s, int indent, int deep)
        {
            void Line(int d) { if (indent > 0) s.Append('\n').Append(' ', indent * d); }
            switch (Is)
            {
                case Kind.Null: s.Append("null"); break;
                case Kind.Bool: s.Append(number != 0 ? "true" : "false"); break;
                case Kind.Number: s.Append(double.IsNaN(number) || double.IsInfinity(number) ? "null" : Js.Str(number)); break;
                case Kind.Text: Quote(s, text); break;
                case Kind.List:
                    s.Append('[');
                    for (var i = 0; i < list.Count; i++)
                    {
                        if (i > 0) s.Append(',');
                        Line(deep + 1);
                        list[i].Write(s, indent, deep + 1);
                    }
                    if (list.Count > 0) Line(deep);
                    s.Append(']');
                    break;
                default:
                    s.Append('{');
                    var first = true;
                    foreach (var n in Names)
                    {
                        if (!first) s.Append(',');
                        first = false;
                        Line(deep + 1);
                        Quote(s, n);
                        s.Append(indent > 0 ? ": " : ":");
                        fields[n].Write(s, indent, deep + 1);
                    }
                    if (!first) Line(deep);
                    s.Append('}');
                    break;
            }
        }
        static void Quote(StringBuilder s, string t)
        {
            s.Append('"');
            for (var i = 0; i < t.Length; i++)
            {
                var c = t[i];
                var pair = char.IsHighSurrogate(c) && i + 1 < t.Length && char.IsLowSurrogate(t[i + 1]);
                if (pair) s.Append(c).Append(t[++i]);
                else if (c == '"' || c == '\\') s.Append('\\').Append(c);
                else if (c == '\n') s.Append("\\n");
                else if (c == '\r') s.Append("\\r");
                else if (c == '\t') s.Append("\\t");
                else if (c == '\b') s.Append("\\b");
                else if (c == '\f') s.Append("\\f");
                else if (c < ' ' || char.IsSurrogate(c)) s.Append("\\u").Append(((int)c).ToString("x4", CultureInfo.InvariantCulture));
                else s.Append(c);
            }
            s.Append('"');
        }

        /// `JSON.parse`: as strict as a browser. Null (not Json.Null) when it is no JSON, so a broken file is never taken for a save.
        public static Json Parse(string s)
        {
            if (s == null) return null;
            var at = 0;
            try
            {
                var v = Read(s, ref at, 0);
                Space(s, ref at);
                return at == s.Length ? v : null;
            }
            catch (FormatException) { return null; }
        }
        static void Space(string s, ref int i) { while (i < s.Length && (s[i] == ' ' || s[i] == '\n' || s[i] == '\r' || s[i] == '\t')) i++; }
        static Json Read(string s, ref int i, int deep)
        {
            // A file made to be nested without end must not take the game down with it.
            if (deep > 500) throw new FormatException();
            Space(s, ref i);
            if (i >= s.Length) throw new FormatException();
            var c = s[i];
            if (c == '"') return ReadText(s, ref i);
            if (c == '{')
            {
                var o = new Json(Kind.Object);
                i++;
                Space(s, ref i);
                if (Next(s, ref i, '}')) return o;
                do
                {
                    Space(s, ref i);
                    if (i >= s.Length || s[i] != '"') throw new FormatException();
                    var n = ReadText(s, ref i);
                    Space(s, ref i);
                    if (!Next(s, ref i, ':')) throw new FormatException();
                    o[n] = Read(s, ref i, deep + 1);
                    Space(s, ref i);
                } while (Next(s, ref i, ','));
                if (!Next(s, ref i, '}')) throw new FormatException();
                return o;
            }
            if (c == '[')
            {
                var l = new Json(Kind.List);
                i++;
                Space(s, ref i);
                if (Next(s, ref i, ']')) return l;
                do
                {
                    l.list.Add(Read(s, ref i, deep + 1));
                    Space(s, ref i);
                } while (Next(s, ref i, ','));
                if (!Next(s, ref i, ']')) throw new FormatException();
                return l;
            }
            foreach (var (word, v) in new[] { ("true", True), ("false", False), ("null", Null) })
                if (string.CompareOrdinal(s, i, word, 0, word.Length) == 0) { i += word.Length; return v; }
            var from = i;
            Next(s, ref i, '-');
            if (!Next(s, ref i, '0') && Digits(s, ref i) == 0) throw new FormatException();
            if (Next(s, ref i, '.') && Digits(s, ref i) == 0) throw new FormatException();
            if (Next(s, ref i, 'e') || Next(s, ref i, 'E'))
            {
                if (!Next(s, ref i, '+')) Next(s, ref i, '-');
                if (Digits(s, ref i) == 0) throw new FormatException();
            }
            try { return double.Parse(s.Substring(from, i - from), NumberStyles.Float, CultureInfo.InvariantCulture); }
            catch (OverflowException) { return s[from] == '-' ? double.NegativeInfinity : double.PositiveInfinity; }
        }
        static bool Next(string s, ref int i, char c)
        {
            if (i >= s.Length || s[i] != c) return false;
            i++;
            return true;
        }
        static int Digits(string s, ref int i)
        {
            var from = i;
            while (i < s.Length && s[i] >= '0' && s[i] <= '9') i++;
            return i - from;
        }
        static string ReadText(string s, ref int i)
        {
            var b = new StringBuilder();
            for (i++; ; i++)
            {
                if (i >= s.Length || s[i] < ' ') throw new FormatException();
                var c = s[i];
                if (c == '"') { i++; return b.ToString(); }
                if (c != '\\') { b.Append(c); continue; }
                if (++i >= s.Length) throw new FormatException();
                switch (s[i])
                {
                    case '"': case '\\': case '/': b.Append(s[i]); break;
                    case 'n': b.Append('\n'); break;
                    case 'r': b.Append('\r'); break;
                    case 't': b.Append('\t'); break;
                    case 'b': b.Append('\b'); break;
                    case 'f': b.Append('\f'); break;
                    case 'u':
                        var u = 0;
                        for (var k = 0; k < 4; k++)
                        {
                            if (++i >= s.Length || !Uri.IsHexDigit(s[i])) throw new FormatException();
                            u = u * 16 + Uri.FromHex(s[i]);
                        }
                        b.Append((char)u);
                        break;
                    default: throw new FormatException();
                }
            }
        }
    }
}
