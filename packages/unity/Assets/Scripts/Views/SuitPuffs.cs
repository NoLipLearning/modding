using System;
using System.Collections.Generic;
using PaidLeave.Replay;

namespace PaidLeave.Views
{
    /// The pepper that comes out of a blow-up suit, in the call and in its video alike: clouds of the powder kind, which sting nobody.
    public static class SuitPuffs
    {
        /// (Never orange: a bright cloud of it round somebody looks like a fire.)
        public const int INK = 0xa07c4c;
        /// What the big can blows: pepper fog, dull and not flame coloured.
        public const int FOG = 0x8c7654;
        public struct Puff { public V3 from, way; public double range, cone, thick; }
        static readonly Puff[] NONE = { };

        /// `at`: where their feet are; `yaw`: where they face (the fan is at the back); `size`: 2 for a suit for two.
        public static IReadOnlyList<Puff> Of(string phase, V3 at, double yaw, double size)
        {
            double bx = -Math.Sin(yaw), bz = -Math.Cos(yaw);
            Puff One(double up, double back, double wx, double wy, double wz, double range, double cone, double thick) =>
                new Puff { from = new V3(at.x + bx * back * size, at.y + up * size, at.z + bz * back * size), way = new V3(wx, wy, wz), range = range * size, cone = cone, thick = thick };
            switch (phase)
            {
                // (Small: whoever sprays stands right behind it and has to see the next fan.)
                case "fan": return new[] { One(0.95, 0.45, bx, 0.9, bz, 0.55, 0.6, 0.1) };
                case "fly": return new[] { One(0.95, 0.55, bx, -0.1, bz, 1.9, 0.4, 0.4) };
                case "trail": return new[] { One(0.95, 0.5, bx, -0.05, bz, 1.2, 0.35, 0.24) };
                case "shed": case "sag": return new[] { One(0.6, 0, 0, 1, 0, 1, 0.9, 0.14) };
                case "burst":
                {
                    // All of it at once, out to every side.
                    var all = new Puff[6];
                    for (var i = 0; i < 6; i++) { var a = yaw + i * Math.PI / 3; all[i] = One(1, 0, Math.Sin(a), 0.15 + 0.35 * (i % 2), Math.Cos(a), 2, 0.75, 0.34); }
                    return all;
                }
                default: return NONE;
            }
        }
    }
}
