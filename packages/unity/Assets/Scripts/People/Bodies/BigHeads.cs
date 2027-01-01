using System;
using PaidLeave.Sculpting;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// The caricatures of the powder call as far as others need them (bigHead.ts); the head itself is Sculpt/BigHead.cs.
    public static class BigHeads
    {
        /// Slowly down the head: jaw, cheek, brow, crown. By `BigKind`.
        static readonly double[][] wide =
        {
            null, new[] { 1.62, 1.34, 1.02, 0.86 }, new[] { 1.66, 1.42, 1, 0.84 }, new[] { 0.8, 0.98, 1.3, 1.42 }, new[] { 1.42, 1.52, 1.4, 1.2 },
            new[] { 0.86, 1.14, 1.12, 1.02 }, new[] { 1.18, 1.02, 0.94, 0.9 },
        };
        static readonly double[] deep = { 0, 1.12, 1.08, 1.1, 1.14, 1.02, 1.08 }, tall = { 0, 0.94, 1.02, 1.3, 1.02, 1.12, 1.26 },
            trunk = { 0, 1.12, 1.08, 0.8, 1.12, 0.84, 0.9 }, limbs = { 0, 0.9, 0.78, 0.7, 0.85, 0.72, 0.78 };
        const double HeadK = 1.3, HandK = 1.12;

        /// How the drawn size of a part changes (width and depth, height).
        public static double Scale(BigKind kind, Segment.Kind part)
        {
            switch (part)
            {
                case Segment.Kind.Neck: return HeadK;
                case Segment.Kind.Hand: return HandK;
                case Segment.Kind.Spine:
                case Segment.Kind.Hips: return trunk[(int)kind];
                // The feet stay clown sized.
                case Segment.Kind.Knee: return (1 + limbs[(int)kind]) / 2;
                default: return limbs[(int)kind];
            }
        }

        static readonly double[] at = { 0.035, 0.115, 0.215, 0.33 };
        const double Neck = -0.05;
        static double Ease(double t) => t * t * (3 - 2 * t);
        static double WidthAt(double[] w, double y)
        {
            if (y <= Neck) return 1;
            if (y < at[0]) return 1 + (w[0] - 1) * Ease((y - Neck) / (at[0] - Neck));
            for (var i = 1; i < 4; i++) if (y < at[i]) return w[i - 1] + (w[i] - w[i - 1]) * Ease((y - at[i - 1]) / (at[i] - at[i - 1]));
            return w[3];
        }
        /// Where a spot on or round the everyday head goes on a big one: how its hat gets the same shape.
        public static Vector3 Point(BigKind kind, Vector3 p)
        {
            var k = (int)kind;
            if (p.y > 0.2) p.y = 0.2 + (p.y - 0.2) * tall[k];
            p.x *= WidthAt(wide[k], p.y);
            p.z *= p.y < Neck ? 1 : 1 + (deep[k] - 1) * Math.Min(1, (p.y - Neck) / 0.08);
            return p;
        }
    }
}
