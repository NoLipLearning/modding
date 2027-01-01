using System;
using static PaidLeave.Sculpting.Sums;

namespace PaidLeave.Sculpting
{
    /// What clothes and things that lie on a body need to know of it (body.ts, bigHead.ts and anatomy.ts).
    public sealed partial class Anatomy
    {
        /// The folds of a judge's gown: the skirt goes on where the trunk's leave off.
        public const int PleatCount = GownFolds;
        public static double PleatAt(double a, double folds) => FoldAt(a, folds);

        /// Where a spot on or round the everyday head goes on a big one: how its hat gets the same shape.
        public static void BigPoint(BigKind kind, ref double x, ref double y, ref double z)
        {
            var s = shapes[(int)kind];
            if (y > 0.2) y = 0.2 + (y - 0.2) * s.tall;
            x *= WidthAt(s, y);
            z *= y < NeckY ? 1 : 1 + (s.deep - 1) * Min(1, (y - NeckY) / 0.08);
        }
    }

    /// How big each part of a body is drawn.
    public static class Chunks
    {
        /// How much wider a build is than the average one.
        public static double Width(string build) => build == "slim" ? 0.9 : build == "heavy" ? 1.06 : build == "stocky" ? 1.12 : 1;

        const double Hand = 2.2 * People.Rig.HandSize;
        static (double w, double h) Plain(Segment.Kind part)
        {
            switch (part)
            {
                case Segment.Kind.Neck: return (2, 2);
                case Segment.Kind.Spine: return (1.36, 0.9);
                case Segment.Kind.Hips: return (1.5, 1);
                case Segment.Kind.Shoulder: return (1.5, 0.72);
                case Segment.Kind.Elbow: return (1.6, 0.72);
                case Segment.Kind.Hand: return (Hand, Hand);
                case Segment.Kind.Thigh: return (1.5, 0.52);
                default: return (1.85, 0.58);
            }
        }
        static readonly double[] trunk = { 1, 1.12, 1.08, 0.8, 1.12, 0.84, 0.9 }, limbs = { 1, 0.9, 0.78, 0.7, 0.85, 0.72, 0.78 };

        /// How much wider (x and z) and taller (y) a part is drawn than it is made: the chunky body, or its big-head caricature.
        public static (double w, double h) Of(Segment.Kind part, BigKind big = BigKind.none)
        {
            var (w, h) = Plain(part);
            if (big == BigKind.none) return (w, h);
            switch (part)
            {
                // Trunks and limbs only get fatter or thinner: how long they are belongs to the skeleton.
                case Segment.Kind.Neck: return (w * 1.3, h * 1.3);
                case Segment.Kind.Hand: return (w * 1.12, h * 1.12);
                case Segment.Kind.Spine:
                case Segment.Kind.Hips: return (w * trunk[(int)big], h);
                case Segment.Kind.Knee: return (w * (1 + limbs[(int)big]) / 2, h);
                default: return (w * limbs[(int)big], h);
            }
        }
    }
}
