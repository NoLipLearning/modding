using System;
using System.Collections.Generic;
using static PaidLeave.Animals.Sums;

namespace PaidLeave.Animals
{
    /// The raccoons in the call: which of the three builds each one is, where it is between the rules' ten updates a second, and what its
    /// body does. One call a picture for all of them together.
    public sealed class RaccoonPack
    {
        // What the rules say one is doing (sim `CRITTER_POSE`), and two more that only the menu's film uses.
        const int Walk = 1, Run = 2, Beg = 3, Wind = 4, Leaps = 5, Eat = 6, Dead = 7, Burst = 8, Down = 9, Cling = 10, Praise = 20, Bow = 21;
        /// How many numbers the rules say about each: who, x, y, z, yaw, what it does, how large (less than nothing: without a tail).
        public const int Stride = 7;
        /// Room for this many of each build.
        public const int Room = 54;
        /// What `Apply` writes: how many are drawn, how many lie in bits and how many are falling or lying there (3); for each its number, build, row, skin, whether its row is
        /// new, where it is and which way it faces (4), and what it does (10); the new rows; a matrix (16) for each heap of bits.
        public const int Head = 3, Each = 10;

        static readonly double[] push = { 2.6, 5.2, 4.4, 4.6, 0.7, 4.2, 4.2 };
        const double Rise = 0.45;
        /// As big as the rules think it is, so a shot at its edge is a hit.
        const double Bulk = 1.12;
        const int CloseUps = 6;
        /// One lying still takes the coarsest skin from here on.
        const double Still = 2;

        /// Where one hangs on: on somebody's chest, facing him.
        public struct Perch { public bool there; public double x, y, z, yaw; }
        public readonly Perch[] perches = new Perch[4];

        sealed class Seen
        {
            public int id, kind, pose, pass;
            /// How many came before it: rows are given back in that order.
            public int nth;
            public Shown shown;
            /// Where it is drawn, how fast that is moving, and the last thing the rules said and when they said it.
            public readonly double[] at = new double[4], v = new double[4], said = new double[4], saidV = new double[4];
            public double saidAt, t, since;
            public Act act;
            /// The spot on the ground its falling body's points are counted from, and since when it is getting back on its feet.
            public V3 from;
            public double rising = double.NaN;
        }
        /// Everything that has hit one of them: the holes, the legs it can't use, and the last blows.
        sealed class Harm
        {
            public readonly List<Wound> wounds = new List<Wound>();
            public readonly List<(int bit, double at)> legs = new List<(int, double)>();
            public readonly List<Hurt> blows = new List<Hurt>();
        }

        readonly Ground ground;
        readonly Flock[] flocks;
        readonly Stack<int>[] free;
        readonly Dictionary<int, Seen> seen = new Dictionary<int, Seen>();
        readonly Dictionary<int, Harm> harm = new Dictionary<int, Harm>();
        readonly List<Seen> drawn = new List<Seen>(), gone = new List<Seen>();
        readonly List<Shown> settled = new List<Shown>();
        readonly List<M4> bits = new List<M4>();
        readonly double[] points = new double[FlopSpec.N * 3];
        int pass, closeUps, came;
        double was = -99;
        /// When one of them last went for somebody: from then on the rest are angry too.
        double fight = -99;
        V3 eye;

        public RaccoonPack(Ground ground, Flock[] flocks)
        {
            this.ground = ground;
            this.flocks = flocks;
            free = new Stack<int>[flocks.Length];
            for (var k = 0; k < free.Length; k++)
            {
                free[k] = new Stack<int>();
                for (var i = Room - 1; i >= 0; i--) free[k].Push(i);
            }
        }

        static double Near(double a, double b) => a + Atan2(Sin(b - a), Cos(b - a));
        /// The officer this one is hanging on to, or -1.
        static int HeldBy(int pose) => pose >= Cling && pose < Cling + 4 ? pose - Cling : -1;

