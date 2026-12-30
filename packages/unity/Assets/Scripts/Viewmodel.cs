using static System.Math;

namespace PaidLeave
{
    public sealed class Viewmodel : ViewPass
    {
        static double ClampTo(double x, double m = 1) => Max(-m, Min(x, m));
        static double Ease(double lo, double hi, double x)
        {
            double k = Max(0, Min(1, (x - lo) / (hi - lo)));
            return k * k * (3 - 2 * k);
        }

        static double Damp(double x, double target, double rate, double dt) => target + (x - target) * Exp(-rate * dt);
        public override void Compute(int op, double[] b)
        {
            switch (op)
            {
                case 0:
                    Draw(b);
                    break;
                case 1:
                    Sway(b);
                    break;
                case 2:
                    double e = Ease(0, b[2 + (int)b[1]], b[0]);
                    b[0] = b[1] == 2 ? e : b[1] == 1 ? Max(.001, 1 - e) : .2 + .8 * e;
                    break;
                case 3:
                    Swing(b);
                    break;
                case 4:
                    Tool(b);
                    break;
            }
        }

        // Idle, drawing, holstering. Preserve height on interrupted switches.
        static void Draw(double[] b)
        {
            double shown = b[0], p = b[1], span = b[3], from = b[4], want = b[5], left = Max(0, b[6]);
            int phase = (int)b[2];
            double Up() => phase == 1 ? from + (1 - from) * (1 - (1 - p) * (1 - p)) : phase == 2 ? from * (1 - p * p) : shown == 0 ? 0 : 1;
            for (int i = 0; i < 4; i++)
            {
                if (phase == 0 && want == shown)
                    break;
                if (phase == 0 || (phase == 1 && want != shown) || (phase == 2 && want == shown))
                {
                    from = Up();
                    p = 0;
                    if (shown == 0 || phase == 2)
                    {
                        span = shown == 0 ? b[7] : b[10];
                        phase = 1;
                        shown = want;
                    }
                    else
                    {
                        phase = 2;
                        span = want == 0 ? b[8] : b[9];
                    }
                }

                double need = (1 - p) * span;
                if (left < need)
                {
                    p += left / span;
                    break;
                }

                left -= need;
                p = 1;
                if (phase == 2)
                {
                    shown = want;
                    from = 0;
                    if (want != 0)
                    {
                        phase = 1;
                        span = b[10];
                        p = 0;
                        continue;
                    }
                }

                phase = 0;
            }

            b[0] = shown;
            b[1] = p;
            b[2] = phase;
            b[3] = span;
            b[4] = from;
            b[5] = Up();
        }

        static void Sway(double[] b)
        {
            double dt = b[17], fx = Max(0, Min(1, b[16])), dy = b[10] - b[0];
            bool first = double.IsNaN(b[0]);
            double y = first ? 0 : ClampTo(Atan2(Sin(dy), Cos(dy)) / dt, 6), p = first ? 0 : ClampTo((b[11] - b[1]) / dt, 6);
            b[0] = b[10];
            b[1] = b[11];
            b[2] = Damp(b[2], ClampTo(-y * .022, .08), 10, dt);
            b[3] = Damp(b[3], ClampTo(-p * .016, .05), 10, dt);
            b[4] = b[14] > .05 || b[15] != 0 ? 0 : b[4] + dt;
            double target = b[4] > 4 ? 1 : 0;
            double low = Damp(b[5], target, target > 0 ? 4 : 16, dt);
            b[5] = low = Abs(low - target) < .002 ? target : low;
            double want = Max(0, Min(1, (1.05 - b[13]) / (1.05 - .45)));
            b[6] = Max(want, Damp(b[6], want, 7, dt));
            if (b[6] < .002)
                b[6] = 0;
            b[8] = b[12] > 4.5 ? Min(3, b[8] + dt) : Max(0, b[8] - dt * 2);
            b[7] = Max(b[7] - dt / 5, Min(.5, b[8] / 4));
            double n = b[7] * fx, c = b[9] += dt, t = b[6] * b[6] * (3 - 2 * b[6]);
            double nx = (Sin(c * 31) + Sin(c * 47.3)) * .5 * n, ny = (Sin(c * 37.7) + Sin(c * 53.1)) * .5 * n;
            b[10] = b[2] * .08 * fx + nx * .0035 - t * .04;
            b[11] = ny * .0035 - low * .07 * (1 - t) - t * .02;
            b[12] = t * .24;
            b[13] = b[3] * fx + ny * .02 + t - low * .34 * (1 - t);
            b[14] = b[2] * fx + nx * .02 + t * .1;
            b[15] = b[2] * .5 * fx;
            b[16] = b[2] * fx;
            b[17] = b[3] * fx;
        }

