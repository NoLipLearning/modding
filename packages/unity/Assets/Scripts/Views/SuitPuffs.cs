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
        /// What was for lunch, and the pepper that went round in there until it was soup.
        public const int LUNCH = 0x93962a, SOUP = 0x96501c;
        public struct Puff { public V3 from, way; public double range, cone, thick; }
        static readonly Puff[] NONE = { };

        static readonly Stream[] DRY = { };
        /// What comes out of it wet. `floor`: how high the ground is, when they are not on it.
        public static IReadOnlyList<Stream> Wet(string phase, V3 at, double yaw, double size, double? floor = null)
        {
            double fx = Math.Sin(yaw), fz = Math.Cos(yaw), low = floor ?? at.y;
            Stream One(double up, double out0, double turn, double far, double down, double flow, double wide, int color)
            {
                double x = Math.Sin(yaw + turn), z = Math.Cos(yaw + turn);
                var from = new V3(at.x + x * out0 * size, at.y + up * size, at.z + z * out0 * size);
                return new Stream { nozzle = from, eye = from, to = new V3(from.x + x * far * size, from.y - down, from.z + z * far * size), floor = low, flow = flow, wide = wide * size, color = color };
            }
            switch (phase)
            {
                // Out of the fan like a fire hose, all the way to the road.
                case "hurl": return new[] { One(0.74, 0.42, Math.PI, 1.7, 1.07, 1.3, 0.14, LUNCH), One(0.71, 0.42, Math.PI - 0.22, 1.25, 0.95, 1.1, 0.085, SOUP), One(0.76, 0.42, Math.PI + 0.26, 1.35, 0.95, 1.0, 0.075, LUNCH) };
                // Somebody who has an officer's can, out in front of them.
                case "squirt": return new[] { One(1.05, 0.75, 0, 2.6, 0.45, 0.8, 0.035, SOUP) };
                case "rain": return new[] { One(0.5, 0.45, Math.PI, 0.5, 0.9, 0.28, 0.026, LUNCH) };
                case "burst":
                {
                    var all = new Stream[9];
                    for (var i = 0; i < all.Length; i++) all[i] = One(0.8 + 0.3 * (i % 3), 0.3, i * Math.PI * 2 / all.Length, 1.4 + 0.5 * (i % 2), -0.35 + 0.5 * (i % 3), 0.22, i % 3 == 0 ? 0.03 : 0.018, i % 3 == 1 ? LUNCH : SOUP);
                    return all;
                }
                default: return DRY;
            }
        }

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
                case "coughfit": return new[] { One(0.95, 0.45, bx, 0.3, bz, 0.5, 0.6, 0.12) };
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
