using System;
using System.Collections.Generic;
using System.IO;

namespace PaidLeave
{
    /// The film that is always ready for a bug report (F8): the last 10 to 20 seconds of play. And the film of a whole call that is
    /// being scored or acted out. The start of a film cannot be cut off, so for a bug report two are made in turn, each begun half a
    /// `Period` after the other and thrown away after a whole one: the older of the two always has enough on it.
    /// Bridge/bugs.ts says when somebody plays and when they pause, and only when that changes; the rest goes by the pictures.
    public sealed partial class Tapes
    {
        /// Seconds: how long one of the two runs at most, and how long a file of a whole call may get before the next one begins.
        public double Period = 20, Part = 240;
        /// (A call lasts minutes: about 10 MB for 80 seconds.)
        const int Sharp = 2_000_000, Clear = 96_000, Small = 900_000, Plain = 64_000;

        readonly List<Tape> recent = new(), whole = new();
        bool lastOn, lastSound, wholeOn, wholeSound;

        /// `on`: a call is on the screen. `paused`: nothing is added, nothing is lost. `sound`: there is something to hear.
        public void Moments(bool on, bool paused, bool sound)
        {
            (lastOn, lastSound) = (on && !paused, sound);
            Hold(recent, paused);
            if (!on) Drop(recent);
            Turn();
        }
        /// How many of the two there are.
        public int Rolling => recent.Count;
        /// The last seconds, as they are now. The number of the film that `Take` will tell about, or 0: there is none.
        public int Last()
        {
            Tape old = null;
            foreach (var t in recent) if (old == null || t.Ran.Elapsed > old.Ran.Elapsed) old = t;
            if (old == null) return 0;
            recent.Remove(old);
            Stop(old.Id);
            return old.Id;
        }

        public void Whole(bool on, bool paused, bool sound)
        {
            (wholeOn, wholeSound) = (on && !paused, sound);
            Hold(whole, paused);
            if (!on) Drop(whole);
            Turn();
        }
        /// The call is over: the numbers of its films, in the order it was played, with commas.
        public string WholeCall()
        {
            wholeOn = false;
            var ids = new List<int>();
            foreach (var t in whole)
            {
                Stop(t.Id);
                ids.Add(t.Id);
                lock (t) { t.Held = false; if (t.News != null) news.Enqueue(t.News); }
            }
            whole.Clear();
            return string.Join(",", ids);
        }

        static void Hold(List<Tape> some, bool paused)
        {
            // (Of a whole call only the newest still runs.)
            foreach (var t in some) if (paused || t.Stops) t.Ran.Stop(); else t.Ran.Start();
        }

        /// With every picture: is it time for another one?
        void Turn()
        {
            if (lastOn)
            {
                for (var i = 0; i < recent.Count; i++)
                    if (recent[i].Ran.Elapsed.TotalSeconds >= Period)
                    {
                        Drop(recent[i]);
                        recent[i] = Begin(30, Sharp, Clear, lastSound);
                    }
                if (recent.Count == 0 || recent.Count == 1 && recent[0].Ran.Elapsed.TotalSeconds >= Period / 2) recent.Add(Begin(30, Sharp, Clear, lastSound));
            }
            if (wholeOn && (whole.Count == 0 || whole[^1].Ran.Elapsed.TotalSeconds >= Part))
            {
                if (whole.Count > 0) Stop(whole[^1].Id);
                var t = Begin(30, Small, Plain, wholeSound);
                t.Held = true;
                whole.Add(t);
            }
        }

        void Drop(List<Tape> some)
        {
            foreach (var t in some) Drop(t);
            some.Clear();
        }
        /// Nobody wants it: its file goes at once, and nobody is told.
        void Drop(Tape t)
        {
            t.Gone = t.Bad = true;
            Stop(t.Id);
            // One that was finished long ago (the first part of a call that was left halfway).
            if (t.By.ThreadState.HasFlag(System.Threading.ThreadState.Stopped)) Forget(t.File.Path);
        }
    }
}
