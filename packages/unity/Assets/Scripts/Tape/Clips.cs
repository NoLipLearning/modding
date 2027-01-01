using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Threading;
using Microsoft.ClearScript.JavaScript;
using Newtonsoft.Json;
using SkiaSharp;

namespace PaidLeave
{
    /// Films made picture by picture, not while somebody plays: the clips to share (bridge/clip.ts). Every picture has its own time
    /// however long it took to draw, the display and the tall version are painted here, and the sound is mixed by a second mixer
    /// whose clock is the film's. Also a single picture of it, as a PNG.
    public sealed partial class Tapes
    {
        sealed class Clip
        {
            public int Id, Tall, Waiting;
            public FilmFile File;
            public string Path;
            public Mixer Sound;
            public long Heard;
            public bool Begun;
            public readonly BlockingCollection<Action> Work = new();
            public readonly Painter Wide = new(1, true), High = new(1, true);
            public byte[] Under, Out;
            public volatile bool Bad;
            public string Why = "";
        }
        /// A picture the graphics card still owes a clip.
        public sealed class Owed { internal readonly BlockingCollection<byte[]> Come = new(); }
        readonly Dictionary<int, Clip> clips = new();
        Owed asked;

        /// Is a clip being made? Then the stage asks bridge/game.ts once more whether there is a picture for it.
        public bool Clipping => clips.Count > 0;
        /// What the picture that is drawn next is for, if for a clip.
        public Owed Ask() { var a = asked; asked = null; return a; }
        public void Give(Owed to, byte[] bgra) => to.Come.Add(bgra);

        /// `tall`: the number of the canvas that is filmed, if it is not the game's own. No pictures a second: it is a single one.
        public int Reel(int wide, int high, int fps, int bits, int tall)
        {
            Directory.CreateDirectory(folder);
            var c = new Clip { Id = ++last, Tall = tall };
            c.Path = System.IO.Path.Combine(folder, $"{Process.GetCurrentProcess().Id}-{c.Id}.{(fps > 0 ? "mp4" : "png")}");
            if (fps > 0)
            {
                var f = c.File = FilmFile.Make();
                (f.Wide, f.High, f.Fps, f.Rate, f.PictureBits, f.SoundBits, f.Path) = (wide, high, fps, (int)mixer.Rate, bits, 128_000, c.Path);
            }
            c.Out = new byte[wide * high * 4];
            c.Wide.Under = canvas => Under(c, canvas);
            c.High.Near = _ => c.Wide;
            clips[c.Id] = c;
            new Thread(() => Make(c)) { IsBackground = true, Priority = ThreadPriority.BelowNormal, Name = "Clip" }.Start();
            return c.Id;
        }
        static void Under(Clip c, SKCanvas on)
        {
            on.Clear(SKColors.Black);
            if (c.Under == null) return;
            Pinned(c.Under, dots =>
            {
                using var i = SKImage.FromPixels(new SKImageInfo(Wide, High, SKColorType.Bgra8888, SKAlphaType.Opaque), dots, Wide * 4);
                on.DrawImage(i, 0, 0);
                on.Flush();
            });
        }
        static void Pinned(byte[] some, Action<IntPtr> with)
        {
            var pin = System.Runtime.InteropServices.GCHandle.Alloc(some, System.Runtime.InteropServices.GCHandleType.Pinned);
            try { with(pin.AddrOfPinnedObject()); } finally { pin.Free(); }
        }

        /// It has a sound track. Before its first picture.
        public void Loud(int id)
        {
            if (!clips.TryGetValue(id, out var c) || c.File == null) return;
            c.File.HasSound = true;
            Side = c.Sound = new Mixer(mixer.Rate, mixer.Shelf) { Heads = mixer.Heads, Log = mixer.Log };
        }
        /// The mixer of the clip that is being made: its sounds come to an end too.
        public Mixer Side { get; private set; }
        /// These orders, and then its sound up to `until` seconds.
        public void Sound(int id, ITypedArray<double> orders, double until) => Mix(id, orders.ToArray(), until);
        public void Mix(int id, double[] o, double until)
        {
            if (!clips.TryGetValue(id, out var c) || c.Sound == null) return;
            c.Work.Add(() =>
            {
                Started(c);
                if (o.Length > 0) c.Sound.Post(o);
                for (var to = (long)Math.Round(until * mixer.Rate); c.Heard < to;)
                {
                    var n = (int)Math.Min(4096, to - c.Heard);
                    var some = new float[n * 2];
                    c.Sound.Fill(some, 2);
                    c.File.Sound(some, n, c.Heard / mixer.Rate);
                    c.Heard += n;
                }
            });
        }
        static void Started(Clip c) { if (c.File != null && !c.Begun) { c.Begun = true; c.File.Begin(); } }

        public bool Room(int id) => !clips.TryGetValue(id, out var c) || c.Bad || Volatile.Read(ref c.Waiting) < 5;
        /// The next picture. `scene`: the 3D under it is what Unity draws next. `more`: the orders of the tall canvas.
        public void Picture(int id, double at, bool scene, ITypedArray<double> orders, string words, ITypedArray<double> more, string moreWords) =>
            Picture(id, at, scene, orders.ToArray(), words.Split('\u0001'), more.ToArray(), moreWords.Split('\u0001'));
        /// The same from C#.
        public void Picture(int id, double at, bool scene, double[] o, string[] w, double[] m, string[] mw)
        {
            if (!clips.TryGetValue(id, out var c)) return;
            var owed = scene ? asked = new Owed() : null;
            Interlocked.Increment(ref c.Waiting);
            c.Work.Add(() =>
            {
                try
                {
                    Started(c);
                    byte[] under = null;
                    if (owed != null && !owed.Come.TryTake(out under, 5000)) throw new InvalidOperationException("no picture came");
                    c.Under = under;
                    c.Wide.Run(o, w);
                    if (c.Tall > 0) c.High.Run(m, mw);
                    if (under != null) spare.Add(under);
                    var p = c.Tall > 0 ? c.High : c.Wide;
                    if (c.File == null) File.WriteAllBytes(c.Path, p.Png());
                    else { p.Read(c.Out, SKColorType.Bgra8888); c.File.Picture(c.Out, at); }
                }
                finally { Interlocked.Decrement(ref c.Waiting); }
            });
        }
        /// `Take` says when the file is there.
        public void End(int id, bool keep)
        {
            if (!clips.Remove(id, out var c)) return;
            if (!keep) c.Bad = true;
            if (Side == c.Sound) Side = null;
            c.Work.CompleteAdding();
        }

        void Make(Clip c)
        {
            foreach (var job in c.Work.GetConsumingEnumerable())
            {
                if (c.Bad) continue;
                try { job(); } catch (Exception e) { (c.Why, c.Bad) = (e.Message, true); }
            }
            var size = 0L;
            try { if (!c.Bad) { c.File?.Finish(); size = new FileInfo(c.Path).Length; } } catch (Exception e) { c.Why = e.Message; }
            try { c.File?.Dispose(); if (size == 0) File.Delete(c.Path); } catch (Exception e) { c.Why += e.Message; }
            c.Wide.Dispose();
            c.High.Dispose();
            news.Enqueue(JsonConvert.SerializeObject(new { id = c.Id, path = c.Path, size, why = c.Why }));
        }
    }
}
