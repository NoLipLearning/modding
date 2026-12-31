using System;
using static PaidLeave.Sculpting.Sums;

namespace PaidLeave.Sculpting
{
    /// The caricature somebody turns into through the powder: their own head pulled out of shape (bigHead.ts).
    public sealed partial class Anatomy
    {
        sealed class Shape
        {
            /// How wide at the jaw, the cheeks, the brow and the crown, against the everyday head.
            public double[] wide;
            public double deep, tall, noseLen, noseR, noseDrop, noseWide, chinDown, chinOut, chinR, jowl, ears, ridge;
        }
        static readonly Shape[] shapes =
        {
            null,
            new() { wide = new[] { 1.62, 1.34, 1.02, 0.86 }, deep = 1.12, tall = 0.94, noseLen = 0.055, noseR = 0.034, noseDrop = 0.024, noseWide = 0.026,
                chinDown = 0.0, chinOut = 0.03, chinR = 0.062, jowl = 0.03, ears = 0.8, ridge = 0.026 }, // brick
            new() { wide = new[] { 1.66, 1.42, 1, 0.84 }, deep = 1.08, tall = 1.02, noseLen = 0.06, noseR = 0.03, noseDrop = 0.045, noseWide = 0.012,
                chinDown = -0.01, chinOut = 0, chinR = 0.03, jowl = 0.055, ears = 1.1, ridge = 0.012 }, // pear
            new() { wide = new[] { 0.8, 0.98, 1.3, 1.42 }, deep = 1.1, tall = 1.3, noseLen = 0.05, noseR = 0.018, noseDrop = 0.012, noseWide = 0,
                chinDown = -0.012, chinOut = 0, chinR = 0.022, jowl = 0, ears = 1.7, ridge = 0 }, // egg
            new() { wide = new[] { 1.42, 1.52, 1.4, 1.2 }, deep = 1.14, tall = 1.02, noseLen = 0.022, noseR = 0.026, noseDrop = 0.004, noseWide = 0.004,
                chinDown = -0.006, chinOut = 0.012, chinR = 0.034, jowl = 0.034, ears = 0.75, ridge = 0 }, // moon
            new() { wide = new[] { 0.86, 1.14, 1.12, 1.02 }, deep = 1.02, tall = 1.12, noseLen = 0.085, noseR = 0.02, noseDrop = 0.052, noseWide = 0.004,
                chinDown = 0.034, chinOut = 0.052, chinR = 0.026, jowl = 0, ears = 1.15, ridge = 0.006 }, // spade
            new() { wide = new[] { 1.18, 1.02, 0.94, 0.9 }, deep = 1.08, tall = 1.26, noseLen = 0.07, noseR = 0.026, noseDrop = 0.036, noseWide = 0.016,
                chinDown = 0.034, chinOut = 0.022, chinR = 0.052, jowl = 0, ears = 1.6, ridge = 0.016 }, // horse
        };

        /// The heights the four widths belong to; below `NeckY` everything is as on the everyday head.
        static readonly double[] widthsAt = { 0.035, 0.115, 0.215, 0.33 };
        const double NeckY = -0.05;
        static double Ease(double t) => t * t * (3 - 2 * t);
        static double WidthAt(Shape s, double y)
        {
            var w = s.wide;
            var at = widthsAt;
            if (y <= NeckY) return 1;
            if (y < at[0]) return 1 + (w[0] - 1) * Ease((y - NeckY) / (at[0] - NeckY));
            for (int i = 1; i < 4; i++)
                if (y < at[i]) return w[i - 1] + (w[i] - w[i - 1]) * Ease((y - at[i - 1]) / (at[i] - at[i - 1]));
            return w[3];
        }

        double BigHead(double x, double y, double z, Variant v)
        {
            var s = shapes[(int)v.big];
            bool hairy = v.hair != HairStyle.bald || v.beard;
            double w = WidthAt(s, y);
            double up = y > 0.2 ? 0.2 + (y - 0.2) / s.tall : y;
            double dz = y < NeckY ? 1 : 1 + (s.deep - 1) * Min(1, (y - NeckY) / 0.08);
            double k = Min(Min(1, w), Min(s.tall, dz));
            double d = Head(x / w, up + 1.65, z / dz, v) * k;
            int own = slot;
            over *= k;
            skin *= k;
            double ax = Abs(x);
            if (d > 0.14) return d;
            if (hairy && (own == Slot.Hair || own == Slot.HairDim))
            {
                double turn = Math.Atan2(x, y < 0.12 ? z + 0.12 : z);
                double strand = 0.0042 * Math.Sin(turn * 21 + Math.Sin(y * 34) * 1.3) * Min(1, Hypot(x, z) / 0.06);
                d += strand;
                over += strand;
            }

            // Skin that grows out of the head: jowls, chin, brow ridge, eyeballs behind the lids, ears.
            double front = 0.1 * s.deep;
            double grown = Cone(ax, y, z, 0, 0.03, front - 0.035, 0, 0.022 - s.chinDown, front - 0.03 + s.chinOut, s.chinR, s.chinR * 0.9);
            if (s.jowl != 0) grown = Smin(grown, Ell(ax, y, z, 0.098 * s.wide[0], 0.045, 0.055, 0.045, 0.05 + s.jowl * 0.4, 0.06), 0.03);
            if (s.ridge != 0) grown = Smin(grown, Cone(ax, y, z, 0.012, 0.226, front + 0.03, 0.088, 0.232, front + 0.004, s.ridge, s.ridge * 0.8), 0.02);
            grown = Smin(grown, Ell(ax, y, z, 0.061, 0.183, front + 0.006, 0.046, 0.043, 0.042), 0.012);
            double ex = 0.122 * WidthAt(s, 0.16);
            double e = s.ears;
            double ear = Max(
                Ell(ax, y, z, ex, 0.165, -0.012, 0.026 + 0.012 * e, 0.052 * e, 0.034 * e),
                -Ell(ax, y, z, ex + 0.02, 0.168, 0.026 * e, 0.018 * e, 0.032 * e, 0.024 * e));
            grown = Smin(grown, ear, 0.01);
            skin = Min(skin, grown);
            if (own == Slot.Hair || own == Slot.HairDim || own == Slot.Hat)
            {
                if (grown < d)
                {
                    d = grown;
                    own = Slot.Skin;
                }
            }
            else d = Smin(d, grown, 0.022);

            double nz = front + 0.036;
            double nose = Cone(ax, y, z, 0, 0.188, nz - 0.022, 0, 0.142 - s.noseDrop * 0.4, nz + s.noseLen * 0.75, s.noseR * 0.5, s.noseR * 0.85);
            nose = Smin(nose, Sph(ax, y, z, 0, 0.136 - s.noseDrop, nz + s.noseLen * 0.8, s.noseR), 0.022);
            nose = Smin(nose, Sph(ax, y, z, s.noseR * 0.7 + s.noseWide, 0.128 - s.noseDrop * 0.7, nz + s.noseLen * 0.45, s.noseR * 0.62), 0.014);
            if (nose < d)
            {
                d = nose;
                own = Slot.Nose;
            }
            slot = own;
            return d;
        }
    }
}
