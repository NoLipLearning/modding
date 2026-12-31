using System;
using System.Collections.Generic;
using static PaidLeave.Animals.Sums;

namespace PaidLeave.Animals
{
    /// Where an animal's joints are at rest, for its falling body. Legs: 0 left front, 1 right front, 2 left hind, 3 right hind.
    public sealed class FlopRest
    {
        public V3[] top, knee, paw, tail;
        public V3 neck, skull, nose, chest, hips;
        public double skullR, thick, pawR, tailR;
    }

    /// The points of a falling body, how thick and how heavy each is, and what holds them together.
    public sealed class FlopSpec
    {
        public struct Tie { public int a, b; public double least, most, k; }
        // Front: left, right, top, belly, neck. Back: left, right, top, belly, tail root. Skull: left, right, nose.
        public const int N = 24, SL = 0, SR = 1, ST = 2, SB = 3, NK = 4, HL = 5, HR = 6, HT = 7, HB = 8, TR = 9, KL = 10, KR = 11, NO = 12, Knee = 13, Paw = 17, Tail = 21;

        public readonly V3[] rest;
        public readonly double[] r, w = { 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.3, 1.3, 1.6, 2.4, 2.4, 2.4, 2.4, 3, 3, 3, 3, 3, 3.4, 4 };
        public readonly Tie[] ties;

        public FlopSpec(FlopRest j)
        {
            var t = j.thick;
            var s = j.skullR;
            V3 By(V3 p, double x, double y) => new V3(p.x + x, p.y + y, p.z);
            rest = new[]
            {
                j.top[0], j.top[1], By(j.chest, 0, t * 0.5), By(j.chest, 0, -t * 0.5), j.neck,
                j.top[2], j.top[3], By(j.hips, 0, t * 0.5), By(j.hips, 0, -t * 0.5), j.tail[0],
                By(j.skull, -s * 0.55, 0), By(j.skull, s * 0.55, 0), j.nose,
                j.knee[0], j.knee[1], j.knee[2], j.knee[3], j.paw[0], j.paw[1], j.paw[2], j.paw[3], j.tail[1], j.tail[2], j.tail[3],
            };
            var side = Max(0.02, t - Abs(j.top[0].x));
            r = new[]
            {
                side, side, t * 0.5, t * 0.5, t * 0.4, side, side, t * 0.5, t * 0.5, j.tailR, s * 0.62, s * 0.62, s * 0.3,
                j.pawR, j.pawR, j.pawR, j.pawR, j.pawR, j.pawR, j.pawR, j.pawR, j.tailR, j.tailR, j.tailR,
            };
            var all = new List<Tie>();
            double Far(int a, int b) => Hypot(rest[a].x - rest[b].x, rest[a].y - rest[b].y, rest[a].z - rest[b].z);
            void Put(int a, int b, double least, double most, double k) => all.Add(new Tie { a = a, b = b, least = least, most = most, k = k });
            void Hold(int a, int b, double lo = 1, double hi = 1, double k = 1) => Put(a, b, Far(a, b) * lo, Far(a, b) * hi, k);
            void Stiff(params int[] p)
            {
                for (var i = 0; i < p.Length; i++) for (var k = i + 1; k < p.Length; k++) Hold(p[i], p[k]);
            }
            Stiff(SL, SR, ST, SB, NK);
            Stiff(HL, HR, HT, HB, TR);
            Stiff(KL, KR, NO, NK);
            // The back: it folds, stretches and twists, each only so far.
            Hold(ST, HT, 0.88, 1.1, 0.7);
            Hold(SB, HB, 0.78, 1.12, 0.7);
            Hold(SL, HL, 0.72, 1.08, 0.7);
            Hold(SR, HR, 0.72, 1.08, 0.7);
            Hold(SL, HR, 0.8, 1.06, 0.6);
            Hold(SR, HL, 0.8, 1.06, 0.6);
            // The neck: chin to the chest, nose to either shoulder, back of the head to the back.
            Hold(NO, SB, 0.55, 1.5, 0.5);
            Hold(NO, SL, 0.62, 1.4, 0.5);
            Hold(NO, SR, 0.62, 1.4, 0.5);
            Hold(KL, ST, 0.7, 1.45, 0.5);
            Hold(KR, ST, 0.7, 1.45, 0.5);
            for (var l = 0; l < 4; l++)
            {
                int top = Top(l), knee = Knee + l, paw = Paw + l, over = l < 2 ? ST : HT, other = l < 2 ? SL + (1 - l) : HL + (3 - l);
                Hold(top, knee, 1, 1, 0.9);
                Hold(knee, paw, 1, 1, 0.9);
                // Limp, but long: legs that fold up under it make a heap of it, legs that stick out are the joke.
                Put(top, paw, (Far(top, knee) + Far(knee, paw)) * 0.74, 9, 0.5);
                // A leg swings under the body and out to its own side, never up over the back or through the ribs.
                Put(knee, over, Max(t * 0.85, Far(knee, over) * 0.72), 9, 0.4);
                Put(paw, over, Far(paw, over) * 0.68, 9, 0.35);
                Put(knee, other, Far(knee, other) * 0.7, 9, 0.4);
                Put(paw, l < 2 ? SB : HB, j.pawR + t * 0.45, 9, 0.4);
            }
            Hold(Paw, Paw + 1, 0.4, 3.2, 0.3);
            Hold(Paw + 2, Paw + 3, 0.4, 3.2, 0.3);
            Hold(TR, Tail, 1, 1, 0.9);
            Hold(Tail, Tail + 1, 1, 1, 0.9);
            Hold(Tail + 1, Tail + 2, 1, 1, 0.9);
            Hold(TR, Tail + 1, 0.8, 1.05, 0.3);
            Hold(Tail, Tail + 2, 0.8, 1.05, 0.3);
            Hold(HT, Tail, 0.75, 1.5, 0.3);
            Hold(HB, Tail, 0.75, 1.5, 0.3);
            ties = all.ToArray();
        }
        /// The top of a leg.
        public static int Top(int leg) => leg < 2 ? SL + leg : HL + leg - 2;
    }

