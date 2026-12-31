// From packages/sim/src/brain/memory.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class BrainMemory
    {
        /// <summary>How many things a person remembers noticing.</summary>
        public const double MEMORY_KEEP = 12;

        /// <summary>The person notices something at time `t` (seconds into the call or shift), maybe by `who`.</summary>
        public static void Noticed(Brain brain, string kind, double t, string who = null)
        {
            var events = brain.memory.events;
            events.Add(
                who == null ? new BrainEvent { kind = kind, t = t } : new BrainEvent { kind = kind, t = t, who = who }
            );
            if (events.Count > MEMORY_KEEP) events.Splice(0, events.Count - MEMORY_KEEP);
        }

        /// <summary>Did they notice `kind` within the last `withinS` seconds (as of `now`)?</summary>
        public static bool Remembers(Brain brain, string kind, double withinS, double now)
        {
            return brain.memory.events.Exists(e => e.kind == kind && now - e.t <= withinS);
        }
    }
}
