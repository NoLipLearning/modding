using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Online
{
    /// The clock and the alarms of a web page, as online play uses them.
    public interface IClock
    {
        /// Milliseconds, only ever forward (`performance.now()`).
        double Now { get; }
        /// `setTimeout` and `setInterval`; the number is for `Stop`.
        int After(double ms, Action f);
        int Every(double ms, Action f);
        void Stop(int id);
    }

    /// Alarms that ring when the game says what time it is: once a picture, on the game's own thread, so nothing here ever
    /// runs beside the game. As bridge/web.ts does it.
    public sealed class Alarms : IClock
    {
        sealed class Alarm { public int Id; public double At, Every; public Action Do; }
        readonly Dictionary<int, Alarm> all = new Dictionary<int, Alarm>();
        int ids;
        /// The picture's clock, in seconds.
        internal double Seconds;
        /// A fault in one alarm is told, and does not stop the others.
        public Action<Exception> Fault = e => { };

        public double Now => Seconds * 1000;
        public int After(double ms, Action f) => Set(f, Math.Max(0, ms), false);
        public int Every(double ms, Action f) => Set(f, Math.Max(4, ms), true);
        int Set(Action f, double ms, bool again)
        {
            all[++ids] = new Alarm { Id = ids, At = Seconds * 1000 + ms, Every = again ? ms : -1, Do = f };
            return ids;
        }
        public void Stop(int id) => all.Remove(id);

        /// Once a picture, before anything else of online play. `now`: seconds.
        public void Ring(double now)
        {
            Seconds = now;
            var ms = now * 1000;
            foreach (var a in all.Values.Where(a => a.At <= ms).OrderBy(a => a.At).ThenBy(a => a.Id).ToList())
            {
                if (!all.ContainsKey(a.Id)) continue; // called off by one before it
                if (a.Every < 0) all.Remove(a.Id);
                else a.At = Math.Max(a.At + a.Every, ms);
                try { a.Do(); }
                catch (Exception e) { Fault(e); }
            }
        }
    }
}