        static void Swing(double[] b)
        {
            double dt = b[0], x = b[5], z = b[6], u = b[7], v = b[8], dx = b[3] - b[1], dz = b[4] - b[2];
            if (dt < 0 || dt > .5 || b[9] > .6)
            {
                x = b[3];
                z = b[4];
                u = v = 0;
            }
            else if (dt > 0)
            {
                int steps = (int)Ceiling(dt / (1.0 / 60));
                double h = dt / steps;
                for (int i = 1; i <= steps; i++)
                {
                    double k = (double)i / steps;
                    u += (42.25 * (b[1] + dx * k - x) + 8 * (dx / dt - u)) * h;
                    v += (42.25 * (b[2] + dz * k - z) + 8 * (dz / dt - v)) * h;
                    x += u * h;
                    z += v * h;
                }
            }

            b[0] = x;
            b[1] = z;
            x = (x - b[3]) / .28;
            z = (z - b[4]) / .28;
            double into = Min(0, x * b[10] + z * b[11]);
            x -= into * b[10];
            z -= into * b[11];
            double far = Sqrt(x * x + z * z), lean = far > 1e-6 ? Tan(.13 * Tanh(far / .13)) / far : 0;
            b[2] = u;
            b[3] = v;
            b[4] = -x * lean;
            b[5] = -z * lean;
        }

        static void Tool(double[] b)
        {
            double a = b[0], kick = b[6], dt = b[10], reload = b[14];
            bool gun = b[7] != 0, empty = b[15] != 0;
            double side = gun ? b[8] : 0, dry = Max(0, b[12] - dt * 10);
            double x = .13 + (b[1] - .13) * a + b[4] * (1 - a * .7);
            double y = -.17 + (b[2] + .17) * a - b[5] * .4 * (1 - a * .6) + kick * .012;
            double z = -.37 + (b[3] + .37) * a + kick * .06 - dry * .005;
            double pitch = -.35 + ((gun ? b[9] : .03) + .35) * a + kick * .22 - dry * .03;
            double yaw = .15 + ((gun ? 0 : .055) - .15) * a - kick * .05 * side, roll = -kick * .09 * side;
            double rl = reload > 0 ? Sin(Min(1, reload) * PI) : 0, big = 1 - a * .6;
            if (gun)
            {
                roll -= rl * (.3 + big * .3);
                pitch += rl * (.12 + big * .2);
                yaw += rl * big * .25;
                y += rl * (.02 + big * .075);
                x -= rl * (.02 + big * .07);
            }
            else
            {
                roll += rl * .4;
                pitch += rl * .25;
                y += rl * .025;
                x -= rl * .03;
            }

            double r = gun ? reload : 0, drop = Ease(.1, .22, r);
            bool started = r <= 0 ? empty : b[16] != 0;
            double pulse = gun ? Max(Ease(.3, .85, kick), b[17]) : 0;
            bool locked = gun && (r > 0 ? started && r < .82 : empty);
            double slide = Max(pulse, locked ? .9 : 0);
            b[0] = x;
            b[1] = y;
            b[2] = z;
            b[3] = pitch;
            b[4] = yaw;
            b[5] = roll;
            b[6] = Max(0, b[11] - dt * 9);
            b[7] = dry;
            b[8] = Max(0, b[13] - dt * 16);
            b[9] = rl;
            b[10] = started ? 1 : 0;
            b[11] = r < .22 ? drop * drop : r < .62 ? 1 + (.14 - 1) * Ease(.34, .62, r) : .14 - .14 * Ease(.62, .7, r);
            b[12] = r > .22 && r < .34 ? 0 : 1;
            b[13] = Ease(.26, .36, r) * (1 - Ease(.7, .8, r));
            b[14] = Max(0, b[17] - dt * 14);
            b[15] = slide >= b[18] || b[19] != 0 ? slide : Max(slide, b[18] - dt * 14);
        }
    }
}
#if UNITY_5_3_OR_NEWER
namespace PaidLeave {
 public sealed partial class Game {
 static partial void AttachViewmodel(ref ViewPass pass){pass=new Viewmodel();}
 }}
#endif

