using System;
using static System.Math;

namespace PaidLeave
{
    public sealed class AnimalMotion : ViewPass
    {
        public override void Compute(int op, double[] a)
        {
            double x = a[0], y = a[1], z = a[2];
            switch (op)
            {
                case 0: // paw contact, cubic swing, toe roll
                    double go = a[3], lift = a[4];
                    Array.Copy(a, 5, a, 12, 4);
                    for (int i = 0; i < 4; i++)
                    {
                        double f = x - a[12 + i];
                        f -= Floor(f);
                        int b = i * 3;
                        if (f < y)
                        {
                            a[b] = z * (.5 - f / y);
                            a[b + 1] = 0;
                            a[b + 2] = Max(0, f / y - .72) * 1.5 * go;
                        }
                        else
                        {
                            double u = (f - y) / (1 - y), m = -z * (1 - y) / y * (.95 - .35 * Min(1, Max(0, (.63 - y) / .36)));
                            double h = u * u * (3 - 2 * u);
                            a[b] = z * (h - .5) + m * u * (2 * u * u - 3 * u + 1);
                            a[b + 1] = Pow(Max(0, Sin(PI * Pow(u, .85))), 1.6) * lift * go * (i < 2 ? 1 : .85);
                            a[b + 2] = (.42 * (1 - u) * (1 - u) + Sin(PI * Min(1, u * 1.15)) * (i < 2 ? 1.15 : .85) - Max(0, u - .75) * .9) * go;
                        }
                    }

                    break;
                case 1:
                    a[0] = Sin(PI * Min(1, Max(0, x - .45)));
                    a[1] = Max(0, y * Sin(a[3]) + z * Cos(a[3]));
                    break;
                case 2:
                    a[0] = Max(0, 1 - x / y);
                    a[1] = .04 + .96 * z * z;
                    a[2] = z * z * (3 - 2 * z);
                    break;
                case 3: // shared K9 and raccoon constraints, including floor
                    int n = (int)x, count = (int)a[3], r = 4 + n * 3, w = r + n;
                    for (int step = 0; step < y; step++)
                    {
                        for (int k = 0; k < count; k++)
                        {
                            int j = w + n + k * 5, l = (int)a[j], h = (int)a[j + 1], u = 4 + l * 3, v = 4 + h * 3;
                            double dx = a[v] - a[u], dy = a[v + 1] - a[u + 1], dz = a[v + 2] - a[u + 2];
                            double d = Sqrt(dx * dx + dy * dy + dz * dz), sum = a[w + l] + a[w + h];
                            if (d == 0 || sum == 0)
                                continue;
                            double want = Min(a[j + 3], Max(a[j + 2], d)), f = (d - want) / d * a[j + 4] / sum;
                            for (int i = 0; i < 3; i++)
                            {
                                double diff = a[v + i] - a[u + i];
                                a[u + i] += diff * f * a[w + l];
                                a[v + i] -= diff * f * a[w + h];
                            }
                        }

                        for (int j = 0; j < n; j++)
                            a[5 + 3 * j] = Max(z + a[r + j], a[5 + 3 * j]);
                    }

                    break;
                case 4:
                    for (int i = 3; i < 3 + (int)x; i++)
                    {
                        double p = a[i];
                        a[i] += (p - a[i + (int)x]) * y - ((i - 3) % 3 == 1 ? z : 0);
                        a[i + (int)x] = p;
                    }

                    break;
                case 5: // predict briefly between sparse movement updates
                    for (int j = 0; j < 4; j++)
                    {
                        double target = a[3 + j] + a[7 + j] * y, speed = y < .13 ? a[7 + j] : 0;
                        double d = a[11 + j] - target;
                        if (j == 3)
                            d = Atan2(Sin(d), Cos(d));
                        d += speed * x;
                        double q = a[15 + j] - speed + z * d, e = Exp(-z * x);
                        a[11 + j] = target + (d + q * x) * e;
                        a[15 + j] = speed + (a[15 + j] - speed - z * q * x) * e;
                    }

                    break;
                case 6:
                    for (int i = 0; i < y; i++)
                    {
                        int b = 2 + 3 * i;
                        double rate = a[b + 2], e = Exp(-rate * x), q = a[b + 1] + rate * a[b];
                        a[b] = (a[b] + q * x) * e;
                        a[b + 1] = (a[b + 1] - q * rate * x) * e;
                    }

                    break;
            }
        }
    }
}
