using System;
using System.Collections.Generic;
using System.Numerics;

namespace PaidLeave
{
    /// Small things that fly when something is hit: chips, splinters, flakes of paint, broken glass, sparks, dust and blood.
    /// For the eye only: the rules never ask where a chip lies. No Unity types in here, so it is checked without Unity
    /// (tools/unity/flecks). Everything is in the numbers of the rules (left and right swapped back when it is drawn).
    ///
    /// Every throw rolls its own dice from the hit itself and moves in steps of one length, so the same shot throws the same
    /// pieces to the same places on every computer, at any number of pictures a second, live or in the replay.
    public sealed partial class Flecks
    {
        public const float Tick = 1 / 120f;
        /// Pieces that stay lying about, and those of a moment. The oldest make room.
        public const int Pieces = 1400, Puffs = 260, Sparks = 260, Drops = 1200;
        /// What was hit, as bridge/flecks.ts counts them.
        public const int Wall = 0, Wood = 1, Prop = 2, Plant = 3, Ground = 4, Car = 5, Metal = 6, Tyre = 7, Glass = 8;

        struct Piece
        {
            public Vector3 at, v, spin, size, color;
            public Quaternion turn, from, to;
            /// 0 nothing, 1 flying, 2 coming to lie flat, 3 lying there.
            public byte now;
            public byte hits, shape;
            public float age, life, bounce, y0, y1;
            public int floor;
        }
        struct Puff { public Vector3 at, v, color, n; public float age, life, r0, r1, thick, turn, spin, seed, off; }
        struct Spark { public Vector3 at, v; public float age, life, wide; public int floor; }
        /// A drop of blood: how wide, and how large a mark it leaves (0 for none).
        struct Drop { public Vector3 at, v, color; public float age, wide, mark, low; public int floor; }
        struct Box { public Vector3 min, max; }

        readonly Piece[] pieces = new Piece[Pieces];
        readonly Puff[] puffs = new Puff[Puffs];
        readonly Spark[] sparks = new Spark[Sparks];
        readonly Drop[] drops = new Drop[Drops];
        int piece, puff, spark, drop, used;
        float left;
        /// Pieces still moving; clouds and sparks in the air; whether the pieces look different from the last picture.
        public int Moving { get; private set; }
        public int InAir { get; private set; }
        public bool Changed = true;
        public int Count => used;

        // ---- The place ----

        const float Cell = 2;
        Box[] boxes = Array.Empty<Box>();
        readonly Dictionary<(int, int), List<int>> cells = new();
        readonly List<int> wide = new();
        /// Heights round a hit on a hill: where it starts, how far apart, how many a side, then the heights.
        readonly List<float[]> floors = new();

        /// What stands fast here: six numbers for each box, its middle and half sizes.
        public void Place(float[] f)
        {
            boxes = new Box[f.Length / 6];
            cells.Clear();
            wide.Clear();
            for (var i = 0; i < boxes.Length; i++)
            {
                var (mid, half) = (new Vector3(f[i * 6], f[i * 6 + 1], f[i * 6 + 2]), new Vector3(f[i * 6 + 3], f[i * 6 + 4], f[i * 6 + 5]));
                boxes[i] = new Box { min = mid - half, max = mid + half };
                // A little larger, so that whatever is near it needs to look in one cell only.
                int At(float v) => (int)MathF.Floor(v / Cell);
                var (x0, x1, z0, z1) = (At(mid.X - half.X - 0.25f), At(mid.X + half.X + 0.25f), At(mid.Z - half.Z - 0.25f), At(mid.Z + half.Z + 0.25f));
                if ((x1 - x0 + 1L) * (z1 - z0 + 1L) > 900) { wide.Add(i); continue; }
                for (var x = x0; x <= x1; x++)
                    for (var z = z0; z <= z1; z++)
                    {
                        if (!cells.TryGetValue((x, z), out var all)) cells[(x, z)] = all = new List<int>();
                        all.Add(i);
                    }
            }
        }

        public float Floor(int which, float x, float z)
        {
            if (which < 0) return 0;
            var f = floors[which];
            var n = (int)f[3];
            var (u, v) = (Math.Clamp((x - f[0]) / f[2], 0, n - 1.001f), Math.Clamp((z - f[1]) / f[2], 0, n - 1.001f));
            var (i, j) = ((int)u, (int)v);
            (u, v) = (u - i, v - j);
            float H(int a, int b) => f[4 + b * n + a];
            return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v;
        }

        /// The first side of a box on the way from `a` to `b`. What starts inside a box passes out of it freely.
        bool Side(Vector3 a, Vector3 b, ref float t, ref Vector3 n)
        {
            var found = false;
            var d = b - a;
            void Look(int i, ref float t, ref Vector3 n)
            {
                ref var x = ref boxes[i];
                float into = float.NegativeInfinity, out_ = float.PositiveInfinity;
                var face = Vector3.Zero;
                for (var k = 0; k < 3; k++)
                {
                    var (p, q, lo, hi) = k == 0 ? (a.X, d.X, x.min.X, x.max.X) : k == 1 ? (a.Y, d.Y, x.min.Y, x.max.Y) : (a.Z, d.Z, x.min.Z, x.max.Z);
                    if (MathF.Abs(q) < 1e-9f) { if (p <= lo || p >= hi) return; continue; }
                    var (t0, t1) = ((lo - p) / q, (hi - p) / q);
                    if (t0 > t1) (t0, t1) = (t1, t0);
                    if (t0 > into) (into, face) = (t0, (k == 0 ? Vector3.UnitX : k == 1 ? Vector3.UnitY : Vector3.UnitZ) * -MathF.Sign(q));
                    out_ = MathF.Min(out_, t1);
                    if (into >= out_) return;
                }
                if (into < 0 || into > t) return;
                (t, n, found) = (into, face, true);
            }
            foreach (var i in wide) Look(i, ref t, ref n);
            if (cells.TryGetValue(((int)MathF.Floor(a.X / Cell), (int)MathF.Floor(a.Z / Cell)), out var near)) foreach (var i in near) Look(i, ref t, ref n);
            return found;
        }

