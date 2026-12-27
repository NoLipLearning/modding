using System;
using System.Collections.Generic;

namespace PaidLeave
{
    /// Takes sound apart into its frequencies and back. Two sounds (left and right) go through at once, one as the
    /// real and one as the imaginary half, since a sound by itself leaves that half empty.
    public sealed class Fourier
    {
        static readonly Dictionary<int, Fourier> made = new Dictionary<int, Fourier>();
        public static Fourier Of(int n) { lock (made) return made.TryGetValue(n, out var f) ? f : made[n] = new Fourier(n); }

        public readonly int Size;
        readonly float[] cos, sin;
        readonly int[] swap;

        Fourier(int n)
        {
            Size = n;
            (cos, sin, swap) = (new float[n / 2], new float[n / 2], new int[n]);
            for (var i = 0; i < n / 2; i++) (cos[i], sin[i]) = ((float)Math.Cos(2 * Math.PI * i / n), (float)-Math.Sin(2 * Math.PI * i / n));
            for (int i = 0, j = 0; i < n; i++)
            {
                swap[i] = j;
                var bit = n >> 1;
                for (; bit > 0 && (j & bit) != 0; bit >>= 1) j ^= bit;
                j |= bit;
            }
        }

        /// Without scaling; there and back makes everything `Size` times as large. Swap re and im for the way back.
        public void Go(float[] re, float[] im)
        {
            var n = Size;
            for (var i = 0; i < n; i++)
            {
                var j = swap[i];
                if (j <= i) continue;
                (re[i], re[j]) = (re[j], re[i]);
                (im[i], im[j]) = (im[j], im[i]);
            }
            for (var i = 0; i < n; i += 4)
            {
                float a = re[i] + re[i + 1], b = re[i] - re[i + 1], c = re[i + 2] + re[i + 3], d = re[i + 2] - re[i + 3];
                float e = im[i] + im[i + 1], f = im[i] - im[i + 1], g = im[i + 2] + im[i + 3], h = im[i + 2] - im[i + 3];
                re[i] = a + c; re[i + 2] = a - c; re[i + 1] = b + h; re[i + 3] = b - h;
                im[i] = e + g; im[i + 2] = e - g; im[i + 1] = f - d; im[i + 3] = f + d;
            }
            for (int half = 4, step = n / 8; half < n; half *= 2, step /= 2)
                for (var at = 0; at < n; at += half * 2)
                    for (int k = 0, i = at, j = at + half, w = 0; k < half; k++, i++, j++, w += step)
                    {
                        float c = cos[w], s = sin[w], x = re[j], y = im[j];
                        float p = x * c - y * s, q = x * s + y * c;
                        re[j] = re[i] - p; im[j] = im[i] - q;
                        re[i] += p; im[i] += q;
                    }
        }

        /// The frequencies (0 to Size / 2) of the left and the right out of what `Go` made of both.
        public void Split(float[] re, float[] im, float[] lr, float[] li, float[] rr, float[] ri)
        {
            for (int k = 0, m = 0; k <= Size / 2; k++, m = Size - k)
            {
                lr[k] = 0.5f * (re[k] + re[m]); li[k] = 0.5f * (im[k] - im[m]);
                rr[k] = 0.5f * (im[k] + im[m]); ri[k] = 0.5f * (re[m] - re[k]);
            }
        }

        /// And back into sound: left in `re`, right in `im`, `Size` times as large.
        public void Back(float[] lr, float[] li, float[] rr, float[] ri, float[] re, float[] im)
        {
            re[0] = lr[0]; im[0] = rr[0];
            var h = Size / 2;
            re[h] = lr[h]; im[h] = rr[h];
            for (var k = 1; k < h; k++)
            {
                re[k] = lr[k] - ri[k]; im[k] = li[k] + rr[k];
                re[Size - k] = lr[k] + ri[k]; im[Size - k] = rr[k] - li[k];
            }
            Go(im, re);
        }
    }
}
