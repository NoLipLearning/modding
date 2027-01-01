using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine;

namespace PaidLeave
{
    /// Pictures that today's game paints on a web canvas (faces, badges, signs), painted here from the same orders,
    /// beside the game so that no picture has to wait. See bridge/page.ts for what an order looks like.
    /// The painting itself is in Hud/Painter.cs; this is what Unity needs around it.
    public sealed class Sheet : IDisposable
    {
        /// Read by the painters while the game goes on: more words means a new list, never a longer one.
        public static volatile string[] Words = Array.Empty<string>();
        public static System.Collections.Concurrent.ConcurrentDictionary<int, byte[]> Images => Painter.Images;
        static readonly System.Collections.Concurrent.ConcurrentDictionary<int, Painter> all = new();

        public Texture2D picture;
        /// The words its orders speak of by number, if they are not `Words`.
        public volatile string[] book;
        readonly bool flip, srgb;
        readonly List<double[]> waiting = new();
        readonly Painter painter = new();
        readonly int id;
        Task<byte[]> busy;
        /// Once a picture is on the graphics card, Unity needs no copy of its own. Not with the script engine, whose sheets may change size.
        public static bool Lean;
        /// Where a picture that is painted again goes first, as nothing can be written on the lean one.
        Texture2D again;
        static Task packing;
        const int Long = 10000;
        /// Something has been painted on it.
        public bool Shown { get; private set; }

        public Sheet(int id, int w, int h, bool srgb, bool flip)
        {
            (this.id, this.flip, this.srgb) = (id, flip, srgb);
            picture = new Texture2D(w, h, TextureFormat.RGBA32, true, !srgb) { anisoLevel = 4, wrapMode = TextureWrapMode.Clamp };
            Painter.Other = n => all.TryGetValue(n, out var p) ? p : null;
            if (id > 0) all[id] = painter;
        }

        static readonly int Putting = Three.Page.Order("putImageData");

        /// Its picture goes, and what it was painted on once the painter has put his brush down.
        public void Dispose()
        {
            UnityEngine.Object.Destroy(picture);
            if (again) UnityEngine.Object.Destroy(again);
            if (id > 0) all.TryRemove(id, out _);
            waiting.Clear();
            if (busy is { IsCompleted: false }) busy.ContinueWith(_ => painter.Dispose());
            else painter.Dispose();
        }

        /// The letters for every font nobody brought along (signs, badges).
        public static void Font(byte[] ttf) => Letters.Add("*", 400, ttf);

        public void Draw(double[] orders) { if (orders.Length > 0) waiting.Add(orders); }

        /// Starts on what is waiting, and shows what is done. True while there is more to come.
        public bool Turn(bool now = false)
        {
            if (busy != null)
            {
                if (now) busy.Wait();
                if (!busy.IsCompleted) return true;
                var got = busy;
                busy = null;
                if (got.IsFaulted) Debug.LogError("canvas: " + got.Exception.InnerException);
                else
                {
                    if (picture.isReadable && (picture.width != painter.Wide || picture.height != painter.High)) picture.Reinitialize(painter.Wide, painter.High, TextureFormat.RGBA32, true);
                    Fill(got.Result);
                    // A face is painted again and again, a megabyte each time: the room is kept for the next one. A sign is painted once.
                    if (Shown) lock (spare) if (spare.Count < 12) spare.Add(got.Result);
                    Shown = true;
                }
            }
            if (waiting.Count == 0)
            {
                // Nobody paints on it any more, it seems. One at a time, beside the game.
                if (painter.Idle(Long) && packing is not { IsCompleted: false }) packing = Task.Run(() => painter.Rest(Long));
                if (again && painter.Asleep) { UnityEngine.Object.Destroy(again); again = null; }
                return false;
            }
            var todo = waiting.ToArray();
            waiting.Clear();
            var words = book ?? Words;
            var ours = book != null;
            busy = Task.Run(() =>
            {
                foreach (var o in todo) painter.Run(o, words);
                // Dots handed over from C# are for one sheet, once.
                if (ours) foreach (var o in todo) for (var i = 0; i < o.Length; i += 2 + (int)o[i + 1]) if ((int)o[i] == Putting) Images.TryRemove((int)o[i + 2], out _);
                return Read();
            });
            return !now || Turn(true);
        }

        /// Puts these dots on the picture.
        public void Fill(byte[] data)
        {
            if (picture.isReadable)
            {
                picture.Apply(Put(picture, data), Lean);
                return;
            }
            if (data.Length != picture.width * picture.height * 4 && data.Length != Mips.Size(picture.width, picture.height)) { Debug.LogError("canvas: a picture changed its size"); return; }
            if (!again) again = new Texture2D(picture.width, picture.height, picture.graphicsFormat, picture.mipmapCount, UnityEngine.Experimental.Rendering.TextureCreationFlags.MipChain);
            again.Apply(Put(again, data));
            Graphics.CopyTexture(again, picture);
        }

        /// True when Unity still has to make the smaller copies: whoever painted it has them in there already.
        static bool Put(Texture2D on, byte[] data)
        {
            if (data.Length == Mips.Size(on.width, on.height)) { on.LoadRawTextureData(data); return false; }
            on.SetPixelData(data, 0);
            return true;
        }

        static readonly List<byte[]> spare = new();
        static byte[] Room(int size)
        {
            lock (spare)
                for (var i = spare.Count - 1; i >= 0; i--)
                    if (spare[i].Length == size) { var got = spare[i]; spare.RemoveAt(i); return got; }
            return new byte[size];
        }
        [ThreadStatic] static byte[] line;
        byte[] Read()
        {
            int row = painter.Wide * 4, h = painter.High;
            var data = Room(Mips.Size(painter.Wide, h));
            painter.Read(data);
            if (!flip) { Mips.Fill(data, painter.Wide, h, srgb); return data; }
            if (line == null || line.Length < row) line = new byte[row];
            for (int y = 0, z = h - 1; y < z; y++, z--)
            {
                Buffer.BlockCopy(data, y * row, line, 0, row);
                Buffer.BlockCopy(data, z * row, data, y * row, row);
                Buffer.BlockCopy(line, 0, data, z * row, row);
            }
            Mips.Fill(data, painter.Wide, h, srgb);
            return data;
        }
    }
}
