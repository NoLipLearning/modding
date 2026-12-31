// From packages/sim/src/keys.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Keys
    {
        /// <summary>
        /// The line through a row of keys at `t`: smooth all the way, not stopping at each one. A joint on its
        /// way through a key keeps moving; it only comes to rest where it turns round or holds (a monotone
        /// cubic, Fritsch and Carlson 1980), so it never swings past a key, and feet stay above the ground.
        /// </summary>
        public static double Through(double n, Func<double, double> at, Func<double, double> v, double t)
        {
            if (t <= at(0)) return v(0);
            if (t >= at(n - 1)) return v(n - 1);
            double i = 1;
            while (t > at(i)) i++;
            double Slope(double j) => (v(j) - v(j - 1)) / (at(j) - at(j - 1));
            // How fast it passes key `j`.
            double Pass(double j)
            {
                if (j <= 0 || j >= n - 1) return 0d;
                var a = Slope(j);
                var b = Slope(j + 1);
                return a * b <= 0 ? 0 : 2 * a * b / (a + b);
            }
            var h = at(i) - at(i - 1);
            var k = (t - at(i - 1)) / h;
            var k2 = k * k;
            var k3 = k * k * k;
            return v(i - 1) * (2 * k3 - 3 * k2 + 1) + Pass(i - 1) * h * (k3 - 2 * k2 + k) + v(
                i
            ) * (3 * k2 - 2 * k3) + Pass(i) * h * (k3 - k2);
        }
    }
}
