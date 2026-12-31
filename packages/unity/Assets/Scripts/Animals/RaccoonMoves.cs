using System;
using static PaidLeave.Animals.Sums;

namespace PaidLeave.Animals
{
    /// What a raccoon can be doing with its body. In the order of render/animalHost.ts.
    public enum Act { Sniff, Go, Charge, Beg, Praise, Bow, Eat, Threat, Crouch, Leap }

    /// What one raccoon is doing with its body: every number is a joint or a mood, and then for each paw where it is under the animal (3),
    /// how it is turned and how far the toes bend.
    public static class Pose
    {
        public const int Y = 0, Z = 1, Pitch = 2, Roll = 3, Yaw = 4, Arch = 5, BendY = 6, Chest = 7, Neck = 8, HeadX = 9, HeadY = 10, HeadZ = 11,
            Jaw = 12, Ear = 13, EarOut = 14, Lid = 15, TailX = 16, TailCurl = 17, TailY = 18, Mood = 19, Paws = 20, Count = 40;
        public static int Paw(int leg, int k) => Paws + leg * 5 + k;

        /// Steps a second, and the share of a step a foot is down, from a walk to a flat run.
        public static double Beat(double run, double speed) => Lerp(1.55, 3.1, run) * Min(1.9, Max(1, speed / 2.4));
        static double Down(double run) => Lerp(0.64, 0.36, run);

        public static void Stand(double[] o, Joints j)
        {
            Array.Clear(o, 0, Count);
            o[Arch] = 0.22;
            o[Neck] = 0.16;
            o[HeadX] = -0.08;
            o[TailX] = -0.42;
            o[TailCurl] = 0.13;
            for (var l = 0; l < 4; l++) j.at[Joints.Leg + l * 4 + 2].To(o, Paw(l, 0));
        }
        public static double Rnd(double n)
        {
            var x = Sin(n * 127.1) * 43758.5453;
            return x - Floor(x);
        }
        /// Looks here, rests, looks there: eased at both ends, never a pendulum.
        static double Glance(double t, double s, double every = 1.7, double over = 0.5)
        {
            var k = t / every + s * 0.37;
            var n = Floor(k);
            var u = Min(1, (k - n) * every / over);
            var e = u * u * u * (u * (u * 6 - 15) + 10);
            return Lerp(Rnd(n + s * 9.1), Rnd(n + 1 + s * 9.1), e) * 2 - 1;
        }
        static double Blink(double t, double s)
        {
            var k = (t + s * 1.37) % (2.7 + s % 3 * 0.7);
            return k < 0.2 ? Square(Sin(k / 0.2 * Pi)) : 0;
        }
        static void Alive(double[] o, double t, double seed, double look = 1)
        {
            o[HeadY] += Glance(t, seed) * 0.42 * look;
            o[HeadZ] += Glance(t, seed + 5, 2.3, 0.7) * 0.16 * look;
            o[BendY] += Glance(t, seed) * 0.08 * look;
            o[Lid] = Max(o[Lid], Blink(t, seed));
            o[Y] += 0.0025 * Sin(t * 3.4 + seed);
            o[TailY] += 0.16 * Sin(t * 1.5 + seed);
        }
        static void Set(double[] o, int l, double x, double y, double z, double turn, double toes)
        {
            var i = Paw(l, 0);
            (o[i], o[i + 1], o[i + 2], o[i + 3], o[i + 4]) = (x, y, z, turn, toes);
        }
        static void SitUp(double[] o, Joints j)
        {
            (o[Pitch], o[Y], o[Z], o[Arch], o[Chest], o[Neck], o[HeadX], o[TailX], o[TailCurl]) = (-1.02, -0.052 * j.look.leg - 0.004, -0.035, 0.42, 0.14, 0.42, 0.62, 0.92, 0.08);
            for (var l = 2; l < 4; l++)
            {
                var f = j.at[Joints.Leg + l * 4 + 2];
                Set(o, l, f.x * 1.22, f.y, f.z + 0.075, 0, 0);
            }
        }
        static void Cross(double[] o) => (o[Mood], o[Ear], o[EarOut], o[Lid]) = (1, -0.75, 0.42, 0.3);

