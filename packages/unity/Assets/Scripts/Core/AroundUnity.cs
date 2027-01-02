using System;
using System.Runtime.InteropServices;

namespace PaidLeave.Core
{
    /// What else the computer did while one picture of the speed test was made (`--speed`, Windows only). A long picture in which the game's own
    /// thread hardly worked was a wait, and this tells for what: the game's other threads (painters, sound, the memory's sweeper), other programs
    /// (then the whole computer is busy and the game is not), or memory that had to be fetched (many pages).
    static class Around
    {
        public struct Seen { public bool known; public ulong mine, game; public long idle, all; public uint pages; }
#if UNITY_STANDALONE_WIN && !UNITY_EDITOR
        [StructLayout(LayoutKind.Sequential)]
        struct Counters { public uint size, pages; public UIntPtr a, b, c, d, e, f, g, h; }
        [DllImport("kernel32.dll")] static extern IntPtr GetCurrentThread();
        [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
        [DllImport("kernel32.dll")] static extern bool QueryThreadCycleTime(IntPtr thread, out ulong cycles);
        [DllImport("kernel32.dll")] static extern bool QueryProcessCycleTime(IntPtr process, out ulong cycles);
        [DllImport("kernel32.dll")] static extern bool GetSystemTimes(out long idle, out long kernel, out long user);
        [DllImport("kernel32.dll")] static extern bool K32GetProcessMemoryInfo(IntPtr process, ref Counters counters, uint size);

        static double perMs;
        /// How many of the processor's own ticks go into a thousandth of a second: the best of a few short runs, as one of them may be interrupted.
        static double PerMs()
        {
            if (perMs > 0) return perMs;
            for (var n = 0; n < 5; n++)
            {
                QueryThreadCycleTime(GetCurrentThread(), out var from);
                var watch = System.Diagnostics.Stopwatch.StartNew();
                while (watch.Elapsed.TotalMilliseconds < 2) { }
                QueryThreadCycleTime(GetCurrentThread(), out var to);
                perMs = Math.Max(perMs, (to - from) / watch.Elapsed.TotalMilliseconds);
            }
            return perMs;
        }

        public static Seen Now()
        {
            PerMs();
            var s = new Seen { known = true };
            QueryThreadCycleTime(GetCurrentThread(), out s.mine);
            QueryProcessCycleTime(GetCurrentProcess(), out s.game);
            if (GetSystemTimes(out s.idle, out var kernel, out var user)) s.all = kernel + user;
            var c = new Counters { size = (uint)Marshal.SizeOf<Counters>() };
            if (K32GetProcessMemoryInfo(GetCurrentProcess(), ref c, c.size)) s.pages = c.pages;
            return s;
        }

        /// From then until now, in words. The computer's own share comes in steps of about 16 ms, so it says something for long pictures only.
        public static string Since(in Seen from)
        {
            if (!from.known) return "";
            var now = Now();
            var (mine, game) = ((now.mine - from.mine) / perMs, (now.game - from.game) / perMs);
            var all = now.all - from.all;
            return FormattableString.Invariant($" (our thread worked {mine:0.0} of them, the game's other threads {game - mine:0.0}, the computer was {(all > 0 ? 100 - 100d * (now.idle - from.idle) / all : 0):0}% busy, {now.pages - from.pages} pages fetched)");
        }
#else
        public static Seen Now() => default;
        public static string Since(in Seen from) => "";
#endif
    }
}
