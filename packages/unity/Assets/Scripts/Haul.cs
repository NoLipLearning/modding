using System;
using System.Collections.Generic;

namespace PaidLeave
{
    /// An officer hauling a man out of a fight by his arm. No Unity types in here, so the cloud runs and measures this very file
    /// (tools/unity/grip). It draws nothing and decides nothing: the rules say who has whom, where both of them are and when he gets
    /// away. This answers whether the hand can be on him at all, and what the two weights on that one arm do to both bodies.
    ///
    /// He wants back in and throws himself at it every second or so; the officer feels that a moment later and hauls back.
    /// A fixed step on the call's own clock.
    public sealed class Haul
    {
        public const int Out = 12;
        const double Rate = 120;
        const float Dt = 1 / 120f;
        /// Middle to middle: near enough for a hand to close on his arm, and too far to keep it (m).
        const float Near = 1.2f, Far = 1.4f;
        /// He is held this far off, and drawn nearer by this much at the most when he is further (m).
        const float Arms = 1.08f, Him = 0.1f;
        /// Two stretched arms are no longer than this between two bodies: the officer steps in for the rest, so far (m).
        const float Together = 0.86f, Me = 0.46f;
        /// Any nearer and he is held off: nobody hauls with a head in his face (m).
        const float Off = 0.24f;
        /// The hand closes, and opens, in this time (s).
        const float Shut = 0.16f, Open = 0.2f;

        struct Hinge { public float a, v; }
        sealed class Two
        {
            public long n;
            public float dist, ahead, left, k, side, lunge, back;
            public bool on;
            public double next;
            public Hinge hisX, hisY, hisZ, myX, myY, myZ, him, me;
        }
        readonly Dictionary<int, Two> all = new();

        public void Clear() => all.Clear();

        static void Pull(ref Hinge h, float to, float w, float z, float most)
        {
            h.v += (w * w * (to - h.a) - 2 * z * w * h.v) * Dt;
            h.a += h.v * Dt;
            if (h.a > most) { h.a = most; if (h.v > 0) h.v *= -0.15f; }
            else if (h.a < -most) { h.a = -most; if (h.v < 0) h.v *= -0.15f; }
        }

        /// One tick. `held`: the rules say he has him. `dist`: middle to middle (m). `ahead`, `left`: the way from him to the officer,
        /// as he faces (-1 to 1).
        /// `o`: 0 is the hand on him (0 to 1), 1 which of his arms (1 left, -1 right), 2 his trunk (forward, to his left, tipped to
        /// his right), 5 the officer's, 8 how far he is drawn to the officer (or held off) and 9 the officer to him (m), 10 the jerk of it, 11 anything to show.
        public void Step(int who, double t, bool held, float dist, float ahead, float left, float[] o)
        {
            var to = (long)Math.Floor(t * Rate + 1e-6);
            if (!all.TryGetValue(who, out var p) || to < p.n || to > p.n + Rate / 2)
            {
                if (!held) { all.Remove(who); Array.Clear(o, 0, Out); return; }
                all[who] = p = new Two { n = to, dist = dist, ahead = ahead, left = left, side = left < 0 ? -1 : 1, next = t + 0.55 };
            }
            var steps = (int)(to - p.n);
            for (var i = 1; i <= steps; i++)
            {
                var u = (float)i / steps;
                Tick(p, who, (p.n + i) / Rate, held, p.dist + (dist - p.dist) * u, p.ahead + (ahead - p.ahead) * u, p.left + (left - p.left) * u);
            }
            (p.n, p.dist, p.ahead, p.left) = (to, dist, ahead, left);
            o[0] = p.k * p.k * (3 - 2 * p.k);
            o[1] = p.side;
            (o[2], o[3], o[4]) = (p.hisX.a, p.hisY.a, p.hisZ.a);
            (o[5], o[6], o[7]) = (p.myX.a, p.myY.a, p.myZ.a);
            (o[8], o[9], o[10]) = (p.him.a, p.me.a, p.k * (p.lunge - 0.6f * p.back));
            var still = MathF.Abs(p.hisX.a) + MathF.Abs(p.hisY.a) + MathF.Abs(p.hisZ.a) + MathF.Abs(p.myX.a) + MathF.Abs(p.him.a) + p.me.a < 0.01f;
            o[11] = held || p.k > 0 || !still ? 1 : 0;
            if (o[11] == 0) all.Remove(who);
        }

        void Tick(Two p, int who, double t, bool held, float dist, float ahead, float left)
        {
            // Round on the other side of him by now: he lets go, and takes the other arm.
            var wrong = left * p.side < -0.45f;
            if (p.k <= 0 && MathF.Abs(left) > 0.1f) p.side = left < 0 ? -1 : 1;
            var was = p.on;
            p.on = held && !wrong && dist < (p.on ? Far : Near);
            if (was && !p.on)
            {
                // Everything he put into it is suddenly his own: he goes with it, and so does the officer, the other way.
                p.hisX.v += 2.6f * p.k;
                p.myX.v -= 1.5f * p.k;
            }
            p.k = p.on ? MathF.Min(1, p.k + Dt / Shut) : MathF.Max(0, p.k - Dt / Open);
            if (p.on && t >= p.next)
            {
                // Never quite when one expects it, and the same for everybody who watches.
                var n = (long)Math.Round(t * 30) * 7 + who * 13;
                p.next = t + 0.85 + n % 11 * 0.07;
                p.lunge = 1;
            }
            p.lunge = MathF.Max(0, p.lunge - Dt / 0.42f);
            // The officer answers it as it lets off.
            var goal = p.on && p.lunge > 0 && p.lunge < 0.6f ? 1f : 0f;
            p.back += (goal - p.back) * (1 - MathF.Exp(-(goal > 0 ? 16 : 6) * Dt));
            var k = p.k;
            // Straight behind him it is his chest that goes back, beside him it tips him.
            Pull(ref p.hisX, k * ((0.08f + 0.26f * p.lunge) * (1 - 0.7f * MathF.Max(0, ahead)) + 0.12f * ahead * p.back), 11, 0.45f, 0.5f);
            Pull(ref p.hisY, k * p.side * (0.24f - 0.16f * p.lunge + 0.34f * p.back), 11, 0.45f, 0.6f);
            Pull(ref p.hisZ, k * -left * (0.05f + 0.2f * p.back - 0.05f * p.lunge), 11, 0.45f, 0.35f);
            Pull(ref p.myX, k * (-0.12f + 0.24f * p.lunge - 0.24f * p.back), 11, 0.5f, 0.4f);
            Pull(ref p.myY, k * (0.16f * p.back - 0.1f * p.lunge), 11, 0.5f, 0.3f);
            Pull(ref p.myZ, 0, 11, 0.5f, 0.2f);
            var gap = Math.Clamp((dist - Arms) / (Near - Arms), 0, 1);
            Pull(ref p.him, k * (Him * gap - Math.Clamp(Arms - dist, 0, Off) - 0.05f * p.lunge), 12, 0.9f, 0.3f);
            Pull(ref p.me, k * Math.Clamp(dist - p.him.a - Together + 0.04f * p.lunge - 0.04f * p.back, 0, Me), 14, 0.9f, 0.5f);
        }
    }
}
