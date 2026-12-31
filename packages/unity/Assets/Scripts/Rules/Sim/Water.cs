// From packages/sim/src/water.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Near6
    {
        public double d;
        public double t;
    }

    public static class Water
    {
        /// <summary>
        /// Thrown water, in numbers both the rules and the picture use: a jet is where it leaves the nozzle and
        /// how fast, and it falls the way anything thrown falls. Pure sums, no state, so every co-op player gets
        /// the same water. Nothing here knows about fires or hoses: a burst pipe, a hydrant or a waterfall can
        /// use it as it is. How water looks and runs over the ground is the client's (`client/src/render/water`).
        /// </summary>
        public const double GRAVITY = 9.8;

        /// <summary>Where the water that left the nozzle `t` seconds ago is now.</summary>
        public static Vec3 JetAt(ILoose j, double t) =>
            new Vec3 { x = j.x + j.vx * t, y = j.y + j.vy * t - GRAVITY / 2 * t * t, z = j.z + j.vz * t };

        /// <summary>How long the water is in the air before it comes down to `floor`.</summary>
        public static double JetTime(ILoose j, double floor = 0)
        {
            var up = j.y - floor;
            return (j.vy + Math.Sqrt(Math.Max(0, j.vy * j.vy + 2 * GRAVITY * up))) / GRAVITY;
        }

        /// <summary>Points a nozzle straight along `yaw`, tipped up by `pitch`.</summary>
        public static ILoose JetFrom(Vec3 p, double yaw, double pitch, double speed) =>
            new Loose {
                x = p.x,
                y = p.y,
                z = p.z,
                vx = V8.Sin(yaw) * V8.Cos(pitch) * speed,
                vy = V8.Sin(pitch) * speed,
                vz = V8.Cos(yaw) * V8.Cos(pitch) * speed,
            };

        /// <summary>
        /// The way to hold a nozzle so the water comes down on `to`: the flat way, or `lob` for the high one.
        /// Out of reach, it is held at the angle that throws furthest.
        /// </summary>
        public static ILoose AimJet(Vec3 from, Vec3 to, double speed, bool lob = false)
        {
            var dx = to.x - from.x;
            var dz = to.z - from.z;
            var d = Math.Max(0.01, V8.Hypot(dx, dz));
            var h = to.y - from.y;
            var v2 = speed * speed;
            var root = v2 * v2 - GRAVITY * (GRAVITY * d * d + 2 * h * v2);
            var pitch = root < 0 ? Math.PI / 4 : V8.Atan2(v2 + (lob ? 1 : -1) * Math.Sqrt(root), GRAVITY * d);
            return JetFrom(from, V8.Atan2(dx, dz), pitch, speed);
        }

        /// <summary>How near the water comes to someone standing at `p` (`tall` high) before `until` seconds: metres off its line, and when.</summary>
        public static Near6 JetNear(ILoose j, XZ p, double tall, double until)
        {
            // Level ground speed never changes, so the nearest moment is where the line on the ground passes them.
            var v2 = j.vx * j.vx + j.vz * j.vz;
            var t = v2 < 1e-6 ? 0 : Math.Max(0, Math.Min(until, ((p.x - j.x) * j.vx + (p.z - j.z) * j.vz) / v2));
            var at = JetAt(j, t);
            var over = Math.Max(0, at.y - tall);
            return new Near6 { d = V8.Hypot(at.x - p.x, at.z - p.z, over), t = t };
        }
    }
}