        /// `t`: the time, or how long the leap has lasted; `ph`: how many steps it has made; `run`: 0 walking to 1 running.
        public static void Of(Act act, double[] o, double t, double ph, double run, double speed, double seed, Joints j)
        {
            if (act == Act.Go || act == Act.Charge) Gait(o, ph, run, speed, j);
            else Stand(o, j);
            var chest = j.at[Joints.Chest].y;
            switch (act)
            {
                case Act.Sniff:
                {
                    var down = 0.5 + 0.5 * Glance(t, seed + 2, 2.1, 0.8);
                    o[Neck] += 0.34 * down;
                    o[HeadX] += 0.22 * down + 0.018 * Sin(t * 11) * down;
                    o[Y] -= 0.006 * down;
                    o[Arch] += 0.12 * down;
                    Alive(o, t, seed);
                    break;
                }
                case Act.Go:
                    Alive(o, t, seed, 0.35 * (1 - run));
                    break;
                case Act.Charge:
                    Cross(o);
                    o[Jaw] = 0.22 + 0.06 * Sin(ph * Pi * 2);
                    break;
                // Up on its behind with its paws held in: please.
                case Act.Beg:
                {
                    SitUp(o, j);
                    var sway = Sin(t * 1.9 + seed);
                    o[Roll] = 0.045 * sway;
                    o[HeadZ] = -0.06 * sway;
                    o[Y] += 0.004 * Sin(t * 3.8 + 2 * seed);
                    for (var l = 0; l < 2; l++)
                    {
                        var pat = Sin(t * 3.8 + l * 0.9);
                        Set(o, l, (l == 1 ? 1 : -1) * 0.036, chest + 0.092 + 0.009 * pat, 0.078 + 0.006 * pat, 0.55 + 0.12 * pat, 0.35);
                    }
                    Alive(o, t, seed, 0.7);
                    break;
                }
                // Up on its behind with both paws in the air, swaying: praise be. Only the menu's film asks for it.
                case Act.Praise:
                {
                    SitUp(o, j);
                    double sway = Sin(t * 3.1 + seed % 3 * 0.12), pump = 0.5 + 0.5 * Sin(t * 6.2 + seed % 5 * 0.2);
                    o[Roll] = 0.12 * sway;
                    o[HeadX] -= 0.3;
                    o[Jaw] = 0.1 + 0.1 * pump;
                    for (var l = 0; l < 2; l++) Set(o, l, (l == 1 ? 1 : -1) * 0.085 - 0.05 * sway, chest + 0.33 + 0.03 * pump, 0.075, -1.3, 0.2);
                    Alive(o, t, seed, 0.25);
                    break;
                }
                // Chest and chin on the ground, behind in the air.
                case Act.Bow:
                    (o[Y], o[Pitch], o[Arch], o[Neck], o[HeadX], o[Lid], o[TailX], o[TailCurl]) = (-0.035, 0.42, -0.05, 0.12, 0.12, 0.8, 0.1, 0.1);
                    for (var l = 0; l < 2; l++) o[Paw(l, 2)] += 0.09;
                    o[TailY] += 0.2 * Sin(t * 5 + seed);
                    Alive(o, t, seed, 0.1);
                    break;
                case Act.Eat:
                {
                    SitUp(o, j);
                    // A few quick bites, a look round, a few more.
                    var chew = Smooth(Glance(t, seed + 3, 1.5, 0.4), -0.5, 0.1);
                    var bite = Sin(t * 13) * chew;
                    o[HeadX] += 0.12 + 0.02 * bite;
                    o[Jaw] = (0.07 + 0.07 * bite) * chew;
                    for (var l = 0; l < 2; l++) Set(o, l, (l == 1 ? 1 : -1) * 0.03, j.skull.y + 0.035 + 0.003 * bite, 0.098, -0.5, 0.5);
                    Alive(o, t, seed, 0.6 * (1 - chew * 0.7));
                    break;
                }
                // The turn: low at the front, back up, ears flat, a slow sway with its eyes on you.
                case Act.Threat:
                {
                    double g = 0.5 + 0.5 * Sin(t * 2.4 + seed), sway = Sin(t * 1.7 + seed);
                    (o[Y], o[Pitch], o[Arch], o[Chest], o[Neck], o[HeadX], o[Roll], o[HeadY], o[BendY], o[Jaw], o[TailX], o[TailCurl], o[TailY]) =
                        (0.004, 0.1, 0.62 + 0.08 * g, 0.05, 0.24, -0.16 - 0.06 * g, 0.035 * sway, -0.1 * sway, 0.06 * sway, 0.16 + 0.2 * g, 0.25, 0.16, 0.3 * Sin(t * 2.4));
                    Cross(o);
                    for (var l = 0; l < 4; l++) o[Paw(l, 0)] *= 1.14;
                    break;
                }
                case Act.Crouch:
                {
                    var w = Sin(t * 13);
                    (o[Y], o[Z], o[Pitch], o[Arch], o[Neck], o[HeadX], o[Yaw], o[BendY], o[TailX], o[TailY]) = (-0.028, -0.04, 0.06, 0.35, 0.05, -0.14, w * 0.04, -w * 0.05, -0.15, w * 0.2);
                    Cross(o);
                    break;
                }
                case Act.Leap:
                {
                    double k = Smooth(t, 0, 0.16), grab = Smooth(t, 0.18, 0.55);
                    (o[Y], o[Pitch], o[Arch], o[Neck], o[HeadX], o[Jaw], o[TailX], o[TailCurl]) = (0.015, -0.42 * k + 0.4 * grab, -0.28 * k + 0.55 * grab, -0.1, 0.24 * k - 0.2 * grab, 0.35 * k, -0.1, -0.04);
                    Cross(o);
                    for (var l = 0; l < 2; l++)
                    {
                        V3 w = j.at[Joints.Leg + l * 4 + 2], f = j.at[Joints.Leg + (l + 2) * 4 + 2];
                        Set(o, l, w.x + (l == 1 ? 1 : -1) * 0.022 * k, w.y + 0.12 * k, w.z + 0.12 * k, -0.7 * k, -0.2 * k);
                        Set(o, l + 2, f.x, f.y + 0.015 * k + 0.045 * grab, f.z - 0.09 * k + 0.17 * grab, 0.9 * k - 0.9 * grab, 0.2);
                    }
                    break;
                }
            }
        }

