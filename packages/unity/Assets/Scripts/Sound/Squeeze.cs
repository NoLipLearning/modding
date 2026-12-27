// After Chromium's dynamics_compressor.cc (Copyright 2011 Google Inc., BSD licence, see docs/unity-play.md).
using System;

namespace PaidLeave
{
    /// Turns down what is too loud, and everything up a little to make good for it.
    public sealed class Squeeze : Part
    {
        const float Quarter = (float)(Math.PI / 2);
        const float Z1 = 0.09f, Z2 = 0.16f, Z3 = 0.42f, Z4 = 0.98f;
        const float A = Z1;
        const float B = -1.5788320352845888f * Z1 + 2.3305837032074286f * Z2 - 0.9141194204840429f * Z3 + 0.1623677525612032f * Z4;
        const float C = 0.5334142869106424f * Z1 - 1.272736789213631f * Z2 + 0.9258856042207512f * Z3 - 0.18656310191776226f * Z4;
        const float D = 0.08783463138207234f * Z1 - 0.1694162967925622f * Z2 + 0.08588057951595272f * Z3 - 0.00429891410546283f * Z4;
        const float E = -0.042416883008123074f * Z1 + 0.1115693827987602f * Z2 - 0.09764676325265872f * Z3 + 0.028494263462021576f * Z4;

        readonly float[] backL = new float[1024], backR = new float[1024];
        int read, write, quiet = int.MaxValue / 2;
        float average, gain = 1, most = -1;
        float threshold = float.NaN, knee, ratio, floor, kneeAt, kneeDb, kneeOut, bend;

        public Squeeze(Mixer m) : base(m)
        {
            Knobs = new[] { new Knob(m, -24, -100, 0), new Knob(m, 30, 0, 40), new Knob(m, 12, 1, 20), new Knob(m, 0.003f, 0, 1), new Knob(m, 0.25f, 0, 1) };
            write = Math.Min(1023, (int)(0.006f * (float)m.Rate));
            Wide = 2;
        }
        protected override bool HearsSilence => true;

        static float Db(float x) => 20 * (float)Math.Log10(x);
        static float Lin(float db) => (float)Math.Pow(10, 0.05f * db);
        float Knee(float x, float k) => x < floor ? x : floor + (1 - (float)Math.Exp(-k * (x - floor))) / k;
        float Bent(float x) => x < kneeAt ? Knee(x, bend) : Lin(kneeOut + 1 / ratio * (Db(x) - kneeDb));

        void Shape(float t, float k, float r)
        {
            if (t == threshold && k == knee && r == ratio) return;
            (threshold, knee, ratio, floor) = (t, k, r, Lin(t));
            float x = Lin(t + k), low = 0.1f, high = 10000, at = 5, x2 = x * 1.001f, more = Db(x2) - Db(x);
            for (var i = 0; i < 15; i++)
            {
                var slope = x < floor ? 1 : (Db(Knee(x2, at)) - Db(Knee(x, at))) / more;
                if (slope < 1 / r) high = at; else low = at;
                at = (float)Math.Sqrt(low * high);
            }
            (bend, kneeDb, kneeAt) = (at, t + k, Lin(t + k));
            kneeOut = Db(Knee(kneeAt, at));
        }

        protected override void Turn()
        {
            foreach (var k in Knobs) k.Turn();
            // It goes on letting go for a while after the last sound.
            quiet = InSilent ? Math.Min(quiet + N, int.MaxValue / 2) : 0;
            if (Silent = quiet > Mixer.Rate * 2) return;
            Shape(Knobs[0].Now, Knobs[1].Now, Knobs[2].Now);
            var rate = (float)Mixer.Rate;
            var up = (float)Math.Pow(1 / Bent(1), 0.6f);
            float attack = Math.Max(0.001f, Knobs[3].Now) * rate, release = Knobs[4].Now * rate, loosen = 0.0025f * rate;
            var r = InWide == 2 ? InR : InL;
            for (var at = 0; at < N;)
            {
                var want = (float)Math.Asin(average) / Quarter;
                var letting = want > gain;
                var off = want == 0 ? (letting ? -1 : 1) : Db(gain / want);
                float step;
                if (letting)
                {
                    most = -1;
                    if (float.IsNaN(off) || float.IsInfinity(off)) off = -1;
                    var x = 0.25f * (Math.Min(Math.Max(off, -12), 0) + 12);
                    step = Lin(5 / (release * (A + x * (B + x * (C + x * (D + x * E))))));
                }
                else
                {
                    if (float.IsNaN(off) || float.IsInfinity(off)) off = 1;
                    if (most == -1 || most < off) most = off;
                    step = 1 - (float)Math.Pow(0.25f / Math.Max(0.5f, most), 1 / attack);
                }
                for (var end = at + 32; at < end; at++)
                {
                    float a = InL[at], b = r[at];
                    (backL[write], backR[write]) = (a, b);
                    var x = Math.Max(Math.Abs(a), Math.Abs(b));
                    var let = x <= 0.0001f ? 1 : Bent(x) / x;
                    average = let > average ? average + (let - average) * (Lin(Math.Max(2, -Db(let)) / loosen) - 1) : let;
                    average = float.IsNaN(average) ? 1 : Math.Min(1, average);
                    if (step < 1) gain += (want - gain) * step;
                    else gain = Math.Min(1, gain * step);
                    var all = up * (float)Math.Sin(Quarter * gain);
                    (L[at], R[at]) = (backL[read] * all, backR[read] * all);
                    read = (read + 1) & 1023;
                    write = (write + 1) & 1023;
                }
            }
        }
    }
}
