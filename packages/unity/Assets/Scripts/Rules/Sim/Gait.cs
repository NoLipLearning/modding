// From packages/sim/src/gait.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>Where someone is in their stride: 0 is the left foot on the ground right under them.</summary>
    public sealed partial class Stride
    {
        public double phase;
        /// <summary>0 standing, 1 a sprint.</summary>
        public double amt;
        /// <summary>The leg they favour.</summary>
        public string limp;
        /// <summary>How unsteady they are, 0 to 1 (unsteady.ts): the hips roll and the feet land wide.</summary>
        public double? loose;
        /// <summary>The arms that don't swing with it: they are doing something else.</summary>
        public string held;
    }

    public static class Gait
    {
        /// <summary>
        /// Walking and running, in numbers both the rules and the picture use. The sim swings the legs (they are
        /// what a shot hits); the client takes that swing out again, plants each foot on the ground in the same
        /// step (client `render/steps.ts`) and bends the leg to it, so what is drawn is what gets hit.
        /// </summary>
        /// <summary>Metres covered by a left and a right step together at `v` metres a second. Short legs take short steps.</summary>
        public static double StrideLength(double v) => 0.32 + 0.36 * Math.Max(0, v);

        /// <summary>The share of a stride each foot is on the ground: well over half walking, a quarter in a sprint.</summary>
        public static double GroundShare(double v) => SharedMath.Clamp(0.7 - 0.11 * v, 0.24, 0.68);

        /// <summary>Radians of stride a second.</summary>
        public static double StrideRate(double v) => 2 * Math.PI * v / StrideLength(v);

        /// <summary>Slower than this is a shuffle, not a walk.</summary>
        public const double WALK_FROM = 0.3;

        /// <summary>Setting off: with the legs together, one foot down and the other half way through its step.</summary>
        public static double SetOff(double phase) => Math.Ceiling(phase / Math.PI) * Math.PI;

        /// <summary>Someone limping walks and runs at this much of the usual speed.</summary>
        public const double LIMP_PACE = 0.8;

        /// <summary>Adds (or, `sign` -1, takes out) a stride's swing: 16 pose angles.</summary>
        public static void Swing(List<double> @out, Stride s, double sign = 1)
        {
            var sn = V8.Sin(s.phase) * s.amt * sign;
            var c = V8.Cos(s.phase) * s.amt * sign;
            var left = s.limp?.Contains("L") == true ? 0.4 : 1;
            var right = s.limp?.Contains("R") == true ? 0.4 : 1;
            @out[12] += sn * 0.9 * left;
            @out[14] -= sn * 0.9 * right;
            // The knee folds while its leg comes forward.
            double Fold(double k) => k * sign > 0 ? k * 1.3 : 0;
            @out[13] += Fold(-c) * left;
            @out[15] += Fold(c) * right;
            if (s.held?.Contains("L") != true) @out[6] -= sn * 0.8;
            if (s.held?.Contains("R") != true) @out[9] += sn * 0.8;
        }

        /// <summary>
        /// Puts a stride into a pose that something else is still laid over (a wound, a gesture): an arm that `over`
        /// moves is that arm's own business and doesn't swing. Notes which on the stride, so it can be taken out again.
        /// </summary>
        public static void StrideUnder(List<double> @out, Stride s, Action over)
        {
            if (s == null)
            {
                over();
                return;
            }
            var legs = new Stride(s) { held = "LR" };
            Swing(@out, legs);
            var arms = @out.Slice(6, 12);
            over();
            // Moved by what is on top, or already up (aiming, hands in the air).
            bool Moved(double i) =>
                Math.Abs(arms.At(i) ?? 0) > 0.7
                || arms.Slice(i, i + 3).Some((v, j) => v != @out.At(6 + i + j));
            var held = (Moved(0) ? "L" : "") + (Moved(3) ? "R" : "");
            if (Js.Truthy(held)) s.held = held;
            Swing(@out, legs, -1);
            Swing(@out, s);
        }

        /// <summary>
        /// What a limp does to the rest of the body, on top of a pose: walking, a dip onto the bad leg and a lean
        /// forward; standing, the weight comes off it. `running` is the stride's phase when on the move.
        /// </summary>
        public static void LimpPose(List<double> @out, string legs, double? running)
        {
            if (!Js.Truthy(legs)) return;
            if (running != null)
            {
                var s = V8.Sin(running.Value);
                if (legs.Contains("L")) @out[0] -= Math.Max(0, -s) * 0.07;
                if (legs.Contains("R")) @out[0] -= Math.Max(0, s) * 0.07;
                @out[2] += 0.18;
                return;
            }
            if (legs.Contains("L"))
            {
                @out[12] -= 0.18;
                @out[13] += 0.38;
            }
            if (legs.Contains("R"))
            {
                @out[14] -= 0.18;
                @out[15] += 0.38;
            }
            @out[0] -= 0.015;
        }

        /// <summary>A shot arm hangs from the shoulder.</summary>
        public static void HangArm(List<double> @out, string side, double k = 1)
        {
            double at = side == "L" ? 6 : 9;
            var to = new List<double> { 0.08, side == "L" ? 0.06 : -0.06, -0.05 };
            to.ForAll((v, j) => @out.Put(at + j, (@out.At(at + j) ?? 0) * (1 - k) + v * k));
        }

        /// <summary>On their feet: not sitting, crouching or lying in the pose they are in.</summary>
        public static bool OnFeet(List<double> pose) => (pose.At(0) ?? 0) > 0.9 && Math.Abs(pose.At(1) ?? 0) < 0.3;

        /// <summary>How big the swing is at `v` metres a second.</summary>
        public static double StrideAmount(double v) => SharedMath.Clamp(0.22 + v * 0.17, 0.25, 1);
    }
}
