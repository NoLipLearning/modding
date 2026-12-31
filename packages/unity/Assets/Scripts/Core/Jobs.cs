using System;
using System.Collections.Concurrent;
using System.Diagnostics;
using System.Threading;

namespace PaidLeave.Core
{
    /// Slow work on a thread of its own, so that no picture waits for it: what the browser game does with workers.
    /// Everything but the work itself (`Ask`, `then`, `Deliver`, `Stop`) belongs to the game's own thread. Bodies and voices each
    /// have their own `Jobs`, so that a voice never waits behind a body. Knows nothing about Unity.
    ///
    /// How a worker of the browser game becomes a job (render/sculpt/ahead.ts, render/raccoonView.ts):
    ///
    ///     job = jobs.Ask<ShapeAnswer>("shapes", (me, give) => { foreach (var a in ...) give(a); give(null); }, Adopt, why => StopPainting());
    ///
    /// `new Worker` and its `postMessage` are one `Ask`, `onmessage` is `then`, `onerror` is `fault`, `terminate()` is `job.Stop()`.
    /// The raccoons ask one worker for six skins: that is one job that gives six parts. A worker had a copy of every file for
    /// itself, a job has not: what the work uses must be its own or never change. PaidLeave.Three counts its shapes and
    /// sheets in shared numbers, so give plain rows of numbers, and make the `BufferGeometry` of them in `then`.
    public sealed class Jobs : IDisposable
    {
        /// Something that was asked for. The work looks at `Stopped`, whoever asked calls `Stop`.
        public sealed class Job
        {
            readonly Jobs of;
            internal readonly string what;
            internal Action work;
            internal Action<string> fault;
            volatile bool stopped;
            bool over;
            internal Job(Jobs of, string what) { (this.of, this.what) = (of, what); of.Working++; }

            /// Nobody waits for it any more: long work looks here now and then, and ends.
            public bool Stopped => stopped || of.closing;
            /// From now on nothing of it is handed on, not even what is ready.
            public void Stop() { stopped = true; Over(); }
            internal void Over() { if (!over) of.Working--; over = true; }
        }

        readonly BlockingCollection<Job> asked = new BlockingCollection<Job>();
        readonly ConcurrentQueue<(Job job, Action tell, bool last)> done = new ConcurrentQueue<(Job, Action, bool)>();
        readonly Thread[] threads;
        readonly string name;
        readonly ThreadPriority priority;
        volatile bool closing;
        volatile string wrong = "";

        /// For the checks: how many still work at something or have parts waiting, and how many parts were handed on.
        public int Working { get; private set; }
        public int Made { get; private set; }
        /// What went wrong last, if anything did.
        public string Fault => wrong;

        /// The threads only start with the first job. With more than one, two jobs may overtake each other; the parts of one never do.
        public Jobs(string name, int threads = 1, ThreadPriority priority = ThreadPriority.BelowNormal)
        {
            (this.name, this.priority) = (name, priority);
            this.threads = new Thread[Math.Max(1, threads)];
        }

        /// `work` runs beside the game and gives any number of parts, one after another. `then` gets each of them in that order, and
        /// `fault` hears why no more come, both when `Deliver` is called. `give` ends work that nobody waits for any more.
        public Job Ask<T>(string what, Action<Job, Action<T>> work, Action<T> then, Action<string> fault = null)
        {
            var job = new Job(this, what) { fault = fault };
            job.work = () => work(job, part =>
            {
                if (job.Stopped) throw new OperationCanceledException();
                done.Enqueue((job, () => then(part), false));
            });
            if (closing) { job.Stop(); return job; }
            asked.Add(job);
            for (var i = 0; i < threads.Length; i++)
            {
                if (threads[i] != null) continue;
                threads[i] = new Thread(Work) { IsBackground = true, Name = name, Priority = priority };
                threads[i].Start();
            }
            return job;
        }

        void Work()
        {
            foreach (var job in asked.GetConsumingEnumerable())
            {
                if (job.Stopped) continue;
                try
                {
                    job.work();
                    done.Enqueue((job, null, true));
                }
                catch (Exception e)
                {
                    // Work that was told to stop may end in any way it likes.
                    if (job.Stopped) continue;
                    var why = $"{job.what}: {e.Message}";
                    wrong = why;
                    done.Enqueue((job, () => job.fault?.Invoke(why), true));
                }
            }
        }

        /// Once a picture: hands on one thing that is ready, and says whether there was one. One, since taking in a body part takes a
        /// moment as well.
        public bool Deliver()
        {
            while (!closing && done.TryDequeue(out var d))
            {
                if (d.last) d.job.Over();
                if (d.tell == null || d.job.Stopped) continue;
                if (!d.last) Made++;
                d.tell();
                return true;
            }
            return false;
        }
        /// Everything that is ready, for what is small and wanted at once, as voices are.
        public void DeliverAll() { while (Deliver()) { } }

        /// Waits a moment for work that looks at `Stopped`. What does not look is left behind: the thread ends with the game.
        public void Dispose()
        {
            if (closing) return;
            closing = true;
            asked.CompleteAdding();
            var since = Stopwatch.StartNew();
            foreach (var t in threads) t?.Join((int)Math.Max(0, 500 - since.ElapsedMilliseconds));
        }
    }
}
