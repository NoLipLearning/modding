using System;
using PaidLeave.Sim;

namespace PaidLeave.Views
{
    /// Where the punching fist is (camera space).
    public struct FistLook
    {
        /// The wrist's place.
        public double x, y, z;
        /// Wrist turn (radians): roll, yaw, pitch.
        public double rz, ry, rx;
        public bool visible;
        /// A small kick of the camera as the swing goes through (radians); a comfort setting scales it.
        public double roll;
    }

    /// The officer's own fists, seen from the chest camera (handPunch.ts). A pure function of the time since the punch's wind-up
    /// started, so play and the incident video draw the same thing. The house punch is a pitcher's hook.
    public static class HandPunch
    {
        static double Clamp01(double x) => Math.Min(1, Math.Max(0, x));
        static double Ease(double x) => x * x * (3 - 2 * x);
        static double Lerp(double a, double b, double t) => a + (b - a) * t;
        const double SWING = 0.12;
        /// Seconds the whole punch is on screen.
        public static readonly double PUNCH_SHOWN = Fists.PUNCH.windup + SWING + 0.4;

        /// `u`: seconds since the wind-up started. `hand`: "R" or "L".
        public static FistLook Fist(double u, string hand)
        {
            double s = hand == "R" ? 1 : -1, windup = Fists.PUNCH.windup;
            if (u < 0 || u > PUNCH_SHOWN) return new FistLook { y = -1, z = -0.4 };
            // Wind-up: rises from below the frame at its own side, cocked back and out.
            var w = Ease(Clamp01(u / windup));
            if (u < windup)
                return new FistLook
                {
                    x = s * Lerp(0.3, 0.34, w), y = Lerp(-0.6, -0.04, w), z = Lerp(-0.45, -0.42, w),
                    rz = s * Lerp(0.2, 0.9, w), ry = s * Lerp(0, 0.5, w), rx = 0.2, visible = true,
                };
            // The swing: right across the view, a little up, out at arm's length.
            var k = Clamp01((u - windup) / SWING);
            if (k < 1)
            {
                var e = k * k;
                return new FistLook
                {
                    x = s * Lerp(0.34, -0.4, e), y = Lerp(-0.04, 0.02, Math.Sin(k * Math.PI)), z = Lerp(-0.42, -0.55, Math.Sin(k * Math.PI * 0.5)),
                    rz = s * Lerp(0.9, -0.3, e), ry = s * Lerp(0.5, -0.9, e), rx = 0.1, visible = true, roll = -s * 0.05 * Math.Sin(k * Math.PI),
                };
            }
            // Follow-through: carries on past and drops out of view.
            var f = Ease(Clamp01((u - windup - SWING) / 0.4));
            return new FistLook
            {
                x = s * Lerp(-0.4, -0.65, f), y = Lerp(-0.05, -0.7, f), z = Lerp(-0.55, -0.45, f), rz = s * -0.3, ry = s * -0.9, rx = 0.1, visible = f < 0.98,
            };
        }

        /// Both open hands thrust forward and back: `u` seconds since the shove.
        public static (double reach, bool visible) Shove(double u)
        {
            if (u < 0 || u > Fists.SHOVE.cd * 0.6) return (0, false);
            var r = u < 0.12 ? Ease(u / 0.12) : 1 - Ease(Clamp01((u - 0.12) / 0.3));
            return (r, r > 0.01);
        }
    }
}
