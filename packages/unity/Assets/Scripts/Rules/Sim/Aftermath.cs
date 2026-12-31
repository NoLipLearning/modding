// From packages/sim/src/aftermath.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class AftermathCallResult
    {
        public ShiftCall call;
        public string radio;
    }

    public static class Aftermath
    {
        /// <summary>
        /// The pursuit's aftermath (plan 08, step K5): once the runner has stopped (spiked or not, it ends
        /// in a building), the driver is still in the car. Dispatch sends the unit to the crash, and the
        /// call there is one of a few short stories, staged around the wrecked car like an on-view stop.
        /// Which one comes from the shift's seed, so the next shift's pursuit (seed + 1) never gets the
        /// same one, and co-op players get the same one.
        /// </summary>
        /// <summary>The site kind aftermath calls are made for. Dispatch never sends these as ordinary calls.</summary>
        public const string AFTERMATH_KIND = "crashSite";

        /// <summary>The aftermath calls, in the order the seed walks through them.</summary>
        public static readonly List<string> AFTERMATHS = new List<string> {
            "aftermath-drive-through",
            "aftermath-flip-flops",
            "aftermath-receipt",
            "aftermath-gnomes",
        };

        /// <summary>The runner's car id on the patrol map (see `pursuit.ts`).</summary>
        internal const string RUNNER = "runner";

        internal const string SENT = "Unit 12, the vehicle is stopped at {crash}. The driver is still on scene. Go make contact.";

        /// <summary>The aftermath a shift with this seed gets, from the calls it has.</summary>
        public static IIncident AftermathFor(double seed, List<IIncident> incidents)
        {
            var have = AFTERMATHS.ConvertAll(id => incidents.Find(i => i.id == id)).FindAll(i => i != null);
            return have.Count != 0 ? (IIncident)have.At((seed % have.Count + have.Count) % have.Count) : null;
        }

        /// <summary>
        /// The call to the crash, staged around the runner's car where it stopped, or null when there is no
        /// car to go to (it never came, or the level has no roadside scene to stage).
        /// </summary>
        public static AftermathCallResult AftermathCall(Shift shift)
        {
            var inc = AftermathFor(shift.seed, shift.opts.incidents);
            var car = shift.patrol.cars.Find(c => c.id == RUNNER);
            var template = shift.level.sites?.Find(
                s => s.kinds.Contains(AFTERMATH_KIND)
                && s.points?["suspectCar"] != null
            );
            if (inc == null || car == null || template == null) return null;
            double n = shift.calls.Count + 1;
            var site = SharedLevel.WithStoppedCar(
                SharedLevel.MoveSite(template, "suspectCar", car.pos, car.yaw, $"aftermath-{Js.Str(n)}"),
                car.color
            );
            var hit = shift.patrol.crashes?.FromEnd(1);
            var name = (hit != null ? PursuitCrash.CrashTargets(shift.level).Find(
                t => t.id == hit.target
            )?.name : null) ?? "the side of the road";
            var call = new ShiftCall {
                n = n,
                incidentId = inc.id,
                siteId = site.id,
                site = site,
                kind = "Crash",
                place = "the crash",
                address = name,
                seed = Js.Ushr(shift.seed * 2654435761d, 1),
                storyVars = new Table<string> { ["reason"] = "running from the police", ["crash"] = name },
                state = "enRoute",
                offeredAt = shift.t,
                acceptedAt = shift.t,
                at = new Vec3(site.points["playerStart"] ?? car.pos),
                carId = RUNNER,
            };
            return new AftermathCallResult { call = call, radio = SENT.Replace1("{crash}", name) };
        }
    }
}
