using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using Microsoft.ClearScript.JavaScript;
using SkiaSharp;

namespace PaidLeave
{
    /// Unity's side of bridge/ui: paints the menus with the painter of the on-screen display, and holds the clipboard and
    /// the files a player saves or opens. Knows nothing about Unity; see MenusUnity.cs. JavaScript finds it as `hosts.menu`.
    public sealed class MenuSheet : IDisposable
    {
        sealed class Job { public int id; public double[] orders; public string[] words; public float size; }

        readonly HudSheet front = new(1);
        readonly Action<string> copy;
        readonly Func<string> paste;
        readonly Func<int, Painter> mine;
        Func<int, Painter> others;
        // The board under the menu, painted the first time a picture needs it, beside the game like everything else.
        volatile Job board;
        Job done;
        Painter back;
        float backSize;
        // The pictures in the page: the canvases it has in it, and the on-screen display when that is under the menu.
        readonly ConcurrentDictionary<int, Job> arts = new();
        readonly Dictionary<int, (Job job, Painter by)> hung = new();
        int swept = -1;
        // Pictures from the game's own folder, by the number of their sheet. Opened the first time one is painted.
        readonly ConcurrentDictionary<int, string> stills = new();
        // Pictures that the page made itself, dot by dot, in the same way.
        readonly ConcurrentDictionary<int, byte[]> dots = new();
        readonly ConcurrentQueue<string> picked = new();
        // Where the films are, by the number that is in the picture they go with, and those numbers as the painter met them.
        readonly ConcurrentDictionary<int, string> places = new();
        readonly ConcurrentQueue<int> met = new();

        /// The bytes of a file of the browser game's `public` folder, such as `menu/calls/bar-fight.webp`; null: there is none.
        public Func<string, byte[]> File = _ => null;
        /// Where a saved file goes: with everything else a player downloads.
        public string Downloads = FilePicker.Downloads();
        /// Asks the player for a file and says its path, or null. It may take as long as it likes: it has a thread of its own.
        public Func<string> Ask = FilePicker.Ask;

        public MenuSheet(Action<string> copy, Func<string> paste)
        {
            (this.copy, this.paste) = (copy, paste);
            Paper = Newspaper();
            mine = id =>
            {
                if (id >= 0) return Any(id);
                met.Enqueue(-id);
                return null;
            };
            Painter Any(int id) => board is { } b && b.id == id ? Back(b) : arts.TryGetValue(id, out var a) ? Hang(a) : others?.Invoke(id);
        }

        /// The font the newspaper after a call is set in: the browser game asks for Georgia, which every Mac and Windows has.
        public string Paper { get; }
        static string Newspaper()
        {
            var name = "";
            foreach (var (weight, slant) in new[] { (700, SKFontStyleSlant.Upright), (700, SKFontStyleSlant.Italic), (400, SKFontStyleSlant.Italic) })
                foreach (var one in new[] { "Georgia", "Times New Roman", "Liberation Serif" })
                    if (Own(one, weight, slant) is { } font)
                    {
                        Letters.Add(slant == SKFontStyleSlant.Italic ? "Newspaper Italic" : "Newspaper", weight, font);
                        name = one;
                        break;
                    }
            if (Own("Impact", 400, SKFontStyleSlant.Upright) is { } stamp) Letters.Add("Impact", 400, stamp);
            return name;
        }
        /// A font of this computer, as the file it is in. Null: it has none by that name.
        static byte[] Own(string name, int weight, SKFontStyleSlant slant)
        {
            using var face = SKTypeface.FromFamilyName(name, weight, 5, slant);
            if (face == null || face.FamilyName != name) return null;
            using var file = face.OpenStream(out var which);
            if (file == null || which != 0) return null;
            var bytes = new byte[file.Length];
            return file.Read(bytes, bytes.Length) == bytes.Length ? bytes : null;
        }

        /// How many dots of the screen one step of the page is.
        public float Size
        {
            get => front.Size;
            set
            {
                if (front.Size == value) return;
                front.Size = value;
                // It threw away the picture it was at.
                met.Clear();
            }
        }
        public int Painted => front.Painted;
        public double Took => front.Took;

        // ---- What bridge/ui/paint.ts calls ----

        public double Wide(string font, string text) => front.Wide(font, text);
        public void Picture(ITypedArray<double> orders, string more, bool fresh) => front.Picture(orders, more, fresh);
        public void Under(int id, ITypedArray<double> orders, string words) =>
            board = new Job { id = id, orders = orders.ToArray(), words = words.Split('\u0001') };
        /// A picture in the page with this number, painted `size` times as large as it says; null: it is gone.
        public void Art(int id, ITypedArray<double> orders, string words, double size)
        {
            if (orders == null) arts.TryRemove(id, out _);
            else arts[id] = new Job { id = id, orders = orders.ToArray(), words = words.Split('\u0001'), size = (float)size };
        }
        /// The same from C#: a call's display under the page (Front/PlayDisplay.cs).
        public void Below(int id, double[] orders, string[] words, double size) => arts[id] = new Job { id = id, orders = orders, words = words, size = (float)size };
        // The rest of it from C#, for a page of Front/Page (PageSheet.cs). They have names of their own, so a script never meets two of one name.
        public void Take(double[] orders, string more, bool fresh) => front.Take(orders, more, fresh);
        public void Board(int id, double[] orders, string words) => board = new Job { id = id, orders = orders, words = words.Split('\u0001') };
        public void Gone(int id) => arts.TryRemove(id, out _);
        public void Fill(int id, byte[] rgba) => dots[id] = rgba;
        /// The sheet with this number is the picture in this file. How wide and high it is, or nothing when there is none.
        public string Still(int id, string file)
        {
            if (file.StartsWith("./")) file = file[2..];
            if (File(file) is not { } bytes) return "";
            using var data = SKData.CreateCopy(bytes);
            using var codec = SKCodec.Create(data);
            if (codec == null) return "";
            stills[id] = file;
            return $"{codec.Info.Width} {codec.Info.Height}";
        }
        /// Is there somebody who plays films (FilmsUnity.cs)? Without one the page shows no film.
        public bool Rolls { get; set; }
        /// Every film there is now, when that changed, as JSON: `roll` (its number), `file`, `plays`, `loop`.
        public Action<string> Rolling = _ => { };
        public void Films(string all) => Rolling(all);
        /// Where the films are in the newest picture that `Turn` gave, as JSON: `[roll, x, y, w, h, x, y, w, h]` for each, in parts
        /// of the whole and from the top left; the second four are the part of it that you see. It is behind the page, which is open there.
        public string Where { get; private set; } = "[]";
        public void Places(int id, string all) => places[id] = all;

