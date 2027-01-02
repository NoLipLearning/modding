using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Core
{
    /// "Auto" graphics: keeps the time of a picture inside the budget by moving between presets (client/src/perf.ts). Down after 2 s over
    /// budget, up after 8 s comfortably under it, and 4 s of peace after every change. A preset that turned out too heavy is left alone for
    /// a minute, then two, then four: every change stalls the picture for a moment, and a machine between two presets went up and down all
    /// evening (Eric's report 589).
    public sealed class PerfGovernor
    {
        static readonly string[] Ladder = { "low", "medium", "high" };
        /// Thousandths of a second for a picture: 60 a second.
        public const double Budget = 1000.0 / 60;
        /// One picture longer than this, and not the next one too, is a stall.
        const double Stall = 80;

        readonly double budget;
        double over, under, cooldown, t;
        bool stalled;
        /// For each preset that was too heavy: until when (in seconds played) it is left alone, and for how long.
        readonly Dictionary<string, (double until, double wait)> heavy = new Dictionary<string, (double, double)>();

        public double AvgMs { get; private set; }
        public string Quality { get; private set; }

        public PerfGovernor(string start, double budget = Budget) => (Quality, this.budget, AvgMs) = (start, budget, budget);

        /// One picture took `ms`. Gives the new preset when it should change, else null.
        public string Frame(double ms)
        {
            var dt = Math.Min(ms, 250) / 1000; // looking at another window isn't a slow picture
            t += dt;
            // A stall (a door opening on a new place) says nothing about how heavy the picture is.
            var alone = ms > Stall && !stalled;
            stalled = ms > Stall;
            if (alone) return null;
            AvgMs += (Math.Min(ms, 250) - AvgMs) * 0.05;
            cooldown = Math.Max(0, cooldown - dt);
            over = AvgMs > budget * 1.15 ? over + dt : 0;
            under = AvgMs < budget * 0.6 ? under + dt : 0;
            if (cooldown > 0) return null;
            var i = Array.IndexOf(Ladder, Quality);
            string next = null;
            var up = i + 1 < Ladder.Length ? Ladder[i + 1] : null;
            if (over >= 2 && i > 0)
            {
                next = Ladder[i - 1];
                var wait = Math.Min(960, (heavy.TryGetValue(Quality, out var h) ? h.wait : 30) * 2);
                heavy[Quality] = (t + wait, wait);
            }
            else if (under >= 8 && up != null && t >= (heavy.TryGetValue(up, out var u) ? u.until : 0)) next = up;
            if (next == null) return null;
            Quality = next;
            over = under = 0;
            cooldown = 4;
            return next;
        }

        /// The computer has just woken up and has much else to do: what came before doesn't count, and what comes now not for a while.
        public void Woke()
        {
            (AvgMs, over, under, cooldown) = (budget, 0, 0, 10);
            heavy.Clear();
        }

        public void Reset(string q)
        {
            // The ladder stops at High; Ultra is a fixed choice only.
            Quality = q == "ultra" ? "high" : q;
            AvgMs = budget;
            over = under = cooldown = 0;
            heavy.Clear();
        }
    }

    /// Times the first pictures of the menu for Auto's first guess: after `warmup` and `frames` it answers once, with their median.
    public sealed class PerfProbe
    {
        readonly int frames, warmup;
        readonly List<double> times = new List<double>();
        int n;
        public bool Done { get; private set; }
        public PerfProbe(int frames = 45, int warmup = 15) => (this.frames, this.warmup) = (frames, warmup);

        public double? Feed(double ms)
        {
            if (Done || n++ < warmup) return null;
            times.Add(Math.Min(ms, 250));
            if (times.Count < frames) return null;
            Done = true;
            times.Sort();
            return times[times.Count / 2];
        }

        /// Names of graphics cards that mean there is none: Auto starts those on Low.
        static readonly Regex software = new Regex("swiftshader|llvmpipe|software|basic render|softpipe", RegexOptions.IgnoreCase);

        /// The first guess from how long one picture took to make (work only, not the wait for the screen) with Medium on.
        public static string Preset(double workMs, string gpu = "") =>
            software.IsMatch(gpu ?? "") ? "low" : workMs < 5 ? "high" : workMs < 14 ? "medium" : "low";
    }
}
