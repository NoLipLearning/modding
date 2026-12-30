using System;
using static System.Math;

namespace PaidLeave
{
    public sealed class Tasers : ViewPass
    {
        static readonly double[] Size =
        {
            0,
            .012,
            .05,
            .05,
            .07,
            .07,
            .12,
            .07,
            .16,
            .12,
            .07,
            .16,
            .05,
            .07,
            .05,
            .07
        };
        public override void Compute(int op, double[] a)
        {
            if (op == 3)
            {
                Advance(a);
                return;
            }

            double t = Floor(a[0] * 30 + 1e-6) / 30, seed = a[1];
            double power = t < 0 || t >= 5.5 ? 0 : Min(1, Min(t / .06, (5.5 - t) / .25)) * (1 - .4 * t / 5.5);
            if (op == 1)
            {
                for (int i = 0; i < 16; i++)
                {
                    double w = 2 * PI * (10 + ((i * 7 + seed) % 5) * .7);
                    a[i] = a[i + 2] + power * Size[i] * (Sin(w * t + i * 2.4) + .4 * Sin(w * .37 * t + i));
                }

                return;
            }

            if (op == 2)
            {
                // Recorded torso and legs keep the original fall and ground contacts.
                Array.Copy(a, 2, a, 0, 45);
                for (int j = 4; j <= 8; j++)
                {
                    if (j == 6)
                        continue;
                    double d = power * (j == 5 || j == 8 ? .008 : .004);
                    a[3 * j] += d * Sin(71 * t + seed + j * 2);
                    a[3 * j + 2] += d * Cos(63 * t + seed + j * 3);
                }

                return;
            }

            double ga = a[2], gb = a[3], x = a[4], y = a[5], z = a[6], dx = a[7] - x, dy = a[8] - y, dz = a[9] - z;
            bool live = a[10] > 0, attached = a[11] > 0, flying = a[12] < 1, down = !attached && !flying && a[13] == 0;
            double len = Sqrt(dx * dx + dz * dz), sx = len < .001 ? 1 : dz / len, sz = len < .001 ? 0 : -dx / len;
            double slack = flying || live ? .02 : .1 + .03 * Max(0, 11 - Sqrt(len * len + dy * dy));
            int n = 0;
            for (int line = 0; line < 2; line++)
                for (int i = 0; i < 14; i++)
                {
                    double s = i / 13.0, mid = Sin(PI * s), side = (line * 2 - 1) * (.011 + (attached ? 0 : .03 * s));
                    double h = y + dy * s - (attached && line == 1 ? .13 * s * s : 0), ground = ga + (gb - ga) * s + .008;
                    if (down)
                    {
                        h = Max(ground, h - mid);
                        side += Sin(s * 9 + seed + line) * .06 * mid;
                    }
                    else
                    {
                        h -= slack * mid * mid * (1 + .15 * line);
                        if (live)
                        {
                            h += Sin(t * 70 + i * 1.7 + line) * .012 * mid;
                            side += Sin(t * 83 + i * 2.3 + line * 2) * .01 * mid;
                        }

                        if (i > 0 && i < 13)
                            h = Max(ground, h);
                    }

                    a[n++] = x + dx * s + sx * side;
                    a[n++] = h;
                    a[n++] = z + dz * s + sz * side;
                }

            for (int j = 0; j < 4; j++)
            {
                double v = (j == 0 || j == 3) ? 0 : .015, f = t * 155 + seed + j * 4;
                a[n++] = x + dx + v * Sin(f);
                a[n++] = y + dy - .13 * j / 3 + v * Cos(f);
                a[n++] = z + dz + v * Sin(f * 1.7);
            }

            a[n] = live && attached && Floor(t * 38) % 2 == 0 ? 1 : 0;
        }

        // Endpoints, flight and attachment are render state only. Releasing the
        // cartridge never changes the recorded hit or the officer's inventory.
        static void Advance(double[] a)
        {
            double dt = a[0], groundA = a[1], groundB = a[2], flight = a[3];
            bool held = a[4] > 0, attached = a[5] > 0, hit = a[6] > 0, air = a[7] > 0;
            bool loose = !held && !attached && flight >= 1;
            if (held && a[8] > 0)
            {
                Array.Copy(a, 18, a, 12, 3);
                groundA = a[11];
            }
            else
            {
                held = false;
                a[13] = Max(groundA + .008, a[13] - dt * 4);
            }

            if (flight < 1)
            {
                flight = Min(1, flight + dt / .07);
                int goal = hit && a[9] > 0 ? 21 : 24;
                for (int i = 0; i < 3; i++)
                    a[15 + i] = a[12 + i] + (a[goal + i] - a[12 + i]) * flight;
                if (flight == 1)
                    attached = hit && a[9] > 0;
            }
            else if (attached)
            {
                if (a[9] > 0)
                    Array.Copy(a, 21, a, 15, 3);
                else
                    attached = false;
            }
            else if (air || hit || loose)
                a[16] = Max(groundB + .008, a[16] - dt * 4);
            double x = a[12] - a[15], y = a[13] - a[16], z = a[14] - a[17];
            if (held && !attached && x * x + y * y + z * z > 121)
                held = false;
            a[1] = groundA;
            a[3] = flight;
            a[4] = held ? 1 : 0;
            a[5] = attached ? 1 : 0;
            a[10] = attached ? a[10] : 0;
        }
    }
}
