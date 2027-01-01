using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Items.Grips;

namespace PaidLeave.Items
{
    /// The fingers of a hand that holds something (the finger part of grips.ts): they close until they touch what is there, so a thin
    /// handle and a fat cup are both held.
    public static class Fingers
    {
        const double STEP = Math.PI / 180;

        /// How far a point is from the piece of line that starts at (y, z), `len` long, at angle `a`.
        static double Away(double cy, double cz, double y, double z, double a, double len)
        {
            double c = Math.Cos(a), s = Math.Sin(a), t = Math.Max(0, Math.Min(len, (cy - y) * c + (cz - z) * s));
            return Js.Hypot(cy - y - c * t, cz - z - s * t);
        }

        /// Closes joint after joint until each bone lies against the bar. The angle of each bone comes back.
        static double[] Wrap(double r, double y, double z, double[] bones, double thick, double from, int turn, double[] most)
        {
            var (cy, cz) = BarAt(r);
            var a = from;
            var to = new double[bones.Length];
            for (var i = 0; i < bones.Length; i++)
            {
                double bend = 0;
                while (bend < most[i] * STEP && Away(cy, cz, y, z, a + turn * (bend + STEP), bones[i]) >= r + thick) bend += STEP;
                a += turn * bend;
                y += Math.Cos(a) * bones[i];
                z += Math.Sin(a) * bones[i];
                to[i] = a;
            }
            return to;
        }

        static readonly double[] MOST = { 92, 105, 70 }, THUMB_MOST = { 100, 80, 60 };
        static double[] RoundBar(double r)
        {
            var fingers = new (double, double, double)[4];
            for (var f = 0; f < 4; f++)
            {
                var (root, bones, thick) = HandRig.FingerBones(f);
                var a = Wrap(r, root.y, root.z, bones, thick * 0.95, 0, 1, MOST);
                fingers[f] = (a[0], a[1] - a[0], a[2] - a[1]);
            }
            // The thumb comes round the other way, from the heel of the hand, above the first finger.
            var (from, own) = HandRig.ThumbBones();
            // Round something thin it has to pass over the fingertips; round a cup it lies on the cup beside them.
            var thin = Math.Max(0, Math.Min(1, (0.024 - r) / 0.005));
            var lean = new[] { 0.4 + 0.12 * thin, 0.1 + 0.12 * thin, -0.05 - 0.2 * thin };
            var flat = Array.ConvertAll(lean, x => Math.Sqrt(1 - x * x));
            var turned = Wrap(r, from.y, from.z, new[] { own[0] * flat[0], own[1] * flat[1], own[2] * flat[2] }, THUMB_R, 100 * STEP, -1, THUMB_MOST);
            var thumb = new (double, double, double)[3];
            for (var i = 0; i < 3; i++) thumb[i] = (lean[i], Math.Cos(turned[i]) * flat[i], Math.Sin(turned[i]) * flat[i]);
            return HandRig.PackPose(new HandShape { fingers = fingers, spread = new[] { 0.02, 0, -0.01, -0.03 }, thumb = thumb });
        }

        static double[] OnFinger(double thick)
        {
            const double D = STEP;
            var up = Math.Min(0.25, thick / HAND * 11);
            return HandRig.PackPose(new HandShape
            {
                fingers = new[] { (52 * D, 62 * D, 30 * D), (58 * D, 68 * D, 32 * D), (64 * D, 72 * D, 34 * D), (70 * D, 72 * D, 34 * D) },
                thumb = new[] { (0.56 + up, 0.72, 0.36), (0.24 + up, 0.86, 0.44), (-0.1, 0.93, 0.36) },
            });
        }

        static readonly Dictionary<HandHold, double[]> made = new Dictionary<HandHold, double[]>();
        /// The fingers of a grip (a pose for `HandRig`). Shared, not to be changed.
        public static double[] FingersFor(HandHold g)
        {
            if (made.TryGetValue(g, out var p)) return p;
            return made[g] = g.@as switch
            {
                "bar" => RoundBar(Radius(g)),
                "card" => OnFinger(Drawn(g) * g.thick),
                "palm" => HandPoses.POSES["flat"],
                _ => HandPoses.POSES["pen"],
            };
        }

        /// The left hand's, where it has hold too: under something flat they curl up round its sides.
        static readonly HandHold CURLED = new HandHold { @as = "bar", r = 0.06 };
        public static double[] OtherFingers(HandHold g) => FingersFor(g.other?.flat == true ? CURLED : g);
    }
}
