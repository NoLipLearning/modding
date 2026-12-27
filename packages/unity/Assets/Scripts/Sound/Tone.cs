using System;

namespace PaidLeave
{
    /// A hum of one pitch: a sine, square, saw or triangle, without the highs that would turn into false notes.
    public sealed class Tone : Source
    {
        const int Size = 4096, Bands = 36;
        /// One round of each shape, for every third of an octave with as many overtones as still fit.
        static readonly Lazy<float[][][]> waves = new Lazy<float[][][]>(Shapes);
        public static void Warm() => _ = waves.Value;
        static float[][][] Shapes()
        {
            var f = Fourier.Of(Size);
            var all = new float[4][][];
            for (var shape = 0; shape < 4; shape++)
            {
                all[shape] = new float[Bands][];
                float scale = 0;
                for (var band = 0; band < Bands; band++)
                {
                    float[] re = new float[Size], im = new float[Size];
                    var top = (int)(Math.Pow(2, -band / 3.0) * Size / 2);
                    for (var n = 1; n < Size / 2 && n <= top; n++)
                    {
                        var p = 2 / (n * Math.PI);
                        var odd = (n & 1) == 1;
                        var b = shape == 0 ? (n == 1 ? 1 : 0) : shape == 1 ? (odd ? 2 * p : 0) : shape == 2 ? (odd ? p : -p) : odd ? 2 * p * p * ((n >> 1 & 1) == 1 ? -1 : 1) : 0;
                        (im[n], im[Size - n]) = ((float)-b, (float)b);
                    }
                    f.Go(im, re);
                    if (band == 0) foreach (var v in re) scale = Math.Max(scale, Math.Abs(v));
                    for (var i = 0; i < Size; i++) re[i] /= scale;
                    all[shape][band] = re;
                }
            }
            return all;
        }

        double at;
        public Tone(Mixer m) : base(m) => Knobs = new[] { new Knob(m, 440), new Knob(m, 0) };
        protected override bool Ready => true;

        protected override void Play(int to, int n, double late)
        {
            Knob hz = Knobs[0], cents = Knobs[1];
            var moving = hz.Turn() | cents.Turn();
            var shape = waves.Value[Kind];
            float step = 0, blend = 0, last = float.NaN;
            float[] low = null, high = null;
            for (var i = 0; i < n; i++)
            {
                if (i == 0 || moving)
                {
                    var f = hz.Moving ? hz.All[to + i] : hz.Now;
                    var c = cents.Moving ? cents.All[to + i] : cents.Now;
                    if (c != 0) f *= (float)Math.Pow(2, c / 1200);
                    var top = (float)(Mixer.Rate / 2);
                    f = Math.Min(Math.Max(f, -top), top);
                    if (f != last)
                    {
                        last = f;
                        step = (float)(f * Size / Mixer.Rate);
                        var up = Math.Abs(step);
                        var band = Math.Min(Math.Max(1 + 3 * Math.Log(up > 0 ? up : 0.5, 2), 0), Bands - 1);
                        var one = (int)band;
                        (high, low, blend) = (shape[one], shape[Math.Min(one + 1, Bands - 1)], (float)(band - one));
                    }
                }
                if (i == 0 && late > 0) at += late * step;
                var j = (int)at;
                var x = (float)(at - j);
                j &= Size - 1;
                var k = (j + 1) & (Size - 1);
                float a = high[j] + x * (high[k] - high[j]), b = low[j] + x * (low[k] - low[j]);
                L[to + i] = a + blend * (b - a);
                at += step;
                if (at >= Size || at < 0) at -= Math.Floor(at / Size) * Size;
            }
        }
    }
}
