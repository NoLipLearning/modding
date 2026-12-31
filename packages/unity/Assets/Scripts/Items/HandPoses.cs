using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Town;
using static PaidLeave.Items.HandSculpt;

namespace PaidLeave.Items
{
    /// The finger poses the gestures move between (handPoses.ts, gestures.ts).
    public static class HandPoses
    {
        /// Joints in degrees, knuckle first.
        static (double, double, double) C(double a, double b, double d) => Curl(a, b, d);
        static readonly (double, double, double)[] TIGHT = { C(80, 88, 34), C(82, 89, 34), C(84, 89, 34), C(86, 87, 34) };
        /// Thumbs: laid over the curled fingers, relaxed at the side, straight out, along the finger, and against the fingertips.
        static readonly (double, double, double)[] OVER = { (0.5, 0.45, 0.75), (-0.25, 0.55, 0.8), (-0.85, 0.35, 0.35) };
        static readonly (double, double, double)[] EASY = { (0.75, 0.6, 0.3), (0.45, 0.87, 0.2), (0.25, 0.95, 0.18) };
        static readonly (double, double, double)[] OUT = { (0.85, 0.5, 0.12), (0.84, 0.54, -0.02), (0.78, 0.62, -0.12) };
        static readonly (double, double, double)[] ALONG = { (0.45, 0.85, 0.3), (0.12, 0.98, 0.12), (0.02, 1, 0.06) };
        static readonly (double, double, double)[] MEET = { (0.5, 0.5, 0.72), (0.12, 0.72, 0.68), (0.02, 0.9, 0.45) };

