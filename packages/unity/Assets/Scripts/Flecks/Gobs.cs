using System;
using System.Numerics;

namespace PaidLeave
{
    /// Torn lumps of flesh and cloth that fly out of a body, for the eye only (render/lumps.ts throws them with its own dice, and draws the
    /// streaks on the walls). The same steps as there, so they land in the same places; but each looks only at what stands near it, where
    /// the browser goes through everything on the map for every lump, 120 times a second.
    public sealed class Gobs
    {
        public const float Tick = 1 / 120f, Bounce = 0.3f, Slide = 0.45f, Low = 0.006f;
        /// Numbers in one lump as bridge/billows.ts sends it: which one, place, speed, how it is turned, how it spins, its size, its
        /// colour, and 1 if it would stick to a wall.
        public const int Numbers = 20;
        /// What the game's own code is told or asked, seven numbers each: which lump, what, where it is, and the way into the wall (x, z).
        public const int Asks = 7, Wall = 1, Slid = 2;

        struct Gob
        {
            public Vector3 at, v, turn, spin, size, color;
            /// 0 lies still, 1 in the air, 2 slides down a wall, 3 waits to hear what the wall is like.
            public byte now;
            public bool sticky, bounced, within;
            public int due, floor;
            public float stuck;
            public Vector3 n;
        }

        readonly Flecks place;
        Gob[] all = Array.Empty<Gob>();
        float left;
        public int Moving { get; private set; }
        public Gobs(Flecks place) => this.place = place;

        public void Room(int max) => all = new Gob[max];
        public void Clear() { Array.Clear(all, 0, all.Length); (left, Moving) = (0, 0); }

        public void Throw(ReadOnlySpan<float> f, float[] floor)
        {
            ref var g = ref all[(int)f[0]];
            g = new Gob
            {
                at = new(f[1], f[2], f[3]), v = new(f[4], f[5], f[6]), turn = new(f[7], f[8], f[9]), spin = new(f[10], f[11], f[12]),
                size = new(f[13], f[14], f[15]), color = new(f[16], f[17], f[18]), sticky = f[19] > 0, now = 1, floor = place.Level(floor),
            };
            // Somebody shot in a car seat: it passes out of what it starts in freely.
            g.within = place.Within(g.at);
        }

        /// `to`: what the game's own code has to hear, first how many. `one`: only this lump, all of its way (a replay jumped ahead).
        public void Step(float dt, Span<float> to, int one = -1)
        {
            var ticks = 0;
            if (one < 0 && dt > 0)
                // (A hair early rather than a whole step late: sixty pictures a second are two steps each.)
                for (left = MathF.Min(left + dt, 0.1f); left >= Tick - 1e-6f; left -= Tick) ticks++;
            var n = 0;
            Moving = 0;
            for (var i = one < 0 ? 0 : one; i < (one < 0 ? all.Length : one + 1); i++)
            {
                ref var g = ref all[i];
                if (g.now == 0) continue;
                g.due += one >= 0 && dt > 0 ? 720 : ticks;
                var slid = false;
                while (g.due > 0 && g.now is 1 or 2 && g.due > 0) { g.due--; slid |= g.now == 2; Move(ref g); }
                if ((slid || g.now == 3) && (n + 1) * Asks < to.Length)
                {
                    var o = to.Slice(1 + n++ * Asks, Asks);
                    (o[0], o[1], o[2], o[3], o[4], o[5], o[6]) = (i, g.now == 3 ? Wall : Slid, g.at.X, g.at.Y, g.at.Z, -g.n.X, -g.n.Z);
                }
                if (g.now > 0) Moving++; else g.due = 0;
            }
            to[0] = n;
        }

        /// What the wall is like that lump `i` waits at: `sticks` and where it really is there, or not.
        public void Answer(int i, bool sticks, float x, float z)
        {
            ref var g = ref all[i];
            if (g.now != 3) return;
            if (!sticks) { g.now = 1; Off(ref g); return; }
            (g.now, g.at.X, g.at.Z, g.stuck) = (2, x, z, g.at.Y);
        }

        static void Off(ref Gob g)
        {
            if (g.n.X != 0) g.v.X *= -Bounce; else g.v.Z *= -Bounce;
            if (g.bounced) g.v.X = g.v.Z = 0;
            g.bounced = true;
        }

        void Move(ref Gob g)
        {
            var low = place.Floor(g.floor, g.at.X, g.at.Z) + Low;
            if (g.now == 2)
            {
                // (A shelf or a table against the wall stops it.)
                var next = g.at - Vector3.UnitY * Slide * Tick;
                if (place.Within(next)) { g.now = 0; return; }
                g.at = next;
                if (g.at.Y > low && g.stuck - g.at.Y <= 0.25f + g.size.X * 0.35f) return;
                (g.at.Y, g.now) = (MathF.Max(low, g.at.Y), 0);
                return;
            }
            g.v.Y -= 9.8f * Tick;
            var to = g.at + g.v * Tick;
            g.turn += g.spin * Tick;
            if (g.within) { g.at = to; g.within = place.Within(to); }
            else if (place.Stopped(g.at, to, out var hit, out var n))
            {
                // In a corner, off this wall may be into the next: then it stays where it still was free.
                var off = hit + n * (n.Y > 0.5f ? Low : 0.015f);
                if (!place.Within(off)) g.at = off;
                if (n.Y > 0.5f) Land(ref g);
                else if (n.Y < -0.5f) g.v.Y = 0;
                else
                {
                    g.n = n;
                    if (g.sticky && g.at.Y > 0.3f) g.now = 3; else Off(ref g);
                }
                return;
            }
            else g.at = to;
            low = place.Floor(g.floor, g.at.X, g.at.Z) + Low;
            if (g.at.Y > low || g.v.Y >= 0) return;
            g.at.Y = low;
            Land(ref g);
        }

        static void Land(ref Gob g)
        {
            if (g.bounced || g.v.Y >= -1.2f) { g.now = 0; return; }
            g.bounced = true;
            g.v = new(g.v.X * 0.5f, -g.v.Y * Bounce, g.v.Z * 0.5f);
        }

        // ---- What it looks like ----

        public int Count => all.Length;
        /// How lump `i` lies: its three sides, and its colour. False if there is none.
        public bool Lies(int i, out Vector3 at, out Vector3 x, out Vector3 y, out Vector3 z, out Vector3 color)
        {
            ref var g = ref all[i];
            var q = Quaternion.CreateFromAxisAngle(Vector3.UnitX, g.turn.X) * Quaternion.CreateFromAxisAngle(Vector3.UnitY, g.turn.Y) * Quaternion.CreateFromAxisAngle(Vector3.UnitZ, g.turn.Z);
            (at, x, y, z, color) = (g.at, Vector3.Transform(Vector3.UnitX, q) * g.size.X, Vector3.Transform(Vector3.UnitY, q) * g.size.Y, Vector3.Transform(Vector3.UnitZ, q) * g.size.Z, g.color);
            return g.size.X > 0;
        }
        public (Vector3 at, bool moving) Where(int i) => (all[i].at, all[i].now > 0);
    }
}
