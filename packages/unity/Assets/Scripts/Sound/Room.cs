using System;

namespace PaidLeave
{
    /// The echo of a place: every sample that comes in sets off the whole of a recorded echo.
    /// The start of the echo is worked out in blocks of 128, so nothing comes late. The rest goes in blocks of 1024,
    /// a bit in each quantum, so no quantum costs much more than another.
    public sealed class Room : Part
    {
        const int Few = 16, Big = 1024, Late = 2048, Turns = Big / N;

        /// Blocks of one size: what came in, by its frequencies, and the echo's own.
        sealed class Blocks
        {
            public readonly Fourier F;
            public readonly int Count, Bins;
            readonly float[][][] echo, heard;
            readonly float[] lr, li, rr, ri, re, im;
            int newest;
            public Blocks(int size, int count, float[] l, float[] r, int from, float scale)
            {
                (F, Count, Bins) = (Fourier.Of(size * 2), count, size + 1);
                (re, im) = (new float[size * 2], new float[size * 2]);
                (lr, li, rr, ri) = (new float[Bins], new float[Bins], new float[Bins], new float[Bins]);
                (echo, heard) = (new float[count][][], new float[count][][]);
                for (var p = 0; p < count; p++)
                {
                    Array.Clear(re, 0, re.Length);
                    Array.Clear(im, 0, im.Length);
                    for (var i = 0; i < size && from + p * size + i < l.Length; i++) (re[i], im[i]) = (l[from + p * size + i] * scale, r[from + p * size + i] * scale);
                    F.Go(re, im);
                    F.Split(re, im, (echo[p] = Four())[0], echo[p][1], echo[p][2], echo[p][3]);
                    heard[p] = Four();
                }
            }
            float[][] Four() => new[] { new float[Bins], new float[Bins], new float[Bins], new float[Bins] };
            public void Clear() { foreach (var h in heard) foreach (var x in h) Array.Clear(x, 0, Bins); }

            /// The last 2 blocks of what came in, from `at` on in two rings.
            public void Hear(float[] l, float[] r, int at)
            {
                for (var i = 0; i < re.Length; i++) { var j = (at + i) & (l.Length - 1); re[i] = l[j]; im[i] = r[j]; }
                F.Go(re, im);
                newest = (newest + 1) % Count;
                var h = heard[newest];
                F.Split(re, im, h[0], h[1], h[2], h[3]);
            }
            public void Begin() { Array.Clear(lr, 0, Bins); Array.Clear(li, 0, Bins); Array.Clear(rr, 0, Bins); Array.Clear(ri, 0, Bins); }
            public void Add(int from, int to)
            {
                for (var p = from; p < to; p++)
                {
                    var h = heard[(newest - p + Count) % Count];
                    One(h[0], h[1], echo[p][0], echo[p][1], lr, li);
                    One(h[2], h[3], echo[p][2], echo[p][3], rr, ri);
                }
            }
            static void One(float[] ar, float[] ai, float[] br, float[] bi, float[] r, float[] i)
            {
                for (var k = 0; k < r.Length; k++)
                {
                    float a = ar[k], b = ai[k], c = br[k], d = bi[k];
                    r[k] += a * c - b * d;
                    i[k] += a * d + b * c;
                }
            }
            public void End(float[] l, float[] r)
            {
                F.Back(lr, li, rr, ri, re, im);
                var half = Bins - 1;
                var small = 1f / F.Size;
                for (var i = 0; i < half; i++) { l[i] = re[half + i] * small; r[i] = im[half + i] * small; }
            }
        }

        Blocks near, far;
        int length, quiet;
        // What came in lately, and the far part of the echo: ready to be heard, and being made.
        readonly float[] ringL = new float[Late], ringR = new float[Late];
        int at, turn;
        float[] outL = new float[Big], outR = new float[Big], nextL = new float[Big], nextR = new float[Big];
        bool made;

        public Room(Mixer m) : base(m) => Wide = 2;
        protected override bool HearsSilence => true;

        public override void Hear(Shelf.Clip clip)
        {
            if (clip == null || !clip.Take(out var l, out var r)) return;
            r ??= l;
            // As loud as it would be without the echo, about: a browser's own sum.
            double power = 0;
            foreach (var v in l) power += v * v;
            if (r != l) foreach (var v in r) power += v * v;
            power = Math.Max(Math.Sqrt(power / (l.Length * (r == l ? 1.0 : 2.0))), 0.000125);
            var scale = (float)(1 / power * Math.Pow(10, -58 * 0.05) * 44100 / clip.Rate);
            length = l.Length;
            near = new Blocks(N, Math.Min(Few, (length + N - 1) / N), l, r, 0, scale);
            far = length > Late ? new Blocks(Big, (length - Late + Big - 1) / Big, l, r, Late, scale) : null;
            quiet = length + Late;
        }

        /// Whether anybody listens: the game keeps three rooms running and turns two of them down to nothing.
        bool Heard()
        {
            foreach (var o in Outs) if (!(o is Gain g && g.Shut)) return true;
            return false;
        }

        protected override void Turn()
        {
            if (near == null) { Silent = true; return; }
            if (!InSilent) quiet = 0;
            else if (quiet > length + 2 * Late)
            {
                Silent = true;
                return;
            }
            else if ((quiet += N) > length + 2 * Late)
            {
                near.Clear();
                far?.Clear();
                Array.Clear(outL, 0, Big); Array.Clear(outR, 0, Big); Array.Clear(ringL, 0, Late); Array.Clear(ringR, 0, Late);
                made = false;
                Silent = true;
                return;
            }
            var r = InWide == 2 ? InR : InL;
            Array.Copy(InL, 0, ringL, at, N);
            Array.Copy(r, 0, ringR, at, N);
            at = (at + N) & (Late - 1);
            near.Hear(ringL, ringR, (at - 2 * N) & (Late - 1));
            var heard = Heard();
            Silent = !heard;
            if (heard)
            {
                near.Begin();
                near.Add(0, near.Count);
                near.End(L, R);
            }
            if (far == null) return;
            var part = turn * N;
            if (heard) for (var i = 0; i < N; i++) { L[i] += outL[part + i]; R[i] += outR[part + i]; }
            // 1024 samples are in: their echo is heard from 1024 samples on, and is made until then.
            if (turn == 0) made = heard;
            if (turn == 0 && made) far.Begin();
            if (made && turn < Turns - 1) far.Add(far.Count * turn / (Turns - 1), far.Count * (turn + 1) / (Turns - 1));
            if (++turn < Turns) return;
            turn = 0;
            if (made) far.End(nextL, nextR);
            else { Array.Clear(nextL, 0, Big); Array.Clear(nextR, 0, Big); }
            (outL, nextL, outR, nextR) = (nextL, outL, nextR, outR);
            far.Hear(ringL, ringR, at);
        }
    }
}
