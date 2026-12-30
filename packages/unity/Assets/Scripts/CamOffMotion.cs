using System;
using Microsoft.ClearScript.JavaScript;

namespace PaidLeave
{
    // Visual-only bodycam switch-off curve. The simulation still owns the clock and press time.
    public sealed class CamOffMotion
    {
        static double Ease(double x)
        {
            x = Math.Min(1, Math.Max(0, x));
            return x * x * (3 - 2 * x);
        }

        public void Look(double u, double pressTime, object output)
        {
            var k = u - pressTime;
            var jolt = k >= 0 ? Math.Exp(-k * 14) * Math.Sin(k * 55) : 0;
            var cut = pressTime + 0.12;
            var values = new double[] {
                Ease(u / 0.55),
                Ease((u - 0.45) / 0.95) * (1 - Ease((u - pressTime - 0.05) / 0.12)),
                Ease((u - (pressTime - 0.12)) / 0.12) * (1 - Ease((u - pressTime) / 0.1)),
                -0.035 * jolt, 0.02 * jolt,
                u >= cut && u < cut + 0.07 ? 1 : 0,
                u >= cut + 0.07 ? 1 : 0,
                u < cut ? 1 : 0
            };
            ((ITypedArray<double>)output).Write(values, 0, (ulong)values.Length, 0);
        }
    }
}