        void Show(double[] d, int i, double t)
        {
            var id = (int)d[i];
            var pose = (int)d[i + 5];
            var size = Abs(d[i + 6]) * Bulk;
            var kind = id % flocks.Length;
            seen.TryGetValue(id, out var c);
            // One that has been lying there all along stays as it lies, however long the picture hung.
            var laid = c != null && c.shown.flop != null && c.shown.flop.Asleep && pose == Dead && c.pose == pose && c.since <= t;
            var jump = c == null || Hypot(d[i + 1] - c.said[0], d[i + 3] - c.said[2]) > 1.6 || (!laid && (t < c.t || t - c.t > 0.5));
            if (jump)
            {
                int row;
                if (c != null) row = c.shown.row;
                else if (free[kind].Count == 0) return;
                else row = free[kind].Pop();
                var who = new Mover(flocks[kind].joints, id + 1);
                var nth = c?.nth ?? ++came;
                var speed = pose == Run ? 3.5 : pose == Walk ? 0.8 : 0;
                c = new Seen { id = id, nth = nth, kind = kind, pose = pose, pass = pass, saidAt = t, t = t, since = t - 9 };
                c.shown = new Shown { who = who, row = row, tier = 2, seed = id + 1, noTail = d[i + 6] < 0 };
                for (var a = 0; a < 4; a++) c.at[a] = c.said[a] = d[i + 1 + a];
                c.v[0] = c.saidV[0] = Sin(d[i + 4]) * speed;
                c.v[2] = c.saidV[2] = Cos(d[i + 4]) * speed;
                seen[id] = c;
                c.act = ActOf(c, pose, t);
                who.Step(0.5, c.act, Hypot(c.v[0], c.v[2]) / size, 0, 60);
            }
            var dt = Max(0, t - c.t);
            c.t = t;
            if (c.pose != pose)
            {
                c.pose = pose;
                c.since = t;
            }
            var lying = pose == Dead || pose == Down;
            Glide(c, d, i, t, dt);
            // Hanging on to somebody: wherever he is in this very picture, not where the rules last said.
            var held = HeldBy(pose);
            if (held >= 0 && perches[held].there)
            {
                var on = perches[held];
                (c.at[0], c.at[1], c.at[2], c.at[3]) = (on.x, on.y - ground.Height(on.x, on.z), on.z, on.yaw);
                Array.Clear(c.v, 0, 4);
            }
            c.at[1] = Max(0, c.at[1]);
            var it = c.shown;
            it.root = M4.Of(new V3(c.at[0], c.at[1] + ground.Height(c.at[0], c.at[2]), c.at[2]), ground.Slope(c.at[0], c.at[2], 0.16 * size) * Turn.Of(0, c.at[3]), new V3(size, size, size));
            harm.TryGetValue(id, out var h);
            Fall(c, h, lying, size, t, jump, dt);
            var spread = h == null || h.wounds.Count == 0 || t - h.wounds[h.wounds.Count - 1].at > 1.8;
            var rest = pose == Burst ? t - c.since > 2.5 : pose == Dead && it.flop != null && it.flop.Asleep && spread;
            it.still = rest && it.still;
            if (pose == Wind || pose == Leaps) fight = t;
            c.act = ActOf(c, pose, t);

            var far = Hypot(c.at[0] - eye.x, c.at[1] - eye.y, c.at[2] - eye.z);
            // Metres from the camera to the next skin down.
            double first = 2.5 + (it.tier <= 0 ? 0.4 : 0), second = (rest ? Still : 6.5) + (it.tier <= 1 ? 0.4 : 0);
            it.tier = !rest && far < first && closeUps < CloseUps ? 0 : far < second ? 1 : 2;
            if (it.tier == 0) closeUps++;
            if (pose == Burst)
            {
                it.burst = t - c.since;
                if (bits.Count < Room * flocks.Length) bits.Add(it.root);
            }
            else
            {
                it.burst = double.NaN;
                it.wounds = h?.wounds;
                it.now = t;
                it.awake = pose != Dead;
                var hurt = 0;
                if (h != null) foreach (var (bit, _) in h.legs) hurt |= bit;
                it.who.hurt = hurt;
                if (!lying && dt > 0) it.who.Step(Min(0.1, dt), c.act, Hypot(c.v[0], c.v[2]) / size, c.at[1] / size, it.tier != 0 ? 60 : 120);
            }
            drawn.Add(c);
            if (rest) settled.Add(it);
        }

