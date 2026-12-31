// From packages/sim/src/raycastTags.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class RaycastTags
    {
        /// <summary>Whether a point is in (or within `pad` of) a solid's box.</summary>
        public static bool PointInBox(Vec3 p, ILevelGeometryGlass c, double pad) =>
            Math.Abs(p.x - c.center.x) <= c.half.x + pad
            && Math.Abs(p.y - c.center.y) <= c.half.y + pad
            && Math.Abs(p.z - c.center.z) <= c.half.z + pad;
    }
}
