using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Talk
{
    /// Turns a clip into words on this computer.
    public interface IListener
    {
        /// `idle`, `loading`, `ready` or `failed`.
        string State { get; }
        /// 0..100 while it gets ready.
        double Progress { get; }
        /// Gets it ready (call when mic mode is switched on, so the first talk isn't slow).
        void Warm();
        /// Words heard in the clip: '' if nothing, null if the listener broke.
        void Hear(Clip clip, Action<string> done);
    }

    /// What the listener's worker tells: `progress` (pct), `ready`, `heard` (id, text) or `failed` (id, why).
    public sealed class WorkerNews
    {
        public string type, text, why;
        public int? id;
        public double? pct;
    }

    /// The worker that thinks beside the game (ListenWorker.cs).
    public interface IListenWorker
    {
        Action<WorkerNews> OnMessage { set; }
        /// It is gone altogether.
        Action OnError { set; }
        void Load();
        void Hear(int id, float[] samples);
    }

    /// The offline listener (mic/offline.ts): your voice never leaves this computer.
    public sealed class OfflineListener : IListener
    {
        readonly Func<IListenWorker> make;
        readonly Dictionary<int, Action<string>> waiting = new Dictionary<int, Action<string>>();
        IListenWorker worker;
        int next = 1;
        /// How often in a row it broke. After a few times the next start of the game has to do.
        int broke;
        const int Tries = 3;

        /// `make`: null, or throws, when nothing here can listen.
        public OfflineListener(Func<IListenWorker> make) => this.make = make;

        public string State { get; private set; } = "idle";
        public double Progress { get; private set; }

        IListenWorker Start()
        {
            if (worker != null) return worker;
            try { worker = make?.Invoke(); }
            catch { worker = null; }
            if (worker == null)
            {
                State = "failed";
                return null;
            }
            State = "loading";
            worker.OnMessage = m =>
            {
                if (m.type == "progress") Progress = Math.Max(Progress, Math.Min(99, m.pct ?? 0));
                else if (m.type == "ready") (State, Progress, broke) = ("ready", 100, 0);
                else if (m.type == "heard")
                {
                    State = "ready";
                    if (!(m.id is { } id) || !waiting.TryGetValue(id, out var done)) return;
                    waiting.Remove(id);
                    done(m.text ?? "");
                }
                else if (m.type == "failed") Fail();
            };
            worker.OnError = Fail;
            worker.Load();
            return worker;
        }

        void Fail()
        {
            State = "failed";
            broke++;
            var all = waiting.OrderBy(w => w.Key).Select(w => w.Value).ToList();
            waiting.Clear();
            foreach (var done in all) done(null);
        }

        public void Warm()
        {
            if (State == "idle") Start();
            else if (State == "failed") Again();
        }

        /// Broken once is not broken for good: the worker gets itself ready anew when it is asked again (`ListenWorker.Failed`).
        bool Again()
        {
            if (worker == null || broke >= Tries) return false;
            (State, Progress) = ("loading", 0);
            worker.Load();
            return true;
        }

        public void Hear(Clip clip, Action<string> done)
        {
            var w = Start();
            if (w == null || State == "failed" && !Again()) { done(null); return; }
            waiting[next] = done;
            // A copy, so the replay keeps its own samples.
            w.Hear(next++, (float[])clip.samples.Clone());
        }
    }
}