        /// Out by the nearest side of whatever this place is just inside of: a corner between two things, the edge of a window.
        Vector3 Free(Vector3 p)
        {
            for (var again = 0; again < 3; again++)
            {
                var from = p;
                foreach (var i in wide) Push(ref p, boxes[i]);
                if (cells.TryGetValue(((int)MathF.Floor(p.X / Cell), (int)MathF.Floor(p.Z / Cell)), out var near)) foreach (var i in near) Push(ref p, boxes[i]);
                if (p == from) break;
            }
            return p;

            static void Push(ref Vector3 p, Box x)
            {
                if (p.X <= x.min.X || p.X >= x.max.X || p.Y <= x.min.Y || p.Y >= x.max.Y || p.Z <= x.min.Z || p.Z >= x.max.Z) return;
                var (best, to) = (0.3f, p);
                void Try(float far, Vector3 there) { if (far < best) (best, to) = (far, there); }
                Try(p.X - x.min.X, new(x.min.X - 0.002f, p.Y, p.Z));
                Try(x.max.X - p.X, new(x.max.X + 0.002f, p.Y, p.Z));
                Try(p.Z - x.min.Z, new(p.X, p.Y, x.min.Z - 0.002f));
                Try(x.max.Z - p.Z, new(p.X, p.Y, x.max.Z + 0.002f));
                Try(x.max.Y - p.Y, new(p.X, x.max.Y + 0.002f, p.Z));
                p = to;
            }
        }

        /// For smoke and water (Billows.cs): where the way from `a` to `b` ends, and the side it ends at.
        public bool Stopped(Vector3 a, Vector3 b, out Vector3 at, out Vector3 n)
        {
            var t = 1f;
            n = Vector3.Zero;
            var hit = Side(a, b, ref t, ref n);
            at = a + (b - a) * t;
            return hit;
        }

        /// The same for a long way: a cell at a time, as each knows only what stands in it.
        public bool StoppedFar(Vector3 a, Vector3 b, out Vector3 at, out Vector3 n)
        {
            var d = b - a;
            for (float t = 0; t < 1;)
            {
                // To where the next cell begins, and a hair into it.
                float Next(float p, float q)
                {
                    if (MathF.Abs(q) < 1e-6f) return 1;
                    var c = MathF.Floor((p + q * t) / Cell) + (q > 0 ? 1 : 0);
                    return (c * Cell - p) / q;
                }
                var to = MathF.Min(1, MathF.Max(t, MathF.Min(Next(a.X, d.X), Next(a.Z, d.Z))) + 1e-3f / MathF.Max(1e-3f, d.Length()));
                if (Stopped(a + d * t, a + d * to, out at, out n)) return true;
                t = to;
            }
            (at, n) = (b, Vector3.Zero);
            return false;
        }

        /// Numbers in one thing thrown, as `Flights` takes it: where from, how fast, and how high its middle is when it lies.
        public const int ThrownNumbers = 7, FlightTicks = 90;
        /// Where big things fly that are thrown once (an ambulance's doors): 30 places a second for three seconds, then it lies there. All of the
        /// way at once, so a replay can jump about in it. Fills `to`, for each thing when it came down (s) and then its places.
        public void Flights(ReadOnlySpan<float> thrown, float[] floor, Span<float> to)
        {
            const int wide = 1 + FlightTicks * 3;
            const float step = 1 / 60f;
            var level = Level(floor);
            for (var i = 0; (i + 1) * ThrownNumbers <= thrown.Length; i++)
            {
                var f = thrown.Slice(i * ThrownNumbers, ThrownNumbers);
                var (at, v, low) = (new Vector3(f[0], f[1], f[2]), new Vector3(f[3], f[4], f[5]), f[6]);
                var o = to.Slice(i * wide, wide);
                var (still, hits) = (false, 0);
                o[0] = FlightTicks / 30f;
                for (var k = 0; k < FlightTicks; k++)
                {
                    (o[1 + k * 3], o[2 + k * 3], o[3 + k * 3]) = (at.X, at.Y, at.Z);
                    for (var j = 0; j < 2 && !still; j++)
                    {
                        v.Y -= 9.8f * step;
                        var goes = at + v * step;
                        var hit = StoppedFar(at, goes, out var end, out var n);
                        if (hit) goes = end + n * MathF.Max(0.01f, n.Y > 0.5f ? low : 0.06f);
                        var y = Floor(level, goes.X, goes.Z) + low;
                        if (goes.Y <= y) (hit, goes.Y, n) = (true, y, Vector3.UnitY);
                        // Off a wall it must not be put into the next one.
                        if (hit && StoppedFar(at, goes, out end, out var m)) goes = end + m * 0.01f;
                        at = goes;
                        if (!hit) continue;
                        v = Off(v, n, 0.24f, 0.55f);
                        if (n.Y < 0.5f) continue;
                        // Scraped to a halt after a hop or two.
                        if (++hits < 5 && (v.Y > 0.6f || v.LengthSquared() > 0.3f)) continue;
                        (still, o[0]) = (true, (k * 2 + j + 1) * step);
                    }
                }
            }
        }

        public bool Within(Vector3 p)
        {
            foreach (var i in wide) if (In(boxes[i])) return true;
            if (cells.TryGetValue(((int)MathF.Floor(p.X / Cell), (int)MathF.Floor(p.Z / Cell)), out var near)) foreach (var i in near) if (In(boxes[i])) return true;
            return false;

            bool In(in Box x) => p.X > x.min.X && p.X < x.max.X && p.Y > x.min.Y && p.Y < x.max.Y && p.Z > x.min.Z && p.Z < x.max.Z;
        }

        /// How far something round has to go to be clear of what stands here. Zero where its middle is inside something.
        public Vector3 Held(Vector3 p, float r)
        {
            var off = Vector3.Zero;
            foreach (var i in wide) Look(boxes[i]);
            int At(float v) => (int)MathF.Floor(v / Cell);
            for (var x = At(p.X - r); x <= At(p.X + r); x++)
                for (var z = At(p.Z - r); z <= At(p.Z + r); z++)
                    if (cells.TryGetValue((x, z), out var near)) foreach (var i in near) Look(boxes[i]);
            return off;

            // The one it is deepest in counts; the next step sees to the next.
            void Look(in Box b)
            {
                var d = p - Vector3.Clamp(p, b.min, b.max);
                var l = d.LengthSquared();
                if (l >= r * r || l < 1e-8f) return;
                l = MathF.Sqrt(l);
                d *= (r - l) / l;
                if (d.LengthSquared() > off.LengthSquared()) off = d;
            }
        }

        /// The oldest hills are only asked by pieces that lie still by now.
        public int Level(float[] floor)
        {
            if (floor == null) return -1;
            for (var i = floors.Count - 1; i >= 0 && i > floors.Count - 9; i--) if (floors[i].Length == floor.Length && floors[i][0] == floor[0] && floors[i][1] == floor[1]) return i;
            floors.Add(floor);
            return floors.Count - 1;
        }

