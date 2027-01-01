// handMath.ts, what the gestures need: a smooth curve through a few keys, followed like a weight on a spring.
using System;
using PaidLeave.Sim;

namespace PaidLeave.People
{
    public sealed class Spring { public double lag, step; public double[] w; }

    /// A curve has one row per key: seconds, then its values. All of it depends only on the time since the gesture started, so play
    /// and the incident video draw the same thing.
    public static class HandMath
    {
        const int TAPS = 18;

        /// The slope at each key that never overshoots it (Fritsch and Carlson), per value.
        public static double[][] Slopes(double[][] c)
        {
            var n = c.Length;
            var to = new double[n][];
            for (var i = 0; i < n; i++) to[i] = new double[c[i].Length];
            for (var j = 1; j < c[0].Length; j++)
                for (var i = 1; i < n - 1; i++)
                {
                    var h0 = c[i][0] - c[i - 1][0];
                    var h1 = c[i + 1][0] - c[i][0];
                    if (h0 <= 0 || h1 <= 0) continue;
                    var d0 = (c[i][j] - c[i - 1][j]) / h0;
                    var d1 = (c[i + 1][j] - c[i][j]) / h1;
                    if (d0 * d1 <= 0) continue;
                    var w0 = 2 * h1 + h0;
                    var w1 = h1 + 2 * h0;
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
            var a = c[i - 1];
            var b = c[i];
            var h = b[0] - a[0];
            var x = h <= 0 ? 1 : Math.Max(0, Math.Min(1, (t - a[0]) / h));
            var x2 = x * x;
            var x3 = x2 * x;
            var h1 = 2 * x3 - 3 * x2 + 1;
            var h2 = x3 - 2 * x2 + x;
            var h4 = x3 - x2;
            for (var j = from; j < to; j++)
                sum[j] += w * (h1 * a[j + 1] + (1 - h1) * b[j + 1] + h * (h2 * m[i - 1][j + 1] + h4 * m[i][j + 1]));
        }

        /// A spring's answer to a push, sampled: `hz` how quick, `damp` under 1 runs over and settles. `lag` is how late it is on the
        /// whole; the caller looks that much ahead, so the stroke lands when it is meant to.
        public static Spring MakeSpring(double hz, double damp)
        {
            var om = hz * Math.PI * 2;
            var od = om * Math.Sqrt(1 - damp * damp);
            var step = 4.2 / (damp * om) / TAPS;
            var w = new double[TAPS];
            double sum = 0;
            double lag = 0;
            for (var i = 0; i < TAPS; i++)
            {
                var t = (i + 0.5) * step;
                w[i] = V8.Exp(-damp * om * t) * V8.Sin(od * t);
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
            var v = t * 30;
            var near = Math.Floor(v);
            if (v - near >= 0.5) near += 1;
            // The browser adds these as plain numbers and only then keeps 32 bits.
            var h = unchecked((int)(long)(near * 374761393 + salt * 668265263.0));
            h = unchecked((h ^ (int)((uint)h >> 13)) * 1274126177);
            return (uint)(h ^ (int)((uint)h >> 16)) / 4294967296.0;
        }
    }
}