        /// Ten times a second the rules say where it is. In between it keeps going the way it was going.
        static void Glide(Seen c, double[] d, int i, double t, double dt)
        {
            var news = false;
            for (var a = 0; a < 4; a++) news |= d[i + 1 + a] != c.said[a];
            var age = t - c.saidAt;
            if (news)
            {
                var over = age > 0.15 ? 0.1 : Max(0.05, age);
                for (var a = 0; a < 4; a++)
                {
                    var to = a == 3 ? Near(c.said[a], d[i + 4]) : d[i + 1 + a];
                    c.saidV[a] = (to - c.said[a]) / over;
                    c.said[a] = d[i + 1 + a];
                }
                c.saidAt = t;
            }
            else if (age > 0.13) Array.Clear(c.saidV, 0, 4);
            var ahead = Min(0.13, t - c.saidAt);
            // Drawn on a stiff spring with no bounce: it can turn and stop hard, and never jumps to a new speed.
            const double w = 16;
            var fade = Exp(-w * dt);
            for (var a = 0; a < 4; a++)
            {
                var to = c.said[a] + c.saidV[a] * ahead;
                var go = ahead < 0.13 ? c.saidV[a] : 0;
                var off = (a == 3 ? Near(to, c.at[a]) : c.at[a]) - (to - go * dt);
                var q = c.v[a] - go + w * off;
                c.at[a] = to + (off + q * dt) * fade;
                c.v[a] = go + (c.v[a] - go - w * q * dt) * fade;
            }
        }

        /// The points its body would have on its feet, counted from the spot it fell on.
        double[] Upright(Seen c, double size)
        {
            var it = c.shown;
            flocks[c.kind].Points(it.who, points);
            for (var i = 0; i < points.Length; i += 3)
            {
                var v = (it.root * V3.At(points, i) - c.from) * (1 / size);
                // It falls on flat ground; the hill is put back under it when it is drawn.
                v.y -= it.floor.At(v.x, v.z);
                v.To(points, i);
            }
            return points;
        }
        static void Strike(Seen c, in Hurt b, double share = 1)
        {
            c.shown.flop.Hit(b.part, b.dir, push[(int)b.by] * share, b.by == Blow.Taser);
            c.shown.still = false;
        }

        /// Down it goes: its own pose and speed, whatever hit it, and the ground. Up again if it is only stunned.
        void Fall(Seen c, Harm h, bool lying, double size, double t, bool jump, double dt)
        {
            var it = c.shown;
            if (lying && (it.flop == null || !double.IsNaN(c.rising)))
            {
                c.rising = double.NaN;
                if (it.flop == null)
                {
                    c.from = new V3(c.at[0], ground.Height(c.at[0], c.at[2]), c.at[2]);
                    it.floor = new Floors(ground, c.at[0], c.at[2], size);
                    var body = new Flop(flocks[c.kind].spec, size, (long)c.id * 7919 + 13, new Meets(ground, c.from.x, c.from.z, size));
                    body.Start(Upright(c, size), V3.At(c.v, 0));
                    it.flop = body;
                }
                var blow = h != null && h.blows.Count > 0;
                if (blow && (jump || Abs(h.blows[h.blows.Count - 1].t - t) < 0.3)) Strike(c, h.blows[h.blows.Count - 1]);
                else if (jump) it.flop.Hit(Part.Body, new V3(Sin(c.id * 2.4), 0, Cos(c.id * 2.4)), 2.4);
                // Seen for the first time already lying there: let it land first.
                if (jump) for (var i = 0; i < 90 && !it.flop.Asleep; i++) it.flop.Step(1.0 / 30, 0, 0);
            }
            if (it.flop != null && !lying)
            {
                if (double.IsNaN(c.rising)) c.rising = t;
                var k = (t - c.rising) / Rise;
                if (k >= 1)
                {
                    it.flop = null;
                    c.rising = double.NaN;
                }
                else it.flop.Climb(Upright(c, size), 0.04 + 0.96 * k * k);
            }
            if (it.flop == null) return;
            if (dt > 0 && !jump) it.flop.Step(Min(0.1, dt), (c.at[0] - c.from.x) / size, (c.at[2] - c.from.z) / size, c.at[1] / size);
            it.root = M4.Of(c.from, Turn.None, new V3(size, size, size));
        }

        Act ActOf(Seen c, int pose, double t)
        {
            if (pose == Dead || pose == Burst || pose == Down || pose == Wind) return Act.Crouch;
            if (pose == Leaps) return Act.Leap;
            if (pose == Beg || HeldBy(pose) >= 0) return Act.Beg;
            if (pose == Eat) return Act.Eat;
            if (pose == Praise) return Act.Praise;
            if (pose == Bow) return Act.Bow;
            var angry = t >= fight && t - fight < 6;
            var going = c.act == Act.Go || c.act == Act.Charge;
            if (Hypot(c.v[0], c.v[2]) > (going ? 0.1 : 0.2)) return angry && pose == Run ? Act.Charge : Act.Go;
            return angry ? Act.Threat : Act.Sniff;
        }

