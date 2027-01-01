// From packages/sim/src/pacing.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Shift pacing (places-and-calls plan, step P8): never the same kind of call twice running, and
    /// spread over the town: a district not yet visited this shift first, never the one just left while
    /// another is free, and never the same place twice running. Each rule only narrows the choice when
    /// something is left, so a small pool still gets a call.
    /// </summary>
    /// <summary>What a call was, for pacing: its kind (what dispatch calls it), where in town, and which place.</summary>
    public sealed partial class PacedCall
    {
        public string kind;
        public string district;
        public string siteId;
    }

    public sealed partial class PacingShape
    {
        public IIncident inc;
        public string siteId;
    }

    public static class Pacing
    {
        /// <summary>The kind of call an incident is, as dispatch names it ("Noise complaint, Elm Street" is a noise complaint).</summary>
        public static string CallKind(IIncident inc) => inc.title.SplitBy(",")[0].Trim();

        /// <summary>The district a site is in, if the level says.</summary>
        public static string DistrictOf(Level level, string siteId) => level.sites?.Find(s => s.id == siteId)?.district;

        public static List<T> PaceOptions<T>(
            Level level,
            List<PacedCall> earlier,
            List<T> options
        ) where T : IPacingShape
        {
            var pool = options;
            void Narrow(Func<T, bool> keep)
            {
                var next = pool.FindAll(x => keep(x));
                if (next.Count != 0) pool = next;
            }
            var last = earlier.FromEnd(1);
            if (last == null) return pool;
            Narrow(o => CallKind(o.inc) != last.kind);
            Narrow(o => o.siteId != last.siteId);
            var seen = new JsSet<string>(earlier.ConvertAll(c => c.district).FindAll(x => Js.Truthy(x)));
            Narrow(
                o =>
                {
                    var d = DistrictOf(level, o.siteId);
                    return !Js.Truthy(d)
                    || !seen.Has(d);
                }
            );
            Narrow(
                o =>
                {
                    var d = DistrictOf(level, o.siteId);
                    return !Js.Truthy(d)
                    || d != last.district;
                }
            );
            return pool;
        }
    }
}
