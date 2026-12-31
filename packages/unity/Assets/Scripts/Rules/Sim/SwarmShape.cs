// From packages/sim/src/swarmShape.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class MeetDroneC
    {
        public double x;
        public double y;
        public double z;
        public double kind;
    }

    public static class SwarmShape
    {
        /// <summary>The size of each kind of drone, for rounds going at it: 0 racer, 1 bomber, 2 the big one, 3 a bomb.</summary>
        public const string DRONE_TAG = "drone:";

        public static double DroneIndex(string tag) => tag.Starts(DRONE_TAG) ? Js.Num(tag.Slice(DRONE_TAG.Length)) : -1;

        public static readonly List<double> DRONE_SIZE = new List<double> { 0.65, 1.1, 2.1, 0.4 };

        /// <summary>
        /// How far along a ray it meets a drone, or -1. They are small and quick, so the further off one is the
        /// more room a round gets: a shot that looks right on it should be.
        /// </summary>
        public static double MeetDrone(IMeetDroneC c, Vec3 o, Vec3 rd)
        {
            var dx = c.x - o.x;
            var dy = c.y - o.y;
            var dz = c.z - o.z;
            var t = dx * rd.x + dy * rd.y + dz * rd.z;
            if (t < 0) return -1;
            var r = DRONE_SIZE[(int)c.kind] + Math.Min(1.5, t * 0.02);
            return dx * dx + dy * dy + dz * dz - t * t <= r * r ? t : -1;
        }
    }
}