        /// Raccoon `id` was hit; `large` is how big the rules say it is. It falls from there, and there is a hole where the round went in.
        public void Hit(int id, in Hurt e, double large)
        {
            if (!harm.TryGetValue(id, out var h)) harm[id] = h = new Harm();
            // Going back over the same moment (the incident video) must not make a second hole.
            foreach (var b in h.blows) if (b.t == e.t && b.p.x == e.p.x && b.p.y == e.p.y && b.p.z == e.p.z) return;
            // The rest of the same shotgun shell adds a little each, not the whole kick again.
            var share = h.blows.Count > 0 && h.blows[h.blows.Count - 1].t == e.t ? 0.15 : 1;
            if (share == 1) h.blows.Add(e);
            if (h.blows.Count > 12) h.blows.RemoveAt(0);
            seen.TryGetValue(id, out var c);
            var size = large * Bulk;
            var now = c != null && Abs(c.t - e.t) < 0.4;
            if (now && c.shown.flop != null) Strike(c, e, share);
            if (c != null) c.shown.still = false;
            if (e.part >= Part.Leg0 && !e.dead) h.legs.Add((1 << (e.part - Part.Leg0), e.t));
            if (!e.Round) return;
            var kind = c?.kind ?? id % flocks.Length;
            var it = now ? c.shown : new Shown { root = M4.Scale(size, size, size), who = new Mover(flocks[kind].joints, 1) };
            // One nobody was looking at yet: on the side the round came from, more or less.
            var p = it.root.Inverse * (now ? e.p : new V3(e.dir.x * -0.2, 0.2 * size, e.dir.z * -0.2));
            var bleeds = e.part == Part.Head ? 0.055 : e.part == Part.Body ? 0.075 : e.part == Part.Tail ? 0.042 : 0.045;
            h.wounds.Add(new Wound { p = flocks[kind].SkinAt(it, p, e.part), r = bleeds * (e.by == Blow.Gun ? 1 : 1.35), at = e.t });
            if (h.wounds.Count > Flock.Wounds) h.wounds.RemoveAt(0);
        }

        /// The picture at time `t`. `any`: the call has raccoons; `d` from `i`: `n` numbers, `Stride` for each. Answers how many numbers
        /// of `o` it wrote.
        public int Apply(double t, V3 eye, bool any, double[] d, int i, int n, double[] o)
        {
            this.eye = eye;
            if (!any) harm.Clear();
            else if (t < was - 0.01)
                foreach (var h in harm.Values)
                {
                    h.wounds.RemoveAll(x => !(x.at <= t));
                    h.legs.RemoveAll(x => !(x.at <= t));
                    h.blows.RemoveAll(x => !(x.t <= t));
                }
            was = t;
            pass++;
            closeUps = 0;
            bits.Clear();
            drawn.Clear();
            // The ones that are gone make room first.
            for (var k = i; k < i + n; k += Stride) if (seen.TryGetValue((int)d[k], out var s)) s.pass = pass;
            gone.Clear();
            foreach (var s in seen.Values) if (s.pass != pass) gone.Add(s);
            gone.Sort((p, q) => p.nth - q.nth);
            foreach (var s in gone)
            {
                free[s.kind].Push(s.shown.row);
                seen.Remove(s.id);
            }
            for (var k = i; k + Stride <= i + n; k += Stride) Show(d, k, t);

            o[0] = drawn.Count;
            o[1] = bits.Count;
            o[2] = 0;
            int at = Head, row = Head + drawn.Count * Each;
            foreach (var c in drawn)
            {
                var it = c.shown;
                (o[at], o[at + 1], o[at + 2], o[at + 3], o[at + 4]) = (c.id, c.kind, it.row, it.tier, it.still ? 0 : 1);
                Array.Copy(c.at, 0, o, at + 5, 4);
                o[at + 9] = (int)c.act;
                at += Each;
                if (it.flop != null) o[2]++;
                if (it.still) continue;
                flocks[c.kind].Draw(it, o, row);
                row += Flock.Row;
            }
            foreach (var m in bits) row = m.To(o, row);
            foreach (var it in settled) it.still = true;
            settled.Clear();
            return row;
        }
    }
}
