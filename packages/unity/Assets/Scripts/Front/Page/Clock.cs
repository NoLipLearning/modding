using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// `setTimeout` and its kin. Unity's own time moves them (`Ring`), so a paused or slowly filmed game stays in step (bridge/web.ts).
    public static class Clock
    {
        sealed class Alarm { public double at, every; public Action f; }
        static readonly SortedDictionary<int, Alarm> alarms = new SortedDictionary<int, Alarm>();
        static List<Action> frames = new List<Action>();
        static readonly Queue<Action> soon = new Queue<Action>();
        static int ids;

        /// `performance.now()`: thousandths of a second on the picture's own clock.
        public static double Now { get; private set; }
        /// `Date.now()`. A check puts its own day here.
        public static Func<double> Date = () => (DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).Ticks / 10000;
        /// `Math.random()`
        public static Func<double> Random = new Random().NextDouble;
        /// Where a fault in somebody's alarm or ear goes. It is told, and does not stop the others: a web page does the same.
        public static Action<Exception> Fault = e => Console.Error.WriteLine(e);

        public static int SetTimeout(Action f, double ms) => Wait(f, ms, false);
        public static int SetInterval(Action f, double ms) => Wait(f, ms, true);
        static int Wait(Action f, double ms, bool again)
        {
            var every = Math.Max(again ? 4 : 0, ms);
            alarms[++ids] = new Alarm { at = Now + every, f = f, every = again ? every : -1 };
            return ids;
        }
        /// `clearTimeout` and `clearInterval`; 0 is none.
        public static void Clear(int id) => alarms.Remove(id);
        public static void RequestFrame(Action f) => frames.Add(f);
        /// `Promise.resolve().then(f)`: as soon as whoever is at work now is done.
        public static void Soon(Action f) => soon.Enqueue(f);

        internal static void Safely(Action f)
        {
            try { f(); }
            catch (Exception e) { Fault(e); }
        }
        /// Runs what `Soon` was asked. Page.cs calls it after everything the player does.
        public static void Settle()
        {
            for (var n = 0; soon.Count > 0 && n < 10000; n++) Safely(soon.Dequeue());
        }
        /// Once a picture, before the game has its turn; `now` in thousandths of a second.
        public static void Ring(double now)
        {
            Now = now;
            Settle();
            foreach (var (id, a) in alarms.Where(p => p.Value.at <= now).OrderBy(p => p.Value.at).Select(p => (p.Key, p.Value)).ToList())
            {
                if (!alarms.TryGetValue(id, out var is_) || is_ != a) continue; // called off by one before it
                if (a.every < 0) alarms.Remove(id);
                else a.at = Math.Max(a.at + a.every, now);
                Safely(a.f);
                Settle();
            }
            var next = frames;
            frames = new List<Action>();
            foreach (var f in next) { Safely(f); Settle(); }
        }
        public static void Reset()
        {
            alarms.Clear();
            frames.Clear();
            soon.Clear();
            Now = 0;
        }
    }
}
