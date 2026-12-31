using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Threading;

namespace PaidLeave.Talk
{
    /// A speech model that is ready: Moonshine Tiny in the game (Mic/Moonshine.cs).
    public interface IAsr : IDisposable
    {
        /// One channel, 16,000 samples a second.
        string Hear(float[] samples);
    }

    /// The offline listener's worker (mic/listenWorker.ts): thinks on a thread of its own, so the game keeps its frame rate.
    /// What it finds out waits until `Pump` tells it, on the game's thread.
    public sealed class ListenWorker : IListenWorker, IDisposable
    {
        /// One try at getting the model ready. Everything that was asked meanwhile shares its luck.
        sealed class Try
        {
            public bool done;
            public IAsr asr;
            public string why;
        }

        readonly Func<Action<string, double>, IAsr> make;
        readonly BlockingCollection<(Try model, int id, float[] samples)> jobs = new BlockingCollection<(Try, int, float[])>();
        readonly ConcurrentQueue<WorkerNews> news = new ConcurrentQueue<WorkerNews>();
        readonly object door = new object();
        Try model;
        Thread thinks;

        /// `make` gets the model ready, on the worker's thread, and may tell how far each file is (0..100).
        public ListenWorker(Func<Action<string, double>, IAsr> make) => this.make = make;

        public Action<WorkerNews> OnMessage { private get; set; }
        /// Never called: whatever goes wrong in the thread is told as `failed`.
        public Action OnError { private get; set; }

        public void Load() => Post(-1, null);
        public void Hear(int id, float[] samples) => Post(id, samples);

        void Post(int id, float[] samples)
        {
            Try t;
            lock (door) t = model ??= new Try();
            jobs.Add((t, id, samples));
            if (thinks != null) return;
            thinks = new Thread(Think) { IsBackground = true, Priority = ThreadPriority.BelowNormal, Name = "Listener" };
            thinks.Start();
        }

        /// Once a picture, on the game's thread: tells what there is to tell.
        public void Pump()
        {
            while (news.TryDequeue(out var n)) OnMessage?.Invoke(n);
        }

        void Think()
        {
            Try now = null;
            foreach (var (t, id, samples) in jobs.GetConsumingEnumerable())
            {
                // Nobody asks an earlier one any more: it holds on to memory of its own.
                if (now != t) now?.asr?.Dispose();
                now = t;
                try
                {
                    if (!t.done) Ready(t);
                    if (t.why != null) Failed(id, t.why);
                    else if (samples == null) news.Enqueue(new WorkerNews { type = "ready" });
                    else news.Enqueue(new WorkerNews { type = "heard", id = id, text = JsText.Trim(t.asr.Hear(samples) ?? "") });
                }
                catch (Exception e) { Failed(id, Why(e)); }
            }
            now?.asr?.Dispose();
        }

        void Ready(Try t)
        {
            t.done = true;
            var files = new Dictionary<string, double>();
            try
            {
                t.asr = make((file, progress) =>
                {
                    files[file] = progress;
                    news.Enqueue(new WorkerNews { type = "progress", pct = Math.Floor(files.Values.Sum() / Math.Max(3, files.Count) + 0.5) });
                });
            }
            catch (Exception e) { t.why = Why(e); }
        }

        static string Why(Exception e)
        {
            var s = e.Message == "" ? e.GetType().Name : $"{e.GetType().Name}: {e.Message}";
            return s.Length > 200 ? s.Substring(0, 200) : s;
        }

        void Failed(int id, string why)
        {
            // The next one that asks starts afresh.
            lock (door) model = null;
            news.Enqueue(new WorkerNews { type = "failed", id = id, why = why });
        }

        public void Dispose()
        {
            jobs.CompleteAdding();
            thinks?.Join(2000);
        }
    }
}
