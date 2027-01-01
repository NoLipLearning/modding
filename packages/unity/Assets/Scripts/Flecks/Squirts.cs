// Written for the C# game: the old one's pepper spray is a cloud.
using System;
using System.Collections.Generic;
using System.Numerics;

namespace PaidLeave
{
    /// Something wet out of a nozzle: a rope of it that sags and snakes, falls apart into drops further out, splashes where it lands, runs off
    /// in drips and leaves a puddle. Pepper spray, and whatever comes out of a blow-up suit.
    public sealed partial class Flecks
    {
        /// Beads of a rope a second, and how fast they go (m/s).
        const float Beat = 1 / 75f, Rush = 11, Fall = 9.8f;
        public const int Beads = 420, Puddles = 90;
        /// How long a puddle lies there, and how long it takes to dry up at the end of that (s).
        public const float Lies = 16, Dries = 4;

        struct Jet
        {
            public Vector3 from, to, color, n;
            /// Where the nozzle was and where it pointed a picture ago: what left in between is spread over the way from there.
            public Vector3 was, aimed;
            public float age, flow, next, wide, floor, off;
            public int seq, last;
            public uint seed;
            /// It lands on somebody, on something, or runs out in the air.
            public byte ends;
            public bool on;
        }
        struct Bead
        {
            public Vector3 from, v, color, n;
            public float age, T, wide, dice;
            public uint seed;
            public int seq, before, after, jet;
            public byte ends;
            public bool live;
            public float floor;
            public Vector3 At => from + v * age - Vector3.UnitY * (0.5f * Fall * age * age);
            public Vector3 Way => v - Vector3.UnitY * (Fall * age);
            /// How far it has come: 0 at the nozzle, 1 where it lands.
            public float Far => MathF.Min(1, age / T);
            /// Pressed out thin; the air gets into it on the way, and it opens up.
            public float Wide => wide * (0.45f + 1.15f * Far);
            /// From here on it is torn into strands, and drops fly beside it.
            public bool Loose => Far > 0.62f + 0.3f * dice;
        }
        struct Puddle
        {
            public Vector3 at, n, color;
            public float r, age, lie, lift, want;
            /// Runs out quickly, dries up slowly.
            public float Swell => MathF.Min(1, 0.45f + age * 2.2f) * MathF.Min(1, (Lies - age) / Dries);
        }
        readonly Jet[] jets = new Jet[12];
        readonly Bead[] beads = new Bead[Beads];
        readonly Puddle[] puddles = new Puddle[Puddles];
        int jet, bead, laid;
        /// Any of it in the air or on the ground.
        public bool Wet { get; private set; }

        /// From `nozzle` to `to`, for `flow` seconds. `ends`: 0 it runs out there, 1 on somebody, who begins `body` metres before that.
        /// `wide`: half as thick as the rope gets. `floor`: how high the ground is there. Gives the number that `Aim` wants.
        public int Squirt(uint seed, Vector3 nozzle, Vector3 eye, Vector3 to, int ends, float body, float flow, float wide, Vector3 color, float floor)
        {
            if (Stopped(eye, nozzle, out _, out _)) nozzle = eye;
            jets[jet % jets.Length] = new Jet { seed = seed, from = nozzle, flow = flow, wide = wide, color = color, floor = floor, on = true };
            Aim(jet, nozzle, to, ends, body);
            ref var j = ref jets[jet % jets.Length];
            (j.was, j.aimed) = (j.from, j.to);
            Wet = true;
            return jet++;
        }
        /// It is still running, and whoever holds it has moved.
        public void Aim(int which, Vector3 nozzle, Vector3 to, int ends, float body)
        {
            if (which < 0 || which < jet - jets.Length) return;
            ref var j = ref jets[which % jets.Length];
            if (!j.on) return;
            var far = (to - nozzle).Length();
            (j.from, j.to, j.ends) = (nozzle, to, (byte)ends);
            if (ends == 1 && far > 0.01f)
            {
                j.n = (nozzle - to) / far;
                j.to = to + j.n * MathF.Min(body, far * 0.6f);
            }
            else
            {
                if (StoppedFar(nozzle, to, out var hit, out var n)) (j.to, j.n, j.ends) = (hit, n, 2);
                // Aimed at the road it ends on the road. (The ground is none of the boxes.)
                if (j.to.Y < j.floor && nozzle.Y > j.floor + 0.05f) (j.to, j.n, j.ends) = (Vector3.Lerp(nozzle, j.to, (nozzle.Y - j.floor) / (nozzle.Y - j.to.Y)), Vector3.UnitY, 2);
            }
        }

