// From packages/sim/src/snapshot.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// A JSON-safe copy of the whole sim state: what a host would send to a joining player, or keep
    /// to rewind. Level, incident and equipment are content, named by id, not copied. Frames (the
    /// recording) are left out unless asked for.
    /// </summary>
    public sealed partial class Snapshot
    {
        public double version;
        public string levelId;
        public string incidentId;
        /// <summary>The level site the call runs at (absent when the level has none).</summary>
        public string siteId;
        public double rng;
        public double rngFx;
        public string state;
    }

    public sealed partial class SnapshotOpts
    {
        public bool? frames;
    }

    public static class SnapshotRules
    {
        internal static readonly JsSet<string> SKIP = new JsSet<string>(new List<string> {
            "level",
            "site",
            "incident",
            "rng",
            "rngFx",
            "officer",
        });

        public static Snapshot Snapshot(World world, SnapshotOpts opts = null)
        {
            opts ??= new SnapshotOpts();
            var rest = new Table<object>();
            foreach (var (k, v) in Js.Entries<object>(world)) if (!SKIP.Has(k)) rest[k] = v;
            if (opts.frames != true) rest["frames"] = new List<object>();
            var state = Json.Write(rest);
            return new Snapshot {
                version = 1,
                levelId = world.level.id,
                incidentId = world.incident.id,
                siteId = world.site != null ? world.site.id : null,
                rng = world.rng.State(),
                rngFx = world.rngFx.State(),
                state = state,
            };
        }

        /// <summary>Rebuilds a world from a snapshot; stepping it with the same inputs gives the same results.</summary>
        public static World Restore(Level level, IIncident incident, Snapshot snap)
        {
            if (snap.version != 1) throw new Exception($"unknown snapshot version {Js.Str(snap.version)}");
            if (snap.levelId != level.id || snap.incidentId != incident.id)
                throw new Exception($"snapshot is for {snap.levelId}/{snap.incidentId}");
            var rest = Json.Read<Rest2>(snap.state);
            var made = rest.opts.siteDef;
            var plain = Js.Truthy(snap.siteId)
                ? (level.sites ?? new List<Site>()).Find(
                    s => s.id == snap.siteId
                ) ?? (made?.id == snap.siteId ? made : null)
                : null;
            if (Js.Truthy(snap.siteId) && plain == null)
                throw new Exception($"level {level.id} has no site \"{snap.siteId}\"");
            var site = rest.opts.patrol == true ? plain : SharedStageSite.DressSite(level, plain, incident);
            var rng = RngRules.CreateRng(0);
            rng.SetState(snap.rng);
            var rngFx = RngRules.CreateRng(0);
            rngFx.SetState(snap.rngFx);
            // `officer` and `officers[0]` are one object in a live world; JSON copies them apart.
            var officers = Js.Truthy(rest.officers?.Count) ? rest.officers : new List<Officer> { rest.officer };
            // So are where a medic goes and what their way with the stretcher was looked up for (emsCrew.ts, `withCot`): apart, they
            // look for another way, and whoever just came back into the call is out of step with the server.
            foreach (var m in rest.ems?.medics ?? new List<Medic>())
                if (m.cot != null && m.goal != null && Json.Write(m.cot.goal) == Json.Write(m.goal))
                    m.cot.goal = m.goal;
            return new World(rest) {
                cars = rest.cars ?? new List<Vehicle>(),
                walkers = rest.walkers ?? new List<Walker>(),
                officer = officers[0],
                officers = officers,
                level = SharedLevel.SiteLevel(level, site),
                site = site,
                incident = Mobs.Incident(rest.opts.horde == true && !Protest.Asked(rest.opts) ? (IIncident)Horde.HordeIncident(incident, (rest.opts as WorldOpts)?.crowds == true) : incident, Mobs.Of(rest.opts)),
                rng = rng,
                rngFx = rngFx,
                toppled = rest.toppled,
                knocked = rest.knocked,
                scuffle = rest.scuffle,
                scuffled = rest.scuffled,
                grabbed = rest.grabbed,
                handsTold = rest.handsTold,
                handsNo = rest.handsNo,
            };
        }
    }
}
