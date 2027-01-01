// From packages/sim/src/heave.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Heave
    {
        public double wait;
        public double reach;
        public double edge;
        public double slack;
        public double rest;
    }

    public sealed partial class HeaveRulesHeave
    {
        /// <summary>Which choice (where it leads, so the same one in the next part of the talk counts too).</summary>
        public string next;
        public List<double> on;
        public double since;
        /// <summary>What the person says about the last hand that landed, until there is a gap for it.</summary>
        public string owed;
    }

    /// <summary>Where it is, and half as wide as it is for a piece that says so (a lawn full of flamingos).</summary>
    public sealed partial class HeaveRulesSpot
    {
        public double? r;
    }

    public sealed partial class WideResult
    {
        public double? r;
    }

    public static class HeaveRules
    {
        /// <summary>
        /// It takes the whole crew (`together` on a scene's choice, docs/scenes.md): each officer has to take hold (F), and
        /// it happens once they all have. Alone it is an ordinary choice. Nothing can get stuck on a friend who is
        /// elsewhere: after `wait` it is done by whoever has hold.
        /// </summary>
        /// <summary>`rest`: this long after it, the key throws nobody on the floor (s).</summary>
        public static readonly Heave HEAVE = new Heave { wait = 14, reach = 3, edge = 0.9, slack = 0.5, rest = 2.5 };

        public static bool NeedsAll(World w, SceneChoice c) =>
            c.together != null
            && CrewRules.CrewSize(w) > 1
            && CrewRules.OnDuty(w).Count > 1;

        /// <summary>Those who still have hold: on duty and near enough.</summary>
        internal static List<double> Holding(World w, HeaveRulesSpot at)
        {
            var on = CrewRules.OnDuty(w).ConvertAll(o => (double)w.officers.IndexOf(o));
            return w.scene.heave.on.FindAll(
                i => on.Contains(i)
                && SharedMath.Dist2d(w.officers[(int)i].pos, at) < Reach(at)
            );
        }

        public static WideResult Wide(World w, SceneChoice c)
        {
            var p = w.incident.stage?.pieces?.Find(x => x.id == c.at)?.@params;
            return p?["w"] is double
            && p["d"] is double
                ? new WideResult { r = Math.Min((double)p["w"], (double)p["d"]) / 2 }
                : new WideResult();
        }

        internal static double Reach(HeaveRulesSpot at) =>
            Math.Max(HEAVE.reach, (at.r ?? 0) + HEAVE.edge + HEAVE.slack);

        /// <summary>An officer takes hold. True when that was the last one it needed.</summary>
        public static bool TakeHold(World w, SceneChoice c, double by, HeaveRulesSpot at)
        {
            var s = w.scene;
            if (s.heave?.next != c.next)
                s.heave = new HeaveRulesHeave { next = c.next, on = new List<double>(), since = w.t };
            var h = s.heave;
            h.on = Holding(w, at);
            if (h.on.Count == 0) h.since = w.t;
            if (h.on.Contains(by) || SharedMath.Dist2d(w.officers[(int)by].pos, at) >= Reach(at)) return false;
            h.on.Add(by);
            double of = CrewRules.OnDuty(w).Count;
            w.events.Add(
                new SimEvent {
                    t = w.t,
                    type = "heave",
                    n = (double)h.on.Count,
                    of = of,
                    at = new SimEventAt { x = at.x, z = at.z, r = Js.Truthy(at.r) ? at.r : (double?)null },
                    oi = by > 0 ? by : (double?)null,
                }
            );
            var line = c.together.At(h.on.Count - 2);
            if (Js.Truthy(line)) h.owed = line;
            return h.on.Count >= of;
        }

        /// <summary>Everybody let go, they are still waiting, or it is done with the hands there are.</summary>
        public static string HeaveNow(World w, HeaveRulesSpot at)
        {
            var h = w.scene?.heave;
            if (h == null) return "none";
            h.on = Holding(w, at);
            if (h.on.Count == 0)
            {
                w.scene.heave = null;
                return "none";
            }
            return w.t - h.since > HEAVE.wait || h.on.Count >= CrewRules.OnDuty(w).Count ? "go" : "wait";
        }
    }
}
