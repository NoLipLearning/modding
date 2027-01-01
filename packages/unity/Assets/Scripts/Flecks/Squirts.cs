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
            public int seq, before;
            public byte ends;
            public bool live;
            public float floor;
            public Vector3 At => from + v * age - Vector3.UnitY * (0.5f * Fall * age * age);
            public Vector3 Way => v - Vector3.UnitY * (Fall * age);
            /// Pressed out thin, and fatter as it slows down.
            public float Wide => wide * (0.55f + 0.75f * MathF.Min(1, age / T));
            public bool Loose => age / T > 0.62f + 0.3f * dice;
        }
        struct Puddle
        {
            public Vector3 at, n, color;
            public float r, age, lie, lift;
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
            else if (StoppedFar(nozzle, to, out var hit, out var n)) (j.to, j.n, j.ends) = (hit, n, 2);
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
            }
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
                for (; j.next <= j.age && j.next < j.flow; j.next += Beat) Out(ref j, j.age - j.next);
                if (j.age >= j.flow) j.on = false;
            }
        }

        void Out(ref Jet j, float late)
        {
            var d = new Dice(unchecked(j.seed + (uint)j.seq * 7919));
            var way = j.to - j.from;
            var far = MathF.Max(0.05f, way.Length());
            var T = MathF.Max(0.05f, far / Rush);
            // It comes with a cough and ends with a dribble.
            var push = MathF.Min(1, 0.6f + j.next * 7) * (j.next > j.flow - 0.06f ? 0.75f : 1);
            // The hand is never quite still, and a rope of water shows it: a slow snake, and every drop a little off.
            var t = j.next * 23 + j.seed % 64;
            var snake = new Vector3(MathF.Sin(t), MathF.Sin(t * 1.31f + 2), MathF.Cos(t * 0.87f)) * 0.022f + d.Ball() * 0.016f;
            T /= push;
            beads[bead % Beads] = new Bead
            {
                from = j.from, v = way / T + Vector3.UnitY * (0.5f * Fall * T) + snake * Rush, age = late, T = T, color = j.color * (0.9f + 0.2f * d.Roll()), n = j.n,
                wide = j.wide * (0.85f + 0.3f * d.Roll()), dice = d.Roll(), seed = j.seed, before = j.last, seq = j.seq++, ends = j.ends, live = true, floor = j.floor,
            };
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
                Fling(at, v * (0.45f + 0.2f * b.dice) + d.Ball() * 0.35f, b.Wide * 0.75f, b.color, b.floor);
                return;
            }
            var n = b.n;
            at += n * 0.01f;
            // Some of it comes back off, most of it runs down.
            for (var i = b.seq % 2; i < 2; i++)
            {
                var back = Vector3.Normalize(v - n * (2 * Vector3.Dot(v, n)) * 0.8f + d.Ball() * 9);
                if (Vector3.Dot(back, n) < 0.1f) back = Vector3.Normalize(back + n * (0.3f - Vector3.Dot(back, n)));
                Fling(at, back * (0.5f + 1.3f * d.Roll()) + Vector3.UnitY * 0.3f, b.wide * (0.3f + 0.35f * d.Roll()), b.color, b.floor);
            }
            if (b.seq % 3 == 0) Fling(at + d.Ball() * 0.09f + n * 0.05f, n * 0.25f + d.Ball() * 0.12f, b.wide * 0.6f, b.color, b.floor);
            // What runs down somebody is on the ground before you have looked: one puddle round their feet.
            if (b.ends == 1 && b.seq % 2 == 0 && at.Y - b.floor < 2.5f) { var to = at + n * 0.1f + d.Ball() * 0.16f; Puddled(new Vector3(to.X, b.floor, to.Z), Vector3.UnitY, b.wide * 2.6f, b.color); }
            if (b.ends == 2 && b.seq % 3 == 0) Puddled(at, n, b.wide * 2.2f, b.color);
        }

        /// A drop on its own (Flecks.Step moves it), which grows the puddle it lands in.
        void Fling(Vector3 at, Vector3 v, float wide, Vector3 color, float floor)
        {
            drops[drop++ % Drops] = new Drop { at = at, v = v, color = color, wide = MathF.Max(0.004f, wide), mark = -wide, floor = -1, low = floor };
            InAir++;
        }
        void Puddled(Vector3 at, Vector3 n, float r, Vector3 color)
        {
            // A puddle is darker than what falls in it.
            color *= 0.55f;
            for (var i = 0; i < puddles.Length; i++)
            {
                ref var p = ref puddles[i];
                if (p.r <= 0 || p.age > Lies - Dries || (p.at - at).Length() > p.r + 0.11f || Vector3.Dot(p.n, n) < 0.9f || (p.color - color).LengthSquared() > 0.02f) continue;
                // More in the same one: wider, and a little over to where it came down. (Drops next to it run into it, or there would be nothing but dots.)
                var most = MathF.Abs(n.Y) > 0.9f ? 0.42f : 0.16f;
                p.at += (at - p.at) * 0.04f;
                p.r = MathF.Min(most, MathF.Sqrt(p.r * p.r + r * r * 1.6f));
                p.age = MathF.Min(p.age, 2);
                return;
            }
            puddles[laid % Puddles] = new Puddle { at = at, n = n, r = r, color = color, lie = (laid * 0.37f) % 1 - 0.5f, lift = 0.008f + laid % 8 * 0.0008f };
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
