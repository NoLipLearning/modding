using System;

namespace PaidLeave.Sim
{
    internal static class NetContact
    {
        // Sweep from the caught runner's feet along the first 85 cm of the fall.
        // A standing neighbour can be tangled beside them too.
        internal static bool Reached(double x, double z, double height, double forwardX, double forwardZ)
        {
            if (Math.Abs(height) > .45) return false;
            double along = Math.Max(0, Math.Min(.85, x * forwardX + z * forwardZ));
            x -= forwardX * along;
            z -= forwardZ * along;
            return x * x + z * z <= .68 * .68;
        }

        internal static double Pace(double lag, double authored) => Math.Min(6, authored + 2 * lag);
    }
}
