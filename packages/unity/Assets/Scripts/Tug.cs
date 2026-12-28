using System;
using System.Collections.Generic;

namespace PaidLeave
{
    /// Two people with hold of the same gun. No Unity types in here, so the cloud runs and measures this very file (tools/unity/grip).
    /// It draws nothing and decides nothing: the rules say how far each of them is ahead (`bar`, 1: the officer has it), when he yanks
    /// and who ends up with it. This answers where the gun goes meanwhile, and what hauling on it does to the two of them.
    ///
    /// The gun is a weight between two springs. A yank and a pull back are knocks to it, and each body hangs on its end of it.
    /// A fixed step on the call's own clock.
    public sealed class Tug
    {
        public const int Out = 16;
        const double Rate = 120;
        const float Dt = 1 / 120f;
        /// His hand is on its way for the last bit of the warning (s), and off it again in this time (s).
        const float Grabs = 0.32f, Lets = 0.22f;

        struct Hinge { public float a, v; }
        struct Yank { public double t; public float side; }
        sealed class Pair
        {
            public long n;
            public float bar, reach, heave, haul;
            /// The gun: towards him, up, to the officer's right (m); tipped to that side, muzzle up, muzzle to that side.
            public Hinge along, up, side, roll, tip, turn;
            /// The two trunks: forward, turned to his own left, tipped to his own right.
            public Hinge hisX, hisY, hisZ, myX, myY, myZ;
            public readonly List<Yank> yanks = new();
        }
        Pair now;

        public void Clear() => now = null;

        /// One of his yanks, to one side or the other (-1, 1: the officer's right).
        public void Yanked(double t, float side) => now?.yanks.Add(new Yank { t = t, side = side });

        static void Pull(ref Hinge h, float to, float w, float z, float most)
        {
            h.v += (w * w * (to - h.a) - 2 * z * w * h.v) * Dt;
            h.a += h.v * Dt;
            if (h.a > most) { h.a = most; if (h.v > 0) h.v *= -0.15f; }
            else if (h.a < -most) { h.a = -most; if (h.v < 0) h.v *= -0.15f; }
        }
        static float Near(float a, float to, float k) => a + (to - a) * (1 - MathF.Exp(-k * Dt));

        /// One tick. `phase`: 0 nobody has hold of anything any more, 1 he goes for it in `left` seconds, 2 both have it.
        /// `o`: 0 the gun towards him, 1 up, 2 to the officer's right (m), 3 tipped that way, 4 muzzle up, 5 muzzle to that side;
        /// 6 his trunk (forward, to his left, tipped to his right), 9 the officer's, 12 are his hands on it (0 to 1), 13 is there anything to show.
        public void Step(double t, int phase, float left, float bar, float[] o)
        {
            var to = (long)Math.Floor(t * Rate + 1e-6);
            if (now == null || to < now.n || to > now.n + Rate / 2)
            {
                if (phase == 0) { now = null; Array.Clear(o, 0, Out); return; }
                now = new Pair { n = to, bar = bar, reach = phase == 2 ? 1 : 0 };
            }
            var p = now;
            var steps = (int)(to - p.n);
            // A tap wins the officer a bit of it all at once: that is him hauling.
            var won = MathF.Max(0, bar - p.bar);
            for (var i = 1; i <= steps; i++) Tick(p, (p.n + i) / Rate, phase, left + (steps - i) * Dt, bar, i == 1 && phase == 2 ? won : 0);
            (p.n, p.bar) = (to, bar);
            p.yanks.RemoveAll(y => y.t < 0 || y.t < t - 0.5);
            (o[0], o[1], o[2], o[3], o[4], o[5]) = (p.along.a, p.up.a, p.side.a, p.roll.a, p.tip.a, p.turn.a);
            (o[6], o[7], o[8]) = (p.hisX.a, p.hisY.a, p.hisZ.a);
            (o[9], o[10], o[11]) = (p.myX.a, p.myY.a, p.myZ.a);
            o[12] = p.reach * p.reach * (3 - 2 * p.reach);
            o[13] = p.reach > 0 || MathF.Abs(p.hisX.a) + MathF.Abs(p.along.a) > 0.01f ? 1 : 0;
            if (phase == 0 && o[13] == 0) now = null;
        }

        void Tick(Pair p, double t, int phase, float left, float bar, float won)
        {
            var on = phase == 2 ? 1f : 0f;
            p.reach = phase == 0 ? MathF.Max(0, p.reach - Dt / Lets) : phase == 2 || left < Grabs ? MathF.Min(1, p.reach + Dt / Grabs) : 0;
            for (var i = 0; i < p.yanks.Count; i++)
            {
                var y = p.yanks[i];
                if (y.t < 0 || t < y.t - 1e-6) continue;
                p.yanks[i] = new Yank { t = -1 };
                p.along.v += 1.5f;
                p.up.v += 0.7f;
                p.side.v += 1.4f * y.side;
                p.roll.v += 8 * y.side;
                p.tip.v += 4.5f;
                p.turn.v += 4 * y.side;
                p.heave = 1;
            }
            if (won > 0.02f)
            {
                p.along.v -= MathF.Min(1.5f, won * 9);
                p.tip.v -= MathF.Min(2.5f, won * 14);
                p.haul = MathF.Min(1, p.haul + won * 6);
            }
            p.heave = Near(p.heave, 0, 5);
            p.haul = Near(p.haul, 0, 6);
            // They never stop wrestling: no two moments alike, but the same ones for everybody who watches.
            var lose = 1 - Math.Clamp(bar, 0, 1);
            float a = (float)(Math.Sin(t * 11.3) + 0.7 * Math.Sin(t * 17.9 + 1)), b = (float)(Math.Sin(t * 8.7 + 2) + 0.7 * Math.Sin(t * 14.1)), c = (float)(Math.Sin(t * 5.3) + 0.6 * Math.Sin(t * 9.7 + 4));
            var hard = on * (0.55f + 0.45f * lose);
            Pull(ref p.along, on * (0.15f * lose - 0.045f) + 0.012f * a * hard, 13, 0.4f, 0.2f);
            Pull(ref p.up, on * 0.035f * lose + 0.012f * b * hard, 13, 0.4f, 0.12f);
            Pull(ref p.side, 0.022f * c * hard, 12, 0.38f, 0.13f);
            Pull(ref p.roll, 0.13f * c * hard, 13, 0.35f, 0.8f);
            Pull(ref p.tip, 0.07f * b * hard, 13, 0.4f, 0.45f);
            Pull(ref p.turn, 0.07f * a * hard, 13, 0.4f, 0.4f);
            // He throws his weight back from it; hauled in, he comes along with it.
            var goes = phase == 1 && left < Grabs ? 0.2f : 0;
            Pull(ref p.hisX, goes + on * (-0.1f - 0.3f * p.heave + 0.4f * p.haul), 11, 0.5f, 0.5f);
            Pull(ref p.hisY, on * (-1.9f * p.side.a - 0.16f * c * hard), 11, 0.5f, 0.45f);
            Pull(ref p.hisZ, on * (1.6f * p.side.a + 0.05f * b * hard), 11, 0.5f, 0.35f);
            Pull(ref p.myX, on * (0.04f + 0.22f * p.heave - 0.26f * p.haul), 11, 0.5f, 0.45f);
            Pull(ref p.myY, on * (1.5f * p.side.a + 0.08f * c * hard) * -1, 11, 0.5f, 0.4f);
            Pull(ref p.myZ, on * -1.1f * p.side.a, 11, 0.5f, 0.3f);
        }
    }
}
