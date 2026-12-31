using System;
using static System.Math;

namespace PaidLeave
{
    public sealed class SmallEffects : ViewPass
    {
        static double Noise(double n)
        {
            double q = Sin(n * 12.9898) * 43758.5453;
            return q - Floor(q);
        }

        public override void Compute(int op, double[] a)
        {
            double x = a[0], y = a[1], z = a[2];
            if (op == 0)
            {
                double k = Min(1, y / z), spread = 1 - (1 - k) * (1 - k), wind = Max(0, y - z);
                for (int i = 0; i < 3 * x; i++)
                {
                    int j = i % 3;
                    a[14 + i] = a[5 + j] + spread * (a[14 + i] + a[8 + j] + wind * a[11 + j] - a[5 + j]);
                }

                a[0] = y < z ? k : 1 - Max(0, (y - a[3]) / (a[4] - a[3]));
                a[1] = .16 + .34 * spread;
            }
            else if (op == 1)
            {
                for (int i = 0; i < z; i++)
                {
                    int b = 3 + i * 16;
                    if (a[b + 15] == 0)
                        continue;
                    double old = a[b + 13];
                    a[b + 13] += x;
                    if (a[b + 13] > y)
                    {
                        a[b + 15] = 0;
                        continue;
                    }

                    int ticks = (int)Floor(a[b + 13] * 30 + 1e-6) - (int)Floor(old * 30 + 1e-6);
                    for (int n = 0; n < ticks * 4 && a[b + 14] < 3; n++)
                    {
                        a[b + 4] -= 9.8 / 120;
                        for (int j = 0; j < 3; j++)
                        {
                            a[b + j] += a[b + 3 + j] / 120;
                            a[b + 9 + j] += a[b + 6 + j] / 120;
                        }

                        if (a[b + 1] >= a[b + 12] || a[b + 4] >= 0)
                            continue;
                        a[b + 1] = a[b + 12];
                        a[b + 14]++;
                        a[b + 4] *= -.38;
                        a[b + 3] *= .55;
                        a[b + 5] *= .55;
                        for (int j = 0; j < 3; j++)
                            a[b + 6 + j] *= .5;
                        if (a[b + 14] > 2)
                        {
                            a[b + 9] = PI / 2;
                            a[b + 10] = 0;
                        }
                    }
                }
            }
            else if (op == 2)
            {
                double dx = z - x, dz = a[3] - y, len = Sqrt(dx * dx + dz * dz);
                a[0] = len > a[4] ? 0 : len;
                a[1] = Atan2(dx, dz);
                a[2] = x + dx / 2;
                a[3] = y + dz / 2;
            }
            else if (op == 3)
            {
                double s = Sin(z), c = Cos(z), tick = Floor(a[3] * 30 + 1e-6);
                for (int j = 0; j <= 7; j += 7)
                {
                    double side = j == 0 ? -.8 : .8, seed = tick * 17 + x + y + j;
                    a[j] = x - s * 1.42 + c * side;
                    a[j + 1] = y - c * 1.42 - s * side;
                    a[j + 2] = .5 + Noise(seed) * .4;
                    a[j + 3] = (Noise(seed + 1) - .5) * .8;
                    a[j + 4] = (Noise(seed + 2) - .5) * .8;
                    a[j + 5] = .4 + Noise(seed + 3) * .2;
                    a[j + 6] = .7 + Noise(seed + 4) * .5;
                }
            }
            else
            {
                double decay = Exp(-.9 * y);
                for (int i = 0; i < x; i++)
                {
                    int b = 2 + 10 * i;
                    for (int j = 0; j < 3; j++)
                    {
                        a[b + j] += a[b + 3 + j] * (1 - decay) / .9;
                        a[b + 3 + j] *= decay;
                    }

                    a[b] += .18 * y;
                    a[b + 1] += .05 * y;
                }
            }
        }
    }
}