        // ---- Pepper spray and powder (render/sprayMist.ts) ----

        /// One soft puff of it: out of the can, to where it belongs in the cone, and then along with the wind as far as there is room.
        struct Mist { public Vector3 from, to, drift, color, n; public float age, life, r0, r1, thick, turn, spin, seed, off; public bool powder; }
        public const int Mists = 640, PerBurst = 26;
        const float Fly = 0.32f, FadeFrom = 0.8f, MistLife = 1.9f;
        readonly Mist[] mists = new Mist[Mists];
        int mist;
        public int Misty { get; private set; }

        /// The dice come from the burst itself, so everybody on the call sees the same cloud, and a wall stops it. `eye`, `way`, `range` and
        /// `cone` are the rules' own; `nozzle` is only where it is drawn from.
        public void Spray(uint seed, Vector3 nozzle, Vector3 eye, Vector3 way, float range, float cone, Vector3 color, float thick, bool powder)
        {
            if (way.LengthSquared() < 1e-9f) return;
            way = Vector3.Normalize(way);
            var d = new Dice(seed);
            var side = Vector3.Normalize(MathF.Abs(way.Y) < 0.99f ? new Vector3(way.Z, 0, -way.X) : Vector3.UnitX);
            var up = Vector3.Cross(side, way);
            // The can is held in front of the eye: round a corner it would spray from the other side of the wall.
            if (Stopped(eye, nozzle, out _, out _)) nozzle = eye;
            for (var i = 0; i < PerBurst; i++)
            {
                var (far, wide, turn) = (range * (0.2f + 0.8f * MathF.Sqrt(d.Roll())), cone * MathF.Sqrt(d.Roll()), d.Roll() * 6.283f);
                var r = MathF.Min(0.12f + far * 0.085f, 0.4f) * (0.8f + d.Roll() * 0.4f);
                // Its soft edge may reach a little past the cone, never the thick of it.
                far = MathF.Min(far, range - r * 0.5f);
                var to = eye + (way * MathF.Cos(wide) + (side * MathF.Cos(turn) + up * MathF.Sin(turn)) * MathF.Sin(wide)) * far;
                var m = new Mist
                {
                    from = nozzle, off = -1, r0 = 0.03f, r1 = r, thick = thick, powder = powder, life = MistLife * (0.8f + 0.2f * d.Roll()),
                    turn = d.Roll() * 6.28f, spin = d.Both() * 0.5f, seed = d.Roll(), color = color * (0.88f + d.Roll() * 0.24f),
                };
                // It ends at the street first: from below it would come up inside whatever stands there.
                const float low = 0.04f;
                var street = to.Y < low && eye.Y > low;
                if (street) to = Vector3.Lerp(eye, to, (eye.Y - low) / (eye.Y - to.Y));
                if (StoppedFar(eye, to, out var hit, out var n))
                {
                    (to, m.n, m.off) = (hit + n * (0.03f + 0.1f * d.Roll()), n, Vector3.Dot(hit, n));
                    // In a corner, off this wall may be into the next: then back the way it came.
                    if (Within(to)) to = hit - Vector3.Normalize(hit - eye) * 0.03f;
                }
                else if (street) (m.n, m.off) = (Vector3.UnitY, 0);
                m.to = to;
                m.drift = new Vector3(0.2f, 0.05f, 0.1f) * (MistLife - Fly);
                if (StoppedFar(to, to + m.drift, out hit, out _)) m.drift = (hit - to) * 0.9f;
                mists[mist++ % Mists] = m;
            }
            Misty = PerBurst;
        }
        public void StepSpray(float dt)
        {
            Squirted(dt);
            if (Misty == 0) return;
            Misty = 0;
            for (var i = 0; i < Mists; i++)
            {
                ref var m = ref mists[i];
                if (m.life <= 0) continue;
                // Powder is on you at once and then settles; spray hangs.
                m.age += m.powder && m.age > Fly ? dt * 2 : dt;
                if (m.age >= m.life) m.life = 0; else Misty++;
            }
        }
        public void ClearSpray() { Array.Clear(mists, 0, Mists); (mist, Misty) = (0, 0); ClearSquirts(); }
        static (Vector3 at, float r, float thick) Hangs(in Mist m)
        {
            var k = MathF.Min(1, m.age / Fly);
            var out_ = 1 - (1 - k) * (1 - k);
            var gone = MathF.Max(0, (m.age - FadeFrom) / (m.life - FadeFrom));
            return (Vector3.Lerp(m.from, m.to, out_) + m.drift * (MathF.Max(0, m.age - Fly) / (MistLife - Fly)), m.r0 + (m.r1 - m.r0) * out_ + 0.05f * MathF.Max(0, m.age - Fly), m.thick * MathF.Min(1, m.age * 20) * (1 - gone));
        }
        /// For the checks: where it all hangs, and how wide.
        public List<Vector4> Hanging()
        {
            var to = new List<Vector4>();
            foreach (var m in mists) if (m.life > 0) { var (at, r, _) = Hangs(m); to.Add(new(at, r)); }
            return to;
        }

        // ---- Rain (render/rain.ts) ----

        public const int RainDrops = 900;
        const float RainHalf = 9, RainHigh = 10, RainFall = 13, RainLong = 0.45f, RainWind = 1.6f, Splash = 0.14f;
        static readonly Vector3[] rains = RainPlaces();
        static Vector3[] RainPlaces()
        {
            var d = new Dice(0x2f6e2b1);
            var to = new Vector3[RainDrops];
            for (var i = 0; i < RainDrops; i++) to[i] = new(d.Roll() * 2 * RainHalf, d.Roll() * RainHigh, d.Roll() * 2 * RainHalf);
            return to;
        }
        float rain = -1;
        /// It rains in this picture; `t`: the clock it falls by.
        public void Rain(float t) => rain = t;
        /// Whether there is anything to draw in the air.
        public bool Airy => InAir > 0 || Misty > 0 || Wet || rain >= 0;

        /// The top of the highest thing that stands here, or `low` if there is none higher.
        public float Top(float x, float z, float low)
        {
            foreach (var i in wide) Look(boxes[i], ref low);
            if (cells.TryGetValue(((int)MathF.Floor(x / Cell), (int)MathF.Floor(z / Cell)), out var near)) foreach (var i in near) Look(boxes[i], ref low);
            return low;
            void Look(in Box b, ref float low) { if (b.max.Y > low && x > b.min.X && x < b.max.X && z > b.min.Z && z < b.max.Z) low = b.max.Y; }
        }

