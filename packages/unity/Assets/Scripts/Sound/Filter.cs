using System;

namespace PaidLeave
{
    /// Takes the highs away, the lows, or everything around one pitch.
    public sealed class Filter : Part
    {
        // Chromium's own recipe (biquad.cc): the sharpness counts in decibels for the first two kinds.
        readonly double[] state = new double[8];
        double b0 = 1, b1, b2, a1, a2;
        float f = float.NaN, cents, q;
        int kind = -1;

        public Filter(Mixer m) : base(m) =>
            Knobs = new[] { new Knob(m, 350, 0, (float)(m.Rate / 2)), new Knob(m, 0), new Knob(m, 1), new Knob(m, 0) };
        protected override bool HearsSilence => true;

        void Set(float hz, float detune, float sharp)
        {
            if (hz == f && detune == cents && sharp == q && kind == Kind) return;
            (f, cents, q, kind) = (hz, detune, sharp, Kind);
            var x = hz / (Mixer.Rate / 2);
            if (detune != 0) x *= Math.Pow(2, detune / 1200);
            x = Math.Min(Math.Max(x, 0), 1);
            (b0, b1, b2, a1, a2) = (0, 0, 0, 0, 0);
            if (x <= 0 || x >= 1) { b0 = Kind == 0 && x >= 1 || Kind == 1 && x <= 0 ? 1 : 0; return; }
            double w = Math.PI * x, c = Math.Cos(w), s = Math.Sin(w);
            if (Kind == 2 && q <= 0) { b0 = 1; return; }
            var a = s / (2 * (Kind == 2 ? q : Math.Pow(10, q / 20)));
            var all = 1 / (1 + a);
            if (Kind == 2) (b0, b2) = (a * all, -a * all);
            else if (Kind == 1) { b0 = b2 = (1 + c) / 2 * all; b1 = -2 * b0; }
            else { b0 = b2 = (1 - c) / 2 * all; b1 = 2 * b0; }
            (a1, a2) = (-2 * c * all, (1 - a) * all);
        }

        protected override void Turn()
        {
            Knob hz = Knobs[0], cent = Knobs[1], sharp = Knobs[2];
            var moving = hz.Turn() | cent.Turn() | sharp.Turn();
            if (InSilent && Still()) { Wide = InWide; Silent = true; return; }
            // An echo of two channels dies away in two, even once only one comes in.
            if (InWide > Wide) Array.Copy(state, 0, state, 4, 4);
            if (!InSilent || InWide > Wide) Wide = InWide;
            Silent = false;
            if (!moving) Set(hz.Now, cent.Now, sharp.Now);
            float[] a = InL, to = L;
            for (var c = 0; c < Wide; c++, a = InR, to = R)
            {
                var o = c * 4;
                double x1 = state[o], x2 = state[o + 1], y1 = state[o + 2], y2 = state[o + 3];
                for (var i = 0; i < N; i++)
                {
                    if (moving) Set(hz.Moving ? hz.All[i] : hz.Now, cent.Moving ? cent.All[i] : cent.Now, sharp.Moving ? sharp.All[i] : sharp.Now);
                    double x = a[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
                    to[i] = (float)y;
                    x2 = x1; x1 = x; y2 = y1; y1 = y;
                }
                (state[o], state[o + 1], state[o + 2], state[o + 3]) = (x1, x2, y1, y2);
            }
        }

        bool Still()
        {
            foreach (var s in state) if (Math.Abs(s) > 1e-7) return false;
            Array.Clear(state, 0, 8);
            return true;
        }
    }
}