        static readonly Table<HandShape> SHAPES = new Table<HandShape>
        {
            // Hanging loose: what a hand looks like on its way in and out.
            ["loose"] = new HandShape { fingers = new[] { C(22, 30, 16), C(28, 36, 18), C(34, 40, 20), C(38, 42, 20) }, spread = new double[] { 0.05, 0.01, -0.03, -0.09 }, thumb = EASY },
            // Open, talking.
            ["open"] = new HandShape { fingers = new[] { C(8, 14, 8), C(13, 18, 10), C(18, 22, 12), C(22, 26, 14) }, spread = new double[] { 0.12, 0.03, -0.06, -0.17 }, thumb = EASY },
            // Flat and firm: a stop sign, a chop.
            ["flat"] = new HandShape { fingers = new[] { C(-3, 4, 2), C(-2, 4, 2), C(-2, 5, 2), C(-1, 6, 3) }, spread = new double[] { 0.02, 0, -0.01, -0.04 }, thumb = ALONG },
            // Fingers wide.
            ["splay"] = new HandShape { fingers = new[] { C(-6, 6, 4), C(-5, 6, 4), C(-5, 8, 4), C(-3, 10, 6) }, spread = new double[] { 0.24, 0.06, -0.1, -0.3 }, thumb = OUT },
            // Bent back flat against something: a door, a chest, a ledge.
            ["press"] = new HandShape { fingers = new[] { C(-10, 10, 6), C(-9, 10, 6), C(-9, 12, 6), C(-8, 14, 8) }, spread = new double[] { 0.15, 0.04, -0.06, -0.2 }, thumb = OUT },
            // Half closed, about to take hold.
            ["reach"] = new HandShape { fingers = new[] { C(24, 26, 14), C(26, 28, 15), C(28, 30, 16), C(32, 34, 18) }, spread = new double[] { 0.1, 0.03, -0.05, -0.15 }, thumb = Ways((0.75, 0.45, 0.5), (0.5, 0.75, 0.42), (0.25, 0.9, 0.35)) },
            // Round a bar: a handle, a wheel, a lid.
            ["hook"] = new HandShape { fingers = new[] { C(58, 72, 34), C(60, 74, 34), C(62, 74, 34), C(64, 72, 34) }, spread = new double[] { 0.03, 0, -0.01, -0.04 }, thumb = Ways((0.6, 0.4, 0.7), (0.05, 0.65, 0.75), (-0.4, 0.6, 0.65)) },
            ["fist"] = new HandShape { fingers = TIGHT, thumb = OVER },
            // A fist gone soft.
            ["soft"] = new HandShape { fingers = new[] { C(58, 70, 34), C(62, 74, 36), C(66, 76, 36), C(70, 74, 36) }, spread = new double[] { 0.02, 0, -0.01, -0.04 }, thumb = Ways((0.6, 0.6, 0.5), (0.2, 0.85, 0.5), (-0.15, 0.95, 0.3)) },
            ["point"] = new HandShape { fingers = new[] { C(0, 5, 3), TIGHT[1], TIGHT[2], TIGHT[3] }, thumb = OVER },
            // Pointing, thumb up and loose: friendlier.
            ["pointSoft"] = new HandShape { fingers = new[] { C(6, 12, 8), C(62, 78, 38), C(68, 80, 38), C(72, 78, 36) }, thumb = EASY },
            // The pointing finger hooked: "come here".
            ["crook"] = new HandShape { fingers = new[] { C(34, 82, 44), TIGHT[1], TIGHT[2], TIGHT[3] }, thumb = OVER },
            ["two"] = new HandShape { fingers = new[] { C(0, 5, 3), C(0, 5, 3), TIGHT[2], TIGHT[3] }, spread = new double[] { 0.13, -0.09, 0, 0 }, thumb = OVER },
            ["three"] = new HandShape { fingers = new[] { C(0, 5, 3), C(0, 5, 3), C(2, 6, 4), TIGHT[3] }, spread = new double[] { 0.16, 0, -0.16, 0 }, thumb = OVER },
            ["thumbUp"] = new HandShape { fingers = new[] { C(76, 96, 50), TIGHT[1], TIGHT[2], TIGHT[3] }, thumb = Ways((0.92, 0.38, 0.05), (1, 0.08, -0.05), (0.98, -0.02, -0.2)) },
            ["ring"] = new HandShape { fingers = new[] { C(46, 58, 30), C(12, 18, 10), C(6, 14, 8), C(2, 12, 8) }, spread = new double[] { 0.26, 0.03, -0.08, -0.2 }, thumb = MEET },
            // A card, a slip or a key between finger and thumb.
            ["pinch"] = new HandShape { fingers = new[] { C(46, 48, 22), C(56, 54, 26), C(64, 62, 30), C(70, 66, 32) }, spread = new double[] { 0.03, 0, -0.02, -0.06 }, thumb = MEET },
            // A pen.
            ["pen"] = new HandShape { fingers = new[] { C(50, 42, 14), C(58, 52, 22), C(70, 72, 34), C(76, 76, 36) }, spread = new double[] { 0.02, 0.01, 0, -0.02 }, thumb = Ways((0.45, 0.6, 0.66), (0.0, 0.85, 0.52), (-0.05, 0.95, 0.3)) },
            // A pad or a book lying on the fingers, thumb on top.
            ["tray"] = new HandShape { fingers = new[] { C(10, 16, 10), C(11, 17, 10), C(12, 18, 10), C(14, 20, 12) }, spread = new double[] { 0.1, 0.03, -0.04, -0.12 }, thumb = Ways((0.7, 0.35, 0.62), (0.25, 0.75, 0.6), (-0.15, 0.95, 0.2)) },
            // Round the shoulder mic, thumb on its button.
            ["mic"] = new HandShape { fingers = new[] { C(50, 54, 26), C(54, 56, 26), C(58, 58, 28), C(62, 60, 28) }, thumb = HandSculpt.HAND_SHAPES["can"].thumb },
            // The same, thumb pressed in.
            ["micPress"] = new HandShape { fingers = new[] { C(54, 58, 28), C(58, 60, 28), C(62, 62, 30), C(66, 64, 30) }, thumb = Ways((0.7, 0.3, 0.65), (0.35, 0.4, 0.85), (-0.4, 0.45, 0.8)) },
        };

        /// Every pose as plain numbers (`HandRig.PackPose`). Shared: copy one before changing it.
        public static readonly Table<double[]> POSES = Packed();
        static Table<double[]> Packed()
        {
            var to = new Table<double[]>();
            foreach (var (k, s) in SHAPES) to[k] = HandRig.PackPose(s);
            return to;
        }
    }
}
