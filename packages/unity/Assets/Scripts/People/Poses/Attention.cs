// Was render/attention.ts.
using System;
using System.Collections.Generic;
using PaidLeave.Sim;

namespace PaidLeave.People
{
    public static class Attention
    {
        // Seconds between blinks, duration of a glance away, nod amplitude (radians).
        static readonly Dictionary<string, (double period, double glance, double nod)> habits = new Dictionary<string, (double, double, double)>
        {
            ["nervous"] = (2.85, 0.64, 0.12),
            ["chief"] = (4.6, 0.17, 0.065),
            ["traveler"] = (4.25, 0.2, 0.047),
            ["stoner"] = (4.8, 0.52, 0.085),
            ["streamer"] = (3.8, 0.52, 0.1),
            ["hurry"] = (3.15, 0.72, 0.08),
            ["over"] = (3.35, 0.18, 0.135),
            ["bored"] = (5.2, 0.85, 0.035),
            ["theater"] = (3.9, 0.32, 0.15),
        };
        static readonly (double period, double glance, double nod) normal = (4.1, 0.28, 0.085);
        static (double period, double glance, double nod) Manner(string personality) =>
            !string.IsNullOrEmpty(personality) && habits.TryGetValue(personality, out var h) ? h : normal;

        /// Which way the eyes are (0, 1, -1; 2 and 3 are the lids in a blink). Clock based, so seeking to the same instant
        /// restores the same expression.
        public static int EyeState(double t, double seed, XZ at, double yaw, XZ target, string personality = null)
        {
            var (period, glance, _) = Manner(personality);
            var offset = unchecked((uint)(int)Js.Imul(seed, 0x9e3779b1)) / 4294967296.0;
            var phase = t + offset * period;
            var p = phase % period;
            if (p < 0.16) return p < 0.045 || p > 0.112 ? 2 : 3;
            double dx = target.x - at.x,
                dz = target.z - at.z;
            if (dx * dx + dz * dz > 100) return 0;
            if (p > 1.1 && p < 1.1 + glance) return Math.Floor(phase / period) % 2 != 0 ? -1 : 1;
            var angle = SharedMath.WrapAngle(V8.Atan2(dx, dz) - yaw);
            return Math.Abs(angle) < 0.21 || Math.Abs(angle) > 1.9 ? 0 : angle > 0 ? 1 : -1;
        }

        public static double ListenNod(double elapsed, string personality = null)
        {
            var p = (elapsed - 0.18) / (personality == "bored" ? 0.72 : 0.46);
            if (p <= 0 || p >= 1) return 0;
            var s = V8.Sin(Math.PI * p);
            return Manner(personality).nod * (s * s);
        }
    }
}
