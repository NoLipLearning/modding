using static System.Math;

namespace PaidLeave
{
    public sealed class Drones : ViewPass
    {
        const int Side = 21, Count = Side * Side, Grid = 3 * Count, Settings = 2 * Grid;
        const double Step = 1.0 / 60;
        static double Length(double x, double y, double z = 0) => Sqrt(x * x + y * y + z * z);
        public override void Compute(int op, double[] b)
        {
            switch (op)
            {
                case 0:
                    Cloth(b);
                    break;
                case 1:
                {
                    double t = b[0], id = b[1], dt = t - b[6], speed = dt > 0 ? Length(b[2] - b[4], b[3] - b[5]) / dt : 0;
                    double repair = Sin(b[8] * 1.3) * .35;
                    b[0] = b[7] + (Min(.42, speed * .022) - b[7]) * Min(1, Max(0, Round(t * 30) - Round(b[6] * 30)) / 30 * 6);
                    b[1] = Sin(t * 3.1 + id) * .03;
                    b[2] = Sin(t * 2.3 + id) * .04;
                    b[3] = t * 41;
                    b[4] = Cos(b[9]) * repair;
                    b[5] = -Sin(b[9]) * repair;
                    break;
                }

                case 2:
                    b[0] = b[0] < .28 ? 1 - Sin(b[0] / .28 * PI) * .18 : 1;
                    break;
                case 3:
                {
                    double flat = Length(b[0], b[2]), yaw = b[3], roll = b[4], step = Round(b[5] * 30) / 30, t = b[6], id = b[7];
                    if (flat > 1)
                    {
                        double d = Atan2(-b[0], -b[2]) - yaw;
                        d = Atan2(Sin(d), Cos(d));
                        yaw += d * Min(1, step * 9);
                        roll += (Max(-1.1, Min(1.1, d * 1.6)) - roll) * Min(1, step * 8);
                    }

                    double nose = b[8] != 0 ? Atan2(b[1], flat) : -Min(.75, flat / 32);
                    b[0] = yaw;
                    b[2] = Length(flat, b[1]);
                    b[1] = roll;
                    if (b[9] != 0)
                    {
                        b[3] = t * 5 + id;
                        b[4] = t * 13 + id;
                        b[5] = Sin(t * 4 + id);
                    }
                    else if (b[10] == 3)
                    {
                        b[3] = t * 1.7 + id;
                        b[4] = t * 2.3;
                        b[5] = 0;
                    }
                    else
                    {
                        b[3] = nose;
                        b[4] = yaw;
                        b[5] = roll;
                    }

                    break;
                }

                case 4:
                {
                    double open = b[0], t = b[1], w = 2.5 * (.12 + .88 * open);
                    for (int k = 0; k < Count; k++)
                    {
                        double x = k % Side / 20.0 - .5, y = k / Side / 20.0 - .5;
                        b[3 * k] = x * w;
                        b[3 * k + 1] = y * w;
                        b[3 * k + 2] = -(.5 - (x * x + y * y)) * .9 * open + .05 * Sin(t * 31 + k * .7) * open;
                    }

                    break;
                }

                case 5:
                    b[0] *= -.9;
                    b[1] = b[3] != 0 ? b[2] : -b[1] * .9;
                    break;
            }
        }

        // The browser stores position and previous position as Float32Array.
        static void Add(double[] b, int i, double d) => b[i] = (float)(b[i] + d);
        static bool Rim(int k) => k % Side == 0 || k % Side == 20 || k / Side == 0 || k / Side == 20;
        static void Cord(double[] b, int i, int j, bool edge, double draw, double heap)
        {
            double d = Length(b[j] - b[i], b[j + 1] - b[i + 1], b[j + 2] - b[i + 2]);
            if (d == 0)
                d = 1e-5;
            double limit = .125 * (edge ? 1 - .77 * draw : 1) * (1 - .35 * heap);
            double want = d > limit ? limit : Max(.125 * .22, d);
            if (d == want)
                return;
            double c = (d - want) / d * .48;
            for (int x = 0; x < 3; x++)
            {
                double change = (b[j + x] - b[i + x]) * c;
                Add(b, i + x, change);
                Add(b, j + x, -change);
            }
        }

        readonly double[] now = new double[6], prev = new double[6], push = new double[3];
        static int Cell(double along, double x, double y, double z)
        {
            int lon = (int)Floor((Atan2(z, x) / PI + 1) / 2 * 16) % 16;
            if (along > 0 && along < 1)
                return Min(4, (int)Floor(along * 5)) * 16 + lon;
            double len = Length(x, y, z), lat = Asin(Min(1, Abs(y) / (len == 0 ? 1 : len))) / (PI / 2);
            return 80 + ((along > 0 ? 6 : 0) + Min(5, (int)Floor(lat * 6))) * 16 + lon;
        }

