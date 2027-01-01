// From packages/sim/src/tended.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Tended
    {
        /// <summary>How somebody lies there: sprawled, or with their arms in once a medic is a step away from them.</summary>
        public static List<double> LyingPose(World world, string id, Vec3 pos)
        {
            var e = world.ems;
            var near = e?.patient == id && !e.held && e.medics.Exists(
                m => !m.gone
                && !Js.Truthy(m.up)
                && SharedMath.Dist2d(m.pos, pos) < 1.8
            );
            return near ? SkeletonRules.POSES["tended"] : SkeletonRules.POSES["down"];
        }
    }
}
