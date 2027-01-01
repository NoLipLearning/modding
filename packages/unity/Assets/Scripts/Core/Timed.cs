using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;

namespace PaidLeave.Core
{
    /// What every part of a picture takes, for the speed test (`--speed`, and `ALONE=speed` outside Unity). A part that is timed inside another one
    /// is counted by itself and not in the outer one, so all of them together are the whole picture. Off, it costs nothing worth naming.
    public static class Timed
    {
        public static bool On;
        /// How much new memory was asked for so far, where somebody can say that. Unity's Mono can't.
        public static Func<long> Memory;
        sealed class Part { public string name; public long ticks, bytes, longest, now; public int times; }
        static readonly Dictionary<string, Part> all = new Dictionary<string, Part>();
        static readonly Stack<Part> open = new Stack<Part>();
        static long at, had;
        static int thread;

        /// `using (Timed.Of("people"))`. Only on the game's own thread: the painters and whoever builds a town are not part of a picture.
        public static Open Of(string name)
        {
            if (!On || thread != Environment.CurrentManagedThreadId) return default;
            Count();
            if (!all.TryGetValue(name, out var p)) all[name] = p = new Part { name = name };
            p.times++;
            open.Push(p);
            return new Open(true);
        }
        public readonly struct Open : IDisposable
        {
            readonly bool mine;
            internal Open(bool mine) => this.mine = mine;
            public void Dispose()
            {
                if (!mine || open.Count == 0) return;
                Count();
                open.Pop();
            }
        }
        /// What went by since the last time belongs to whoever is open.
        static void Count()
        {
            var (now, has) = (Stopwatch.GetTimestamp(), Memory?.Invoke() ?? 0);
            if (open.Count > 0) { var p = open.Peek(); p.ticks += now - at; p.now += now - at; p.bytes += has - had; }
            (at, had) = (Stopwatch.GetTimestamp(), Memory?.Invoke() ?? 0);
        }

        /// From here on.
        public static void Begin()
        {
            all.Clear();
            open.Clear();
            (On, thread, pictures) = (true, Environment.CurrentManagedThreadId, 0);
        }
        static int pictures;
        /// What took longest in the picture that is done: every part of a thousandth of a second or more, four at most.
        public static string Last = "";
        /// A picture is done.
        public static void Next()
        {
            if (!On) return;
            pictures++;
            double Ms(long t) => t * 1000d / Stopwatch.Frequency;
            Last = string.Join(", ", all.Values.Where(p => Ms(p.now) >= 1).OrderByDescending(p => p.now).Take(4).Select(p => FormattableString.Invariant($"{p.name} {Ms(p.now):0.0}")));
            foreach (var p in all.Values) (p.longest, p.now) = (Math.Max(p.longest, p.now), 0);
        }

        /// A line for each part, the slowest first: thousandths of a second in an average picture, the longest in any, how often a picture.
        public static string Say()
        {
            if (pictures == 0) return "";
            double Ms(long t) => t * 1000d / Stopwatch.Frequency;
            return string.Concat(all.Values.OrderByDescending(p => p.ticks).Select(p =>
                FormattableString.Invariant($"  {p.name,-34} {Ms(p.ticks) / pictures,7:0.00} ms, longest {Ms(p.longest),6:0.0}, {(double)p.times / pictures:0.0} times")
                + (Memory == null ? "\n" : FormattableString.Invariant($", {p.bytes / 1024d / pictures:0} KB new\n"))));
        }
    }
}
