// From packages/sim/src/driver/runOff.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DriverRunOff
    {
        /// <summary>Far enough that he is out of the call when he gets there.</summary>
        internal const double AWAY_M = 62;

        /// <summary>Longer round than this, and it is not running away any more.</summary>
        internal const double ROUND = 1.9;

        /// <summary>
        /// Where somebody runs whose call names no place: outdoors, about a street away, as straight away from the
        /// officer as the houses let him. Picked once per suspect, with no dice, so both players see the same run.
        /// Null on the small maps with one scene, where he goes up the road (see `flee` in ai.ts).
        /// </summary>
        public static Vec3 RunOffTo(World world)
        {
            var d = world.driver;
            var level = world.level;
            if (d.runTo != null) return d.runTo;
            if ((level.sites?.Count ?? 0) < 2) return null;
            var o = world.officer.pos;
            var away = V8.Atan2(d.pos.x - o.x, d.pos.z - o.z);
            var b = level.bounds;
            bool Indoors(Vec3 p) =>
                SharedLevel.EveryRoom(level).Exists(
                    r => r.areas.Exists(q => p.x >= q.minX && p.x <= q.maxX && p.z >= q.minZ && p.z <= q.maxZ)
                );
            foreach (var far in new List<double> { AWAY_M, AWAY_M / 2, AWAY_M / 4 })
            {
                for (int k = 0; k < 16; k++)
                {
                    // Straight away first, then a little to each side, and back past the officer last.
                    var a = away + (Js.Truthy((double)k % 2) ? 1 : -1) * Math.Ceiling((double)k / 2) * (Math.PI / 8);
                    var to = new Vec3 { x = d.pos.x + V8.Sin(a) * far, y = 0, z = d.pos.z + V8.Cos(a) * far };
                    if (to.x < b.minX + 3 || to.x > b.maxX - 3 || to.z < b.minZ + 3 || to.z > b.maxZ - 3) continue;
                    var path = Nav.FindPath(level, d.pos, to);
                    var end = path?.FromEnd(1);
                    if (path == null || end == null || SharedMath.Dist2d(end, to) > 4 || Indoors(end)) continue;
                    double @long = 0;
                    path.ForAll((p, i) => @long += SharedMath.Dist2d(Js.Truthy(i) ? path[(int)(i - 1)] : d.pos, p));
                    if (@long > far * ROUND) continue;
                    return d.runTo = end;
                }
            }
            return null;
        }
    }
}
