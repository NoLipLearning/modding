// From packages/sim/src/tells.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Windup
    {
        public double bold;
        public double normal;
        public double nervous;
    }

    /// <summary>A wind-up in progress. Plain data, so a co-op snapshot carries it.</summary>
    public sealed partial class TellsWindup
    {
        public string kind;
        public double at;
        public double until;
        /// <summary>The last tick someone asked about it (a gap means it was interrupted).</summary>
        public double seen;
    }

    public static class Tells
    {
        /// <summary>
        /// Plan 16, step N3: danger tells. Before any dangerous act (a shot, a knife swing, a fist, a charge,
        /// a grab for the officer's gun, a bolt) the person winds up where the officer can see it, and the
        /// act only happens when the wind-up ends. A `tell` event marks the start, so the incident video and
        /// the QA checks can see it.
        ///
        /// How long: from who he is, never from dice (the shared random stream must not move). Bold or
        /// hostile: 0.5 s. Nervous: 1.0 s. Everyone else: 0.75 s.
        ///
        /// Interrupting it needs no special code: the caller asks again every tick it still wants to act. A
        /// taser, a takedown, a shove or an order that changes his state or flinches him means it stops
        /// asking, the wind-up goes stale and is dropped, and the next attempt winds up from the start.
        /// </summary>
        public static readonly Windup WINDUP = new Windup { bold = 0.5, normal = 0.75, nervous = 1 };

        /// <summary>Anger at or above this reads as bold even in a calm face.</summary>
        internal const double BOLD_ANGER = 75;

        /// <summary>Seconds of wind-up for this person, from his temper and personality.</summary>
        public static double WindupSeconds(Driver d)
        {
            if (d.temper?.kind == "hostile" || d.mood.anger >= BOLD_ANGER) return WINDUP.bold;
            if (d.temper?.kind == "nervous" || d.personality?.id == "nervous") return WINDUP.nervous;
            return WINDUP.normal;
        }

        internal static IDripTag SuspectTag(World world) =>
            Js.Truthy(world.si) ? (IDripTag)new DripTag { si = world.si } : new DripTag();

        /// <summary>Records that the suspect `d` (the current one) has started a wind-up that lasts `dur` seconds.</summary>
        public static void TellNow(World world, string kind, double dur)
        {
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "tell", who = "driver", kind = kind, dur = dur }, o1 =>
                {
                    o1.Assign(SuspectTag(world));
                })
            );
        }

        /// <summary>
        /// Ask whether the suspect `d` (the current one) may act now. Call it every tick he wants to. The first
        /// call starts the wind-up (and records the `tell`) and answers false; it answers true once, on the tick
        /// the wind-up ends, and the act should happen on that tick.
        ///
        /// `cd` is how long his own cooldown still has to run. The wind-up does not start before the cooldown is
        /// within `len` of ending (so a gun that was going to fire in 0.4 s is not held back to 1.0 s), and the
        /// act never comes before the cooldown is over.
        /// </summary>
        public static bool WindupReady(World world, Driver d, string kind, double? lenGiven = null, double cd = 0)
        {
            double len = lenGiven ?? WindupSeconds(d);
            if (cd > len) return false;
            var w = d.windup;
            if (w == null || w.kind != kind || world.t - w.seen > Types.DT * 1.5)
            {
                d.windup = new TellsWindup { kind = kind, at = world.t, until = world.t + len, seen = world.t };
                TellNow(world, kind, len);
                return false;
            }
            w.seen = world.t;
            if (world.t < w.until - 1e-6 || cd > 1e-6) return false;
            d.windup = null;
            return true;
        }

        /// <summary>Like `windupReady`, but only once per spell in a state (a charge): after it, it stays true.</summary>
        public static bool WindupOnce(World world, Driver d, string kind, double? lenGiven = null)
        {
            double len = lenGiven ?? WindupSeconds(d);
            if (d.windupDone == kind) return true;
            if (!WindupReady(world, d, kind, len)) return false;
            d.windupDone = kind;
            return true;
        }

        /// <summary>True while this suspect is in a wind-up of this kind (for the pose).</summary>
        public static bool WindingUp(Driver d, string kind = null) =>
            d.windup != null
            && (!Js.Truthy(kind)
            || d.windup.kind == kind);

        /// <summary>Records a tell by a rioter or a bystander who is about to hit someone.</summary>
        public static void CivilianTell(World world, string id, string kind, double dur)
        {
            world.events.Add(
                new SimEvent { t = world.t, type = "tell", who = "civilian", civ = id, kind = kind, dur = dur }
            );
        }
    }
}