        // ---- Something is hit ----

        /// Dice of its own for every throw (mulberry32, as in the browser's rng).
        struct Dice
        {
            uint a;
            public Dice(uint seed) => a = seed;
            public float Roll()
            {
                unchecked
                {
                    a += 0x6D2B79F5;
                    var t = (a ^ (a >> 15)) * (1 | a);
                    t = (t + (t ^ (t >> 7)) * (61 | t)) ^ t;
                    return ((t ^ (t >> 14)) >> 8) / 16777216f;
                }
            }
            /// From -1 to 1.
            public float Both() => Roll() * 2 - 1;
            public Vector3 Ball() { var (x, y, z) = (Both(), Both(), Both()); return new(x, y, z); }
        }

        /// `colours`: three numbers each, in light. `pane`: the six corners of a window that comes down, or null.
        /// `floor`: heights round about, or null where it is flat. `fly` false: everything lies where it would have ended up.
        public void Hit(uint seed, Vector3 at, Vector3 n, int many, float speed, float size, bool fly, int what, float[] colours, float[] pane, float[] floor)
        {
            var d = new Dice(seed);
            var level = Level(floor);
            var first = piece;
            // A whole window has a lot more pieces in it than the browser could afford.
            var stay = pane != null ? many * 4 : what == Glass ? many * 2 : many;
            for (var i = 0; i < stay; i++) Throw(ref d, at, n, speed, size, what, colours, pane, level, 0);
            if (!fly)
            {
                // Not watched: straight to where it all ends up, by the very same way.
                for (var i = first; i < piece; i++) { ref var p = ref pieces[i % Pieces]; for (var k = 0; k < 1200 && p.now != 3; k++) Move(ref p); }
                Changed = true;
                return;
            }
            // Grit that is gone again before anybody looks for it.
            for (var i = 0; i < many; i++) Throw(ref d, at, n, speed * 1.5f, size * 0.38f, what, colours, pane, level, 0.5f + d.Roll() * 0.7f);
            if (what is Prop or Car or Metal)
                for (var i = 0; i < (what == Metal ? 14 : 10); i++)
                {
                    var away = Out(n * (2 + d.Roll() * 5) + d.Ball() * 2.8f + Vector3.UnitY * d.Roll() * 1.6f, n);
                    sparks[spark++ % Sparks] = new Spark { at = at + n * 0.02f, v = away, life = 0.14f + d.Roll() * d.Roll() * 0.55f, wide = 0.0035f + d.Roll() * 0.004f, floor = level };
                }
            InAir++;
        }

        void Throw(ref Dice d, Vector3 at, Vector3 n, float speed, float size, int what, float[] colours, float[] pane, int level, float life)
        {
            var p = new Piece { now = 1, floor = level, life = life };
            var hard = speed * (0.35f + d.Roll() * 0.9f);
            p.v = n * hard + new Vector3(d.Both() * 0.45f, (d.Roll() - 0.2f) * 0.9f, d.Both() * 0.45f) * speed + Vector3.UnitY * 0.5f;
            var jitter = d.Ball() * 0.025f;
            if (pane != null)
            {
                // It breaks where it stands: each piece starts at its own spot of the window and mostly drops.
                var tri = d.Roll() < 0.5f ? 0 : 9;
                var (u, v) = (d.Roll(), d.Roll());
                if (u + v > 1) (u, v) = (1 - u, 1 - v);
                Vector3 C(int k) => new(pane[tri + k * 3], pane[tri + k * 3 + 1], pane[tri + k * 3 + 2]);
                at = C(0) + (C(1) - C(0)) * u + (C(2) - C(0)) * v;
                p.v = n * (hard * 0.45f) + d.Ball() * 0.5f;
            }
            // Out of the surface, never into it.
            p.at = at + Out(jitter, n) + n * 0.004f;
            p.v = Out(p.v, n);
            p.at = Free(p.at);
            p.at.Y = MathF.Max(p.at.Y, Floor(level, p.at.X, p.at.Z) + 0.012f);
            var s = (0.55f + d.Roll() * 1.35f) * size * 0.027f;
            var flat = what == Glass;
            p.size = what switch
            {
                Glass => new(s * (0.8f + d.Roll() * 0.8f), 0.0022f, s * (0.8f + d.Roll() * 1.1f)),
                Wood => new(s * 0.32f, s * 0.22f, s * (1.3f + d.Roll() * 1.6f)),
                Car or Plant => new(s, s * 0.14f, s * (0.7f + d.Roll() * 0.7f)),
                _ => new(s, s * (0.45f + d.Roll() * 0.4f), s * (0.7f + d.Roll() * 0.6f)),
            };
            p.shape = (byte)(d.Roll() * Shapes.Length);
            p.bounce = flat ? 0.18f + d.Roll() * 0.2f : what == Plant ? 0.05f : what == Tyre ? 0.5f : 0.22f + d.Roll() * 0.25f;
            p.turn = Quaternion.Normalize(new(d.Both(), d.Both(), d.Both(), d.Both() + 0.01f));
            p.spin = d.Ball() * (what == Plant ? 5 : 16);
            var c = Math.Min((int)(d.Roll() * (colours.Length / 3)), colours.Length / 3 - 1) * 3;
            p.color = new Vector3(colours[c], colours[c + 1], colours[c + 2]) * (0.85f + d.Roll() * 0.3f);
            pieces[piece++ % Pieces] = p;
            used = Math.Min(Pieces, used + 1);
            Moving++;
        }

        /// Dust off a surface: a few quick puffs straight out, and a cloud that hangs there and thins away (not when `brief`). `big`: times as wide.
        public void Dust(uint seed, Vector3 at, Vector3 n, int many, Vector3 color, bool brief = false, float big = 1)
        {
            var d = new Dice(seed);
            // Ground to powder it is paler than the thing itself.
            var pale = Vector3.Lerp(color, new Vector3(0.9f), 0.3f);
            for (var i = 0; i < (brief ? many * 2 : many * 3 + 2); i++)
            {
                var quick = i < many * 2;
                var p = new Puff
                {
                    n = n, off = Vector3.Dot(at, n),
                    r0 = 0.025f + d.Roll() * 0.03f, r1 = quick ? 0.12f + d.Roll() * 0.1f : 0.24f + d.Roll() * 0.18f,
                    life = quick ? 0.45f + d.Roll() * 0.5f : 1.1f + d.Roll() * 1.3f, thick = quick ? 0.95f : 0.7f,
                    turn = d.Roll() * 6.28f, spin = d.Both() * 0.7f, seed = d.Roll(), color = pale * (0.9f + d.Roll() * 0.2f),
                };
                (p.r0, p.r1) = (p.r0 * big, p.r1 * big);
                p.at = at + n * 0.05f + d.Ball() * 0.03f;
                p.v = n * (quick ? 1.8f + d.Roll() * 2.6f : 0.5f + d.Roll() * 0.6f) + d.Ball() * (quick ? 0.7f : 0.35f) + Vector3.UnitY * (0.1f + d.Roll() * 0.3f);
                puffs[puff++ % Puffs] = p;
            }
            InAir++;
        }

