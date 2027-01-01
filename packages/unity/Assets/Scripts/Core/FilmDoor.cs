using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Core
{
    using Clock = PaidLeave.Front.Clock;

    /// The films of the play itself, over Tape/Moments.cs: the last seconds for a bug report, and whole calls and scenes (bridge/bugs.ts,
    /// which took the place of client/src/bugClip.ts). No Unity types.
    public sealed class FilmDoor : IFilms
    {
        /// How long a file may take to be finished, and how many lie on the disk before the oldest goes.
        const double FinishMs = 20000;
        const int AtMost = 16;

        /// Tells the tapes only what is new.
        sealed class Wish
        {
            readonly Action<bool, bool, bool> to;
            (bool on, bool paused, bool loud)? was;
            public Wish(Action<bool, bool, bool> to) => this.to = to;
            public void Say(bool on, bool paused, bool loud)
            {
                var now = on ? (true, paused, loud) : (false, false, false);
                if (was == now || was == null && !on) return;
                was = now;
                to(now.Item1, now.Item2, now.Item3);
            }
            public void Again() => was = null;
        }

        readonly Tapes tapes;
        readonly Replay.Films films;
        readonly Func<bool> loud;
        readonly Action<string> wrong;
        readonly Wish last, whole;
        readonly List<string> kept = new List<string>();

        /// `films`: the one everybody shares who has films made; the game calls its `Hear` at the start of a picture. `loud`: there is
        /// sound to film. `wrong`: what a film that failed says.
        public FilmDoor(Tapes tapes, Replay.Films films, Func<bool> loud, Action<string> wrong)
        {
            (this.tapes, this.films, this.loud, this.wrong) = (tapes, films, loud, wrong);
            (last, whole) = (new Wish(tapes.Moments), new Wish(tapes.Whole));
        }

        public bool Supported => films.Tapes.Can;
        public bool Recording { get; private set; }

        public void Tick(double ms, bool playing, bool paused)
        {
            if (!Supported) return;
            if (!playing)
            {
                Recording = false;
                last.Say(false, false, false);
                return;
            }
            if (!paused) Recording = true;
            last.Say(true, paused, loud());
        }
        public void Take(Action<FilmFile> then)
        {
            var id = tapes.Last();
            Recording = tapes.Rolling > 0;
            if (id == 0) Clock.Soon(() => then(null));
            else Finished(id, then);
        }

        public void CallTick(double ms, bool paused)
        {
            if (Supported) whole.Say(true, paused, loud());
        }
        public void CallTake(Action<IReadOnlyList<FilmFile>> then)
        {
            var ids = tapes.WholeCall().Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries).Select(int.Parse).ToArray();
            whole.Again();
            var all = new FilmFile[ids.Length];
            var left = ids.Length;
            if (left == 0) Clock.Soon(() => then(all));
            for (var i = 0; i < ids.Length; i++)
            {
                var at = i;
                Finished(ids[i], f =>
                {
                    all[at] = f;
                    if (--left == 0) then(all.Where(x => x != null).ToArray());
                });
            }
        }
        public void CallStop() => whole.Say(false, false, false);

        void Finished(int id, Action<FilmFile> then)
        {
            var late = false;
            var alarm = Clock.SetTimeout(() =>
            {
                late = true;
                then(null);
            }, FinishMs);
            films.Wait(id, (f, why) =>
            {
                Clock.Clear(alarm);
                if (!string.IsNullOrEmpty(why)) wrong("film: " + why);
                if (f != null && late) films.Tapes.Forget(f.Path);
                if (late) return;
                if (f != null) Keep(f.Path);
                then(f);
            });
        }
        void Keep(string path)
        {
            kept.Add(path);
            if (kept.Count <= AtMost) return;
            films.Tapes.Forget(kept[0]);
            kept.RemoveAt(0);
        }
    }
}
