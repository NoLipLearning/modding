using System;
using System.Collections.Generic;

namespace PaidLeave.GameSound
{
    /// What captions need of a line that starts: how long it sounds.
    public sealed class Spoken { public double Seconds; }

    /// The lines that wait their turn: one at a time. Dispatch waits for a quiet moment. People keep a short gap between them, a
    /// speaker's newer line takes the place of their own waiting one, and lines that waited too long are dropped. Only an urgent
    /// line cuts in. Today's game: audio/speechQueue.ts.
    public sealed class SpeechQueue
    {
        public sealed class Job
        {
            public bool Radio, Urgent;
            /// Dispatch answers the officer: it waits only for what is being said as it comes in, not for the scene to fall quiet, and talk that
            /// starts after it doesn't cut it off. (In a talk without a pause it waited until the backup it promised was there.)
            public bool Answer;
            public string Who, Text;
            public Func<Spoken> Play;
            /// Cuts the sound short (only while it plays). `Done`: once, when it is over for whatever reason.
            public Action Stop, Done;
            /// How long the scene has to have been quiet before it starts (s); longer each time it is said again.
            public double Quiet;
            /// For a line worth hearing: when people talk over it as it has only just begun, it is said again from the top at the next quiet
            /// moment. This is told twice: null as it is cut off, and what plays when it starts again.
            public Action<Spoken> Again;
            /// It is no longer true: asked before it starts, and then it isn't said at all.
            public Func<bool> Gone;
            /// Told what started playing; null when the line was replaced, went stale or was cleared.
            public Action<Spoken> Then;
        }
        /// A line cut off with less than this share of it heard is said again, at most so often, and never this long after it was due. (Its caption
        /// is read long before that: at more than half, dispatch read out the same plate twice.)
        const double HeardEnough = 0.25, AgainWithin = 30;
        const int AgainMax = 2;
        public const double VoiceGap = 0.25;
        const double StaleAfter = 6;

        sealed class Item { public Job Job; public double At, Due; public int Tries; }
        sealed class Current { public Item Item; public double From, Length; }
        readonly Func<double> now;
        readonly Action<double, Action> after;
        readonly Action<Action> soon;
        readonly List<Item> queue = new List<Item>();
        double reservedUntil, freeAt, wake;
        Current cur;

        public SpeechQueue(Func<double> now, Action<double, Action> after, Action<Action> soon) => (this.now, this.after, this.soon) = (now, after, soon);

        void Tell(Item i, Spoken s) { if (i.Job.Then != null) soon(() => i.Job.Then(s)); }

        /// A line the game timed has the floor for so long. What waits, waits behind it.
        public void Reserve(double seconds)
        {
            reservedUntil = now() + seconds;
            if (cur?.Item.Job.Answer == true) return;
            if (cur != null) Finish(cur, true, true);
            else Pump();
        }
        /// Cuts off the radio line that is playing for good.
        public void CutRadio() { if (cur != null && cur.Item.Job.Radio) Finish(cur, true); }

        public void Add(Job job)
        {
            var item = new Item { Job = job, At = now(), Due = reservedUntil };
            if (!job.Radio) Drop(q => !q.Job.Radio && q.Job.Who == job.Who);
            if (job.Urgent)
            {
                queue.Insert(0, item);
                if (cur != null) Finish(cur, true);
            }
            else queue.Add(item);
            Pump();
        }
        void Drop(Predicate<Item> which) => queue.RemoveAll(q => { if (!which(q)) return false; Tell(q, null); return true; });

        /// Drops everything that waits and cuts off what is playing.
        public void Clear(bool radioOnly = false)
        {
            Drop(q => !radioOnly || q.Job.Radio);
            if (cur != null && (!radioOnly || cur.Item.Job.Radio)) Finish(cur, true);
            if (!radioOnly) freeAt = reservedUntil = 0;
        }
        /// What dispatch still has waiting is old news, all but what `keep` says: it never goes stale by itself and would be read out during the next call.
        public void ForgetRadio(Predicate<string> keep) => Drop(q => q.Job.Radio && !keep(q.Job.Text));
        public bool Busy => cur != null || reservedUntil > now();

        void Pump()
        {
            if (cur != null) return;
            var t = now();
            queue.RemoveAll(q =>
            {
                if (q.Job.Gone?.Invoke() == true)
                {
                    if (q.Tries == 0) Tell(q, null);
                    return true;
                }
                if (q.Tries > 0) return !(t - q.At <= AgainWithin);
                if (q.Job.Radio || q.Job.Urgent || t - q.At <= StaleAfter) return false;
                Tell(q, null);
                return true;
            });
            if (queue.Count == 0) return;
            var next = queue[0].Job.Urgent ? queue[0] : queue.Find(q => q.Job.Answer) ?? queue[0];
            var quiet = reservedUntil > 0 && !next.Job.Urgent ? next.Job.Quiet * (1 + next.Tries) : 0;
            var ready = Math.Max(next.Job.Answer ? Math.Min(next.Due, reservedUntil) : reservedUntil + quiet, next.Job.Urgent ? 0 : freeAt);
            if (t < ready)
            {
                if (wake != 0 && wake <= ready) return;
                wake = ready;
                after(ready - t, () =>
                {
                    if (wake != ready) return;
                    wake = 0;
                    Pump();
                });
                return;
            }
            queue.Remove(next);
            var mine = cur = new Current { Item = next, From = t };
            var spoken = next.Job.Play();
            if (next.Tries > 0) next.Job.Again?.Invoke(spoken);
            else Tell(next, spoken);
            mine.Length = spoken.Seconds;
            after(spoken.Seconds, () => Finish(mine, false));
        }
        /// `talk`: people at the scene started talking, so a line that is worth it is said again later.
        void Finish(Current c, bool cut, bool talk = false)
        {
            if (c != cur) return;
            cur = null;
            var job = c.Item.Job;
            if (cut) job.Stop?.Invoke();
            job.Done?.Invoke();
            var t = now();
            if (talk && job.Again != null && c.Item.Tries < AgainMax && t - c.From < c.Length * HeardEnough && t - c.Item.At < AgainWithin)
            {
                c.Item.Tries++;
                job.Again(null);
                queue.Insert(0, c.Item);
            }
            freeAt = t + (job.Radio ? 0.1 : VoiceGap);
            Pump();
        }
    }
}