        /// Blood thrown out of `at`: drops that fall in an arc and stop at the first wall or floor, in a little red mist.
        public void Blood(uint seed, Vector3 at, Vector3 way, int many, float speed, Vector3 color, float[] floor)
        {
            var d = new Dice(seed);
            var level = Level(floor);
            for (var i = 0; i < many; i++)
            {
                var s = speed * (0.3f + d.Roll() * 0.7f);
                // Many small ones and a few fat ones.
                var fat = d.Roll();
                drops[drop++ % Drops] = new Drop
                {
                    at = Free(at + d.Ball() * 0.02f), v = way * s + new Vector3(d.Both(), d.Roll() * 1.7f - 0.3f, d.Both()), color = color * (0.8f + d.Roll() * 0.5f),
                    wide = 0.013f + fat * fat * fat * 0.02f, mark = d.Roll() < 0.45f ? 0.022f + fat * 0.05f : 0, floor = level,
                };
            }
            if (many > 5)
                for (var i = 0; i < (many > 12 ? 6 : 2); i++)
                    puffs[puff++ % Puffs] = new Puff
                    {
                        // It came out of a body, not a wall: nothing to be cut off by.
                        n = Vector3.Zero, off = -1, at = at + d.Ball() * 0.03f, v = way * (0.8f + d.Roll() * speed * 0.5f) + d.Ball() * 0.5f, color = color * 1.5f,
                        r0 = 0.03f + d.Roll() * 0.03f, r1 = 0.14f + d.Roll() * 0.14f, life = 0.3f + d.Roll() * 0.35f, thick = 0.75f, turn = d.Roll() * 6.28f, spin = d.Both(), seed = d.Roll(),
                    };
            InAir++;
        }

        /// What came down since this was last asked, eight numbers each: where, which way that side looks, how large a mark, and
        /// which way along the floor it flew (0 to 2 pi, plus 10 for every metre a second).
        public float[] Landed() { if (landed.Count == 0) return Array.Empty<float>(); var to = landed.ToArray(); landed.Clear(); return to; }
        readonly List<float> landed = new();
        void Land(ref Drop p, Vector3 at, Vector3 n)
        {
            if (p.mark > 0 && landed.Count < 8 * 400)
            {
                var way = MathF.Atan2(p.v.Z, p.v.X);
                landed.AddRange(new[] { at.X, at.Y, at.Z, n.X, n.Y, n.Z, p.mark, (way < 0 ? way + 2 * MathF.PI : way) + 10 * MathF.Floor(MathF.Sqrt(p.v.X * p.v.X + p.v.Z * p.v.Z)) });
            }
            // Something wet that isn't blood: it makes a puddle of its own.
            if (p.mark < 0) Puddled(at, n, -p.mark * 2.4f, p.color);
            p.wide = 0;
        }

        public void Reset()
        {
            Array.Clear(pieces, 0, Pieces);
            Array.Clear(puffs, 0, Puffs);
            Array.Clear(sparks, 0, Sparks);
            Array.Clear(drops, 0, Drops);
            ClearSquirts();
            landed.Clear();
            floors.Clear();
            (piece, puff, spark, drop, used, left, Moving, InAir, Changed) = (0, 0, 0, 0, 0, 0, 0, 0, true);
        }

        // ---- Time goes on ----

        public void Step(float dt)
        {
            if (Moving == 0 && InAir == 0) { left = 0; return; }
            for (left += MathF.Min(dt, 0.25f); left >= Tick; left -= Tick)
            {
                if (Moving > 0)
                {
                    Changed = true;
                    Moving = 0;
                    for (var i = 0; i < used; i++) if (pieces[i].now is 1 or 2) { Move(ref pieces[i]); if (pieces[i].now is 1 or 2) Moving++; }
                }
                InAir = 0;
                for (var i = 0; i < Sparks; i++)
                {
                    ref var s = ref sparks[i];
                    if (s.life <= 0) continue;
                    if ((s.age += Tick) >= s.life) { s.life = 0; continue; }
                    InAir++;
                    s.v.Y -= 9.8f * Tick;
                    s.v *= 1 - 1.6f * Tick;
                    var (to, t, n) = (s.at + s.v * Tick, 1f, Vector3.Zero);
                    if (Side(s.at, to, ref t, ref n)) (to, s.v) = (s.at + (to - s.at) * t + n * 0.004f, Off(s.v, n, 0.5f, 0.8f));
                    if (Floor(s.floor, to.X, to.Z) + 0.005f is var y && to.Y < y) (to.Y, s.v) = (y, Off(s.v, Vector3.UnitY, 0.5f, 0.8f));
                    s.at = to;
                }
                for (var i = 0; i < Drops; i++)
                {
                    ref var p = ref drops[i];
                    if (p.wide <= 0) continue;
                    if ((p.age += Tick) > 4) { p.wide = 0; continue; }
                    InAir++;
                    p.v.Y -= 9.8f * Tick;
                    var (to, t, n) = (p.at + p.v * Tick, 1f, Vector3.Zero);
                    if (Side(p.at, to, ref t, ref n)) { Land(ref p, p.at + (to - p.at) * t, n); continue; }
                    var y = p.floor < 0 ? p.low : Floor(p.floor, to.X, to.Z);
                    if (to.Y < y) { Land(ref p, new(to.X, y, to.Z), Vector3.UnitY); continue; }
                    p.at = to;
                }
                for (var i = 0; i < Puffs; i++)
                {
                    ref var p = ref puffs[i];
                    if (p.life <= 0) continue;
                    if ((p.age += Tick) >= p.life) { p.life = 0; continue; }
                    InAir++;
                    p.v *= 1 - 5.5f * Tick;
                    // Once its push is gone it only hangs, wanders and sinks a little.
                    p.v += new Vector3(MathF.Sin(p.seed * 40 + p.age * 2.1f) * 0.25f, -0.12f, MathF.Cos(p.seed * 70 + p.age * 1.7f) * 0.25f) * Tick;
                    p.at += p.v * Tick;
                    p.turn += p.spin * Tick;
                }
            }
        }

