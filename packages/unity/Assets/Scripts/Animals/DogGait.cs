using System;
using static PaidLeave.Animals.Sums;

namespace PaidLeave.Animals
{
    /// The K9's joints, in the order the browser hands them over and gets them back (render/animalHost.ts has the same list).
    public static class Dog
    {
        public const int Pelvis = 0, Spine = 1, Chest = 2, Neck = 3, Head = 4, Ear = 5, Tail = 6, EyeL = 10, EyeR = 11,
            // Three joints of a front leg and four of a hind leg, the left one and then the right one.
            Front = 12, Hind = 18, Count = 26;
        /// Shoulder, elbow and paw of a front leg; hip, knee, hock and paw of a hind one. `side`: 0 left, 1 right.
        public static int Fore(int side, int part) => Front + side * 3 + part;
        public static int Rear(int side, int part) => Hind + side * 4 + part;
    }

    public enum Move { Stand, Walk, Trot, Run, Sprint }

    /// What his body should be doing.
    public struct Want
    {
        public Move move;
        public bool sit, sniff, bow;
        /// Legs he can't put down: 1 left front, 2 right front, 4 left hind, 8 right hind.
        public int hurt;
        /// `lean`, 0 to 1: his weight against something on his left. `paced`: his paws are timed to `speed`, the real speed over the ground.
        public double lean, tilt, look, lookUp, happy, turn, speed;
        public bool paced;
        public static Want Of(Move move) => new Want { move = move, happy = 0.35 };
    }

    /// How the K9 moves. Every joint is worked out each picture from where his paws must be, so planted feet stay put, and every change
    /// between moves is eased.
    public sealed class DogGait
    {
        /// A smooth follower with no overshoot (d = 1) or a little bounce (d < 1).
        struct Spring
        {
            public double x, v;
            readonly double w, d;
            public Spring(double x, double w, double d = 1) { this.x = x; this.w = w; this.d = d; v = 0; }
            public double To(double t, double dt)
            {
                v += (w * w * (t - x) - 2 * d * w * v) * dt;
                x += v * dt;
                return x;
            }
        }
        // What a gait is made of. The first four say when each paw lands in the stride: left front, right front, left hind, right hind.
        const int Off = 0, Duty = 4, Stride = 5, Time = 6, Lift = 7, Low = 8, Bob = 9, Flex = 10, Nod = 11, Sway = 12, NeckUp = 13, Traits = 14;
        static readonly double[][] gaits =
        {
            null,
            new[] { 0.25, 0.75, 0, 0.5, 0.63, 0.2, 0.7, 0.04, 0.008, 0.005, 0, 0.045, 0.075, 0.12 },
            new[] { 0.5, 1, 0, 0.5, 0.49, 0.235, 0.45, 0.055, 0.014, 0.013, 0, 0.02, 0.05, 0.05 },
            new[] { 0.62, 0.5, 0, 0.11, 0.27, 0.3, 0.4, 0.07, 0.024, 0.016, 1, 0.05, 0, 0.38 },
            // After somebody: the same reach, but most of the stride is spent in the air.
            new[] { 0.62, 0.5, 0, 0.11, 0.18, 0.31, 0.29, 0.08, 0.03, 0.026, 1.15, 0.055, 0, 0.45 },
        };
        /// The lowest of his skin, from the joint that carries it: chin and nose, sole and toes.
        static readonly V3[] muzzle = { new V3(0, -0.076, 0.086), new V3(0, -0.04, 0.245), new V3(-0.032, -0.038, 0.233), new V3(0.032, -0.038, 0.233), new V3(0, 0.007, 0.256) };
        static readonly (double y, double z)[] sole = { (-0.033, -0.032), (-0.045, 0.02), (-0.031, 0.079), (-0.022, 0.084) };

        /// Where each joint is in his own space, how it is turned and how far his eyes are open (1: all the way).
        public readonly V3[] at = new V3[Dog.Count];
        public readonly Turn[] turned = new Turn[Dog.Count];
        public double Open { get; private set; } = 1;

