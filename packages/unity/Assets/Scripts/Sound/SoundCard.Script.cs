using System;
using Microsoft.ClearScript.JavaScript;

namespace PaidLeave
{
    /// What only bridge/sound.ts asks of the card, in the script engine's own lists. This file goes when the script engine does.
    public sealed partial class SoundCard
    {
        public void Orders(ITypedArray<double> all) { var o = all.ToArray(); Post(o); }
        public void Made(int id, int channel, int whole, double rate, ITypedArray<float> pcm) => Shelf.Made(id, channel, whole, rate, pcm.ToArray());
        public int Read(ITypedArray<double> to)
        {
            Sort();
            var n = 0;
            for (; came.Count > 0 && n + 3 <= some.Length; n += 3) (some[n], some[n + 1], some[n + 2]) = came.Dequeue();
            return Give(n, to);
        }
        public int Ended(ITypedArray<double> to)
        {
            Sort();
            var n = 0;
            while (over.Count > 0 && n < some.Length) some[n++] = over.Dequeue();
            return Give(n, to);
        }
        int Give(int n, ITypedArray<double> to) { if (n > 0) to.Write(some, 0, (ulong)n, 0); return n; }
        public void Pcm(int id, int channel, ITypedArray<float> to)
        {
            var from = Shelf.Pcm(id, channel);
            if (from != null) to.Write(from, 0, (ulong)Math.Min(from.Length, (long)to.Length), 0);
        }
    }
}