        void Contact(double[] b, int l, int i, int j, bool cling)
        {
            double ux = now[3] - now[0], uy = now[4] - now[1], uz = now[5] - now[2];
            double x = (b[i] + b[j]) / 2 - now[0], y = (b[i + 1] + b[j + 1]) / 2 - now[1], z = (b[i + 2] + b[j + 2]) / 2 - now[2];
            double len = ux * ux + uy * uy + uz * uz;
            double a = Max(0, Min(1, (x * ux + y * uy + z * uz) / (len == 0 ? 1 : len)));
            x -= a * ux;
            y -= a * uy;
            z -= a * uz;
            double more = cling ? .02 : 0, r = b[l + 12] + more, d2 = x * x + y * y + z * z;
            if (d2 >= r * r)
                return;
            double d = Sqrt(d2);
            if (b[l + 13] != 0)
            {
                int m = l + 14;
                int cell = Cell(a, b[m] * x + b[m + 3] * y + b[m + 6] * z, b[m + 1] * x + b[m + 4] * y + b[m + 7] * z, b[m + 2] * x + b[m + 5] * y + b[m + 8] * z);
                r = b[m + 9 + cell] + .012 + more;
                if (d >= r)
                    return;
            }

            if (cling)
            {
                for (int k = 0; k < 3; k++)
                {
                    double move = (now[k] - prev[k]) * (1 - a) + (now[k + 3] - prev[k + 3]) * a, v = b[i + k] - b[Grid + i + k];
                    b[Grid + i + k] = (float)(b[i + k] - (v + (move - v) * .7));
                }

                return;
            }

            double scale = d < 1e-4 ? 0 : (r - d) / d;
            push[0] = x * scale;
            push[1] = d < 1e-4 ? r : y * scale;
            push[2] = z * scale;
            for (int k = 0; k < 3; k++)
            {
                Add(b, i + k, push[k]);
                if (i != j)
                    Add(b, j + k, push[k]);
            }
        }

        void Bodies(double[] b, int start, int s, int n, bool cling)
        {
            int l = start + 1;
            for (int h = 0; h < b[start]; h++)
            {
                for (int k = 0; k < 6; k++)
                {
                    double delta = b[l + 6 + k] - b[l + k];
                    now[k] = b[l + k] + delta * ((double)s / n);
                    prev[k] = b[l + k] + delta * ((double)(s - 1) / n);
                }

                for (int i = 0; i < Grid; i += 3)
                    Contact(b, l, i, i, cling);
                if (!cling)
                    for (int k = 0; k < Count; k++)
                    {
                        if (k % Side < 20)
                            Contact(b, l, 3 * k, 3 * k + 3, false);
                        if (k / Side < 20)
                            Contact(b, l, 3 * k, 3 * (k + Side), false);
                    }

                l += b[l + 13] != 0 ? 295 : 14;
            }
        }

        void Cloth(double[] b)
        {
            int n = (int)b[Settings], pins = Settings + 8, end = pins + 5 * (int)b[Settings + 7];
            double floor = b[Settings + 1], draw = b[Settings + 2], heap = b[Settings + 3];
            for (int s = 1; s <= n; s++)
            {
                for (int i = 0; i < Grid; i++)
                {
                    double v = Max(-.2, Min(.2, (b[i] - b[i + Grid]) * .985));
                    b[i + Grid] = b[i];
                    Add(b, i, v - (i % 3 == 1 ? 6 * Step * Step : 0));
                }

                for (int k = 0; k < Count; k++)
                {
                    if (Rim(k))
                        Add(b, k * 3 + 1, -1.5 * Step * Step);
                    if (heap > 0 && b[Settings + 4] != 0)
                    {
                        Add(b, k * 3, (b[Settings + 5] - b[k * 3]) * .05 * heap);
                        Add(b, k * 3 + 2, (b[Settings + 6] - b[k * 3 + 2]) * .05 * heap);
                    }
                }

                for (int pass = 0; pass < 12; pass++)
                {
                    for (int h = pins; h < end; h += 5)
                        for (int x = 0; x < 3; x++)
                        {
                            int i = 3 * (int)b[h] + x;
                            Add(b, i, (b[h + 1 + x] - b[i]) * b[h + 4]);
                        }

                    for (int k = 0; k < Count; k++)
                    {
                        int i = k * 3;
                        if (k % Side < 20)
                            Cord(b, i, i + 3, k / Side == 0 || k / Side == 20, draw, heap);
                        if (k / Side < 20)
                            Cord(b, i, i + 3 * Side, k % Side == 0 || k % Side == 20, draw, heap);
                    }

                    if (pass % 3 == 2)
                        Bodies(b, end, s, n, false);
                }

                Bodies(b, end, s, n, true);
                for (int k = 0; k < Count; k++)
                {
                    int i = k * 3;
                    double y = floor + .012 + .012 * Abs(Sin(k * 7.7));
                    if (b[i + 1] >= y)
                        continue;
                    b[i + 1] = b[Grid + i + 1] = (float)y;
                    for (int x = 0; x <= 2; x += 2)
                        Add(b, Grid + i + x, (b[i + x] - b[Grid + i + x]) * .4);
                }
            }
        }
    }
}
#if UNITY_5_3_OR_NEWER
namespace PaidLeave {
 public sealed partial class Game {
 static partial void AttachDrones(ref ViewPass pass){pass=new Drones();}
 }}
#endif