        readonly V3[] rest;
        readonly double size;
        readonly Spring[] gait = new Spring[Traits];
        Spring wGo = new Spring(0, 5.5), wSit = new Spring(0, 5.2), wSniff = new Spring(0, 5), wBow = new Spring(0, 6.5), wLean = new Spring(0, 4),
            wTilt = new Spring(0, 9, 0.75), wLook = new Spring(0, 7), wUp = new Spring(0, 7), wHappy = new Spring(0.35, 4), wTurn = new Spring(0, 5),
            earFlop = new Spring(0, 21, 0.28), earRoll = new Spring(0, 18, 0.3), headBob = new Spring(0, 16, 0.6);
        readonly Spring[] tailUp = new Spring[3], tailSide = new Spring[3], hop = new Spring[4], lame = new Spring[4];
        readonly double[] home = { double.NaN, double.NaN, double.NaN, double.NaN };
        double ph, t, wag, oldY, vy;

        public DogGait(V3[] rest, double size)
        {
            this.rest = rest;
            this.size = size;
            for (var i = 0; i < Traits; i++) gait[i] = new Spring(gaits[1][i], 6.5);
            for (var i = 0; i < 3; i++)
            {
                tailUp[i] = new Spring(0, 17 - i * 3, 0.45);
                tailSide[i] = new Spring(0, 24 - i * 4, 0.6);
            }
            for (var i = 0; i < 4; i++)
            {
                hop[i] = new Spring(0, 14);
                lame[i] = new Spring(0, 9);
            }
            for (var i = 0; i < Dog.Count; i++) turned[i] = Turn.None;
        }

