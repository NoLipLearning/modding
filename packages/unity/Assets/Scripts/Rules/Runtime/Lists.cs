using System;
using System.Collections;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    /// <summary>
    /// What the rules do with lists beyond what C# has: reading past the end gives null, writing past the end
    /// makes the list longer, and a list can grow while it is being walked.
    /// </summary>
    public static class Lists
    {
        static bool Place(double at, int count, out int i)
        {
            i = (int)at;
            return i == at && i >= 0 && i < count;
        }

        public static T At<T>(this List<T> list, double at) where T : class
        {
            if (at < 0) at += 0;
            return Place(at, list.Count, out var i) ? list[i] : null;
        }

        public static double? At(this List<double?> list, double at) => Place(at, list.Count, out var i) ? list[i] : null;
        public static bool? At(this List<bool?> list, double at) => Place(at, list.Count, out var i) ? list[i] : null;
        public static double? At(this double[] list, double at) => Place(at, list.Length, out var i) ? list[i] : (double?)null;
        public static double? At(this byte[] list, double at) => Place(at, list.Length, out var i) ? list[i] : (double?)null;
        public static double? At(this int[] list, double at) => Place(at, list.Length, out var i) ? list[i] : (double?)null;

        /// <summary>The one `back` places from the end (1 is the last).</summary>
        public static T FromEnd<T>(this List<T> list, int back) where T : class =>
            back <= list.Count ? list[list.Count - back] : null;

        public static T Put<T>(this List<T> list, double at, T value)
        {
            var i = (int)at;
            if (i != at || i < 0) return value;
            while (list.Count < i) list.Add(default);
            if (i == list.Count) list.Add(value);
            else list[i] = value;
            return value;
        }

        public static void SetLength<T>(this List<T> list, double n)
        {
            if (n < list.Count) list.RemoveRange((int)n, list.Count - (int)n);
            else while (list.Count < n) list.Add(default);
        }

        public static T Pop<T>(this List<T> list) where T : class
        {
            if (list.Count == 0) return null;
            var x = list[list.Count - 1];
            list.RemoveAt(list.Count - 1);
            return x;
        }

        public static T Shift<T>(this List<T> list) where T : class
        {
            if (list.Count == 0) return null;
            var x = list[0];
            list.RemoveAt(0);
            return x;
        }

        public static double Push<T>(this List<T> list, params T[] more)
        {
            list.AddRange(more);
            return list.Count;
        }

        /// <summary>Adds all of `more`, which may be the list itself or nothing.</summary>
        public static void AddAll<T>(this List<T> list, IEnumerable<T> more)
        {
            if (more != null) list.AddRange(more);
        }

        static int From(double at, int count) =>
            double.IsNaN(at) ? 0 : at < 0 ? (int)Math.Max(0, count + Math.Truncate(at)) : (int)Math.Min(count, at);

        public static List<T> Slice<T>(this List<T> list, double from = 0, double to = double.PositiveInfinity)
        {
            int a = From(from, list.Count), b = From(to, list.Count);
            return a < b ? list.GetRange(a, b - a) : new List<T>();
        }

        public static double[] Slice(this double[] list, double from = 0, double to = double.PositiveInfinity)
        {
            int a = From(from, list.Length), b = From(to, list.Length);
            var part = new double[Math.Max(0, b - a)];
            Array.Copy(list, a, part, 0, part.Length);
            return part;
        }

        public static List<T> Splice<T>(this List<T> list, double at, double drop = double.PositiveInfinity, List<T> add = null)
        {
            var i = From(at, list.Count);
            var n = (int)Math.Max(0, Math.Min(list.Count - i, drop));
            var gone = list.GetRange(i, n);
            list.RemoveRange(i, n);
            if (add != null) list.InsertRange(i, add);
            return gone;
        }

        public static List<T> Concat<T>(this List<T> list, params List<T>[] more)
        {
            var all = new List<T>(list);
            foreach (var m in more) all.AddRange(m);
            return all;
        }

        public static List<T> Reversed<T>(this List<T> list)
        {
            list.Reverse();
            return list;
        }

        public static List<T> Fill<T>(this List<T> list, T value, double from = 0, double to = double.PositiveInfinity)
        {
            for (int i = From(from, list.Count), n = From(to, list.Count); i < n; i++) list[i] = value;
            return list;
        }

        public static double[] Fill(this double[] list, double value, double from = 0, double to = double.PositiveInfinity)
        {
            for (int i = From(from, list.Length), n = From(to, list.Length); i < n; i++) list[i] = value;
            return list;
        }

        public static byte[] Fill(this byte[] list, double value, double from = 0, double to = double.PositiveInfinity)
        {
            for (int i = From(from, list.Length), n = From(to, list.Length); i < n; i++) list[i] = (byte)value;
            return list;
        }

        public static int[] Fill(this int[] list, double value, double from = 0, double to = double.PositiveInfinity)
        {
            for (int i = From(from, list.Length), n = From(to, list.Length); i < n; i++) list[i] = (int)value;
            return list;
        }

        public static void Set(this double[] list, IReadOnlyList<double> from, double at = 0)
        {
            for (var i = 0; i < from.Count; i++) list[(int)at + i] = from[i];
        }

        public static void Set(this byte[] list, IReadOnlyList<byte> from, double at = 0)
        {
            for (var i = 0; i < from.Count; i++) list[(int)at + i] = from[i];
        }

        public static List<T> ToList<T>(this IEnumerable<T> from) => new List<T>(from);

        // ---- with the place in the list

        public static List<R> Map<T, R>(this List<T> list, Func<T, double, R> to)
        {
            var r = new List<R>(list.Count);
            for (var i = 0; i < list.Count; i++) r.Add(to(list[i], i));
            return r;
        }

        public static List<R> Map<R>(this double[] list, Func<double, double, R> to)
        {
            var r = new List<R>(list.Length);
            for (var i = 0; i < list.Length; i++) r.Add(to(list[i], i));
            return r;
        }

        public static List<R> Map<R>(this double[] list, Func<double, R> to) => list.Map((x, _) => to(x));

        public static List<T> Filter<T>(this List<T> list, Func<T, double, bool> keep)
        {
            var r = new List<T>();
            for (var i = 0; i < list.Count; i++)
            {
                var x = list[i];
                if (keep(x, i)) r.Add(x);
            }
            return r;
        }

        public static List<double> Filter(this double[] list, Func<double, double, bool> keep) =>
            new List<double>(list).Filter(keep);

        public static bool Some<T>(this List<T> list, Func<T, double, bool> test)
        {
            for (var i = 0; i < list.Count; i++) if (test(list[i], i)) return true;
            return false;
        }

        public static bool Some(this double[] list, Func<double, bool> test)
        {
            foreach (var x in list) if (test(x)) return true;
            return false;
        }

        public static bool Every<T>(this List<T> list, Func<T, double, bool> test)
        {
            for (var i = 0; i < list.Count; i++) if (!test(list[i], i)) return false;
            return true;
        }

        public static bool Every(this double[] list, Func<double, bool> test)
        {
            foreach (var x in list) if (!test(x)) return false;
            return true;
        }

        public static int IndexWhere<T>(this List<T> list, Func<T, double, bool> test)
        {
            for (var i = 0; i < list.Count; i++) if (test(list[i], i)) return i;
            return -1;
        }

        public static int IndexWhere(this double[] list, Func<double, bool> test)
        {
            for (var i = 0; i < list.Length; i++) if (test(list[i])) return i;
            return -1;
        }

        public static T First<T>(this List<T> list, Func<T, double, bool> test) where T : class
        {
            for (var i = 0; i < list.Count; i++) if (test(list[i], i)) return list[i];
            return null;
        }

        public static void ForAll<T>(this List<T> list, Action<T> act)
        {
            var n = list.Count;
            for (var i = 0; i < n && i < list.Count; i++) act(list[i]);
        }

        public static void ForAll<T>(this List<T> list, Action<T, double> act)
        {
            var n = list.Count;
            for (var i = 0; i < n && i < list.Count; i++) act(list[i], i);
        }

        public static void ForAll(this double[] list, Action<double, double> act)
        {
            for (var i = 0; i < list.Length; i++) act(list[i], i);
        }

        public static List<R> FlatMap<T, R>(this List<T> list, Func<T, List<R>> to)
        {
            var r = new List<R>();
            for (var i = 0; i < list.Count; i++) r.AddRange(to(list[i]));
            return r;
        }

        public static List<R> FlatMap<T, R>(this List<T> list, Func<T, double, List<R>> to)
        {
            var r = new List<R>();
            for (var i = 0; i < list.Count; i++) r.AddRange(to(list[i], i));
            return r;
        }

        public static List<T> Flat<T>(this List<List<T>> list) => list.FlatMap(x => x);

        /// <summary>Lists in the list are laid open, one level deep.</summary>
        public static List<object> Flat(this List<object> list)
        {
            var r = new List<object>();
            foreach (var x in list)
                if (x is System.Collections.IList inner) foreach (var y in inner) r.Add(y);
                else r.Add(x);
            return r;
        }

        public static R Reduce<T, R>(this List<T> list, R from, Func<R, T, R> next)
        {
            for (var i = 0; i < list.Count; i++) from = next(from, list[i]);
            return from;
        }

        public static R Reduce<T, R>(this List<T> list, R from, Func<R, T, double, R> next)
        {
            for (var i = 0; i < list.Count; i++) from = next(from, list[i], i);
            return from;
        }

        public static double Reduce(this double[] list, double from, Func<double, double, double> next)
        {
            foreach (var x in list) from = next(from, x);
            return from;
        }

        public static double Reduce(this double[] list, double from, Func<double, double, double, double> next)
        {
            for (var i = 0; i < list.Length; i++) from = next(from, list[i], i);
            return from;
        }

        public static T Reduce<T>(this List<T> list, Func<T, T, T> next)
        {
            if (list.Count == 0) throw new Exception("Reduce of empty list with no initial value");
            var all = list[0];
            for (var i = 1; i < list.Count; i++) all = next(all, list[i]);
            return all;
        }

        public static List<(double, T)> Entries<T>(this List<T> list) => list.Map((x, i) => (i, x));
        public static List<double> Places<T>(this List<T> list) => list.Map((_, i) => i);

        public static string Join<T>(this List<T> list, string with) =>
            string.Join(with, list.ConvertAll(x => x == null ? "" : Js.Str((object)x)));

        // ---- sorting: what counts as equal stays in the order it was in

        public static List<T> SortJs<T>(this List<T> list, Func<T, T, double> compare)
        {
            var n = list.Count;
            if (n < 2) return list;
            var a = list.ToArray();
            for (var from = 0; from < n; from += 8)
                for (var i = from + 1; i < Math.Min(from + 8, n); i++)
                {
                    var x = a[i];
                    var j = i - 1;
                    for (; j >= from && compare(a[j], x) > 0; j--) a[j + 1] = a[j];
                    a[j + 1] = x;
                }
            var b = n > 8 ? new T[n] : a;
            for (var size = 8; size < n; size *= 2)
            {
                for (var lo = 0; lo < n; lo += size * 2)
                {
                    int mid = Math.Min(lo + size, n), hi = Math.Min(lo + size * 2, n), p = lo, q = mid;
                    for (var k = lo; k < hi; k++) b[k] = q >= hi || (p < mid && !(compare(a[p], a[q]) > 0)) ? a[p++] : a[q++];
                }
                var t = a;
                a = b;
                b = t;
            }
            for (var i = 0; i < n; i++) list[i] = a[i];
            return list;
        }

        public static List<T> SortJs<T>(this List<T> list) =>
            list.SortJs((a, b) => string.CompareOrdinal(Js.Str((object)a), Js.Str((object)b)));

        // ---- walking a list that may change on the way

        public static Walk<T> Each<T>(this List<T> list) => new Walk<T>(list);

        public struct Walk<T>
        {
            readonly List<T> list;
            int i;

            internal Walk(List<T> list)
            {
                this.list = list;
                i = -1;
            }

            public Walk<T> GetEnumerator() => this;
            public T Current => list[i];
            public bool MoveNext() => ++i < list.Count;
        }
    }

    /// <summary>The same for lists of numbers, yes or no and pairs, where nothing there is `null` of that.</summary>
    public static class ValueLists
    {
        public static T? At<T>(this List<T> list, double at) where T : struct
        {
            var i = (int)at;
            return i == at && i >= 0 && i < list.Count ? list[i] : (T?)null;
        }

        public static T? FromEnd<T>(this List<T> list, int back) where T : struct =>
            back <= list.Count ? list[list.Count - back] : (T?)null;

        public static T? Pop<T>(this List<T> list) where T : struct
        {
            if (list.Count == 0) return null;
            var x = list[list.Count - 1];
            list.RemoveAt(list.Count - 1);
            return x;
        }

        public static T? Shift<T>(this List<T> list) where T : struct
        {
            if (list.Count == 0) return null;
            var x = list[0];
            list.RemoveAt(0);
            return x;
        }

        public static T? First<T>(this List<T> list, Func<T, bool> test) where T : struct
        {
            for (var i = 0; i < list.Count; i++) if (test(list[i])) return list[i];
            return null;
        }

        public static T? First<T>(this List<T> list, Func<T, double, bool> test) where T : struct
        {
            for (var i = 0; i < list.Count; i++) if (test(list[i], i)) return list[i];
            return null;
        }

        public static T? FirstLast<T>(this List<T> list, Func<T, bool> test) where T : struct
        {
            for (var i = list.Count - 1; i >= 0; i--) if (test(list[i])) return list[i];
            return null;
        }
    }
}
