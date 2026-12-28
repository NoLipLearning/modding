using System;
using System.Collections.Concurrent;
using System.Threading;
using Microsoft.ClearScript.JavaScript;

namespace PaidLeave
{
    /// Somewhere sound comes in (MicUnity.cs).
    public interface IMic
    {
        /// `asking`, `on`, `none` (there is no microphone) or `denied` (the player or the computer said no).
        string State { get; }
        int Rate { get; }
        void Open();
        void Close();
        /// What came in since the last time, at most as much as fits: how many samples.
        int Read(float[] to);
    }

    /// The microphone and the listener, Unity's side of bridge/mic.ts; JavaScript finds it as `hosts.mic`. What is said stays in
    /// this computer's memory: it is not written down and not sent anywhere. Knows nothing about Unity.
    public sealed class Listener : IDisposable
    {
        readonly IMic mic;
        readonly string folder;
        readonly float[] some = new float[8192];
        readonly BlockingCollection<(int id, float[] pcm)> jobs = new();
        readonly ConcurrentQueue<string> said = new();
        Thread thinks;

        /// `folder`: the listener's files (Moonshine.cs).
        public Listener(IMic mic, string folder) => (this.mic, this.folder) = (mic, folder);

        public string State => mic.State;
        public double Rate => mic.Rate;
        public void Open() => mic.Open();
        public void Close() => mic.Close();
        public int Read(ITypedArray<float> to)
        {
            var n = mic.Read(some);
            if (n > 0) to.Write(some, 0, (ulong)n, 0);
            return n;
        }

        /// Gets the listener ready; `Said` tells when it is, and what it hears in `Hear`.
        public void Load()
        {
            if (thinks != null) return;
            thinks = new Thread(Think) { IsBackground = true, Priority = ThreadPriority.BelowNormal, Name = "Listener" };
            thinks.Start();
        }
        public void Hear(int id, ITypedArray<float> pcm) => jobs.Add((id, pcm.ToArray()));
        /// `r`: ready. `h`, a number, a space and the words. `f` and why: it does not work here. Null: no news.
        public string Said() => said.TryDequeue(out var s) ? s : null;

        void Think()
        {
            try
            {
                using var ear = new Moonshine(folder);
                // The first time takes longest, so that is on silence.
                ear.Hear(new float[16000]);
                said.Enqueue("r");
                foreach (var (id, pcm) in jobs.GetConsumingEnumerable()) said.Enqueue($"h{id} {ear.Hear(pcm)}");
            }
            catch (Exception e)
            {
                said.Enqueue($"f{e.GetType().Name}: {e.Message}");
            }
        }

        public void Dispose()
        {
            jobs.CompleteAdding();
            mic.Close();
            // It holds on to memory of its own: that has to be free before the program is.
            thinks?.Join(2000);
        }
    }
}