        /// How high a paw's joint is when it is turned over its toes by `roll` and only touches the ground.
        static double OnToes(double roll)
        {
            double most = double.NegativeInfinity, s = Sin(roll), c = Cos(roll);
            foreach (var (y, z) in sole) most = Max(most, z * s - y * c);
            return most;
        }
        void Put(int n, V3 p, in Turn q) { at[n] = p; turned[n] = q; }
        V3 From(int n, V3 p, in Turn q, int c) => (rest[c] - rest[n]).Turned(q) + p;
        static double Angle(V3 a, V3 b) => Atan2(b.z - a.z, b.y - a.y);
        static double Far(V3 a, V3 b) => Hypot(a.y - b.y, a.z - b.z);
        /// Bends a two-part limb to reach a point; returns the middle joint.
        static V3 Reach(V3 p, ref V3 to, double l1, double l2, double side)
        {
            // Near full reach the limb gives a little instead of snapping straight.
            var far = Far(p, to) / (l1 + l2) / 0.985;
            var give = Min(1.2, (1 + far + Math.Sqrt(Square(1 - far) + 0.0006)) / 2);
            l1 *= give;
            l2 *= give;
            var d = Min(Max(Far(p, to), Abs(l1 - l2) + 1e-3), (l1 + l2) * 0.998);
            var a = Angle(p, to);
            var k = a + side * Acos(Min(1, Max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
            to.y = p.y + Cos(a) * d;
            to.z = p.z + Sin(a) * d;
            return new V3((p.x + to.x) / 2, p.y + Cos(k) * l1, p.z + Sin(k) * l1);
        }

        /// Moves him on by `dt` seconds.
        public void Step(double dt, in Want want)
        {
            var n = Math.Max(1, (int)Math.Ceiling(dt * 240));
            for (var i = 0; i < n; i++) Tick(dt / n, want);
        }

        void Tick(double dt, in Want want)
        {
            t += dt;
            var go = wGo.To(want.move == Move.Stand ? 0 : 1, dt);
            var aim = gaits[(int)want.move];
            for (var i = 0; i < Traits; i++) gait[i].To(aim == null ? gait[i].x : aim[i], dt);
            double sit = wSit.To(want.sit ? 1 : 0, dt), sniff = wSniff.To(want.sniff ? 1 : 0, dt), bow = wBow.To(want.bow ? 1 : 0, dt), lean = wLean.To(want.lean, dt),
                tilt = wTilt.To(want.tilt, dt), look = wLook.To(want.look, dt), up = wUp.To(want.lookUp, dt), happy = wHappy.To(want.happy, dt), turn = wTurn.To(want.turn, dt);
            double duty = gait[Duty].x, flex = gait[Flex].x, nod = gait[Nod].x;
            var stride = gait[Stride].x * go;
            // How much of a stride goes by: from the gait's own pace, or from the speed he is really moving at.
            ph += dt * (want.paced ? Min(3.6, want.speed * duty / (gait[Stride].x * Max(0.3, go) * size)) : Mix(0.75, 1, go) / gait[Time].x);
            double C1(double o) => Cos(Tau * (ph + o));
            double C2(double o) => Cos(2 * Tau * (ph + o));
            var still = 1 - go;
            double breathe = Sin(t * 2.1) * still, shift = Sin(t * 0.7) * still * (1 - sit) * (1 - bow);

            // ---- spine ----
            var gather = C1(0.06) * flex * go;
            var py = rest[Dog.Pelvis].y - 0.004 - gait[Low].x * go - C2(0.06) * gait[Bob].x * go * Mix(1, 0.4, flex) + sit * (0.128 - rest[Dog.Pelvis].y) + bow * 0.012 - gather * 0.006;
            double pz = rest[Dog.Pelvis].z + sit * 0.06 + shift * 0.003 - bow * 0.03, sway = C1(0.1) * gait[Sway].x * go;
            double pPitch = -sit * 0.62 + bow * 0.3 + sniff * 0.05 - gather * 0.34,
                cPitch = -sit * 0.86 + bow * 0.62 + sniff * 0.3 + gather * 0.2 + breathe * 0.008 + (1 - flex) * C2(0.2) * 0.012 * go;
            Turn pq = Turn.Of(pPitch, sway * 0.7 - turn * 0.1, sway * 0.5 - lean * 0.09), cq = Turn.Of(cPitch, -sway * 0.5 + turn * 0.16, -sway * 0.35 - lean * 0.2),
                sq = Turn.Slerp(pq, cq, 0.5);
            var pelvis = new V3(shift * 0.006 + sway * 0.05 + lean * 0.02, py, pz);
            var spine = From(Dog.Pelvis, pelvis, pq, Dog.Spine);
            var chest = From(Dog.Spine, spine, sq, Dog.Chest);
            Put(Dog.Pelvis, pelvis, pq);
            Put(Dog.Spine, spine, sq);
            Put(Dog.Chest, chest, cq);

            // ---- neck and head: the head stays level while the body moves ----
            var ay = (chest.y - oldY) / dt;
            var acc = (ay - vy) / dt;
            vy = ay;
            oldY = chest.y;
            var bob = headBob.To(Max(-1, Min(1, acc * 0.006)), dt);
            var neck = From(Dog.Chest, chest, cq, Dog.Neck);
            var nose = Sin(t * 3.1) * 0.12 * sniff;
            var nq = Turn.Of(
                -0.12 * (1 - go) - sit * 0.24 + gait[NeckUp].x * go + C2(0.02) * nod * go * 0.7 + sniff * 1.5 - bow * 0.32 - up * 0.12 + breathe * 0.01 - gather * 0.1,
                look * 0.4 + turn * 0.3 + nose + tilt * 0.05,
                tilt * 0.12 - lean * 0.26);
            var hq = Turn.Of(
                -0.02 + sit * 0.02 + sniff * (0.62 + Sin(t * 13) * 0.025) - bow * 0.22 - up * 0.25 + bob * 0.12 + C2(0.1) * nod * go * 0.35,
                look + turn * 0.6 + nose * 2.2,
                tilt * 0.42 + sway * 0.2 - lean * 0.34);
            // Nose to the ground, never through it: he holds his neck and head up by whatever is missing.
            for (var k = 0; k < 5; k++)
            {
                var y = From(Dog.Neck, neck, nq, Dog.Head).y;
                var deep = double.NegativeInfinity;
                foreach (var m in muzzle) deep = Max(deep, 0.003 - y - m.Turned(hq).y);
                if (deep <= 0) break;
                var more = Turn.Of(-deep / 0.32);
                nq *= more;
                hq *= more;
            }
            var head = From(Dog.Neck, neck, nq, Dog.Head);
            Put(Dog.Neck, neck, nq);
            Put(Dog.Head, head, hq);
            double flop = earFlop.To(-acc * 0.012 - bob * 0.2 + flex * go * 0.55 + (want.sniff ? 0.15 : 0), dt), roll = earRoll.To(-tilt * 0.35 + wLook.v * 0.05, dt);
            Put(Dog.Ear, From(Dog.Head, head, hq, Dog.Ear), hq * Turn.Of(Max(-0.35, Min(0.9, -flop * 0.8)), 0, roll));

            // ---- tail ----
            wag += dt * Mix(5, 17, happy) * (1 - lean * 0.5);
            var tp = From(Dog.Pelvis, pelvis, pq, Dog.Tail);
            var tq = pq * Turn.Of(sit * 0.05);
            for (var i = 0; i < 3; i++)
            {
                double lift = tailUp[i].To((happy * 0.42 + go * 0.1 + flex * go * 0.3 + bow * 0.45 + sit * (i == 0 ? 0.25 : 0.42) - sniff * 0.05) * (i == 0 ? 1 : 0.62) + vy * -0.12, dt),
                    side = tailSide[i].To(Sin(wag - i * 0.75) * Mix(0.1, 0.52, happy) * (i == 0 ? 0.8 : 0.55) - turn * 0.2 + sway * 0.8, dt);
                tq = Turn.Round(V3.Up, side) * (tq * Turn.Of(lift));
                // The tail rests on the floor instead of going through it.
                var part = rest[Dog.Tail + i + 1] - rest[Dog.Tail + i];
                if (Hangs(part, tq, 0, tp.y) < 0)
                {
                    double a = 0, b = 1.6;
                    for (var k = 0; k < 14; k++)
                    {
                        var m = (a + b) / 2;
                        if (Hangs(part, tq, m, tp.y) < 0) a = m;
                        else b = m;
                    }
                    tq *= Turn.Of(b);
                }
                Put(Dog.Tail + i, tp, tq);
                if (i < 2) tp = From(Dog.Tail + i, tp, tq, Dog.Tail + i + 1);
            }

            // ---- legs ----
            for (var i = 0; i < 4; i++)
            {
                var front = i < 2;
                var s = i % 2;
                var paw = front ? Dog.Fore(s, 2) : Dog.Rear(s, 3);
                var r0 = rest[paw];
                var f = ph - gait[Off + i].x;
                f -= Floor(f);
                double z, y = 0;
                if (f < duty)
                {
                    z = stride * (0.5 - f / duty);
                    roll = Max(0, f / duty - 0.72) * 1.5 * go;
                }
                else
                {
                    double u = (f - duty) / (1 - duty), m = -stride * ((1 - duty) / duty) * Mix(0.95, 0.6, Min(1, Max(0, (0.63 - duty) / 0.36))), u3 = Pow(u, 3);
                    double h0 = 2 * u3 - 3 * u * u + 1, h1 = -2 * u3 + 3 * u * u;
                    z = -stride * 0.5 * h0 + stride * 0.5 * h1 + m * (u3 - 2 * u * u + u) + m * (u3 - u * u);
                    y = Pow(Sin(Pi * Pow(u, 0.85)), 1.6) * gait[Lift].x * go * (front ? 1 : 0.85);
                    roll = (0.42 * Square(1 - u) + Sin(Pi * Min(1, u * 1.15)) * (front ? 1.15 : 0.85) - Max(0, u - 0.75) * 0.9) * go;
                }
                // Where the paw belongs when he stands, sits or bows, with a small step whenever that spot moves.
                var spot = r0.z + (front ? 0.004 : 0.01 + go * 0.02) + (front ? sit * -0.012 + bow * 0.15 : sit * 0.235 - bow * 0.02);
                var px = r0.x * (1 + (front ? 0.06 * bow - flex * go * 0.25 : sit * 0.42));
                if (double.IsNaN(home[i])) home[i] = spot;
                var vz = (spot - home[i]) / dt;
                home[i] = spot;
                var step = Max(0, hop[i].To(Min(0.03, Abs(vz) * 0.05) * (Sin(t * 9 + i * 2.4) * 0.35 + 0.65), dt));
                var to = new V3(px, r0.y + y + step + Sin(Min(1.4, Max(0, roll) * 0.8)) * 0.018, z + spot);
                // A bad leg is held up and tucked in.
                var bad = lame[i].To((want.hurt & (1 << i)) != 0 ? 1 : 0, dt);
                to.y += bad * (0.075 + 0.008 * Sin(t * 9)) * (1 - sit * 0.6);
                to.z = Mix(to.z, spot + (front ? -0.02 : 0.05), bad * 0.75);
                roll = Mix(roll, 0.7, bad);
                to.y = Max(to.y, OnToes(front ? roll : roll * (1 - sit)));
                if (front)
                {
                    int fa = Dog.Fore(s, 0), fb = Dog.Fore(s, 1);
                    var a = From(Dog.Chest, chest, cq, fa);
                    a.z += (to.z - a.z) * 0.3 * (1 - sit) * (1 - bow * 0.7);
                    a.y += y * 0.12;
                    var k = Reach(a, ref to, Far(rest[fa], rest[fb]), Far(rest[fb], r0), 1);
                    Put(fa, a, Turn.Of(Angle(a, k) - Angle(rest[fa], rest[fb])));
                    Put(fb, k, Turn.Of(Angle(k, to) - Angle(rest[fb], r0)));
                    Put(paw, to, Turn.Of(roll));
                }
                else
                {
                    int ha = Dog.Rear(s, 0), hb = Dog.Rear(s, 1), hc = Dog.Rear(s, 2);
                    var a = From(Dog.Pelvis, pelvis, pq, ha);
                    a.z += (to.z - a.z) * 0.08 * (1 - sit);
                    var h0 = rest[hc];
                    double l3 = Far(h0, r0), off = z / 0.17;
                    var way = Angle(r0, h0) + Mix(-off * 0.42 * go + (f < duty ? 0 : -Sin(Pi * ((f - duty) / (1 - duty))) * 0.55 * go) + 0.05 - bow * 0.05, -1.12, sit);
                    var j = new V3(to.x, to.y + Cos(way) * l3, to.z + Sin(way) * l3);
                    var k = Reach(a, ref j, Far(rest[ha], rest[hb]), Far(rest[hb], h0), -1);
                    k.x += (s == 0 ? 1 : -1) * sit * 0.012;
                    Put(ha, a, Turn.Of(Angle(a, k) - Angle(rest[ha], rest[hb])));
                    Put(hb, k, Turn.Of(Angle(k, j) - Angle(rest[hb], h0)));
                    var a3 = Angle(j, to);
                    Put(hc, j, Turn.Of(a3 - Angle(h0, r0)));
                    Put(paw, new V3(to.x, j.y + Cos(a3) * l3, j.z + Sin(a3) * l3), Turn.Of(roll * (1 - sit)));
                }
            }
            var blink = t / 3.3;
            blink = (blink - Floor(blink)) * 3.3;
            Open = 1 - 0.9 * Max(0, 1 - Abs(blink - 1.1) / 0.09);
            Put(Dog.EyeL, From(Dog.Head, head, hq, Dog.EyeL), hq);
            Put(Dog.EyeR, From(Dog.Head, head, hq, Dog.EyeR), hq);
        }
        /// How far the end of a piece of his tail is off the ground when it is bent up by `a`.
        static double Hangs(V3 part, in Turn q, double a, double y) => part.Turned(q * Turn.Of(a)).y + y - 0.042;
    }
}