    public enum Part { Head, Body, Tail, Leg0, Leg1, Leg2, Leg3 }
    public enum Blow { Gun, Shotgun, Rifle, Beanbag, Taser, Punch, Car }

    /// A small animal's body with nobody in it: two dozen weighted points held together by lengths and joint limits, thrown by
    /// whatever hit it, dragged down by its own weight and stopped by the ground. It starts from the pose and the speed the animal
    /// had, so nothing cuts, and it goes to sleep once it lies still. Lengths are the animal's own.
    public sealed class Flop
    {
        const int N = FlopSpec.N;
        const int Hz = 120, Turns = 7;
        const double Tired = 1.1, Sleep = 5;
        /// What is left of a fall after the ground, and what the ground takes from a slide each step.
        const double Bounce = 0.36, Slide = 0.045;
        static readonly int[][] struck =
        {
            new[] { FlopSpec.KL, FlopSpec.KR, FlopSpec.NO, FlopSpec.NK },
            new[] { FlopSpec.ST, FlopSpec.SB, FlopSpec.HT, FlopSpec.HB, FlopSpec.SL, FlopSpec.SR, FlopSpec.HL, FlopSpec.HR },
            new[] { 21, 22, 23, FlopSpec.TR },
            new[] { 13, 17, FlopSpec.SL }, new[] { 14, 18, FlopSpec.SR }, new[] { 15, 19, FlopSpec.HL }, new[] { 16, 20, FlopSpec.HR },
        };
        struct Kick { public double at, up, x; public int leg; }

        /// Where every point is (x, y, z in turn), and where it was one step ago.
        public readonly double[] p = new double[N * 3];
        readonly double[] o = new double[N * 3], jerk = new double[N * 3], aim = new double[N * 3];
        public bool Asleep { get; private set; }
        readonly FlopSpec spec;
        readonly double size;
        readonly Meets meets;
        uint seed;
        double age, quiet, pull, shock;
        /// It is getting up, and works its way to the points in `aim`.
        bool climbing;
        int beat;
        readonly List<Kick> kicks = new List<Kick>();

        public Flop(FlopSpec spec, double size, long seed, Meets meets)
        {
            this.spec = spec;
            this.size = size;
            this.seed = unchecked((uint)seed);
            this.meets = meets;
        }

        double Rnd()
        {
            unchecked
            {
                seed = (seed ^ 0x9e37u) * 0x5bd1e995u + 0x3c6ef372u;
                seed ^= seed >> 13;
            }
            return seed / 4294967296.0;
        }

