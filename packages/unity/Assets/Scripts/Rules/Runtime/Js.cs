using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Numerics;
using System.Runtime.CompilerServices;

namespace PaidLeave.Sim
{
    /// <summary>Something `{ ...x }` can make a second one of.</summary>
    public interface ICopy
    {
        object Copy();
    }

    /// <summary>
    /// The few places where numbers, text and "is there anything" work differently in C# than in the browser
    /// game. The rules give the same answer as the old ones only when these do too.
    /// </summary>
    public static partial class Js
    {
        // ---- is there anything: not 0, not "", not null

        public static bool Truthy(double x) => x != 0 && !double.IsNaN(x);
        public static bool Truthy(double? x) => x.HasValue && Truthy(x.Value);
        public static bool Truthy(string x) => !string.IsNullOrEmpty(x);
        public static bool Truthy(bool x) => x;
        public static bool Truthy(bool? x) => x == true;

        public static bool Truthy(object x)
        {
            switch (x)
            {
                case null: return false;
                case bool b: return b;
                case double d: return Truthy(d);
                case string s: return s.Length > 0;
                default: return true;
            }
        }

        public static double Or(double x, double other) => Truthy(x) ? x : other;
        public static double Or(double? x, double other) => Truthy(x) ? x.Value : other;
        public static double? Or(double? x, double? other) => Truthy(x) ? x : other;
        public static string Or(string x, string other) => Truthy(x) ? x : other;

        // ---- several steps in one line

        /// <summary>Names a value on the way, so it is worked out only once.</summary>
        public static T Let<T>(T value, out T name) => name = value;

        /// <summary>Does the first, then gives the second.</summary>
        public static T Then<T>(object first, T then) => then;

        /// <summary>Changes something just made, and gives it back.</summary>
        public static T Make<T>(T x, Action<T> finish)
        {
            finish(x);
            return x;
        }

        public static void Run(object _) { }

        public static T Copy<T>(T x) => x == null ? default : (T)((ICopy)x).Copy();

        /// <summary>The parts of a list on the way into another; nothing at all when there is no list.</summary>
        interface IParts
        {
            IEnumerable All { get; }
        }

        public readonly struct Parts<T> : IParts
        {
            IEnumerable IParts.All => all;
            public readonly IEnumerable<T> all;
            public Parts(IEnumerable<T> all) => this.all = all;
        }

        public static Parts<T> Spread<T>(IEnumerable<T> all) => new Parts<T>(all);

        public static void Add<T>(this List<T> list, Parts<T> parts)
        {
            if (parts.all != null) list.AddRange(parts.all);
        }

        /// <summary>A list of anything can hold a spread list as one of its things: this lays those out.</summary>
        public static List<object> Laid(List<object> list)
        {
            var all = new List<object>(list.Count);
            foreach (var x in list)
                if (x is IParts p) foreach (var y in p.All) all.Add(y);
                else all.Add(x);
            return all;
        }

        public static List<T> List<T>(params T[] all) => new List<T>(all);

        public static List<T> Range<T>(double n, Func<T> make)
        {
            var all = new List<T>();
            for (var i = 0; i < n; i++) all.Add(make());
            return all;
        }

        public static List<T> Range<T>(double n, Func<object, T> make) => Range(n, () => make(null));

        public static List<T> Range<T>(double n, Func<object, double, T> make)
        {
            var all = new List<T>();
            for (var i = 0; i < n; i++) all.Add(make(null, i));
            return all;
        }

        public static List<T> Filled<T>(double n, T with)
        {
            var all = new List<T>();
            for (var i = 0; i < n; i++) all.Add(with);
            return all;
        }

        public static List<R> From<T, R>(IEnumerable<T> all, Func<T, R> to)
        {
            var r = new List<R>();
            foreach (var x in all) r.Add(to(x));
            return r;
        }

        public static List<R> From<T, R>(IEnumerable<T> all, Func<T, double, R> to)
        {
            var r = new List<R>();
            foreach (var x in all) r.Add(to(x, r.Count));
            return r;
        }