        /// How far into a stretch of a step it is: a hump from 0 up to 1 and back.
        static double Hump(double k, double from, double len)
        {
            var u = ((k - from) % 1 + 1) % 1;
            return u < len ? Square(Sin(u / len * Pi)) : 0;
        }
        /// A raccoon walks both feet of one side nearly together (a "pace"), back arched, head low. Running, it bounds: hind feet, then
        /// front, with the back folding and opening. A foot on the ground moves exactly as fast as the ground, and leaves and meets it at
        /// that speed, so nothing skates and nothing kicks.
        static void Gait(double[] o, double ph, double run, double speed, Joints j)
        {
            Stand(o, j);
            var c = ph * Pi * 2;
            var duty = Down(run);
            var reach = speed * duty / (2 * Beat(run, speed));
            for (var l = 0; l < 4; l++)
            {
                var off = l == 0 ? Lerp(0.14, 0.46, run) : l == 1 ? Lerp(0.64, 0.6, run) : l == 2 ? 0 : Lerp(0.5, 0.13, run);
                var k = ((ph + 1 - off) % 1 + 1) % 1;
                var p = Paw(l, 0);
                var back = l < 2 ? 0 : 0.03;
                if (k < duty) o[p + 2] += back + reach * (1 - 2 * k / duty);
                else
                {
                    double u = (k - duty) / (1 - duty), m = -2 * reach * (1 - duty) / duty, u2 = u * u, u3 = u2 * u;
                    o[p + 2] += back - reach * (2 * u3 - 3 * u2 + 1) + m * (u3 - 2 * u2 + u) + reach * (3 * u2 - 2 * u3) + m * (u3 - u2);
                    o[p + 1] += 16 * u2 * (1 - u) * (1 - u) * Lerp(0.03, 0.055, run);
                }
                // The heel peels off first and the toes come up before it lands.
                var peel = Lerp(0.13, 0.17, run);
                o[p + 3] = Lerp(0.75, 0.6, run) * Hump(k, duty - peel, Lerp(0.56, 0.62, run)) - Lerp(0.3, 0.12, run) * Hump(k, 0.66, 0.34);
                o[p + 4] = -Lerp(0.4, 0.25, run) * Hump(k, duty - peel, Lerp(0.42, 0.5, run));
            }
            var w = 1 - run;
            o[Y] = w * 0.006 * Cos(c * 2 + 0.6) + run * (0.012 + 0.024 * Sin(c - 1.9));
            o[Roll] = w * 0.07 * Sin(c + 0.4);
            o[Yaw] = w * 0.06 * Cos(c + 0.4);
            o[BendY] = w * 0.1 * Cos(c - 0.2);
            o[Pitch] = run * 0.12 * Sin(c - 0.6);
            o[Arch] = Lerp(0.34, 0.2 + 0.34 * Cos(c - 0.4), run);
            o[Neck] = Lerp(0.3 + 0.03 * Cos(c * 2), 0.06 - 0.1 * Sin(c - 0.6), run);
            o[HeadX] = Lerp(-0.04, -0.07 - 0.06 * Sin(c - 0.9), run);
            o[HeadZ] = -0.05 * w * Sin(c + 0.4);
            o[HeadY] = -0.06 * w * Cos(c - 0.2);
            o[TailX] = Lerp(-0.42, -0.02 + 0.16 * Sin(c - 1.2), run);
            o[TailCurl] = Lerp(0.12, 0.03 + 0.07 * Sin(c - 2), run);
            o[TailY] = w * 0.22 * Sin(c);
            o[Ear] = -0.3 * run;
        }

