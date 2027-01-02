using System;

namespace PaidLeave.Core
{
    internal static class DoorKickMotion
    {
        internal const double Duration = .46;
        static double Ease(double u)
        {
            u = Math.Max(0, Math.Min(1, u));
            return u * u * (3 - 2 * u);
        }

        // The rules start the swing immediately. Reach extension within its first 50 ms.
        internal static (double lift, double strike) Sample(double now, double ready, double cooldown)
        {
            double t = now - (ready - cooldown);
            if (ready <= 0 || t < -1e-8 || t >= Duration) return (0, 0);
            double lift = 1 - Ease((t - .19) / (Duration - .19));
            double strike = Ease(t / .05) * (1 - Ease((t - .09) / .17));
            return (lift, strike);
        }
    }
}