        static Vector3 Out(Vector3 v, Vector3 n) => Vector3.Dot(v, n) is var a && a < 0 ? v - n * (2 * a) : v;
        static Vector3 Off(Vector3 v, Vector3 n, float bounce, float slip)
        {
            var into = Vector3.Dot(v, n);
            return into >= 0 ? v : (v - n * into) * slip - n * (into * bounce);
        }

        const float Lay = 0.09f;
        void Move(ref Piece p)
        {
            p.age += Tick;
            if (p.life > 0 && p.age >= p.life) { p = default; return; }
            if (p.now == 2)
            {
                p.y0 += Tick;
                var k = MathF.Min(1, p.y0 / Lay);
                p.turn = Quaternion.Slerp(p.from, p.to, k);
                p.at.Y += (p.y1 - p.at.Y) * k;
                if (k >= 1) p.now = 3;
                return;
            }
            p.v.Y -= 9.8f * Tick;
            var (to, t, n) = (p.at + p.v * Tick, 1f, Vector3.Zero);
            var hit = Side(p.at, to, ref t, ref n);
            if (hit) to = Free(p.at + (to - p.at) * t + n * 0.002f);
            var y = Floor(p.floor, to.X, to.Z);
            if (to.Y < y + 0.002f) (hit, to, n) = (true, Free(new(to.X, y + 0.002f, to.Z)), Vector3.UnitY);
            p.at = to;
            if (!hit) { p.turn = Quaternion.Normalize(Turned(p.spin * Tick) * p.turn); if (p.age > 8) p.now = 3; return; }
            p.v = Off(p.v, n, p.bounce, 0.62f);
            p.spin *= 0.55f;
            p.hits++;
            if (n.Y < 0.5f || p.v.Y > 0.5f && p.hits < 7) return;
            // It comes to lie on its flat side, turned the way it was.
            var ahead = Vector3.Transform(Vector3.UnitZ, p.turn);
            (p.from, p.to) = (p.turn, Quaternion.CreateFromAxisAngle(Vector3.UnitY, MathF.Atan2(ahead.X, ahead.Z)));
            (p.now, p.y0, p.y1) = (2, 0, to.Y + p.size.Y);
        }

        static Quaternion Turned(Vector3 by)
        {
            var a = by.Length();
            return a < 1e-6f ? Quaternion.Identity : Quaternion.CreateFromAxisAngle(by / a, a);
        }

        // ---- What it looks like ----

        /// Three corners on the flat side (y = -1) and a crooked top.
        static readonly Vector3[][] Shapes =
        {
            new Vector3[] { new(-0.9f, -1, -0.5f), new(0.8f, -1, -0.8f), new(0.1f, -1, 1), new(-0.1f, 1, -0.2f) },
            new Vector3[] { new(-1, -1, 0.2f), new(0.5f, -1, -1), new(0.9f, -1, 0.7f), new(0.4f, 1, 0.1f) },
            new Vector3[] { new(-0.6f, -1, -1), new(1, -1, 0.1f), new(-0.7f, -1, 0.9f), new(-0.3f, 1, 0.3f) },
        };
        static readonly int[] Sides = { 0, 1, 2, 0, 3, 1, 1, 3, 2, 2, 3, 0 };
        /// Numbers to a corner: place, normal, colour. Twelve corners to a piece, three to a triangle.
        public const int PieceNumbers = 10, PieceCorners = 12;
        public float[] PieceMesh = new float[Pieces * PieceCorners * PieceNumbers];

        /// Fills PieceMesh as Unity wants it (left and right swapped); returns how many corners.
        public int DrawPieces()
        {
            var o = 0;
            Span<Vector3> c = stackalloc Vector3[4];
            for (var i = 0; i < used; i++)
            {
                ref var p = ref pieces[i];
                if (p.now == 0) continue;
                // Grit shrinks away instead of blinking out.
                var k = p.life > 0 ? MathF.Min(1, (p.life - p.age) * 5) : 1;
                for (var j = 0; j < 4; j++) { var v = Vector3.Transform(Shapes[p.shape][j] * p.size * k, p.turn) + p.at; c[j] = new(-v.X, v.Y, v.Z); }
                for (var j = 0; j < 12; j += 3)
                {
                    var (a, b, d) = (c[Sides[j]], c[Sides[j + 1]], c[Sides[j + 2]]);
                    var n = Vector3.Normalize(Vector3.Cross(d - a, b - a));
                    // Outwards, whichever way round the corners are.
                    if (Vector3.Dot(n, a + b + d - (c[0] + c[1] + c[2] + c[3]) * 0.75f) < 0) n = -n;
                    else (b, d) = (d, b);
                    Corner(a, n, p.color); Corner(b, n, p.color); Corner(d, n, p.color);
                }
            }
            Changed = false;
            return o / PieceNumbers;

            void Corner(Vector3 at, Vector3 n, Vector3 color)
            {
                var m = PieceMesh;
                (m[o], m[o + 1], m[o + 2], m[o + 3], m[o + 4], m[o + 5]) = (at.X, at.Y, at.Z, n.X, n.Y, n.Z);
                (m[o + 6], m[o + 7], m[o + 8], m[o + 9]) = (color.X, color.Y, color.Z, 1);
                o += PieceNumbers;
            }
        }

        /// What the last but one number says of something wet that isn't blood (Liquid in Cloud.shader).
        static class Liquid { public const float Stream = -2, Drop = -3, Puddle = -4; }
        /// Numbers to a corner: place, colour and how thick, then across, up, seed and size (0 for a spark: it glows by itself, -1 for a drop),
        /// and how far in front of the surface it came from, so that it is not cut off there.
        public const int AirNumbers = 12, AirQuads = Puffs + Sparks + Drops + Mists + RainDrops * 2 + Beads + 12 + Puddles;
        public float[] AirMesh = new float[AirQuads * 4 * AirNumbers];
        readonly (float far, int which)[] order = new (float, int)[Puffs + Mists];

