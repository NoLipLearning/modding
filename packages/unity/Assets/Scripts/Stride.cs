using System;
using static System.Math;

namespace PaidLeave
{
    public sealed class Stride : ViewPass
    {
        // Balance still supplies impacts and limps. The springs consume the recorded time delta.
        public override void Compute(int op, double[] a)
        {
            double x = a[0], y = a[1], z = a[2], w = a[3];
            if (op == 0)
            {
                for (int i = 0; i < (int)x; i++)
                {
                    int j = 4 + 6 * i;
                    double rate = a[j], goal = a[j + 1], dt = y;
                    if (dt > 0)
                    {
                        double speed = (goal - a[j + 2]) / dt;
                        double motion = dt < .1 && Abs(speed) < z ? speed : 0;
                        a[j + 3] += (motion - a[j + 3]) * (1 - Exp(-45 * dt));
                        a[j + 2] = goal;
                    }

                    double target = goal + w * 2 * a[j + 3] / rate, off = a[j + 4] - target, v = a[j + 5];
                    double e = Exp(-rate * dt), u = v + rate * off;
                    a[j + 4] = target + (off + u * dt) * e;
                    a[j + 5] = (v - rate * u * dt) * e;
                }
            }
            else if (op == 1)
            {
                double p = a[4], yaw = a[5], arc = a[6] < 0 ? 0 : Sin(PI * Pow(a[6], .8));
                double foot = p >= 0 ? a[11] : a[12], h = a[10] * Cos(p) + foot * Sin(p), forward = foot + a[10] * Sin(p) - foot * Cos(p);
                double lift = .035 + .02 * a[7], tip = a[10] * Cos(p) + a[13] * Max(0, Sin(p));
                a[0] = x * z - y * w + forward * Sin(yaw);
                a[1] = Max(h, h + (tip - h) * arc) + arc * (lift + (.1 - lift) * a[8]) * a[9];
                a[2] = x * w + y * z + forward * Cos(yaw);
            }
            else if (op == 2)
            {
                a[0] = Acos(Max(-1, Min(1, (x * x + y * y - z * z) / (2 * Max(x, 1e-9) * y))));
                a[1] = Acos(Max(-1, Min(1, (x * x - y * y - z * z) / (2 * y * z))));
            }
            else if (op == 3)
            {
                double d = Min(1, Max(0, (Abs(x) - a[5] * w) / .1)), k = a[4] * (1 - d * d * (3 - 2 * d));
                double u = y * a[6] - z * a[7], v = 2 * a[8], q = y * a[7] + z * a[6], len = Sqrt(u * u + v * v + q * q);
                a[0] = u / len;
                a[1] = v / len;
                a[2] = q / len;
                a[3] = k * Min(1, a[9] / Max(1e-6, Acos(Min(1, v / len))));
                a[4] = x * k / a[10];
            }
            else
            {
                double shift = Tanh(2.6 * Sin(x * (.8 + .25 * Sin(y)) + y)) * z, turn = w * a[4], talk = a[5], beat = a[6];
                a[0] = .055 * shift;
                a[1] = -.08 * shift;
                a[2] = .13 * shift;
                a[3] = -.05 * shift;
                a[4] = turn * .2;
                a[5] = turn * .3;
                a[6] = turn * -.5;
                a[7] = -a[4];
                a[8] = (.12 * talk + .06 * beat - .05 * (1 - talk)) * z;
                a[9] = -.1 * talk * z;
                a[10] = -.012 * beat * z;
            }
        }
    }
}
