using System;

namespace PaidLeave.Core
{
    internal static class DoorKickMotion
    {
        internal const double Duration = .54;
        static double Ease(double u)
        {
            u = Math.Max(0, Math.Min(1, u));
            return u * u * (3 - 2 * u);
        }

        internal static (double lift, double strike) Sample(double now, double ready, double cooldown, double impact = 5.0 / 30)
        {
            var t = now - (ready - cooldown);
            if (ready <= 0 || t < 0 || t >= Duration) return (0, 0);
            double lift = Ease(t / .115) * (1 - Ease((t - .275) / (Duration - .275)));
            double strike = Ease((t - .075) / (impact - .075)) * (1 - Ease((t - impact - .012) / .14));
            return (lift, strike);
        }
    }
}
