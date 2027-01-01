using System.Collections.Generic;

namespace PaidLeave.Replay
{
    /// Every call and level of the game, for the parts that look one up by its name (client/src/content.ts). It is built once,
    /// out of the files in `content/`, and shared: a level is one object for as long as the game runs.
    public sealed class CallBook
    {
        readonly Sim.Table<Sim.Level> levels;
        readonly Dictionary<string, Sim.IIncident> byId = new Dictionary<string, Sim.IIncident>();
        /// The ordinary calls, in the order of their files; a Patrol Shift picks from these.
        public readonly List<Sim.IIncident> Incidents;
        /// The Real Calls. No shift picks one up.
        public readonly List<Sim.IIncident> Real;

        public CallBook(Sim.Catalog calls, List<Sim.IIncident> real)
        {
            (levels, Incidents, Real) = (calls.levels, calls.incidents, real);
            foreach (var i in Incidents) if (!byId.ContainsKey(i.id)) byId.Add(i.id, i);
            foreach (var i in Real) if (!byId.ContainsKey(i.id)) byId.Add(i.id, i);
        }

        /// From the texts of content/levels, content/incidents and content/real, each folder in the order of its file names.
        public static CallBook Read(IEnumerable<string> levels, IEnumerable<string> incidents, IEnumerable<string> real)
        {
            List<object> All(IEnumerable<string> texts)
            {
                var all = new List<object>();
                foreach (var t in texts) all.Add(Sim.Json.Read(t));
                return all;
            }
            var places = All(levels);
            return new CallBook(Sim.SharedCatalog.BuildCatalog(places, All(incidents)), Sim.SharedCatalog.BuildCatalog(places, All(real)).incidents);
        }

        /// A level from the editor, played in place of its file until this is null again (`setTryOut`).
        public Sim.Level TryOut;
        /// A call from the player's own calls folder. It can be looked up like any other, and no shift sends it.
        public void Add(Sim.IIncident call)
        {
            if (!byId.ContainsKey(call.id)) byId.Add(call.id, call);
        }

        /// The files as they are, for checking a call against them.
        public Sim.Catalog Catalog => new Sim.Catalog { levels = levels, incidents = Incidents };
        /// Null when there is none.
        public Sim.Level Level(string id) => id == null ? null : TryOut?.id == id ? TryOut : levels[id];
        public Sim.IIncident Incident(string id) => id != null && byId.TryGetValue(id, out var i) ? i : null;

        /// `levelById`: recordings older than level names all ran on route9.
        public Sim.Level LevelOf(string id) => Level(id ?? "route9") ?? throw new System.InvalidOperationException($"unknown level \"{id}\"");
        /// `incidentById`: the first call when the name is unknown.
        public Sim.IIncident IncidentOf(string id) => Incident(id) ?? Incidents[0];
    }
}
