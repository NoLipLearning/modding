using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using Newtonsoft.Json;

namespace PaidLeave
{
    /// Films the game while it is played, for bridge/record.ts, which finds it as `hosts.tapes`: the pictures come from the
    /// graphics card (Eye.cs), the sound from the mixer, and a thread of its own writes both. No Unity types.
    public sealed partial class Tapes : IDisposable
    {
        public const int Wide = 1280, High = 720;

        sealed class Tape
        {
            public int Id;
            public FilmFile File;
            public readonly Stopwatch Ran = new();
            /// Pictures, sound and the end, in the order they came. More than half a second of pictures never waits here.
            public readonly BlockingCollection<Action> Work = new();
            public int Waiting;
            public double Next;
            public long Heard;
            public bool Stops;
            /// Not to be finished, and: nobody wants it.
            public volatile bool Bad, Gone;
            /// Nobody has asked for it yet: what there is to say of it waits here.
            public bool Held;
            public string News;
            public float[] Some = new float[8192];
            public int Has;
            public Thread By;
        }
        readonly List<Tape> all = new();
        readonly ConcurrentQueue<string> news = new();
        readonly ConcurrentBag<byte[]> spare = new();
        readonly Mixer mixer;
        readonly string folder;
        int last;

        /// `folder`: where films lie until somebody wants them. It is emptied here and on the way out.
        public Tapes(Mixer mixer, string folder)
        {
            (this.mixer, this.folder) = (mixer, folder);
            mixer.Taped = Hear;
        }

        public bool Can { get { using var f = FilmFile.Make(); return f != null; } }

        public int Start(int fps, int pictureBits, int soundBits, bool sound) => Begin(fps, pictureBits, soundBits, sound).Id;
        Tape Begin(int fps, int pictureBits, int soundBits, bool sound)
        {
            Directory.CreateDirectory(folder);
            var t = new Tape { Id = ++last };
            var f = t.File = FilmFile.Make();
            (f.Wide, f.High, f.Fps, f.Rate, f.PictureBits, f.SoundBits, f.HasSound) = (Wide, High, fps, (int)mixer.Rate, pictureBits, soundBits, sound);
            f.Path = Path.Combine(folder, $"{Process.GetCurrentProcess().Id}-{t.Id}.mp4");
            t.By = new Thread(() => Write(t)) { IsBackground = true, Priority = ThreadPriority.BelowNormal, Name = "Film" };
            t.Work.Add(() => { if (!t.Bad) f.Begin(); });
            t.Ran.Start();
            t.By.Start();
            lock (all) all.Add(t);
            return t;
        }

        void Write(Tape t)
        {
            var said = "";
            foreach (var job in t.Work.GetConsumingEnumerable())
            {
                // (Also those of a film that went wrong: a picture has to be given back.)
                try { job(); } catch (Exception e) { (t.Bad, said) = (true, e.Message); }
            }
            var size = 0L;
            try { if (!t.Bad) { t.File.Finish(); size = new FileInfo(t.File.Path).Length; } } catch (Exception e) { said = e.Message; }
            try { t.File.Dispose(); } catch (Exception e) { said += e.Message; }
            if (t.Gone) Forget(t.File.Path);
            var tell = JsonConvert.SerializeObject(new { id = t.Id, path = t.File.Path, size, seconds = Math.Round(t.Ran.Elapsed.TotalSeconds, 1), why = said });
            lock (t) if (t.Held) t.News = tell; else if (!t.Gone) news.Enqueue(tell);
        }

        public bool Going { get { lock (all) return all.Count > 0 || Clipping; } }
        Tape Find(int id) { lock (all) return all.Find(t => t.Id == id); }
        public void Pause(int id) => Find(id)?.Ran.Stop();
        public void Resume(int id) => Find(id)?.Ran.Start();
        /// The film is ready when `Take` says so.
        public void Stop(int id)
        {
            var t = Find(id);
            if (t == null) return;
            lock (all) all.Remove(t);
            lock (t) { t.Stops = true; t.Ran.Stop(); Pour(t); t.Work.CompleteAdding(); }
        }
        /// A film that is ready, as JSON, or null. Size 0: it went wrong.
        public string Take() => news.TryDequeue(out var s) ? s : null;
        public void Forget(string path) { try { if (Path.GetDirectoryName(path) == folder) File.Delete(path); } catch (IOException) { } }

        /// Does anybody want a picture now? Asked once for every picture of the game; the answer to give with it, or null.
        public object Wants()
        {
            Turn();
            List<(Tape, double)> who = null;
            lock (all)
                foreach (var t in all)
                {
                    var at = t.Ran.Elapsed.TotalSeconds;
                    if (!t.Ran.IsRunning || at < t.Next) continue;
                    // The game is rarely in step with the film: a little early is better than one picture later every time.
                    t.Next = Math.Max(t.Next + 1.0 / t.File.Fps, at - 0.5 / t.File.Fps);
                    (who ??= new()).Add((t, at));
                }
            return who;
        }
        public byte[] Sheet() => spare.TryTake(out var b) ? b : new byte[Wide * High * 4];
        public void Seen(object wants, byte[] bgra)
        {
            var who = (List<(Tape t, double at)>)wants;
            var left = who.Count;
            foreach (var (t, at) in who)
                lock (t)
                    if (t.Stops || t.Waiting > t.File.Fps / 2) { if (Interlocked.Decrement(ref left) == 0) spare.Add(bgra); }
                    else
                    {
                        Interlocked.Increment(ref t.Waiting);
                        t.Work.Add(() =>
                        {
                            try { if (!t.Bad) t.File.Picture(bgra, at); }
                            finally { Interlocked.Decrement(ref t.Waiting); if (Interlocked.Decrement(ref left) == 0) spare.Add(bgra); }
                        });
                    }
        }

        /// 128 samples of what the speakers get. On the sound card's thread.
        void Hear(float[] l, float[] r)
        {
            lock (all)
                foreach (var t in all)
                    if (t.File.HasSound && t.Ran.IsRunning)
                        lock (t)
                        {
                            // The speakers may have stood still for a moment (another one was plugged in): that much is silent,
                            // or everything after it would be heard before it is seen.
                            var gap = (long)(t.Ran.Elapsed.TotalSeconds * mixer.Rate) - t.Heard - t.Has / 2;
                            if (gap > (t.Heard == 0 ? 0 : mixer.Rate * 0.06)) { Pour(t); t.Heard += gap; }
                            for (var i = 0; i < l.Length; i++) { t.Some[t.Has++] = l[i]; t.Some[t.Has++] = r[i]; }
                            if (t.Has == t.Some.Length) Pour(t);
                        }
        }
        void Pour(Tape t)
        {
            if (t.Has == 0) return;
            var (some, n, at) = (t.Some, t.Has / 2, t.Heard / mixer.Rate);
            t.Work.Add(() => { if (!t.Bad) t.File.Sound(some, n, at); });
            t.Heard += n;
            (t.Some, t.Has) = (new float[8192], 0);
        }

        public void Dispose()
        {
            mixer.Taped = null;
            List<Tape> rest;
            lock (all) rest = all.ToList();
            foreach (var t in rest) { t.Bad = true; Stop(t.Id); }
            foreach (var id in new List<int>(clips.Keys)) End(id, false);
            foreach (var t in rest) t.By.Join(2000);
            try { if (Directory.Exists(folder)) foreach (var f in Directory.GetFiles(folder, Process.GetCurrentProcess().Id + "-*.*")) File.Delete(f); } catch (IOException) { }
        }
    }
}
