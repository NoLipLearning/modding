using System;

namespace PaidLeave.Views
{
    // One reusable strand in game coordinates. Keep the fixed vertex count and
    // collapse the remaining vertices onto the first surface the strand meets.
    internal sealed class WirePath
    {
        internal const int Count = 14;
        internal readonly double[] points = new double[Count * 3];
        internal bool blocked;
        internal double minX, maxX, minZ, maxZ;

        internal void Set(int i, double x, double y, double z)
        {
            if (i == 0)
            {
                blocked = false;
                minX = maxX = x;
                minZ = maxZ = z;
            }
            minX = Math.Min(x, minX);
            maxX = Math.Max(x, maxX);
            minZ = Math.Min(z, minZ);
            maxZ = Math.Max(z, maxZ);
            points[3 * i] = x;
            points[3 * i + 1] = y;
            points[3 * i + 2] = z;
        }

        static bool Axis(double start, double delta, double low, double high, ref double enter, ref double exit)
        {
            if (delta == 0) return start >= low && start <= high;
            double a = (low - start) / delta, b = (high - start) / delta;
            enter = Math.Max(enter, Math.Min(a, b));
            exit = Math.Min(exit, Math.Max(a, b));
            return enter <= exit;
        }

        internal void Box(double x, double y, double z, double hx, double hy, double hz)
        {
            const double gap = .003;
            hx += gap;
            hy += gap;
            hz += gap;
            if (maxX < x - hx || minX > x + hx || maxZ < z - hz || minZ > z + hz) return;
            var p = points;
            for (int i = 0; i < p.Length - 3; i += 3)
            {
                double enter = 0, exit = 1;
                if (!Axis(p[i], p[i + 3] - p[i], x - hx, x + hx, ref enter, ref exit) ||
                    !Axis(p[i + 1], p[i + 4] - p[i + 1], y - hy, y + hy, ref enter, ref exit) ||
                    !Axis(p[i + 2], p[i + 5] - p[i + 2], z - hz, z + hz, ref enter, ref exit))
                    continue;

                // Later boxes can shorten this path further, never extend it.
                for (int k = 0; k < 3; k++)
                {
                    double contact = p[i + k] + enter * (p[i + 3 + k] - p[i + k]);
                    for (int j = i + 3; j < p.Length; j += 3) p[j + k] = contact;
                }
                blocked = true;
                return;
            }
        }
    }
}
