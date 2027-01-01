using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;

namespace PaidLeave
{
    /// All recordings and made sounds, as plain samples. Recordings are read on other threads.
    public sealed class Shelf
    {
        /// How much of the recordings stays in memory. What is not there any more is read again when it is played.
        public long Room = 160L << 20;
        /// One recording's samples, one list for each channel, and how many a second. Null: there is no such recording.
        public Func<string, (float[][] pcm, double rate)?> Open;
        readonly double rate;
        readonly Dictionary<int, Clip> all = new Dictionary<int, Clip>();
        readonly Queue<Clip> ready = new Queue<Clip>();
        readonly List<Task> busy = new List<Task>();
        long held, clock;

        public Shelf(double rate, Func<string, (float[][], double)?> open) => (this.rate, Open) = (rate, open);

        public sealed class Clip
        {
            internal Shelf shelf;
            internal int id;
            internal string path;
            internal float[][] pcm;
            internal long used;
            internal bool coming;
            public int Wide = 1;
            public double Rate;
            public int Length;
            /// Its samples; `b` only with two channels. False: not in memory just now, try again.
            public bool Take(out float[] a, out float[] b)
            {
                lock (shelf.all)
                {
                    used = ++shelf.clock;
                    if (pcm == null && !coming) shelf.Fetch(this, false);
                    (a, b) = pcm == null ? (null, null) : (pcm[0], pcm.Length > 1 ? pcm[1] : null);
                    return a != null;
                }
            }
        }

        public Clip Get(int id) { lock (all) return all.TryGetValue(id, out var c) ? c : null; }
        public int Count { get { lock (all) return all.Count; } }
        public long Held { get { lock (all) return held; } }

        public void Forget(int id)
        {
            lock (all)
            {
                if (!all.TryGetValue(id, out var c)) return;
                all.Remove(id);
                if (c.path != null && c.pcm != null) held -= Size(c);
            }
        }
        static long Size(Clip c) => 4L * c.Length * c.Wide;

        public void Made(int id, int channel, int whole, double hz, float[] pcm)
        {
            lock (all)
            {
                if (!all.TryGetValue(id, out var c)) all[id] = c = new Clip { shelf = this, id = id, Wide = whole, Rate = hz, Length = pcm.Length, pcm = Enumerable.Range(0, whole).Select(_ => new float[pcm.Length]).ToArray() };
                c.pcm[channel] = pcm;
            }
        }

        public void Load(int id, string path) { lock (all) Fetch(all[id] = new Clip { shelf = this, id = id, path = path, Rate = rate }, true); }

        void Fetch(Clip c, bool tell)
        {
            c.coming = true;
            busy.RemoveAll(t => t.IsCompleted);
            busy.Add(Task.Run(() =>
            {
                float[][] pcm = null;
                try
                {
                    if (Open(c.path) is { } got) pcm = got.rate == rate ? got.pcm : got.pcm.Select(p => Resample(p, got.rate, rate)).ToArray();
                }
                catch (Exception e) when (e is IOException || e is ArgumentException || e is InvalidOperationException) { }
                lock (all)
                {
                    c.coming = false;
                    if (pcm != null && pcm[0].Length > 0)
                    {
                        (c.pcm, c.Wide, c.Length, c.used) = (pcm, pcm.Length, pcm[0].Length, ++clock);
                        if (all.ContainsKey(c.id)) held += Size(c);
                        while (held > Room)
                        {
                            Clip old = null;
                            foreach (var x in all.Values) if (x.path != null && x.pcm != null && x != c && (old == null || x.used < old.used)) old = x;
                            if (old == null) break;
                            old.pcm = null;
                            held -= Size(old);
                        }
                    }
                    if (tell) ready.Enqueue(c);
                }
            }));
        }

        /// For films and checks, where no recording may come late.
        public void Wait() { Task[] now; lock (all) now = busy.ToArray(); Task.WaitAll(now); }

        /// What has come in: its number, how long (0: there is no such recording) and how many channels.
        public int Read(double[] to)
        {
            lock (all)
            {
                var n = 0;
                for (; ready.Count > 0 && n + 3 <= to.Length; n += 3) { var c = ready.Dequeue(); (to[n], to[n + 1], to[n + 2]) = (c.id, c.Length, c.Wide); }
                return n;
            }
        }

        /// The samples, to look at. Waits for them if they were put away.
        public float[] Pcm(int id, int channel)
        {
            var c = Get(id);
            if (c == null) return null;
            for (; ; )
            {
                if (c.Take(out var a, out var b)) return channel == 1 && b != null ? b : a;
                Task[] now;
                lock (all) now = busy.ToArray();
                Task.WaitAll(now);
                lock (all) if (c.pcm == null && !c.coming) return null;
            }
        }

        /// The same sound at another number of samples a second, the way Chromium does it (sinc_resampler.cc): 32
        /// samples around each new one, weighed.
        public static float[] Resample(float[] from, double hz, double to)
        {
            const int Wide = 32, Steps = 32;
            var ratio = hz / to;
            var cut = 0.9 * Math.Min(1, 1 / ratio);
            var weigh = new float[(Steps + 1) * Wide];
            for (var s = 0; s <= Steps; s++)
                for (var i = 0; i < Wide; i++)
                {
                    double off = s / (double)Steps, p = Math.PI * (i - Wide / 2 - off), x = (i - off) / Wide;
                    var window = 0.42 - 0.5 * Math.Cos(2 * Math.PI * x) + 0.08 * Math.Cos(4 * Math.PI * x);
                    weigh[s * Wide + i] = (float)(window * (p == 0 ? cut : Math.Sin(cut * p) / p));
                }
            var made = new float[Math.Max(1, (int)(from.Length / ratio))];
            var pad = new float[from.Length + 2 * Wide];
            Array.Copy(from, 0, pad, Wide / 2, from.Length);
            for (var n = 0; n < made.Length; n++)
            {
                var at = n * ratio;
                var i = (int)at;
                var part = (at - i) * Steps;
                var s = (int)part;
                var f = (float)(part - s);
                float a = 0, b = 0;
                for (int k = 0, w = s * Wide; k < Wide; k++, w++) { a += pad[i + k] * weigh[w]; b += pad[i + k] * weigh[w + Wide]; }
                made[n] = a + f * (b - a);
            }
            return made;
        }
    }
}