        void Squirted(float dt)
        {
            if (!Wet) return;
            dt = MathF.Min(dt, 0.1f);
            Wet = false;
            for (var i = 0; i < puddles.Length; i++)
            {
                ref var p = ref puddles[i];
                if (p.r <= 0) continue;
                if ((p.age += dt) >= Lies) p.r = 0; else Wet = true;
                // It spreads, it doesn't jump.
                p.r += (p.want - p.r) * MathF.Min(1, dt * 7);
            }
            Together();
            for (var i = 0; i < Beads; i++)
            {
                ref var b = ref beads[i];
                if (!b.live) continue;
                b.age += dt;
                if (b.age >= b.T) Arrive(ref b);
                Wet = true;
            }
            for (var i = 0; i < jets.Length; i++)
            {
                ref var j = ref jets[i];
                if (!j.on) continue;
                Wet = true;
                j.age += dt;
                for (; j.next <= j.age && j.next < j.flow; j.next += Beat) Out(ref j, j.age - j.next, i, MathF.Min(1, (j.age - j.next) / MathF.Max(dt, 1e-4f)));
                (j.was, j.aimed) = (j.from, j.to);
                if (j.age >= j.flow) j.on = false;
            }
        }

        /// Two that touch are one.
        void Together()
        {
            for (var i = 0; i < puddles.Length; i++)
            {
                ref var a = ref puddles[i];
                if (a.r <= 0) continue;
                for (var k = i + 1; k < puddles.Length; k++)
                {
                    ref var b = ref puddles[k];
                    if (b.r <= 0 || Vector3.Dot(a.n, b.n) < 0.9f || (a.color - b.color).LengthSquared() > 0.02f || MathF.Abs(Vector3.Dot(a.at - b.at, a.n)) > 0.05f) continue;
                    if ((a.at - b.at).Length() > (a.r + b.r) * 0.62f) continue;
                    var (x, y) = (a.want * a.want, b.want * b.want);
                    a.at = (a.at * x + b.at * y) / (x + y);
                    a.r = MathF.Max(a.r, b.r);
                    a.want = MathF.Min(Most(a.n), MathF.Sqrt(x + y));
                    a.age = MathF.Min(a.age, b.age);
                    b.r = 0;
                }
            }
        }
        static float Most(Vector3 n) => MathF.Abs(n.Y) > 0.9f ? 0.5f : 0.16f;

        /// `back`: how much of a picture ago it left.
        void Out(ref Jet j, float late, int which, float back)
        {
            var d = new Dice(unchecked(j.seed + (uint)j.seq * 7919));
            var start = Vector3.Lerp(j.from, j.was, back);
            var way = Vector3.Lerp(j.to, j.aimed, back) - start;
            var far = MathF.Max(0.05f, way.Length());
            var T = MathF.Max(0.05f, far / Rush);
            // It comes with a cough and ends with a dribble.
            var push = MathF.Min(1, 0.6f + j.next * 7) * (j.next > j.flow - 0.06f ? 0.75f : 1);
            // The hand is never quite still, and a stream shows it: a slow bend. (Anything quicker looks like a bent wire.)
            var t = j.next * 11 + j.seed % 64;
            var snake = new Vector3(MathF.Sin(t), MathF.Sin(t * 1.31f + 2), MathF.Cos(t * 0.87f)) * 0.012f;
            T /= push;
            beads[bead % Beads] = new Bead
            {
                from = start, v = way / T + Vector3.UnitY * (0.5f * Fall * T) + snake * Rush, age = late, T = T, color = j.color, n = j.n,
                wide = j.wide, dice = d.Roll(), seed = j.seed, before = j.last, after = -1, jet = which, seq = j.seq++, ends = j.ends, live = true, floor = j.floor,
            };
            if (j.seq > 1) beads[j.last].after = bead % Beads;
            j.last = bead++ % Beads;
        }