        public static double[] F64(IEnumerable<double> all) => new List<double>(all).ToArray();
        public static double[] F64(IEnumerable<int> all) => From(all, x => (double)x).ToArray();
        public static byte[] U8(IEnumerable<double> all) => From(all, x => (byte)Int32(x)).ToArray();
        public static int[] I32(IEnumerable<double> all) => From(all, x => Int32(x)).ToArray();
        public static List<double> Bytes(byte[] all) => From(all, x => (double)x);

        // ---- the same thing or not

        public static bool Same(object a, object b)
        {
            if (ReferenceEquals(a, b)) return true;
            if (a is double x && b is double y) return x == y;
            if (a is string s && b is string t) return string.Equals(s, t);
            return a is bool p && b is bool q && p == q;
        }

        public static bool IsNegativeZero(double x) => x == 0 && double.IsNegativeInfinity(1 / x);

        public static string TypeOf(object x) =>
            x == null ? "undefined"
            : x is double ? "number"
            : x is string ? "string"
            : x is bool ? "boolean"
            : x is Delegate ? "function"
            : "object";

        public static bool IsKind(object x, string kind) => TypeOf(x) == kind;
        public static bool IsList(object x) => x is IList && !(x is Array);

        // ---- whole numbers of 32 bits

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public static int Int32(double x)
        {
            var i = (int)x;
            return i == x ? i : Wrapped(x);
        }

        static int Wrapped(double x)
        {
            if (double.IsNaN(x) || double.IsInfinity(x)) return 0;
            if (Math.Abs(x) < 9e18) return unchecked((int)(long)x);
            return unchecked((int)(uint)(long)(Math.Truncate(x) % 4294967296d));
        }

        public static double Or32(double a, double b) => Int32(a) | Int32(b);
        public static double And32(double a, double b) => Int32(a) & Int32(b);
        public static double Xor32(double a, double b) => Int32(a) ^ Int32(b);
        public static double Not32(double a) => ~Int32(a);
        public static double Shl(double a, double by) => Int32(a) << (Int32(by) & 31);
        public static double Shr(double a, double by) => Int32(a) >> (Int32(by) & 31);
        public static double Ushr(double a, double by) => unchecked((uint)Int32(a)) >> (Int32(by) & 31);
        public static double Imul(double a, double b) => unchecked(Int32(a) * Int32(b));

        // ---- numbers

        public static double Round(double x)
        {
            var up = Math.Ceiling(x);
            return up - 0.5 > x ? up - 1 : up;
        }

        public static double Sign(double x) => x > 0 ? 1 : x < 0 ? -1 : x;
        public static double Fround(double x) => (float)x;
        public static bool IsFinite(double x) => !double.IsNaN(x) && !double.IsInfinity(x);
        public static bool IsFinite(double? x) => x.HasValue && IsFinite(x.Value);
        public static bool IsFinite(object x) => x is double d && IsFinite(d);
        public static bool IsInteger(object x) => x is double d && IsFinite(d) && Math.Floor(d) == d;

        public static double Max(IEnumerable<double> all)
        {
            var most = double.NegativeInfinity;
            foreach (var x in all) most = Math.Max(most, x);
            return most;
        }

        public static double Min(IEnumerable<double> all)
        {
            var least = double.PositiveInfinity;
            foreach (var x in all) least = Math.Min(least, x);
            return least;
        }

        public static double Num(double x) => x;
        public static double Num(double? x) => x ?? double.NaN;
        public static double Num(bool x) => x ? 1 : 0;

        public static double Num(object x)
        {
            switch (x)
            {
                case double d: return d;
                case bool b: return b ? 1 : 0;
                case string s: return Num(s);
                default: return double.NaN;
            }
        }

        public static double Num(string s)
        {
            if (s == null) return double.NaN;
            s = s.Trim();
            if (s.Length == 0) return 0;
            if (s.StartsWith("0x", StringComparison.OrdinalIgnoreCase))
                return long.TryParse(s.Substring(2), NumberStyles.AllowHexSpecifier, CultureInfo.InvariantCulture, out var h)
                    ? h
                    : double.NaN;
            if (s == "Infinity" || s == "+Infinity") return double.PositiveInfinity;
            if (s == "-Infinity") return double.NegativeInfinity;
            var c = s[s.Length - 1];
            if (!(c >= '0' && c <= '9') && c != '.') return double.NaN;
            const NumberStyles how = NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint | NumberStyles.AllowExponent;
            return double.TryParse(s, how, CultureInfo.InvariantCulture, out var d) ? d : double.NaN;
        }

