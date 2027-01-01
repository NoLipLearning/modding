// After Chromium's hrtf_elevation.cc, hrtf_kernel.cc and fft_frame.cc (Copyright 2010 Google Inc., BSD licence).
// The measurements are MIT's (Bill Gardner and Keith Martin, KEMAR, 1994), laid out by build/heads.mjs. See docs/unity-play.md.
using System;
using System.Threading.Tasks;

namespace PaidLeave
{
    /// How two ears hear a sound from every side: 192 directions around, 10 heights, each a short echo and a delay.
    public sealed class Heads
    {
        public const int Around = 192, High = 10, Taps = 256, Bins = Taps + 1;
        public sealed class Way { public float[] Lr, Li, Rr, Ri; public float DelayL, DelayR; }
        readonly Way[][] ways = new Way[High][];
        public Way At(int height, int around) => ways[height][around];

        static readonly int[] Top = { 90, 45, 60, 45, 75, 45, 60, 45, 75, 45, 60, 45, 75, 45, 60, 45, 75, 45, 60, 45, 75, 45, 60, 45 };

        /// `wav`: hrtf.wav, 24 directions by 10 heights by 256 samples, two ears, 16 bits, 44100 a second.
        public Heads(byte[] wav, double rate)
        {
            var from = wav.Length - 240 * 256 * 4;
            for (var i = 12; i + 8 < wav.Length; i += 8 + BitConverter.ToInt32(wav, i + 4))
                if (wav[i] == 'd' && wav[i + 1] == 'a' && wav[i + 2] == 't') { from = i + 8; break; }
            Parallel.For(0, High, h =>
            {
                var row = ways[h] = new Way[Around];
                for (var a = 0; a < 24; a++)
                {
                    var up = Math.Min(h * 15 - 45, Top[a]);
                    var index = a * 10 + (up < 0 ? (up + 360) / 15 - 14 : up / 15);
                    var ears = new float[2][];
                    for (var ear = 0; ear < 2; ear++)
                    {
                        var one = new float[256];
                        for (var i = 0; i < 256; i++) one[i] = BitConverter.ToInt16(wav, from + (index * 256 + i) * 4 + ear * 2) / 32768f;
                        ears[ear] = rate == 44100 ? one : Shelf.Resample(one, 44100, rate);
                        Array.Resize(ref ears[ear], Math.Max(Taps, ears[ear].Length));
                    }
                    var w = row[a * 8] = new Way();
                    (w.Lr, w.Li, w.DelayL) = Ear(ears[0], rate);
                    (w.Rr, w.Ri, w.DelayR) = Ear(ears[1], rate);
                }
                for (var a = 0; a < Around; a++)
                {
                    if (a % 8 == 0) continue;
                    Way p = row[a / 8 * 8], q = row[(a / 8 * 8 + 8) % Around], w = row[a] = new Way();
                    var x = a % 8 / 8f;
                    (w.Lr, w.Li) = Between(p.Lr, p.Li, q.Lr, q.Li, x);
                    (w.Rr, w.Ri) = Between(p.Rr, p.Ri, q.Rr, q.Ri, x);
                    (w.DelayL, w.DelayR) = (p.DelayL + (q.DelayL - p.DelayL) * x, p.DelayR + (q.DelayR - p.DelayR) * x);
                }
            });
        }

        static double Turned(double d) => d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;

        /// Takes the wait out of one ear's echo (it is done by itself, so it can slide) and keeps its frequencies.
        static (float[], float[], float) Ear(float[] echo, double rate)
        {
            const int half = Taps / 2;
            var f = Fourier.Of(Taps);
            float[] re = new float[Taps], im = new float[Taps];
            Array.Copy(echo, re, Taps);
            f.Go(re, im);
            double all = 0, weight = 0, before = 0;
            for (var i = 0; i < half; i++)
            {
                // Chromium keeps the very highest frequency beside the lowest.
                double r = re[i], m = i == 0 ? re[half] : im[i], size = Math.Sqrt(r * r + m * m), turn = Math.Atan2(m, r);
                all += size * Turned(turn - before);
                weight += size;
                before = turn;
            }
            var wait = -all / weight / (2 * Math.PI / Taps);
            if (wait > 20) wait -= 20;
            re[0] = im[0] = 0;
            for (var i = 1; i < half; i++)
            {
                double size = Math.Sqrt((double)re[i] * re[i] + (double)im[i] * im[i]), turn = Math.Atan2(im[i], re[i]) + i * wait * (2 * Math.PI / Taps);
                (re[i], im[i]) = ((float)(size * Math.Cos(turn)), (float)(size * Math.Sin(turn)));
                (re[Taps - i], im[Taps - i]) = (re[i], -im[i]);
            }
            f.Go(im, re);
            var fade = (int)(rate / 4410);
            float[] br = new float[Taps * 2], bi = new float[Taps * 2];
            for (var i = 0; i < Taps; i++) br[i] = re[i] / Taps * (i < Taps - fade ? 1 : 1 - (i - (Taps - fade)) / (float)fade);
            Fourier.Of(Taps * 2).Go(br, bi);
            Array.Resize(ref br, Bins);
            Array.Resize(ref bi, Bins);
            return (br, bi, (float)wait);
        }

        static (float[], float[]) Between(float[] ar, float[] ai, float[] br, float[] bi, double x)
        {
            const int size = Taps * 2;
            var f = Fourier.Of(size);
            float[] re = new float[size], im = new float[size];
            re[0] = (float)((1 - x) * ar[0] + x * br[0]);
            re[Taps] = (float)((1 - x) * ar[Taps] + x * br[Taps]);
            double turned = 0, lastA = 0, lastB = 0;
            for (var i = 1; i < Taps; i++)
            {
                double a = 20 * Math.Log10(Math.Sqrt((double)ar[i] * ar[i] + (double)ai[i] * ai[i]) + 1e-30), b = 20 * Math.Log10(Math.Sqrt((double)br[i] * br[i] + (double)bi[i] * bi[i]) + 1e-30);
                double s = 1 - x, t = x, limit = i > 16 ? 5 : 2;
                if (a - b < -limit && a < 0) { s = Math.Pow(s, 0.75); t = 1 - s; }
                else if (a - b > limit && b < 0) { t = Math.Pow(t, 0.75); s = 1 - t; }
                double pa = Math.Atan2(ai[i], ar[i]), pb = Math.Atan2(bi[i], br[i]);
                double da = Turned(pa - lastA), db = Turned(pb - lastB);
                (lastA, lastB) = (pa, pb);
                if (da - db > Math.PI) db += 2 * Math.PI;
                else if (db - da > Math.PI) da += 2 * Math.PI;
                turned = Turned(turned + s * da + t * db);
                var loud = Math.Pow(10, 0.05 * (s * a + t * b));
                (re[i], im[i]) = ((float)(loud * Math.Cos(turned)), (float)(loud * Math.Sin(turned)));
                (re[size - i], im[size - i]) = (re[i], -im[i]);
            }
            f.Go(im, re);
            Array.Clear(im, 0, size);
            for (var i = 0; i < size; i++) re[i] = i < Taps ? re[i] / size : 0;
            f.Go(re, im);
            Array.Resize(ref re, Bins);
            Array.Resize(ref im, Bins);
            return (re, im);
        }
    }
}
