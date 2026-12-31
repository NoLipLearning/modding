using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Threading;

namespace PaidLeave.GameSound
{
    /// Has the mouth of a line worked out on a thread of its own, so a new line never costs a picture. Until the answer is in, the
    /// mouth goes by how loud the voice is. Lines said before are kept. Today's game: audio/lips.ts and lipWorker.ts.
    public sealed class Lips
    {
        const int Keep = 160;
        sealed class Job { public string Key, Text; public float[] Pcm; public double Hz, Seconds; public Action<LipTrack> Done; public LipTrack Track; public Exception Wrong; }
        readonly Engine all;
        readonly LinkedList<(string key, LipTrack track)> order = new LinkedList<(string, LipTrack)>();
        readonly Dictionary<string, LinkedListNode<(string key, LipTrack track)>> known = new Dictionary<string, LinkedListNode<(string, LipTrack)>>();
        readonly ConcurrentQueue<Job> ready = new ConcurrentQueue<Job>();
        BlockingCollection<Job> jobs;
        volatile bool off;
        int waiting;

        public Lips(Engine all) => this.all = all;
        /// How many answers are still to come.
        public int Waiting => waiting;

        /// Starts the thread, and has it read its word list, ahead of the first line.
        internal void Warm()
        {
            if (jobs != null || off) return;
            var inbox = jobs = new BlockingCollection<Job>();
            var host = all.Host;
            var thread = new Thread(() =>
            {
                LipSync lips = null;
                string model = host.Text("voice/lipModel.json"), words = host.Text("voice/lipWords.json");
                if (model != null && words != null) lips = new LipSync(model, words);
                off = lips == null;
                foreach (var j in inbox.GetConsumingEnumerable())
                {
                    try { if (lips != null) j.Track = j.Pcm != null ? lips.Track(j.Pcm, j.Hz, j.Text) : lips.Mimed(j.Text, j.Seconds); }
                    catch (Exception e) { j.Wrong = e; }
                    j.Pcm = null;
                    ready.Enqueue(j);
                }
            }) { IsBackground = true, Name = "Lips", Priority = System.Threading.ThreadPriority.BelowNormal };
            thread.Start();
        }
        internal void Close() => jobs?.CompleteAdding();

        internal void For(string key, string text, float[] pcm, int from, int length, double hz, double seconds, Action<LipTrack> done)
        {
            if (known.TryGetValue(key, out var had))
            {
                // Used again: last to be forgotten.
                order.Remove(had);
                order.AddLast(had);
                done(had.Value.track);
                return;
            }
            Warm();
            if (off) return;
            float[] copy = null;
            if (pcm != null) Array.Copy(pcm, from, copy = new float[length], 0, length);
            waiting++;
            jobs.Add(new Job { Key = key, Text = text, Pcm = copy, Hz = hz, Seconds = seconds, Done = done });
        }

        /// Once a picture: the answers that are in.
        internal void Hear()
        {
            while (ready.TryDequeue(out var j))
            {
                waiting--;
                if (j.Wrong != null) all.Wrong(j.Wrong);
                if (j.Track == null) continue;
                if (known.TryGetValue(j.Key, out var old)) { old.Value = (j.Key, j.Track); j.Done(j.Track); continue; }
                known[j.Key] = order.AddLast((j.Key, j.Track));
                if (known.Count > Keep) { known.Remove(order.First.Value.key); order.RemoveFirst(); }
                j.Done(j.Track);
            }
        }
    }
}
