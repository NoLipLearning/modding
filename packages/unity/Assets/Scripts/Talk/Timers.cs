using System;
using System.Collections.Generic;

namespace PaidLeave.Talk
{
    /// The clock and the alarms a web page has: `performance.now`, `Date.now`, `setTimeout`, `clearTimeout`. In milliseconds.
    public interface ITimers
    {
        double Now { get; }
        double Date { get; }
        int SetTimeout(Action what, double ms);
        void ClearTimeout(int id);
    }

    /// Alarms that go off when `Run` is called: once a picture, on the game's own thread.
    public sealed class Timers : ITimers
    {
        readonly Func<double> now, date;
        readonly List<(double due, int id, Action what)> waiting = new List<(double, int, Action)>();
        int next = 1;

        public Timers(Func<double> now, Func<double> date) => (this.now, this.date) = (now, date);

        public double Now => now();
        public double Date => date();
        public int SetTimeout(Action what, double ms)
        {
            waiting.Add((now() + Math.Max(0, ms), next, what));
            return next++;
        }
        public void ClearTimeout(int id) => waiting.RemoveAll(w => w.id == id);

        /// Everything that is due, the earliest first. What is set meanwhile waits for the next time.
        public void Run()
        {
            var (t, until) = (now(), next);
            while (true)
            {
                var first = -1;
                for (var i = 0; i < waiting.Count; i++)
                    if (waiting[i].due <= t && waiting[i].id < until && (first < 0 || waiting[i].due < waiting[first].due)) first = i;
                if (first < 0) return;
                var what = waiting[first].what;
                waiting.RemoveAt(first);
                what();
            }
        }
    }
}