        /// Puts it where the animal is, moving as the animal was (metres a second).
        public void Start(double[] at, V3 v)
        {
            var h = 1.0 / Hz / size;
            for (var i = 0; i < N * 3; i++)
            {
                p[i] = at[i];
                o[i] = at[i] - v[i % 3] * h;
            }
            age = 0;
            Wake();
        }
        void Wake()
        {
            Asleep = false;
            quiet = 0;
            climbing = false;
            pull = 0;
        }
        void Shove(int i, double x, double y, double z)
        {
            var h = 1.0 / Hz / size;
            o[i * 3] -= x * h;
            o[i * 3 + 1] -= y * h;
            o[i * 3 + 2] -= z * h;
        }

        /// Something hit it: the part it hit goes first and drags the rest along.
        public void Hit(Part part, V3 dir, double push, bool jolt = false)
        {
            Wake();
            age = Min(age, 0.4);
            var lift = push * 0.5 + 0.8;
            // Head over heels: over the way it was hit, or, with its legs shot from under it, the other way round.
            // The harder the hit, the more turns it does.
            var over = jolt ? 0 : Min(15, 3 + push * 2.6) * (part >= Part.Leg0 ? -0.8 : 1) * (0.75 + Rnd() * 0.5);
            var mid = Middle();
            for (var i = 0; i < N; i++)
            {
                double x = (p[i * 3] - mid.x) * size, y = (p[i * 3 + 1] - mid.y) * size, z = (p[i * 3 + 2] - mid.z) * size;
                var along = x * dir.x + z * dir.z;
                Shove(i, dir.x * (push * 0.4 + over * y), lift * 0.7 - over * along, dir.z * (push * 0.4 + over * y));
            }
            var k = part == Part.Body ? 0.75 : part == Part.Head ? 1.25 : 1.7;
            foreach (var i in struck[(int)part]) Shove(i, dir.x * push * k, lift * k + dir.y * push * 0.4, dir.z * push * k);
            // Never dead flat: it always comes round a bit one way or the other.
            var spin = (Rnd() - 0.5) * push * 0.9;
            Shove(FlopSpec.SL, 0, spin, 0);
            Shove(FlopSpec.SR, 0, -spin, 0);
            Shove(FlopSpec.HL, 0, spin, 0);
            Shove(FlopSpec.HR, 0, -spin, 0);
            shock = jolt ? age + 1.6 : 0;
            Array.Clear(jerk, 0, jerk.Length);
            kicks.Clear();
            var n = jolt ? 26 : 2 + (int)Floor(Rnd() * 4);
            for (var i = 0; i < n; i++)
            {
                Kick c;
                c.at = age + (jolt ? 0.05 + i * 0.045 : 0.55 + Rnd() * 1.1);
                c.leg = (int)Floor(Rnd() * 4);
                c.up = jolt ? 1.5 + Rnd() * 1.6 : 0.5 + Rnd() * 0.9;
                c.x = (Rnd() - 0.5) * (jolt ? 3 : 1.4);
                kicks.Add(c);
            }
        }

        /// It is alive and wants up: from here on it works its way to these points. `k`: 0 to 1, how hard.
        public void Climb(double[] to, double k)
        {
            Asleep = false;
            climbing = true;
            Array.Copy(to, aim, aim.Length);
            pull = k;
        }

        /// Middle of the body.
        public V3 Middle() => (V3.At(p, FlopSpec.ST * 3) + V3.At(p, FlopSpec.SB * 3) + V3.At(p, FlopSpec.HT * 3) + V3.At(p, FlopSpec.HB * 3)) * 0.25;

        /// `x`, `z`: where the rules have it, and `y` how high. It is drawn toward that without being stopped in its tracks, and never
        /// pulled down.
        public void Step(double dt, double x, double z, double y = 0)
        {
            var m = Middle();
            // A car comes over it, or carries it off: no sleeping through that.
            if (!climbing && meets != null && meets.Look(m.x, m.z, m.y, !Asleep))
            {
                if (Asleep && m.y * size < 0.4) Bump();
                Asleep = false;
                quiet = 0;
                age = Min(age, Sleep - 2);
            }
            if (Asleep) return;
            var n = Math.Max(1, Math.Min(24, Round(dt * Hz)));
            for (var i = 0; i < n; i++) Tick(x, z, y, (double)(n - 1 - i) / Hz);
        }

        /// The wheels go over it where it lies.
        void Bump()
        {
            var i = (int)Floor(Rnd() * N);
            for (var k = 0; k < N; k++) Shove(k, 0, k == i ? 2.4 : 0.9 * Rnd(), 0);
        }