        public static double ParseFloat(string s)
        {
            var m = Re(@"^\s*([+-]?(?:\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?))", "").Match(s ?? "");
            return m.Success ? Num(m.Groups[1].Value.TrimEnd('.')) : double.NaN;
        }

        public static double ParseInt(string s, double radix = 10)
        {
            s = (s ?? "").Trim();
            var sign = s.StartsWith("-", StringComparison.Ordinal) ? -1 : 1;
            if (s.Length > 0 && (s[0] == '-' || s[0] == '+')) s = s.Substring(1);
            if ((radix == 16 || radix == 0) && s.StartsWith("0x", StringComparison.OrdinalIgnoreCase)) s = s.Substring(2);
            double all = 0;
            var i = 0;
            for (; i < s.Length; i++)
            {
                var c = char.ToLowerInvariant(s[i]);
                var d = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'z' ? c - 'a' + 10 : 99;
                if (d >= radix) break;
                all = all * radix + d;
            }
            return i == 0 ? double.NaN : sign * all;
        }

        // ---- numbers as text

        public static string Str(string s) => s ?? "undefined";
        public static string Str(bool x) => x ? "true" : "false";
        public static string Str(bool? x) => x.HasValue ? Str(x.Value) : "undefined";
        public static string Str(double? x) => x.HasValue ? Str(x.Value) : "undefined";

        public static string Str(object x)
        {
            switch (x)
            {
                case null: return "undefined";
                case string s: return s;
                case double d: return Str(d);
                case int i: return i.ToString(CultureInfo.InvariantCulture);
                case bool b: return Str(b);
                case IList l:
                    var parts = new List<string>();
                    foreach (var y in l) parts.Add(y == null ? "" : Str(y));
                    return string.Join(",", parts);
                case Exception e: return "Error: " + e.Message;
                default: return "[object Object]";
            }
        }

        static readonly double[] tens = MakeTens();

        static double[] MakeTens()
        {
            var t = new double[23];
            t[0] = 1;
            for (var i = 1; i < t.Length; i++) t[i] = t[i - 1] * 10;
            return t;
        }

        /// <summary>The shortest text that reads back as the same number, the way a browser writes it.</summary>
        public static string Str(double x)
        {
            if (x == 0) return "0";
            if (double.IsNaN(x)) return "NaN";
            if (double.IsInfinity(x)) return x > 0 ? "Infinity" : "-Infinity";
            if (x < 0) return "-" + Str(-x);
            if (x < 9007199254740992d && Math.Floor(x) == x) return ((long)x).ToString(CultureInfo.InvariantCulture);
            // Most numbers have a few decimals: the first count of them that reads back the same is the shortest.
            if (x < 1e15 && x >= 1e-6)
                for (var d = 1; d < tens.Length; d++)
                {
                    var n = Math.Round(x * tens[d]);
                    if (n >= 9007199254740992d) break;
                    if (n / tens[d] == x) return Written(((long)n).ToString(CultureInfo.InvariantCulture), -d);
                }
            var (digits, e) = Shortest(x);
            return Written(digits, e);
        }

        /// <summary>Digits times ten to the `e`.</summary>
        static string Written(string digits, int e)
        {
            var cut = digits.TrimEnd('0');
            e += digits.Length - cut.Length;
            digits = cut;
            var k = digits.Length;
            var n = k + e;
            if (k <= n && n <= 21) return digits + new string('0', n - k);
            if (0 < n && n <= 21) return digits.Substring(0, n) + "." + digits.Substring(n);
            if (-6 < n && n <= 0) return "0." + new string('0', -n) + digits;
            var p = (n - 1 < 0 ? "-" : "+") + Math.Abs(n - 1).ToString(CultureInfo.InvariantCulture);
            return (k == 1 ? digits : digits.Substring(0, 1) + "." + digits.Substring(1)) + "e" + p;
        }

