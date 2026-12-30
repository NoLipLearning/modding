using System;
using static System.Math;

namespace PaidLeave
{
    public sealed class Breakables : ViewPass
    {
        static double Rand(int i, int salt)
        {
            double v = Sin(i * 127.1 + salt * 311.7) * 43758.5453;
            return v - Floor(v);
        }

        // Solve from recorded age so replay seeks cost exactly one evaluation.
        static double Toss(double[] a, int j, double x, double y, double z, double start, double r, double t, double grip, double g)
        {
            double land = (y + Sqrt(y * y + 2 * g * Max(0, start - r))) / g, u = t - land;
            double travel = u < 0 ? t : land + .75 * (1 - Exp(-grip * u)) / grip;
            a[j] = x * travel;
            a[j + 2] = z * travel;
            a[j + 1] = u < 0 ? start + y * t - .5 * g * t * t : r + (u < .36 ? Sin(PI * u / .36) * .16 : 0);
            return land;
        }

        public override void Compute(int op, double[] a)
        {
            if (op == 2)
            {
                a[3] = Toss(a, 0, a[1] * .16, 8.2, a[2] * .16, .1, .2, a[0], 1.6, a[3]);
                return;
            }

            if (op == 3)
            {
                double age = a[0];
                a[0] = Min(1, Max(0, (a[1] - age) / 2.5)) * Min(1, age / .15);
                a[1] = 1 + Sin(age * 23) * .09 + Sin(age * 37) * .06;
                a[2] = a[0] * (1.9 + Sin(age * 17) * .14);
                return;
            }

            int n = (int)a[0];
            double t = a[1], vx = a[2], vz = a[3], s = a[4], c = a[5], r = a[6];
            if (op == 1)
            {
                Array.Copy(a, 7, a, 4 * n, n * 2);
                for (int i = 0; i < n; i++)
                {
                    int j = i * 4, b = 4 * n + 2 * i;
                    double k = .25 + Rand(i, 21) * .5, x = vx * k + (Rand(i, 22) - .5) * 1.6, z = vz * k + (Rand(i, 23) - .5) * 1.6;
                    double land = Toss(a, j, x * c - z * s, 1.2 + Rand(i, 24) * 2.2, x * s + z * c, a[b], a[b + 1], t, 4, r);
                    a[j + 3] = Min(1, t / (land + .1));
                }

                return;
            }

            int across = (int)a[7], rows = (int)a[8];
            double gravity = a[9];
            for (int i = 0; i < n; i++)
            {
                int j = i * 8;
                double k = .35 + Rand(i, 4) * .95, spread = .9 + Rand(i, 5) * 3.4;
                double x = vx * k + s * spread + (Rand(i, 6) - .5) * 2.2, z = vz * k + c * spread + (Rand(i, 8) - .5) * 2.2;
                double land = Toss(a, j, x, 1 + Rand(i, 7) * 3.6, z, .82 + r + (i / across % rows % 2) * .03, r, t, .9 + Rand(i, 9) * .8, gravity);
                bool flat = t > land && Rand(i, 10) < .16;
                if (flat)
                {
                    a[j] = x * land;
                    a[j + 1] = 0;
                    a[j + 2] = z * land;
                }

                double speed = Max(1e-10, Sqrt(x * x + z * z));
                a[j + 3] = z / speed;
                a[j + 4] = -x / speed;
                a[j + 5] = flat ? 0 : Sqrt(a[j] * a[j] + a[j + 2] * a[j + 2]) / (rows == 3 ? .17 : .085);
                a[j + 6] = flat ? 1 : 0;
            }
        }
    }
}