        void Arrive(ref Bead b)
        {
            b.live = false;
            var d = new Dice((uint)(b.seq * 31 + b.seed * 977));
            var (at, v) = (b.At, b.Way);
            if (b.ends == 0)
            {
                // Out of push: it only falls.
                for (var i = 0; i < 2; i++) Fling(at + d.Ball() * b.Wide, v * (0.3f + 0.3f * d.Roll()) + d.Ball() * 0.6f, b.wide * (0.25f + 0.4f * d.Roll()), b.color, b.floor);
                if (b.seq % 3 == 0) Spatter(ref d, at, v * 0.25f, b);
                return;
            }
            var n = b.n;
            at += n * 0.01f;
            // Some of it comes back off, most of it runs down.
            if (b.seq % 2 == 0) Spatter(ref d, at, n * 0.7f, b);
            for (var i = 0; i < 2; i++)
            {
                var back = Vector3.Normalize(v - n * (2 * Vector3.Dot(v, n)) * 0.8f + d.Ball() * 9);
                if (Vector3.Dot(back, n) < 0.1f) back = Vector3.Normalize(back + n * (0.3f - Vector3.Dot(back, n)));
                Fling(at, back * (0.5f + 1.3f * d.Roll()) + Vector3.UnitY * 0.3f, b.wide * (0.14f + 0.3f * d.Roll() * d.Roll()), b.color, b.floor);
            }
            if (b.seq % 3 == 0) Fling(at + d.Ball() * 0.09f + n * 0.05f, n * 0.25f + d.Ball() * 0.12f, b.wide * 0.4f, b.color, b.floor);
            // What runs down somebody is on the ground before you have looked: one puddle round their feet.
            if (b.ends == 1 && b.seq % 2 == 0 && at.Y - b.floor < 2.5f) { var to = at + n * 0.1f + d.Ball() * 0.16f; Puddled(new Vector3(to.X, b.floor, to.Z), Vector3.UnitY, b.wide * 2.6f, b.color); }
            if (b.ends == 2 && b.seq % 3 == 0) Puddled(at, n, b.wide * 2.2f, b.color);
        }

        /// The finest of it hangs there for a moment.
        void Spatter(ref Dice d, Vector3 at, Vector3 v, in Bead b)
        {
            puffs[puff++ % Puffs] = new Puff
            {
                at = at, v = v + d.Ball() * 0.5f, color = Vector3.Lerp(b.color, Vector3.One, 0.25f), r0 = b.wide * 1.2f, r1 = b.wide * (4 + 4 * d.Roll()), life = 0.3f + 0.35f * d.Roll(),
                thick = 0.4f, turn = d.Roll() * 6.28f, spin = d.Both(), seed = d.Roll(), n = Vector3.UnitY, off = -99,
            };
            InAir++;
        }

        /// A drop on its own (Flecks.Step moves it), which grows the puddle it lands in.
        void Fling(Vector3 at, Vector3 v, float wide, Vector3 color, float floor)
        {
            drops[drop++ % Drops] = new Drop { at = at, v = v, color = color, wide = MathF.Max(0.004f, wide), mark = -wide, floor = -1, low = floor };
            InAir++;
        }
        void Puddled(Vector3 at, Vector3 n, float r, Vector3 color)
        {
            for (var i = 0; i < puddles.Length; i++)
            {
                ref var p = ref puddles[i];
                if (p.r <= 0 || p.age > Lies - Dries || (p.at - at).Length() > p.want + 0.09f || Vector3.Dot(p.n, n) < 0.9f || (p.color - color).LengthSquared() > 0.02f) continue;
                // More in the same one: wider, and a little over to where it came down. (Drops next to it run into it, or there would be nothing but dots.)
                p.at += (at - p.at) * 0.03f;
                p.want = MathF.Min(Most(n), MathF.Sqrt(p.want * p.want + r * r * 1.6f));
                p.age = MathF.Min(p.age, 2);
                return;
            }
            puddles[laid % Puddles] = new Puddle { at = at, n = n, r = r * 0.5f, want = r, color = color, lie = (laid * 0.37f) % 1 - 0.5f, lift = 0.008f + laid % 8 * 0.0008f };
            laid++;
            Wet = true;
        }

        /// For the checks: every puddle, and how many beads are on their way.
        public List<(Vector3 at, Vector3 n, float r)> Lying()
        {
            var to = new List<(Vector3, Vector3, float)>();
            foreach (var p in puddles) if (p.r > 0) to.Add((p.at, p.n, p.r));
            return to;
        }
        public List<(Vector3 at, bool loose)> Running()
        {
            var to = new List<(Vector3, bool)>();
            foreach (var b in beads) if (b.live) to.Add((b.At, b.Loose));
            return to;
        }

        void ClearSquirts()
        {
            Array.Clear(jets, 0, jets.Length);
            Array.Clear(beads, 0, Beads);
            Array.Clear(puddles, 0, Puddles);
            Wet = false;
        }
    }
}
