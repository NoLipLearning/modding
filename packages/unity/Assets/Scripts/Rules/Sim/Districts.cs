// From packages/sim/src/districts.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Districts
    {
        /// <summary>How far into a call dispatch adds its word about the part of town (after the opening lines).</summary>
        public const double DISTRICT_LINE_AT = 22;

        /// <summary>The line dispatch says about where the call landed, or null when the site has no district.</summary>
        public static string DistrictLineFor(Level level, Site site, double seed)
        {
            var d = Js.Truthy(site?.district) ? level.districts?[site.district] : null;
            if (d == null) return null;
            return d.radio[(int)(Modifiers.HashSeed($"district:{Js.Str(seed)}:{site.id}") % d.radio.Count)];
        }

        /// <summary>The line for this tick: once, as the call passes `DISTRICT_LINE_AT`.</summary>
        public static string DistrictLine(Level level, Site site, double seed, double t, double dt)
        {
            if (t < DISTRICT_LINE_AT || t - dt >= DISTRICT_LINE_AT) return null;
            return DistrictLineFor(level, site, seed);
        }
    }
}
