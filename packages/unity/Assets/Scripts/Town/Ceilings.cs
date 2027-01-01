using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.CompilerServices;
using PaidLeave.Sim;

namespace PaidLeave.Town
{
    public static class Ceilings
    {
        static readonly ConditionalWeakTable<Level, List<Box>> known = new ConditionalWeakTable<Level, List<Box>>();
        /// Half as thick as a slab over a room is taken to be.
        const double HALF = 0.1;

        /// What stands fast in a level, with the ceilings of its rooms. The rules know no ceilings (nobody gets that high), so this is
        /// for the eye only: smoke gathers under them and what flies up comes down again. The same list each time, until the level is another.
        public static List<Box> SolidsOf(Level level) => known.GetValue(level, _ =>
        {
            var all = new List<Box>(SharedInterior.LevelGeometry(level).colliders);
            var inside = level.interior;
            if (inside != null && inside.ceiling)
                all.AddRange(inside.floors.Select(f => f.area).Select(a => new Box
                {
                    center = new Vec3 { x = (a.minX + a.maxX) / 2, y = BuildingDress.CeilingOver(inside, a) + HALF, z = (a.minZ + a.maxZ) / 2 },
                    half = new Vec3 { x = (a.maxX - a.minX) / 2, y = HALF, z = (a.maxZ - a.minZ) / 2 },
                }));
            return all;
        });
    }
}