        /// Fills AirMesh, four corners to a puff or spark, the farthest first; returns how many corners. The eye and what is right
        /// and up for it are Unity's.
        public int DrawAir(Vector3 eye, Vector3 right, Vector3 up)
        {
            var o = 0;
            var many = 0;
            var near = Vector4.Zero;
            for (var i = 0; i < Puffs; i++)
                if (puffs[i].life > 0) order[many++] = (-(new Vector3(-puffs[i].at.X, puffs[i].at.Y, puffs[i].at.Z) - eye).LengthSquared(), i);
            for (var i = 0; i < Mists && Misty > 0; i++)
                if (mists[i].life > 0) order[many++] = (-(Hangs(mists[i]).at * new Vector3(-1, 1, 1) - eye).LengthSquared(), Puffs + i);
            Array.Sort(order, 0, many);
            for (var j = 0; j < many; j++)
            {
                if (order[j].which >= Puffs) { Misted(mists[order[j].which - Puffs]); continue; }
                ref var p = ref puffs[order[j].which];
                var u = p.age / p.life;
                // Swells fast, then thins away.
                var r = p.r0 + (p.r1 - p.r0) * (1 - (1 - u) * (1 - u) * (1 - u));
                var thick = p.thick * MathF.Min(1, u * 14) * (1 - u) * (1 - u * 0.4f);
                var (s, c) = (MathF.Sin(p.turn), MathF.Cos(p.turn));
                var (x, y, at) = ((right * c + up * s) * r, (up * c - right * s) * r, new Vector3(-p.at.X, p.at.Y, p.at.Z));
                var n = new Vector3(-p.n.X, p.n.Y, p.n.Z);
                near = new Vector4(Vector3.Dot(p.at, p.n) - p.off, Vector3.Dot(x, n), Vector3.Dot(y, n), 0);
                Quad(at - x - y, at - x + y, at + x + y, at + x - y, p.color, thick, p.seed + p.turn * 0.0001f, r);
            }
            for (var i = 0; i < Sparks; i++)
            {
                ref var p = ref sparks[i];
                if (p.life <= 0) continue;
                var (at, v) = (new Vector3(-p.at.X, p.at.Y, p.at.Z), new Vector3(-p.v.X, p.v.Y, p.v.Z));
                var tail = at - v * MathF.Min(0.022f, p.age);
                var side = Vector3.Cross(v, at - eye);
                if (side.LengthSquared() < 1e-9f) continue;
                side = Vector3.Normalize(side) * p.wide;
                var hot = 1 - p.age / p.life;
                Quad(tail - side, tail + side, at + side, at - side, new Vector3(1, 0.25f + 0.6f * hot, 0.05f + 0.45f * hot * hot) * (1 + 4 * hot), 1, 0, 0);
            }
            for (var i = 0; i < Drops; i++)
            {
                ref var p = ref drops[i];
                if (p.wide <= 0) continue;
                var (at, v) = (new Vector3(-p.at.X, p.at.Y, p.at.Z), new Vector3(-p.v.X, p.v.Y, p.v.Z));
                var side = Vector3.Cross(v, at - eye);
                if (side.LengthSquared() < 1e-9f) continue;
                if (p.mark < 0)
                {
                    // Clear and nearly round: water holds itself together.
                    var half = MathF.Min(p.wide, (at - eye).Length() * 0.02f);
                    var long_ = Vector3.Normalize(v) * half * (1 + MathF.Min(1.1f, v.Length() * 0.22f));
                    side = Vector3.Normalize(side) * half;
                    Quad(at - long_ - side, at - long_ + side, at + long_ + side, at + long_ - side, p.color, 1, i * 0.618f % 1, Liquid.Drop);
                    continue;
                }
                // One that nearly touches the lens stays a drop.
                var wide = MathF.Min(p.wide, (at - eye).Length() * 0.03f);
                side = Vector3.Normalize(side) * wide;
                var fast = v.Length();
                var tail = v / MathF.Max(fast, 0.01f) * (wide + MathF.Min(fast * 0.007f, MathF.Min(wide * 5, fast * p.age)));
                var tip = v / MathF.Max(fast, 0.01f) * wide;
                Quad(at - tail - side, at - tail + side, at + tip + side, at + tip - side, p.color, 1, (tail.Length() + wide) / (2 * wide), -1);
            }
            if (Wet) Squirts();
            if (rain >= 0) Raining(rain);
            rain = -1;
            return o / AirNumbers;

            void Misted(in Mist m)
            {
                var (at, r, thick) = Hangs(m);
                var turn = m.turn + m.spin * m.age;
                var (s, c) = (MathF.Sin(turn), MathF.Cos(turn));
                var (x, y, n) = ((right * c + up * s) * r, (up * c - right * s) * r, new Vector3(-m.n.X, m.n.Y, m.n.Z));
                near = m.off == -1 && m.n == Vector3.Zero ? new Vector4(9, 0, 0, 0) : new Vector4(Vector3.Dot(at, m.n) - m.off, Vector3.Dot(x, n), Vector3.Dot(y, n), 0);
                at.X = -at.X;
                Quad(at - x - y, at - x + y, at + x + y, at + x - y, m.color, thick, m.seed + turn * 0.0001f, r);
            }

            // Lying first, then what flies over it. A rope is drawn a bead at a time; each shares its edge with the next, so there are no gaps.
            void Squirts()
            {
                near = Vector4.Zero;
                foreach (ref var p in puddles.AsSpan())
                {
                    if (p.r <= 0) continue;
                    var (at, n) = (new Vector3(-p.at.X, p.at.Y, p.at.Z), new Vector3(-p.n.X, p.n.Y, p.n.Z));
                    var size = p.r * p.Swell;
                    var x = Vector3.Normalize(MathF.Abs(n.Y) < 0.9f ? Vector3.Cross(n, Vector3.UnitY) : Vector3.Cross(n, new Vector3(p.lie, 0, 1)));
                    var (s, y) = (x * size, Vector3.Cross(n, x) * size * 0.8f);
                    at += n * p.lift;
                    Quad(at - s - y, at - s + y, at + s + y, at + s - y, p.color, MathF.Min(1, (Lies - p.age) / Dries), p.lie + 0.5f, Liquid.Puddle);
                }
                for (var i = 0; i < Beads; i++)
                {
                    ref var a = ref beads[i];
                    if (!a.live) continue;
                    ref var j = ref jets[a.jet];
                    var young = j.on && a.after < 0;
                    // The newest of it still hangs on the nozzle.
                    if (young) Strand(Seen(j.from, j.from, j.seed, 0), Lens(a), 0.45f * j.wide, a.Wide, 0, a.Far, a.seq + 1 - (a.age / Beat), a.seq, a);
                    if (a.seq == 0 || !beads[a.before].live || beads[a.before].seed != a.seed || beads[a.before].seq != a.seq - 1) continue;
                    ref var b = ref beads[a.before];
                    Strand(Lens(a), Lens(b), a.Wide, b.Wide, a.Far, b.Far, a.seq, b.seq, a);
                }

                // The first bit of it goes along with the hand, so that it never comes loose from the can.
                Vector3 Lens(in Bead a) => Seen(a.At, a.from, a.seed, a.age, a.jet);
                Vector3 Seen(Vector3 at, Vector3 from, uint seed, float age, int which = -1)
                {
                    if (which >= 0 && jets[which].seed == seed && age < 0.12f) at += (jets[which].from - from) * (1 - age / 0.12f);
                    return new Vector3(-at.X, at.Y, at.Z);
                }
                // How thick the line is drawn there, square to where it runs: the same for the two pieces that meet.
                Vector3 Square(Vector3 way, Vector3 at, float wide)
                {
                    var side = Vector3.Cross(way, at - eye);
                    // Never a wall of it: whoever runs or turns into their own stream has it right before their eyes.
                    wide = MathF.Min(wide, MathF.Max(0, (at - eye).Length() - 0.2f) * 0.22f);
                    return side.LengthSquared() < 1e-12f ? right * wide : Vector3.Normalize(side) * wide;
                }
                Vector3 Runs(in Bead a)
                {
                    var (p, q) = (Lens(a), Lens(a));
                    if (a.after >= 0 && beads[a.after].live && beads[a.after].seed == a.seed) p = Lens(beads[a.after]);
                    else if (jets[a.jet].on) p = Seen(jets[a.jet].from, jets[a.jet].from, 0, 0);
                    if (a.seq > 0 && beads[a.before].live && beads[a.before].seed == a.seed && beads[a.before].seq == a.seq - 1) q = Lens(beads[a.before]);
                    return q - p;
                }
                void Strand(Vector3 p, Vector3 q, float wp, float wq, float kp, float kq, float up_, float uq, in Bead a)
                {
                    // (Wider than the water: the torn edge and the mist beside it are painted in there.)
                    const float room = 2.2f;
                    var nozzle = uq == a.seq;
                    var (x, y) = (Square(nozzle ? q - p : Runs(a), p, wp * room), Square(Runs(nozzle ? a : beads[a.before]), q, wq * room));
                    var s = a.seed % 97 / 97f;
                    // Its own number along the water, so that what is painted on it flies with it.
                    var color = a.color;
                    Corner(p - x, color, kp, up_, 0, s); Corner(p + x, color, kp, up_, 1, s); Corner(q + y, color, kq, uq, 1, s); Corner(q - y, color, kq, uq, 0, s);
                }
                void Corner(Vector3 at, Vector3 color, float far, float u, float v, float seed)
                {
                    var m = AirMesh;
                    (m[o], m[o + 1], m[o + 2], m[o + 3], m[o + 4], m[o + 5], m[o + 6]) = (at.X, at.Y, at.Z, color.X, color.Y, color.Z, far);
                    (m[o + 7], m[o + 8], m[o + 9], m[o + 10], m[o + 11]) = (u, v, seed, Liquid.Stream, 0);
                    o += AirNumbers;
                }
            }

            // Drops that keep their place in a box that repeats all over the world, so one can walk through them. Each ends at the first
            // roof, car park or street under it, and jumps up there for a moment.
            void Raining(float t)
            {
                static float Wrap(float v, float n) => v - MathF.Floor(v / n) * n;
                var tint = new Vector3(0.11f, 0.16f, 0.24f);
                var me = new Vector3(-eye.X, eye.Y, eye.Z);
                for (var i = 0; i < RainDrops; i++)
                {
                    var p = rains[i];
                    var x = me.X - RainHalf + Wrap(p.X - me.X + t * RainWind, 2 * RainHalf);
                    var z = me.Z - RainHalf + Wrap(p.Z - me.Z, 2 * RainHalf);
                    var y = me.Y - RainHigh / 2 + Wrap(p.Y - me.Y - t * RainFall, RainHigh);
                    var low = Top(x, z, 0);
                    if (y >= low)
                    {
                        var (a, b) = (new Vector3(-x, y, z), new Vector3(-(x - RainLong * (RainWind / RainFall)), y + RainLong, z));
                        var side = Vector3.Cross(b - a, a - eye);
                        if (side.LengthSquared() < 1e-9f) continue;
                        side = Vector3.Normalize(side) * MathF.Max(0.0022f, (a - eye).Length() * 0.0006f);
                        Quad(a - side, a + side, b + side, b - side, tint, 1, 0, 0);
                        continue;
                    }
                    // How long ago it came down, by how far below that it would be by now.
                    var ago = (low - y) / RainFall / Splash;
                    if (ago >= 1 || low > eye.Y - 0.1f) continue;
                    var at = new Vector3(-(x - (low - y) * (RainWind / RainFall)), low + 0.012f + 0.07f * ago * (1 - ago), z);
                    var flat = 0.012f + 0.045f * ago;
                    Quad(at - right * flat - up * 0.006f, at - right * flat + up * 0.006f, at + right * flat + up * 0.006f, at + right * flat - up * 0.006f, tint * (1.6f * (1 - ago)), 1, 0, 0);
                }
            }

            void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 color, float thick, float seed, float r) => Four(a, b, c, d, color, thick, seed, r, 1);
            void Four(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 color, float thick, float seed, float r, float end)
            {
                Corner(a, 0, 0); Corner(b, 0, 1); Corner(c, end, 1); Corner(d, end, 0);
                void Corner(Vector3 at, float u, float v)
                {
                    var m = AirMesh;
                    (m[o], m[o + 1], m[o + 2], m[o + 3], m[o + 4], m[o + 5], m[o + 6]) = (at.X, at.Y, at.Z, color.X, color.Y, color.Z, thick);
                    (m[o + 7], m[o + 8], m[o + 9], m[o + 10]) = (u, v, seed, r);
                    m[o + 11] = near.X + near.Y * (u * 2 - 1) + near.Z * (v * 2 - 1);
                    o += AirNumbers;
                }
            }
        }

        /// For the checks: sparks in the air.
        public int Glowing { get { var n = 0; foreach (var s in sparks) if (s.life > 0) n++; return n; } }
        /// Where every piece is, for the checks: place, and 1 if it lies still.
        public List<(Vector3 at, bool still, bool stays)> All()
        {
            var to = new List<(Vector3, bool, bool)>();
            for (var i = 0; i < used; i++) if (pieces[i].now > 0) to.Add((pieces[i].at, pieces[i].now == 3, pieces[i].life == 0));
            return to;
        }
    }
}
