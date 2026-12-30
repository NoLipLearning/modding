using System;
using static System.Math;

namespace PaidLeave
{
    public sealed class GroundEffects : ViewPass
    {
        public override void Compute(int op, double[] a)
        {
            double x = a[0], y = a[1], z = a[2];
            switch (op)
            {
                case 0: // shared pool rim
                    for (int i = 0; i <= 64; i++)
                    {
                        double t = i * PI * 2 / 64;
                        double r = .95 + .08 * Sin(3 * t) + .052 * Cos(5 * t) + .035 * Sin(9 * t) + .022 * Cos(14 * t);
                        a[2 * i] = Cos(t) * r * 1.09;
                        a[2 * i + 1] = Sin(t) * r * .91;
                    }

                    break;
                case 1:
                    double k = Min(3, Max(.4, x));
                    a[0] = y * (.8 + .12 * k) * (z > .5 ? 1 : .5);
                    a[1] = .025 + .025 * k;
                    break;
                case 2:
                    a[0] = x * 2.399;
                    a[1] = y * (z > .5 ? 1 : .7);
                    a[2] = a[1] * (1 + (x % 3) * .25);
                    a[3] = .009 + x % 5 * .0006;
                    break;
                case 3: // stable decal variation
                    double f = Sin(x * 12.9898 + y * 78.233 + z * 31.23) * 43758.5453;
                    f -= Floor(f);
                    a[0] = Floor(f * a[3]);
                    a[1] = f * 2 * PI;
                    a[2] = .008 + f * .003;
                    a[3] = 1 + f * .6;
                    break;
                case 4: // positions, velocities, angles and spin at four substeps per tick
                    for (int j = 0; j < (int)x; j++)
                    {
                        int b = 1 + 12 * j;
                        a[b + 4] = (float)(a[b + 4] - 9.8 / 120);
                        for (int q = 0; q < 3; q++)
                        {
                            a[b + q] += a[b + q + 3] / 120;
                            a[b + q + 6] += a[b + q + 9] / 120;
                        }
                    }

                    break;
                case 5:
                    a[0] = x - a[3];
                    a[1] = y + .006 - a[4];
                    a[2] = z - a[5];
                    break;
                case 6: // seeded surface
                    double angle = x * 2 / 9 * PI + y * .4;
                    a[0] = .12 + z * .1;
                    a[1] = 1.1 + a[3] * 1.1;
                    a[2] = a[4] * 6;
                    a[3] = Cos(angle) * .36;
                    a[4] = -.06 - a[5] * .14;
                    a[5] = Sin(angle) * .36;
                    break;
                case 7:
                    for (int i = 1; i <= 22; i++)
                        a[i] = x == 0 ? .62 + a[i] * .55 : i % 2 == 1 ? 1.15 + a[i] * .5 : .5;
                    break;
                case 8:
                    for (int i = 0; i < (int)x; i++)
                        a[i] = Min(a[2 + 3 * i], .05 + Floor(a[1 + 3 * i] * 30 + 1e-7) * a[3 + 3 * i] / 30);
                    break;
            }
        }
    }
}
