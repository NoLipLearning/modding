using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using NVorbis;

namespace PaidLeave
{
    /// The recordings and the mixer, for the sounds in C# (Speakers.cs) and for today's (SoundCard.Script.cs, `hosts.sound`).
    public sealed partial class SoundCard
    {
        public readonly Mixer Mixer;
        public readonly Shelf Shelf;
        readonly string folder;
        readonly double late;
        /// Orders reach the mixer once a picture, and it is always a little ahead of the speakers. A sound asked for
        /// "now" is therefore set this much later, or its first hundredths of a second would be cut off.
        public double Ahead;
        /// Every recording is there the moment it is asked for: for films and checks.
        public bool Patient;

        /// `folder`: with index.json and the recordings (made by build/sound.mjs). `heads`: hrtf.bytes.
        public SoundCard(string folder, double rate, byte[] heads, double late = 0)
        {
            (this.folder, this.late) = (folder, late);
            Shelf = new Shelf(rate, Ogg);
            Mixer = new Mixer(rate, Shelf);
            Warm = Task.Run(() => { Tone.Warm(); if (heads != null) Mixer.Heads = new Heads(heads, rate); });
        }
        /// Done once every direction and tone is worked out. Until then sounds come from left and right only.
        public readonly Task Warm;

        // The game asks for voice/… and sfx/…, as they lie beside the browser game.
        string At(string path) => Path.Combine(folder, Path.ChangeExtension(path.StartsWith("voice/") ? path.Substring(6) : path, path.EndsWith(".json") ? ".json" : ".ogg"));

        (float[][], double)? Ogg(string path)
        {
            var file = At(path);
            if (!File.Exists(file)) return null;
            using var from = new VorbisReader(new MemoryStream(File.ReadAllBytes(file)));
            var wide = Math.Min(from.Channels, 2);
            var pcm = Enumerable.Range(0, wide).Select(_ => new float[from.TotalSamples]).ToArray();
            var some = new float[from.Channels * 4096];
            int at = 0, n;
            while ((n = from.ReadSamples(some, 0, some.Length) / from.Channels) > 0)
            {
                n = Math.Min(n, pcm[0].Length - at);
                for (var c = 0; c < wide; c++) for (var i = 0; i < n; i++) pcm[c][at + i] = some[i * from.Channels + c];
                at += n;
            }
            return (pcm, from.SampleRate);
        }

        public double Rate() => Mixer.Rate;
        public double Late() => late;
        public double Now() => Mixer.Next + Ahead;
        public Action<double[]> Heard;
        public void Post(double[] o) { Heard?.Invoke(o); Mixer.Post(o); }
        public string Text(string path) => File.Exists(At(path)) ? File.ReadAllText(At(path)) : null;
        public void Load(int id, string path) => Shelf.Load(id, path);
        readonly double[] some = new double[384];
        /// The sounds in C# (NativeSound.cs) use the same mixer and shelf as today's; their numbers start here.
        public const int Native = 1_000_000;
        readonly Queue<(int id, int length, int channels)> came = new Queue<(int, int, int)>(), cameNative = new Queue<(int, int, int)>();
        readonly Queue<int> over = new Queue<int>(), overNative = new Queue<int>();
        void Sort()
        {
            if (Patient) Shelf.Wait();
            var fresh = new List<(int id, int length, int channels)>();
            for (var n = some.Length; n == some.Length;)
            {
                n = Shelf.Read(some);
                for (var i = 0; i < n; i += 3) fresh.Add(((int)some[i], (int)some[i + 1], (int)some[i + 2]));
            }
            // Several threads read them. Those that came together go in the order they were asked for.
            foreach (var c in fresh.OrderBy(c => c.id)) (c.id < Native ? came : cameNative).Enqueue(c);
            void Off(Mixer m)
            {
                for (var n = some.Length; n == some.Length;)
                {
                    n = m.Ended(some);
                    for (var i = 0; i < n; i++) (some[i] < Native ? over : overNative).Enqueue((int)some[i]);
                }
            }
            Off(Mixer);
            if (Side?.Invoke() is { } side) Off(side);
        }
        static List<T> All<T>(Queue<T> from) { var all = from.ToList(); from.Clear(); return all; }
        /// For the sounds in C#: which recordings are in, and which sounds are over.
        public List<(int id, int length, int channels)> NativeArrived() { Sort(); return All(cameNative); }
        public List<int> NativeEnded() { Sort(); return All(overNative); }
        /// The mixer of a clip that is being made, if there is one.
        public Func<Mixer> Side;
    }
}