        /// Tased: every bit of it jerks this way and that. On the spot: nothing sends it up in the air.
        void Buzz()
        {
            quiet = 0;
            if (beat++ % 4 != 0) return;
            var over = age >= shock - 0.05;
            for (var i = 0; i < N; i++)
            {
                // The last jerk is taken back as the next one comes, so they never add up.
                var by = default(V3);
                for (var a = 0; a < 3; a++)
                {
                    var now = over ? 0 : (Rnd() - 0.5) * (a == 1 ? 1.6 : 3.4);
                    by[a] = now - jerk[i * 3 + a];
                    jerk[i * 3 + a] = now;
                }
                Shove(i, by.x, by.y, by.z);
            }
        }

        void Tick(double x, double z, double y, double left)
        {
            double[] r = spec.r, w = spec.w;
            const double h = 1.0 / Hz;
            age += h;
            var tired = climbing ? 0.02 : age > Tired ? Min(0.06, (age - Tired) * 0.03) : 0;
            var keep = 0.997 - tired;
            var g = 9.81 * h * h * (1 - pull * 0.8) / size;
            for (var i = 0; i < N * 3; i++)
            {
                var v = (p[i] - o[i]) * keep;
                o[i] = p[i];
                p[i] += i % 3 == 1 ? v - g : v;
            }
            while (kicks.Count > 0 && age >= kicks[0].at)
            {
                var k = kicks[0];
                kicks.RemoveAt(0);
                Shove(FlopSpec.Paw + k.leg, k.x, k.up, k.x * 0.5);
                Shove(FlopSpec.Knee + k.leg, k.x * 0.5, k.up * 0.6, 0);
            }
            if (age < shock && !climbing) Buzz();
            // The soonest first; two at the same time stay in the order they were in.
            for (var i = 1; i < kicks.Count; i++)
            {
                var k = kicks[i];
                var at = i;
                for (; at > 0 && kicks[at - 1].at > k.at; at--) kicks[at] = kicks[at - 1];
                kicks[at] = k;
            }
            if (climbing) for (var i = 0; i < N * 3; i++) p[i] += (aim[i] - p[i]) * pull * 0.22;
            else
            {
                var m = Middle();
                // The whole of it is carried along, so this never bends or turns it.
                double ex = (x - m.x) * 0.035, ez = (z - m.z) * 0.035, ey = y > 0.05 ? Max(0, y + 0.13 - m.y) * 0.16 : 0;
                for (var i = 0; i < N * 3; i += 3)
                {
                    p[i] += ex;
                    o[i] += ex;
                    p[i + 2] += ez;
                    o[i + 2] += ez;
                    p[i + 1] += ey;
                    o[i + 1] += ey;
                }
            }
            for (var turn = 0; turn < Turns; turn++)
            {
                foreach (var tie in spec.ties)
                {
                    int i = tie.a * 3, j = tie.b * 3;
                    double dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2];
                    var d = Math.Sqrt(dx * dx + dy * dy + dz * dz);
                    if (d == 0) d = 1e-6;
                    var want = d < tie.least ? tie.least : d > tie.most ? tie.most : d;
                    if (want == d) continue;
                    var f = (d - want) / d * tie.k / (w[tie.a] + w[tie.b]);
                    double fa = f * w[tie.a], fb = f * w[tie.b];
                    p[i] += dx * fa;
                    p[i + 1] += dy * fa;
                    p[i + 2] += dz * fa;
                    p[j] -= dx * fb;
                    p[j + 1] -= dy * fb;
                    p[j + 2] -= dz * fb;
                }
                for (var i = 0; i < N; i++) p[i * 3 + 1] = Max(r[i], p[i * 3 + 1]);
            }
            if (!climbing) meets?.Meet(p, o, r, h, left);
            // On the ground: a small bounce, and a drag that turns into a full stop.
            double fast = 0;
            for (var i = 0; i < N; i++)
            {
                int a = i * 3, b = a + 1, c = a + 2;
                if (p[b] <= r[i] + 1e-5 && !climbing)
                {
                    var vy = p[b] - o[b];
                    var fall = -vy * Hz * size;
                    o[b] = fall > 0.9 ? p[b] + vy * Bounce : p[b];
                    var s = Hypot(p[a] - o[a], p[c] - o[c]) * Hz * size;
                    var drag = s < 0.12 ? 0.9 : Slide;
                    o[a] += (p[a] - o[a]) * drag;
                    o[c] += (p[c] - o[c]) * drag;
                }
                fast = Max(fast, Hypot(p[a] - o[a], p[b] - o[b], p[c] - o[c]) * Hz * size);
            }
            quiet = fast < 0.07 ? quiet + h : 0;
            if (!climbing && age > 0.6 && kicks.Count == 0 && (quiet > 0.25 || age > Sleep)) Asleep = true;
        }
    }

    /// Reads the turned and moved pieces of a body back out of its points.
    public sealed class FlopReader
    {
        /// How each piece has moved from where it is at rest. Of the legs the upper and the lower part.
        public M4 hips, spine, chest, neck, head;
        public readonly M4[] upper = new M4[4], lower = new M4[4];
        struct Leg { public V3 pole; public double la, lb; public M4 up, low; }

        readonly Leg[] legs = new Leg[4];
        readonly M4 front, back, skull;
        readonly V3 spineAt, neckAt;
        readonly double[] still = new double[FlopSpec.N * 3];

        public FlopReader(FlopSpec spec, V3 spineAt)
        {
            this.spineAt = spineAt;
            neckAt = spec.rest[FlopSpec.NK];
            for (var i = 0; i < FlopSpec.N; i++) spec.rest[i].To(still, i * 3);
            front = Frame(still, FlopSpec.SL, FlopSpec.SR, FlopSpec.ST, FlopSpec.SB).Inverse;
            back = Frame(still, FlopSpec.HL, FlopSpec.HR, FlopSpec.HT, FlopSpec.HB).Inverse;
            skull = Frame(still, FlopSpec.KL, FlopSpec.KR, FlopSpec.NK, FlopSpec.NO).Inverse;
            for (var l = 0; l < 4; l++)
            {
                V3 a = spec.rest[FlopSpec.Top(l)], k = spec.rest[FlopSpec.Knee + l], f = spec.rest[FlopSpec.Paw + l];
                var d = (f - a).Unit;
                var bend = k - a;
                bend += d * -V3.Dot(bend, d);
                if (bend.Length < 1e-3) bend = new V3(0, 0, l < 2 ? -1 : 1);
                Leg g;
                g.pole = bend.Unit;
                g.la = V3.Far(a, k);
                g.lb = V3.Far(k, f);
                g.up = Basis(a, k, g.pole, g.la).Inverse;
                g.low = Basis(k, f, g.pole, g.lb).Inverse;
                legs[l] = g;
            }
        }

        /// A frame from a pair across the body and a point off to one side of it.
        static M4 Frame(double[] p, int l, int r, int up, int down)
        {
            V3 pl = V3.At(p, l * 3), pr = V3.At(p, r * 3), pu = V3.At(p, up * 3), pd = V3.At(p, down * 3);
            var x = (pr - pl).Unit;
            var y = pu - pd;
            y = (y + x * -V3.Dot(y, x)).Unit;
            return M4.Axes(x, y, V3.Cross(x, y), pl * 0.25 + pr * 0.25 + pu * 0.25 + pd * 0.25);
        }
        static M4 Basis(V3 a, V3 b, V3 pole, double k)
        {
            var x = b - a;
            var d = x.Length;
            x *= 1 / (d == 0 ? 1 : d);
            var y = (pole + x * -V3.Dot(pole, x)).Unit;
            return M4.Axes(x * (k != 0 ? d / k : 1), y, V3.Cross(x, y), a);
        }
        /// Halfway between two pieces, held at the joint they share.
        static M4 Between(in M4 a, in M4 b, V3 at) =>
            M4.Of(V3.Mix(a * at, b * at, 0.5), Turn.Slerp(Turn.Of(a), Turn.Of(b), 0.5), V3.One) * M4.Back(at);

        public void Read(double[] p)
        {
            hips = Frame(p, FlopSpec.HL, FlopSpec.HR, FlopSpec.HT, FlopSpec.HB) * back;
            chest = Frame(p, FlopSpec.SL, FlopSpec.SR, FlopSpec.ST, FlopSpec.SB) * front;
            head = Frame(p, FlopSpec.KL, FlopSpec.KR, FlopSpec.NK, FlopSpec.NO) * skull;
            spine = Between(hips, chest, spineAt);
            neck = Between(chest, head, neckAt);
            for (var l = 0; l < 4; l++)
            {
                ref var g = ref legs[l];
                V3 a = V3.At(p, FlopSpec.Top(l) * 3), k = V3.At(p, (FlopSpec.Knee + l) * 3), f = V3.At(p, (FlopSpec.Paw + l) * 3);
                // Which way the knee points: where it is, or, when the leg is straight, where it would be on the body.
                var u = (f - a).Unit;
                var v = k - a;
                v += u * -V3.Dot(v, u);
                var pole = (l < 2 ? chest : hips).Along(g.pole);
                var bend = v.Length / (g.la + g.lb);
                pole = pole * (Max(0, 0.08 - bend) + 0.004) + v * (1 / (g.la + g.lb));
                upper[l] = Basis(a, k, pole, g.la) * g.up;
                lower[l] = Basis(k, f, pole, g.lb) * g.low;
            }
        }
    }

    /// Keeps the skin of a fallen animal out of the ground. The falling body stops two dozen points at the ground, but the skin round
    /// them is thicker than that in places, so before it is drawn, whatever part of the skin is still under the ground is lifted onto it.
    public static class Skin
    {
        static readonly int[] front = { 0, 1, 2, 3, 4 }, back = { 5, 6, 7, 8, 9 };
        // Which points of the falling body carry each piece of an animal.
        public static readonly int[] Hips = back, Chest = front, Spine = { 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 }, Neck = { 0, 1, 2, 3, 4, 10, 11, 12 }, Head = { 10, 11, 12 };
        public static int[] Upper(int l) => l < 2 ? new[] { 0, 1, 2, 3, 4, 13 + l } : new[] { 5, 6, 7, 8, 9, 13 + l };
        public static int[] Lower(int l) => new[] { 13 + l, 17 + l };
        public static int[] Tail(int third) => new[] { third != 0 ? 20 + third : 9, 21 + third };

        /// The outermost corners of the skin on each bone, at rest: enough to tell how low that bone's piece hangs.
        /// `main`: the bone that moves each corner most.
        public static V3[][] Ends(V3[] skin, int[] main, int bones)
        {
            var ways = new List<V3>();
            for (var x = -1; x <= 1; x++) for (var y = -1; y <= 1; y++) for (var z = -1; z <= 1; z++) if (x != 0 || y != 0 || z != 0) ways.Add(new V3(x, y, z).Unit);
            var n = ways.Count;
            var far = new double[bones * n];
            var at = new int[bones * n];
            for (var i = 0; i < at.Length; i++) (far[i], at[i]) = (double.NegativeInfinity, -1);
            for (var i = 0; i < skin.Length; i++)
                for (var k = 0; k < n; k++)
                {
                    var d = V3.Dot(skin[i], ways[k]);
                    var b = main[i] * n + k;
                    if (d > far[b]) (far[b], at[b]) = (d, i);
                }
            var ends = new V3[bones][];
            for (var b = 0; b < bones; b++)
            {
                var own = new HashSet<int>();
                for (var k = 0; k < n; k++) if (at[b * n + k] >= 0) own.Add(at[b * n + k]);
                ends[b] = new V3[own.Count];
                var c = 0;
                foreach (var i in own) ends[b][c++] = skin[i];
            }
            return ends;
        }

        /// How far the lowest of these is under the ground (0: none is).
        public static double Under(V3[] ends, in M4 by, in Floors floor)
        {
            double deep = 0;
            foreach (var e in ends)
            {
                var v = by * e;
                deep = Max(deep, floor.At(v.x, v.z) - v.y);
            }
            return deep;
        }
        /// The same on flat ground.
        public static double Under(V3[] ends, in M4 by)
        {
            double deep = 0;
            foreach (var e in ends) deep = Max(deep, -(by.xy * e.x + by.yy * e.y + by.zy * e.z + by.ty));
            return deep;
        }

        const int Turns = 5;
        [ThreadStatic] static double[] rise;
        /// The points of a falling body (which knows only flat ground) laid on the real ground, with every piece of skin lifted out of it.
        /// `read` works out in `by` how each bone has moved from rest; `moves` says which points carry it.
        public static void Lay(double[] points, double[] to, in Floors floor, V3[][] ends, int[][] moves, Action read, M4[] by)
        {
            Array.Copy(points, to, to.Length);
            for (var i = 0; i < to.Length; i += 3) to[i + 1] += floor.At(to[i], to[i + 2]);
            var up = rise ??= new double[FlopSpec.N];
            for (var turn = 0; turn < Turns; turn++)
            {
                read();
                Array.Clear(up, 0, up.Length);
                double most = 0;
                for (var b = 0; b < ends.Length; b++)
                {
                    if (ends[b].Length == 0) continue;
                    var d = Under(ends[b], by[b], floor);
                    most = Max(most, d);
                    foreach (var i in moves[b]) up[i] = Max(up[i], d);
                }
                if (most < 0.002) return;
                for (var i = 0; i < up.Length; i++) to[i * 3 + 1] += up[i];
            }
        }
    }
}