        /// Three legs do the work of four: the bad one is held up and the body dips over the gap where it was.
        public static void Favour(double[] o, int hurt, Joints j, double ph)
        {
            for (var l = 0; l < 4; l++)
            {
                if ((hurt & (1 << l)) == 0) continue;
                var f = j.at[Joints.Leg + l * 4 + 2];
                var dip = 0.5 + 0.5 * Sin(ph * Pi * 2 + l);
                Set(o, l, f.x * 0.8, f.y + 0.05 + 0.012 * dip, f.z + (l < 2 ? 0.02 : 0.05), 0.5, 0.3);
                o[Roll] += (l % 2 == 1 ? -1 : 1) * 0.07 * dip;
                o[Y] -= 0.01 + 0.012 * dip;
                if (l < 2) o[Pitch] += 0.09 * dip;
            }
        }
    }

    /// Keeps one raccoon moving. A new move never cuts or cross-fades: the body carries on from exactly where it is, at the speed it is
    /// going, and the difference dies away. Tail, ears, head and belly are loose on top and arrive late.
    public sealed class Mover
    {
        /// A value on a spring. `z` under 1 swings past and settles.
        struct Loose
        {
            public double x, v;
            public void Pull(double to, double w, double z, double dt, double push = 0)
            {
                v += (w * w * (to - x) - 2 * z * w * v + push) * dt;
                x += v * dt;
            }
        }
        static readonly double[] fade = Fades();
        /// How fast what is left of the last move fades, by part: feet soonest, then the body, the head last.
        static double[] Fades()
        {
            var f = new double[Pose.Count];
            for (var i = 0; i < f.Length; i++) f[i] = i >= Pose.Paws ? 12 : i >= Pose.Neck && i <= Pose.HeadZ ? 8 : i == Pose.Mood ? 7 : 9.5;
            return f;
        }

        readonly Joints j;
        readonly double seed;
        bool moving;
        Act act;
        double began, t, ph, air, vy;
        Loose speed, belly;
        readonly Loose[] off = new Loose[Pose.Count], tailX = new Loose[Joints.Tails], tailY = new Loose[Joints.Tails], ears = new Loose[2];
        readonly double[] rate = new double[Pose.Count], next = new double[Pose.Count], soon = new double[Pose.Count];
        /// The body as this left it: whoever draws it may bend `pose` (one that is blown apart).
        readonly double[] last = new double[Pose.Count];
        bool shown;
        /// How soon the legs believe a change of speed.
        const double Quick = 9;
        /// Legs it can't stand on (bit 0: left front, then right front, left hind, right hind).
        public int hurt;
        /// Its body now, and what is loose on it: each bone of the tail (up and down, sideways), the ears and the belly.
        public readonly double[] pose = new double[Pose.Count], tail = new double[Joints.Tails * 2], ear = new double[2];
        public double Belly { get; private set; }

