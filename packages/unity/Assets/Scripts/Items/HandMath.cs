using System;

namespace PaidLeave.Items
{
    /// How a gesture's few keys become a move that looks like a real arm's (handMath.ts). Everything here is a pure function of the
    /// time since the gesture started, so play and the incident video draw the same thing.
    ///
    /// 1. A smooth curve runs through the keys: it only stops where two keys hold the same place.
    /// 2. The hand follows that curve like a weight on a spring: it leans into a stop, runs a touch over and settles. The wrist turns
    ///    a little after the arm, the fingers after the wrist and the little finger last, which is what makes a hand look loose.
    ///
    /// A curve has one row per key: seconds, then its values.
    public static class HandMath
    {
        /// The slope at each key that never overshoots it (Fritsch and Carlson), per value.
        public static double[][] Slopes(double[][] c)
        {
            var n = c.Length;
            var to = new double[n][];
            for (var i = 0; i < n; i++) to[i] = new double[c[i].Length];
            for (var j = 1; j < c[0].Length; j++)
                for (var i = 1; i < n - 1; i++)
                {
                    double h0 = c[i][0] - c[i - 1][0], h1 = c[i + 1][0] - c[i][0];
                    if (h0 <= 0 || h1 <= 0) continue;
                    double d0 = (c[i][j] - c[i - 1][j]) / h0, d1 = (c[i + 1][j] - c[i][j]) / h1;
                    if (d0 * d1 <= 0) continue;
                    double w0 = 2 * h1 + h0, w1 = h1 + 2 * h0;
                    to[i][j] = (w0 + w1) / (w0 / d0 + w1 / d1);
                }
            return to;
        }

        /// The curve at time `t`, values `from` up to but not including `to`, added into `sum` times `w`.
        public static void AddCurve(double[][] c, double[][] m, double t, double w, int from, int to, double[] sum)
        {
            var n = c.Length;
            var i = 1;
            while (i < n - 1 && t > c[i][0]) i++;
            double[] a = c[i - 1], b = c[i], ma = m[i - 1], mb = m[i];
            var h = b[0] - a[0];
            var x = h <= 0 ? 1 : Math.Max(0, Math.Min(1, (t - a[0]) / h));
            double x2 = x * x, x3 = x2 * x, h1 = 2 * x3 - 3 * x2 + 1, h2 = x3 - 2 * x2 + x, h4 = x3 - x2;
            for (var j = from; j < to; j++) sum[j] += w * (h1 * a[j + 1] + (1 - h1) * b[j + 1] + h * (h2 * ma[j + 1] + h4 * mb[j + 1]));
        }

        public sealed class Spring { public double lag, step; public double[] w; }
        const int TAPS = 18;

        /// A spring's answer to a push, sampled: `hz` how quick, `damp` under 1 runs over and settles. `lag` is how late it is on the
        /// whole; the caller looks that much ahead, so the stroke lands when it is meant to.
        public static Spring MakeSpring(double hz, double damp)
        {
            double om = hz * Math.PI * 2, od = om * Math.Sqrt(1 - damp * damp), step = 4.2 / (damp * om) / TAPS, sum = 0, lag = 0;
            var w = new double[TAPS];
            for (var i = 0; i < TAPS; i++)
            {
                var t = (i + 0.5) * step;
                w[i] = Math.Exp(-damp * om * t) * Math.Sin(od * t);
                sum += w[i];
                lag += w[i] * t;
            }
            for (var i = 0; i < TAPS; i++) w[i] /= sum;
            return new Spring { lag = lag / sum, w = w, step = step };
        }

        /// Values `from` up to `to` of the curve as the spring `s` follows them, `late` seconds behind the keys.
        public static void Follow(double[][] c, double[][] m, double t, Spring s, double late, int from, int to, double[] sum)
        {
            for (var i = 0; i < TAPS; i++) AddCurve(c, m, t + s.lag - late - (i + 0.5) * s.step, s.w[i], from, to, sum);
        }

        /// A steady 0 to 1 number out of a time and a salt: the same in the call and in its video.
        public static double Roll(double t, int salt)
        {
            // The browser adds these two as plain numbers and only then keeps 32 bits: the same as keeping them all along.
            var h = unchecked((int)((long)Math.Floor(t * 30 + 0.5) * 374761393L + salt * 668265263L));
            h = unchecked((h ^ (int)((uint)h >> 13)) * 1274126177);
            return (uint)(h ^ (int)((uint)h >> 16)) / 4294967296.0;
        }
    }
}
