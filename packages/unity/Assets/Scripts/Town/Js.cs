using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    /// The few sums and words of the browser that C# has under another name, or does a little differently.
    public static class Js
    {
        public const double Sqrt2 = 1.4142135623730951, HalfRoot = 0.7071067811865476, Ln2 = 0.6931471805599453;
        /// The dice of the drawing: started over for every place, so a place is always built the same.
        static uint dice = 1;
        public static void Seed(uint s) => dice = s;
        public static double Random()
        {
            dice += 0x6d2b79f5;
            var t = dice;
            t = unchecked((t ^ (t >> 15)) * (t | 1));
            t ^= unchecked(t + (t ^ (t >> 7)) * (t | 61));
            return (t ^ (t >> 14)) / 4294967296.0;
        }
        /// Halves go up, also below nothing.
        public static double Round(double v) => Math.Floor(v + 0.5);
        public static double Hypot(double x, double y) => Math.Sqrt(x * x + y * y);
        public static double Hypot(double x, double y, double z) => Math.Sqrt(x * x + y * y + z * z);
        public static double Log2(double v) => Math.Log(v) / Ln2;
        public static int Imul(double a, double b) => unchecked(Int(a) * Int(b));
        public static double Max(params double[] all) { var m = double.NegativeInfinity; foreach (var v in all) m = Math.Max(m, v); return m; }
        public static double Min(params double[] all) { var m = double.PositiveInfinity; foreach (var v in all) m = Math.Min(m, v); return m; }
        public static double Max(IEnumerable<double> all) => Max(all.ToArray());
        public static double Min(IEnumerable<double> all) => Min(all.ToArray());
        /// The whole number of 32 bits that the browser's `|` and `>>` see.
        public static int Int(double v)
        {
            if (double.IsNaN(v) || double.IsInfinity(v)) return 0;
            if (v > int.MinValue && v < int.MaxValue) return (int)v;
            var m = Math.Truncate(v) % 4294967296.0;
            return unchecked((int)(uint)(m < 0 ? m + 4294967296.0 : m));
        }

        public static bool Truthy(double? v) => v.HasValue && v.Value != 0 && !double.IsNaN(v.Value);
        public static bool Truthy(string v) => !string.IsNullOrEmpty(v);
        public static bool Truthy(bool? v) => v == true;
        public static bool Truthy(object v) => v switch { null => false, bool b => b, string s => s.Length > 0, double d => d != 0 && !double.IsNaN(d), int i => i != 0, _ => true };
        public static double Or(double? a, double b) => Truthy(a) ? a.Value : b;
        public static string Or(string a, string b) => Truthy(a) ? a : b;

        /// A number as the browser writes it.
        public static string Str(double v)
        {
            if (v == 0) return "0";
            if (Math.Abs(v) < 1e15 && v == Math.Floor(v)) return ((long)v).ToString(CultureInfo.InvariantCulture);
            var s = v.ToString("R", CultureInfo.InvariantCulture);
            var e = s.IndexOf('E');
            if (e < 0) return s;
            var power = int.Parse(s.Substring(e + 1), CultureInfo.InvariantCulture);
            if (power < -7 || power >= 21) return $"{s.Substring(0, e)}e{(power < 0 ? "-" : "+")}{Math.Abs(power)}";
            var digits = s.Substring(0, e).Replace("-", "").Replace(".", "");
            var plain = power < 0 ? "0." + new string('0', -power - 1) + digits : digits.PadRight(power + 1, '0');
            return v < 0 ? "-" + plain : plain;
        }
        public static string Str(double? v) => v.HasValue ? Str(v.Value) : "undefined";
        public static string Str(bool v) => v ? "true" : "false";
        public static string Str(object v) => v switch { null => "undefined", double d => Str(d), bool b => Str(b), _ => v.ToString() };
        public static string Fixed(double v, int n) => v.ToString("F" + n, CultureInfo.InvariantCulture);
        public static string Radix(double v, double radix)
        {
            if (radix == 16) return ((long)v).ToString("x", CultureInfo.InvariantCulture);
            var n = Math.Abs((long)v);
            var s = "";
            do { s = "0123456789abcdefghijklmnopqrstuvwxyz"[(int)(n % (long)radix)] + s; n /= (long)radix; } while (n > 0);
            return v < 0 ? "-" + s : s;
        }
        public static double Number(object v) => v switch
        {
            double d => d, int i => i, bool b => b ? 1 : 0, null => double.NaN,
            string s => s.Trim().Length == 0 ? 0 : double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out var n) ? n : double.NaN,
            _ => Convert.ToDouble(v, CultureInfo.InvariantCulture),
        };
        public static double? MaybeNumber(object v) => v == null ? (double?)null : Number(v);
        /// A colour in a level file: a number, or a name such as "#a0b0c0".
        public static PaidLeave.Three.Color Paint(object v) => v == null ? null : v is string s ? new PaidLeave.Three.Color(s) : new PaidLeave.Three.Color(Number(v));
        public static bool IsFinite(double v) => !double.IsNaN(v) && !double.IsInfinity(v);
        public static bool IsInteger(double v) => IsFinite(v) && v == Math.Floor(v);

        public static List<T> Cat<T>(params IEnumerable<T>[] all) { var l = new List<T>(); foreach (var a in all) l.AddRange(a); return l; }
        public static bool IsList(object v) => v is IList;
        public static List<T> From<T>(IEnumerable<T> all) => new List<T>(all);
        public static List<T> From<T>(double n, Func<object, int, T> f) { var l = new List<T>(); for (var i = 0; i < n; i++) l.Add(f(null, i)); return l; }
        public static List<T> From<T>(double n, Func<object, T> f) => From(n, (_, __) => f(null));
        public static List<T> Blank<T>(double n) => new List<T>(new T[(int)n]);
        public static List<T> As<T>(IEnumerable all) => new List<T>(all.Cast<T>());
        public static IEnumerable<string> Keys<V>(Table<V> t) => t.Keys();
        public static IEnumerable<string> Keys<V>(Dictionary<string, V> t) => new List<string>(t.Keys);
        public static IEnumerable<V> Values<V>(Table<V> t) => t.Values();
        public static IEnumerable<(string, V)> Entries<V>(Table<V> t) => t;
        public static T? MaybeAt<T>(IReadOnlyList<T> l, int i) where T : struct => l != null && i >= 0 && i < l.Count ? l[i] : (T?)null;

        /// One of the numbers of a pair or a triple, by a count.
        public static T Of<T>((T, T) t, int i) => i == 0 ? t.Item1 : t.Item2;
        public static T Of<T>((T, T, T) t, int i) => i == 0 ? t.Item1 : i == 1 ? t.Item2 : t.Item3;
        public static T Of<T>((T, T, T, T) t, int i) => i == 0 ? t.Item1 : i == 1 ? t.Item2 : i == 2 ? t.Item3 : t.Item4;
        public static T Of<T>((T, T, T, T, T) t, int i) => i == 4 ? t.Item5 : Of((t.Item1, t.Item2, t.Item3, t.Item4), i);
        public static T Of<T>((T, T, T, T, T, T) t, int i) => i == 5 ? t.Item6 : Of((t.Item1, t.Item2, t.Item3, t.Item4, t.Item5), i);
        public static T Of<T>((T, T, T, T, T, T, T) t, int i) => i == 6 ? t.Item7 : Of((t.Item1, t.Item2, t.Item3, t.Item4, t.Item5, t.Item6), i);
        public static bool Is(double a, double b) => a.Equals(b) && (a != 0 || double.IsNegative(a) == double.IsNegative(b));
        /// One dot of a picture: kept between 0 and 255 and rounded the way a canvas does it (a half goes to the even one).
        public static byte Dot(double v) => (byte)Math.Round(Math.Min(255, Math.Max(0, v)), MidpointRounding.ToEven);
        /// What a level file says about a thing, as an object with those names.
        public static T Read<T>(Table<object> t) where T : new() => (T)Fill(new T(), t);
        static object Fill(object to, Table<object> t)
        {
            if (t != null)
                foreach (var f in to.GetType().GetFields())
                    if (t.Has(f.Name) && t[f.Name] != null) f.SetValue(to, Fit(t[f.Name], f.FieldType));
            return to;
        }
        static object Fit(object v, Type to)
        {
            to = Nullable.GetUnderlyingType(to) ?? to;
            if (v == null || to.IsInstanceOfType(v)) return v;
            if (v is Table<object> t) return Fill(Activator.CreateInstance(to), t);
            if (!(v is IList l)) return Convert.ChangeType(v, to, CultureInfo.InvariantCulture);
            var kinds = to.GetGenericArguments();
            if (to.IsValueType) return Activator.CreateInstance(to, kinds.Select((k, i) => i < l.Count ? Fit(l[i], k) : k.IsValueType ? Activator.CreateInstance(k) : null).ToArray());
            var list = (IList)Activator.CreateInstance(to);
            foreach (var x in l) list.Add(Fit(x, kinds[0]));
            return list;
        }
        /// `x` with a few changes made to it.
        public static T With<T>(T x, Action<T> f) { f(x); return x; }
        static readonly System.Collections.Concurrent.ConcurrentDictionary<(string, RegexOptions), Regex> patterns = new System.Collections.Concurrent.ConcurrentDictionary<(string, RegexOptions), Regex>();
        /// A pattern, read once: reading it takes far longer than using it, and some are asked for thousands of times in a town.
        public static Regex Rx(string pattern, RegexOptions how = RegexOptions.None) => patterns.GetOrAdd((pattern, how), p => new Regex(p.Item1, p.Item2));
        public static bool Test(this Regex r, string s) => r.IsMatch(s ?? "undefined");

        public static PaidLeave.Three.Vector3 At(this Vec3 v) => v == null ? null : new PaidLeave.Three.Vector3(v.x, v.y, v.z);

        /* ---------- lists ---------- */
        public static void ForEach<K, V>(this JsMap<K, V> m, Action<V, K> f) => m.ForAll(f);
        public static void ForEach<K, V>(this JsMap<K, V> m, Action<V> f) => m.ForAll(f);
        public static void ForEach<T>(this JsSet<T> m, Action<T> f) => m.ForAll(f);
        public static bool ContainsKey<V>(this Table<V> t, string k) => t.Has(k);
        public static List<T> Flat<T>(this IEnumerable<List<T>> l) => new List<T>(l.SelectMany(x => x));
        public static List<double> Sub(this float[] l, int from, int to) { var r = new List<double>(to - from); for (var i = from; i < to; i++) r.Add(l[i]); return r; }
        public static string MaybeAt(this IReadOnlyList<string> l, int i) => l.At(i);
        public static void Deconstruct<T>(this IReadOnlyList<T> l, out T a, out T b) { a = l.At(0); b = l.At(1); }
        public static void Deconstruct<T>(this IReadOnlyList<T> l, out T a, out T b, out T c) { a = l.At(0); b = l.At(1); c = l.At(2); }
        public static void Deconstruct<T>(this IReadOnlyList<T> l, out T a, out T b, out T c, out T d) { a = l.At(0); b = l.At(1); c = l.At(2); d = l.At(3); }
        public static IEnumerable<(int, T)> Entries<T>(this IReadOnlyList<T> l) { for (var i = 0; i < l.Count; i++) yield return (i, l[i]); }
        public static List<R> Map<T, R>(this IEnumerable<T> l, Func<T, R> f) { var to = new List<R>(); foreach (var x in l) to.Add(f(x)); return to; }
        public static List<R> Map<T, R>(this IEnumerable<T> l, Func<T, int, R> f) { var to = new List<R>(); var i = 0; foreach (var x in l) to.Add(f(x, i++)); return to; }
        public static List<R> FlatMap<T, R>(this IEnumerable<T> l, Func<T, IEnumerable<R>> f) { var to = new List<R>(); foreach (var x in l) to.AddRange(f(x)); return to; }
        public static List<R> FlatMap<T, R>(this IEnumerable<T> l, Func<T, int, IEnumerable<R>> f) { var to = new List<R>(); var i = 0; foreach (var x in l) to.AddRange(f(x, i++)); return to; }
        public static List<T> Filter<T>(this IEnumerable<T> l, Func<T, bool> f) { var to = new List<T>(); foreach (var x in l) if (f(x)) to.Add(x); return to; }
        public static List<T> Filter<T>(this IEnumerable<T> l, Func<T, int, bool> f) { var to = new List<T>(); var i = 0; foreach (var x in l) if (f(x, i++)) to.Add(x); return to; }
        public static bool Some<T>(this IEnumerable<T> l, Func<T, bool> f) { foreach (var x in l) if (f(x)) return true; return false; }
        public static bool Every<T>(this IEnumerable<T> l, Func<T, bool> f) { foreach (var x in l) if (!f(x)) return false; return true; }
        public static T Find<T>(this IEnumerable<T> l, Func<T, bool> f) { foreach (var x in l) if (f(x)) return x; return default; }
        public static int FindIndex<T>(this IEnumerable<T> l, Func<T, bool> f) { var i = 0; foreach (var x in l) { if (f(x)) return i; i++; } return -1; }
        public static void ForEach<T>(this IEnumerable<T> l, Action<T> f) { foreach (var x in l) f(x); }
        public static void ForEach<T>(this IEnumerable<T> l, Action<T, int> f) { var i = 0; foreach (var x in l) f(x, i++); }
        public static R Reduce<T, R>(this IEnumerable<T> l, Func<R, T, R> f, R from) { foreach (var x in l) from = f(from, x); return from; }
        public static bool Has<T>(this IEnumerable<T> l, T x) => l.Contains(x);
        public static bool Has(this IEnumerable<double> l, double? x) => x.HasValue && l.Contains(x.Value);
        public static T At<T>(this IReadOnlyList<T> l, int i) { if (i < 0) i += l.Count; return i >= 0 && i < l.Count ? l[i] : default; }
        public static List<T> Sub<T>(this IReadOnlyList<T> l, int from = 0, int to = int.MaxValue)
        {
            if (from < 0) from = Math.Max(0, l.Count + from);
            if (to < 0) to = l.Count + to;
            var r = new List<T>();
            for (var i = from; i < Math.Min(to, l.Count); i++) r.Add(l[i]);
            return r;
        }
        public static List<T> Splice<T>(this List<T> l, int from, int n = int.MaxValue)
        {
            if (from < 0) from = Math.Max(0, l.Count + from);
            n = Math.Min(n, l.Count - from);
            var r = l.GetRange(from, n);
            l.RemoveRange(from, n);
            return r;
        }
        public static void Push<T>(this List<T> l, params T[] all) => l.AddRange(all);
        public static void Unshift<T>(this List<T> l, params T[] all) => l.InsertRange(0, all);
        public static T Pop<T>(this List<T> l) { if (l.Count == 0) return default; var x = l[l.Count - 1]; l.RemoveAt(l.Count - 1); return x; }
        public static T Shift<T>(this List<T> l) { if (l.Count == 0) return default; var x = l[0]; l.RemoveAt(0); return x; }
        public static List<T> Cat<T>(this List<T> l, params T[] more) { var r = new List<T>(l); r.AddRange(more); return r; }
        public static List<T> Reversed<T>(this List<T> l) { l.Reverse(); return l; }
        /// Those that are worth the same keep their order.
        public static List<T> Sorted<T>(this List<T> l, Func<T, T, double> f)
        {
            var r = new List<T>(l.OrderBy(x => x, Comparer<T>.Create((a, b) => Math.Sign(f(a, b)))));
            l.Clear(); l.AddRange(r);
            return l;
        }
        public static List<R> Map<T, R>(this (T, T) t, Func<T, R> f) => new List<R> { f(t.Item1), f(t.Item2) };
        public static byte[] Filled(this byte[] l, byte x) { for (var i = 0; i < l.Length; i++) l[i] = x; return l; }
        public static List<T> Filled<T>(this List<T> l, T x) { for (var i = 0; i < l.Count; i++) l[i] = x; return l; }
        public static string Join<T>(this IEnumerable<T> l, string with = ",") => string.Join(with, l.Select(x => x is double d ? Str(d) : x?.ToString() ?? ""));
        public static void SetLength<T>(this List<T> l, int n) => l.RemoveRange(n, l.Count - n);
        public static void Set(this float[] a, IReadOnlyList<double> from, int at = 0) { for (var i = 0; i < from.Count; i++) a[at + i] = (float)from[i]; }
        public static void Set(this byte[] a, IReadOnlyList<double> from, int at = 0) { for (var i = 0; i < from.Count; i++) a[at + i] = (byte)Math.Max(0, Math.Min(255, Math.Round(from[i]))); }
        public static void Set(this float[] a, float[] from, int at = 0) => from.CopyTo(a, at);
        public static object Get(this Dictionary<string, object> d, string k) => d.TryGetValue(k, out var v) ? v : null;

        /* ---------- words ---------- */
        public static List<string> Cut(this string s, string at) => at == "" ? new List<string>(s.Select(c => c.ToString())) : new List<string>(s.Split(new[] { at }, StringSplitOptions.None));
        public static string Sub(this string s, int from, int to = int.MaxValue)
        {
            if (from < 0) from = Math.Max(0, s.Length + from);
            if (to < 0) to = s.Length + to;
            to = Math.Min(to, s.Length);
            return from >= to ? "" : s.Substring(from, to - from);
        }
        /// The first one only.
        public static string Swap(this string s, Regex a, string b) => a.Replace(s, b, 1);
        public static string Swap(this string s, string a, string b) { var i = s.IndexOf(a, StringComparison.Ordinal); return i < 0 ? s : s.Substring(0, i) + b + s.Substring(i + a.Length); }
        public static double Code(this string s, int i) => s[i];
        public static string Repeat(this string s, double n) => new StringBuilder().Insert(0, s, (int)n).ToString();
    }
}