        public Mover(Joints j, double seed)
        {
            this.j = j;
            this.seed = seed;
            Pose.Stand(pose, j);
        }

        /// `high`: how high its feet are off the ground, for what is loose to feel.
        public void Step(double dt, Act move, double to, double high, double hz)
        {
            var n = Math.Max(1, Round(dt * hz));
            for (var i = 0; i < n; i++) Tick(dt / n, move, to, high);
        }
        void At(double[] o, Act move, double time, double step)
        {
            Pose.Of(move, o, time - (move == Act.Leap ? began : 0), step, Smooth(speed.x, 0.55, 1.7), speed.x, seed, j);
            if (hurt != 0 && move != Act.Beg && move != Act.Eat) Pose.Favour(o, hurt, j, step);
        }
        void Tick(double dt, Act move, double to, double high)
        {
            var beat = Pose.Beat(Smooth(speed.x, 0.55, 1.7), speed.x);
            if (!moving || move != act)
            {
                act = move;
                began = t;
                if (moving)
                {
                    At(next, move, t, ph);
                    At(soon, move, t + dt, ph + beat * dt);
                    for (var i = 0; i < Pose.Count; i++)
                    {
                        off[i].x = last[i] - next[i];
                        off[i].v = rate[i] - (soon[i] - next[i]) / dt;
                    }
                }
                moving = true;
            }
            speed.Pull(to, Quick, 1, dt);
            t += dt;
            ph += beat * dt;
            At(next, move, t, ph);
            var o = pose;
            var y = last[Pose.Y];
            for (var i = 0; i < Pose.Count; i++)
            {
                ref var s = ref off[i];
                double w = fade[i], e = Exp(-w * dt), q = s.v + w * s.x;
                s.x = (s.x + q * dt) * e;
                s.v = (s.v - q * w * dt) * e;
                var v = next[i] + s.x;
                rate[i] = shown ? (v - last[i]) / dt : 0;
                o[i] = last[i] = v;
            }
            if (!shown) y = o[Pose.Y];
            shown = true;
            // What is loose.
            var up = (o[Pose.Y] - y) / dt + (high - air) / dt;
            var push = Max(-60, Min(60, (up - vy) / dt));
            air = high;
            vy = up;
            double px = o[Pose.Pitch] + o[Pose.TailX], py = o[Pose.Yaw] + o[Pose.TailY] * 0.45;
            for (var i = 0; i < Joints.Tails; i++)
            {
                var w = 19 - i * 1.7;
                tailX[i].Pull(px + (i > 0 ? o[Pose.TailCurl] : 0), w, 0.62, dt, push * 0.35 * (i + 1) * 0.4);
                tailY[i].Pull(py + (i > 0 ? o[Pose.TailY] * 0.3 : 0), w, 0.62, dt);
                tail[i * 2] = tailX[i].x - (i > 0 ? px : o[Pose.Pitch]);
                tail[i * 2 + 1] = tailY[i].x - (i > 0 ? py : o[Pose.Yaw]);
                (px, py) = (tailX[i].x, tailY[i].x);
            }
            double turn = rate[Pose.HeadY], nod = rate[Pose.HeadX] + rate[Pose.Neck];
            for (var i = 0; i < 2; i++)
            {
                ears[i].Pull(-0.05 * nod + (i == 1 ? 0.03 : -0.03) * turn, 30, 0.42, dt, -push * 0.5);
                ear[i] = Max(-0.6, Min(0.6, ears[i].x));
            }
            belly.Pull(0, 24, 0.32, dt, -push * 0.55);
            Belly = Max(-0.09, Min(0.09, belly.x));
        }
    }
}
