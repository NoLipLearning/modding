using System;

namespace PaidLeave.Core
{
    /// Notices that the computer was asleep, which nobody tells a game. No Unity types.
    public sealed class Slept
    {
        /// So many seconds more on the wall than the game counted: a Mac's own count stands still while it sleeps. A PC's goes on, and there only
        /// a picture that took this long tells.
        const double More = 3, Long = 20;

        DateTime wall;
        TimeSpan count;
        bool begun;

        /// When it woke last, and for how long (seconds) it had slept.
        public (DateTime at, double slept)? Last { get; private set; }

        /// Once a picture: the time of day, and what a stopwatch says that never stops. True: it has just woken up.
        public bool Look(DateTime now, TimeSpan ran)
        {
            var (gone, counted) = ((now - wall).TotalSeconds, (ran - count).TotalSeconds);
            var woke = begun && (gone - counted > More || counted > Long);
            (wall, count, begun) = (now, ran, true);
            if (woke) Last = (now, gone);
            return woke;
        }
    }

    /// What a picture costs while somebody plays, for a bug report: by the time one is written the game stands still. No Unity types.
    public sealed class Spent
    {
        double ms, work;
        bool any;
        /// A picture took `ms`, `work` of it our own C#.
        public void Picture(double ms, double work)
        {
            (ms, work) = (Math.Min(ms, 250), Math.Min(work, 250));
            (this.ms, this.work) = any ? (this.ms + (ms - this.ms) * 0.05, this.work + (work - this.work) * 0.05) : (ms, work);
            any = true;
        }
        /// Null before anybody played.
        public string Say => any ? FormattableString.Invariant($"{ms:0.0} ms, {work:0.0} of it our own work") : null;
    }
}
