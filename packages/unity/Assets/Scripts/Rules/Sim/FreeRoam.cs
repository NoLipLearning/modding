// From packages/sim/src/freeRoam.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FreeRoamShape
    {
        public IIncident inc;
    }

    public static class FreeRoam
    {
        /// <summary>
        /// Free roam (Eric, Dec 26: "true freeroam like lspdfr... without feeling like they need to have a time limit
        /// or get something done"). The same town and the same calls as a Patrol Shift, with no clock, no order to the
        /// calls and no last one: take them or don't, and sign off when you have had enough. Anybody on the street can
        /// be stopped (`streetStop.ts`). The rules that only free roam has are here.
        /// </summary>
        /// <summary>Longer than anybody will play (s). A number and not Infinity, which a co-op copy can't carry.</summary>
        public const double FREE_ROAM_LENGTH = 10000000;

        /// <summary>When the first call comes, and how long the radio leaves you alone after each (s).</summary>
        public static readonly List<double> ROAM_FIRST = new List<double> { 40, 55 };

        public static readonly List<double> ROAM_GAP = new List<double> { 55, 95 };

        /// <summary>Press the key once to be asked, and again within this long (s) to go.</summary>
        public const double SIGN_OFF_S = 6;

        /// <summary>Recordings kept for the report at the end; older calls keep their result only.</summary>
        public const double ROAM_VIDEOS = 12;

        /// <summary>More people and cars about than on a shift (added to its own numbers).</summary>
        public const double ROAM_PEOPLE = 14;

        public const double ROAM_CARS = 3;

        /// <summary>This long after a call is answered, the key does nothing else (s).</summary>
        public const double ANSWERED_S = 3;

        /// <summary>Signing off takes two presses by the same officer (`by`: who pressed, or -1). True on the second.</summary>
        public static bool SignedOff(Shift shift, double by)
        {
            if (shift.bye != null && shift.t - shift.bye.at > SIGN_OFF_S) shift.bye = null;
            if (by < 0) return false;
            if (shift.bye?.by == by) return true;
            shift.bye = new FloorLastAsk { at = shift.t, by = by };
            return false;
        }

        internal const string GAS_STATION = "gas-station";

        /// <summary>The call that goes wrong when nobody comes: a man, a pump and four dollars and twelve cents.</summary>
        internal const string GAS_CALL = "pump-dispute";

        public const string GAS_FIRE_LINE = "All units, the Quik Fuel's on fire. He never did pay.";

        /// <summary>After Unit 14 has been sent: when dispatch hears, and how long after that it is alight (s).</summary>
        internal const double HEARS_IN = 9;

        internal const double LIT_IN = 4.5;

        /// <summary>That call is dispatch's first or second, so nobody has to wait for it.</summary>
        public static List<T> GasCall<T>(Shift shift, List<T> options) where T : IFreeRoamShape
        {
            double sent = shift.calls.FindAll(c => c.site == null).Count;
            if (sent < Modifiers.HashSeed($"gas:{Js.Str(shift.seed)}") % 2) return new List<T>();
            return options.FindAll(o => o.inc.id == GAS_CALL);
        }

        /// <summary>Leave the man at the pump to it and the pump goes up: smoke over the town, and Engine 1.</summary>
        public static void UpdateGasFire(Shift shift, double quiet, Action<string, string> say)
        {
            var g = shift.gasFire;
            if (g == null)
            {
                if (shift.calls.Exists(
                        c => c.state == "handedOff"
                        && c.incidentId == GAS_CALL
                        && !Js.Truthy(c.acceptedAt)
                    ))
                    shift.gasFire = new ShiftGasFire { at = shift.t + HEARS_IN };
                return;
            }
            if (g.lit == true) return;
            if (g.told == null)
            {
                if (shift.t < g.at || quiet < 1) return;
                g.told = shift.t;
                say("dispatch", GAS_FIRE_LINE);
                return;
            }
            if (shift.t < g.told.Value + LIT_IN) return;
            g.lit = true;
            var w = shift.patrol;
            var site = shift.level.sites?.Find(s => s.id == GAS_STATION)?.points?["playerStart"];
            var pump = w.level.colliders.FindAll(c => c.tag == "pump").SortJs(
                (a, b) => V8.Hypot(
                    a.center.x - (site?.x ?? 0),
                    a.center.z - (site?.z ?? 0)
                ) - V8.Hypot(b.center.x - (site?.x ?? 0), b.center.z - (site?.z ?? 0))
            ).At(0);
            if (pump == null) return;
            var at = new Vec3 { x = pump.center.x, y = 0, z = pump.center.z };
            Fires.LightFire(w, new LightFireF(at) { size = FuelRules.FUEL_SIZE["pump"].Value, cause = "pump" });
            Crowd.Startle(w, at);
        }
    }
}