        static void Split(double x, out BigInteger m, out int e)
        {
            var bits = BitConverter.DoubleToInt64Bits(x);
            var f = bits & 0xfffffffffffffL;
            var b = (int)((bits >> 52) & 0x7ff);
            m = b == 0 ? f : f | (1L << 52);
            e = b == 0 ? -1074 : b - 1075;
        }

        static (string, int) Shortest(double x)
        {
            Split(x, out var m, out var e);
            var even = m.IsEven;
            var edge = m == BigInteger.One << 52 && e > -1074;
            BigInteger r, s, up, down;
            if (e >= 0)
            {
                r = (m << e) * (edge ? 4 : 2);
                s = edge ? 4 : 2;
                down = BigInteger.One << e;
                up = edge ? down * 2 : down;
            }
            else
            {
                r = m * (edge ? 4 : 2);
                s = (BigInteger.One << -e) * (edge ? 4 : 2);
                down = 1;
                up = edge ? 2 : 1;
            }
            var k = (int)Math.Ceiling(Math.Log10(x) - 1e-10);
            if (k >= 0) s *= BigInteger.Pow(10, k);
            else
            {
                var t = BigInteger.Pow(10, -k);
                r *= t;
                up *= t;
                down *= t;
            }
            if (even ? r + up >= s : r + up > s) k++;
            else
            {
                r *= 10;
                up *= 10;
                down *= 10;
            }
            var digits = "";
            while (true)
            {
                var d = (int)BigInteger.DivRem(r, s, out r);
                bool low = even ? r <= down : r < down, high = even ? r + up >= s : r + up > s;
                if (!low && !high)
                {
                    digits += (char)('0' + d);
                    r *= 10;
                    up *= 10;
                    down *= 10;
                    continue;
                }
                if (high && (!low || r * 2 >= s)) d++;
                digits += (char)('0' + d);
                return (digits, k - digits.Length);
            }
        }

        public static string ToFixed(double x, double places)
        {
            var f = (int)places;
            if (double.IsNaN(x)) return "NaN";
            if (Math.Abs(x) >= 1e21) return Str(x);
            if (x < 0) return "-" + ToFixed(-x, f);
            string n = null;
            if (f <= 6)
            {
                var p = x * tens[f];
                var whole = Math.Floor(p);
                var rest = p - whole;
                // Near a half the last bit decides, so that is worked out exactly below.
                if (p < 1e12 && Math.Abs(rest - 0.5) > 1e-3)
                    n = ((long)(rest > 0.5 ? whole + 1 : whole)).ToString(CultureInfo.InvariantCulture);
            }
            if (n == null)
            {
                Split(x, out var m, out var e);
                m *= BigInteger.Pow(10, f);
                n = (e >= 0 ? m << e : (m + (BigInteger.One << (-e - 1))) >> -e).ToString(CultureInfo.InvariantCulture);
            }
            if (f == 0) return n;
            if (n.Length <= f) n = new string('0', f + 1 - n.Length) + n;
            return n.Substring(0, n.Length - f) + "." + n.Substring(n.Length - f);
        }

        public static string ToRadix(double x, double radix)
        {
            if (Math.Floor(x) != x) throw new Exception("only whole numbers have another base here");
            if (x < 0) return "-" + ToRadix(-x, radix);
            var s = "";
            do
            {
                var d = (int)(x % radix);
                s = (char)(d < 10 ? '0' + d : 'a' + d - 10) + s;
                x = Math.Floor(x / radix);
            } while (x > 0);
            return s;
        }

        /// <summary>1,234.5</summary>
        public static string Commas(double x) => Round3(x).ToString("#,##0.###", CultureInfo.InvariantCulture);

        static decimal Round3(double x) => Math.Round((decimal)x, 3, MidpointRounding.AwayFromZero);

        /// <summary>The numbers of a limp body, from the body itself or from a recorded list.</summary>
        public static double[] NumbersOf(object src) =>
            src is Ragdoll r ? r.pos : src as double[] ?? ((List<double>)src).ToArray();
    }
}
