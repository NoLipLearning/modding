using System;
using System.Threading.Tasks;
using Microsoft.ClearScript.JavaScript;

namespace PaidLeave
{
    /// The on-screen display, Unity's side of bridge/hud.ts: takes the drawing orders of a picture and paints them on a
    /// see-through sheet, beside the game, so the game never waits for it. Knows nothing about Unity; see HudUnity.cs.
    /// JavaScript finds it as `hosts.hud`.
    public sealed class HudSheet : IDisposable
    {
        sealed class Job { public double[] orders; public string[] words; }

        string[] words = new string[1024];
        int count;
        Job last, next;
        Task<Painter> busy;
        Painter shown, spare;
        float size;

        /// How many pictures came in, and how many had to be painted: the rest looked the same as the one before.
        public int Came, Painted;
        /// How long the last one took to paint, in thousandths of a second.
        public double Took;

        /// `size`: how many dots of the screen one step of the 1280x720 layout is.
        public HudSheet(float size) => Size = size;
        public float Size
        {
            get => size;
            set
            {
                if (size == value) return;
                Finish();
                size = value;
                shown?.Dispose();
                spare?.Dispose();
                (shown, spare) = (null, null);
                next ??= last;
            }
        }

        // ---- What bridge/hud.ts calls ----

        public double Wide(string font, string text) => Letters.Read(font).Shape(text, out _);

        public void Picture(ITypedArray<double> orders, string more, bool fresh) => Take(orders.ToArray(), more, fresh);

        public void Take(double[] orders, string more, bool fresh)
        {
            Came++;
            if (fresh) (words, count) = (new string[1024], 0);
            if (more.Length > 0)
                foreach (var w in more.Split('\u0001'))
                {
                    // A painter at work reads the old list; it only ever looks at words it already knew.
                    if (count == words.Length) Array.Resize(ref words, count * 2);
                    words[count++] = w;
                }
            var was = next ?? last;
            if (was != null && !fresh && was.words.Length <= words.Length && ((ReadOnlySpan<double>)orders).SequenceEqual(was.orders)) return;
            next = new Job { orders = orders, words = words };
        }

        // ---- What Unity calls, once a picture ----

        /// Starts on the newest picture, and gives the last one that is done: null when nothing changed.
        public Painter Turn(bool now = false)
        {
            Painter done = null;
            if (busy != null && (now || busy.IsCompleted)) done = Finish();
            if (busy == null && next != null)
            {
                var job = last = next;
                next = null;
                var on = spare ?? new Painter(size, true);
                spare = null;
                // (Nobody paints on that one before this is done.)
                var seen = shown;
                Painted++;
                busy = Task.Run(() =>
                {
                    var from = System.Diagnostics.Stopwatch.GetTimestamp();
                    on.Like(seen);
                    on.Run(job.orders, job.words);
                    _ = on.Dots;
                    Took = (System.Diagnostics.Stopwatch.GetTimestamp() - from) * 1000.0 / System.Diagnostics.Stopwatch.Frequency;
                    return on;
                });
                if (now) done = Finish();
            }
            return done;
        }

        Painter Finish()
        {
            if (busy == null) return null;
            var done = busy.GetAwaiter().GetResult();
            busy = null;
            (spare, shown) = (shown, done);
            return done;
        }

        public void Dispose()
        {
            Finish();
            shown?.Dispose();
            spare?.Dispose();
        }
    }
}