        /// The canvas with this number is these dots now.
        public void Dots(int id, ITypedArray<byte> rgba) => dots[id] = rgba.ToArray();

        /// Never over a file that is there already.
        public bool Save(string name, string text)
        {
            try
            {
                Directory.CreateDirectory(Downloads);
                System.IO.File.WriteAllText(Free(name), text);
                return true;
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return false; }
        }
        public bool Keep(string name, string path)
        {
            try
            {
                Directory.CreateDirectory(Downloads);
                System.IO.File.Copy(path, Free(name));
                return true;
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return false; }
        }
        string Free(string name)
        {
            name = string.Join("-", name.Split(Path.GetInvalidFileNameChars()));
            var (first, last) = (Path.GetFileNameWithoutExtension(name), Path.GetExtension(name));
            var to = Path.Combine(Downloads, name);
            for (var n = 1; System.IO.File.Exists(to); n++) to = Path.Combine(Downloads, $"{first} ({n}){last}");
            return to;
        }
        bool asking;
        public void Pick()
        {
            if (asking) return;
            asking = true;
            new System.Threading.Thread(() =>
            {
                try
                {
                    // A save is a few hundred kilobytes at most.
                    if (Ask() is { } path && new FileInfo(path) is { Exists: true, Length: < 20_000_000 }) picked.Enqueue(System.IO.File.ReadAllText(path));
                }
                catch (Exception) { /* The same as when the player picks nothing. */ }
                finally { asking = false; }
            }) { IsBackground = true }.Start();
        }
        public void Copy(string text) => copy(text);
        public string Paste() => paste() ?? "";

        // ---- What Unity calls, once a picture ----

        /// The newest picture that is done, or null when nothing changed. `now`: waits for it.
        public Painter Turn(bool now = false)
        {
            // The canvases of the 3D picture are asked for in the same way, so those questions go on to them.
            if (Painter.Other != mine) (others, Painter.Other) = (Painter.Other, mine);
            var done = front.Turn(now);
            if (done == null) return null;
            // One number for each picture that was painted; after waiting for the last one, that is the one.
            var id = 0;
            while (met.TryDequeue(out var n) && (id = n) > 0 && now) { }
            if (id > 0 && places.TryGetValue(id, out var at))
            {
                Where = at;
                foreach (var old in places.Keys) if (old < id) places.TryRemove(old, out _);
            }
            return done;
        }

        /// What is in the file the player picked, once: it goes to `game.picked`. Null: nothing new.
        public string Picked() => picked.TryDequeue(out var text) ? text : null;

        /// Only ever called by the one painter at work in `front`.
        Painter Back(Job b)
        {
            if (back == null || backSize != Size)
            {
                back?.Dispose();
                (back, backSize, done) = (new Painter(Size, true), Size, null);
            }
            if (done != b) back.Run(b.orders, b.words);
            done = b;
            return back;
        }

        /// The same.
        Painter Hang(Job a)
        {
            // Only before the first of a picture: what was hung in it already is still going to be painted.
            if (swept != front.Painted)
            {
                swept = front.Painted;
                foreach (var id in new List<int>(hung.Keys))
                    if (!arts.ContainsKey(id) && hung.Remove(id, out var old)) old.by.Dispose();
            }
            hung.TryGetValue(a.id, out var on);
            if (on.job == a) return on.by;
            if (on.by == null || on.job.size != a.size)
            {
                on.by?.Dispose();
                on.by = new Painter(a.size, true);
            }
            // Its dots go to the painter as those of any canvas do, by a number that no canvas has.
            if (stills.TryGetValue(a.id, out var file)) Painter.Images[-a.id] = Read(file);
            else if (dots.TryGetValue(a.id, out var own)) Painter.Images[-a.id] = own;
            on.by.Run(a.orders, a.words);
            Painter.Images.TryRemove(-a.id, out _);
            hung[a.id] = (a, on.by);
            return on.by;
        }

        byte[] Read(string file)
        {
            using var data = SKData.CreateCopy(File(file));
            using var codec = SKCodec.Create(data);
            using var picture = SKBitmap.Decode(codec, new SKImageInfo(codec.Info.Width, codec.Info.Height, SKColorType.Rgba8888, SKAlphaType.Unpremul));
            return picture.Bytes;
        }

        public void Dispose()
        {
            front.Dispose();
            foreach (var h in hung.Values) h.by.Dispose();
            if (Painter.Other == mine) Painter.Other = others;
            back?.Dispose();
        }
    }
}
