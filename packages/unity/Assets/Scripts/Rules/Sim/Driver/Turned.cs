// From packages/sim/src/driver/turned.ts, changed by hand since: converting it again would undo that (tools/unity/rules-check/README.md)
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DriverTurned
    {
        /// <summary>As near as cuffs can be put on (interactions.ts).</summary>
        internal const double REACH = 1.9;

        /// <summary>On his way from his knees to his chest, and not there yet: he still turns. A man lying down does not spin round.</summary>
        static bool GoingDown(Driver d) => d.state == "prone" && (d.blend.At(1) ?? 0) < 0.6;

        /// <summary>
        /// Which way somebody faces while the cuffs go on, or undefined: his back to whoever has hold of him. People in the street
        /// already turn round for it (streetStop.ts); a suspect went on staring the officer in the face. Only with `WorldOpts.handsOn`.
        /// </summary>
        public static double? TurnedRound(World world)
        {
            var d = world.driver;
            if (world.opts.handsOn != true || d.ragdoll != null || d.state != "kneeling" && d.state != "hands_up" && !GoingDown(d))
                return null;
            double Far(Driver x, Officer o) => V8.Hypot(x.pos.x - o.pos.x, x.pos.z - o.pos.z);
            var o1 = world.officers.Find(
                x => x.alive
                && x.cuffProg > 0
                && Far(d, x) < REACH
                && !Suspects.AllSuspects(world).Exists(s => Far(s, x) < Far(d, x))
            );
            return o1 != null ? V8.Atan2(d.pos.x - o1.pos.x, d.pos.z - o1.pos.z) : (double?)null;
        }
    }
}
