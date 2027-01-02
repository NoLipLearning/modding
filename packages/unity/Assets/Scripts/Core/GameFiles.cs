using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using PaidLeave.Front;
using PaidLeave.Replay;
using Json = PaidLeave.Front.Json;

namespace PaidLeave.Core
{
    /// Everything in `content/` that a call is made from, read once when the game starts (client/src/content.ts), and what the menus show of it.
    public sealed class GameFiles
    {
        public readonly CallBook Book;
        public readonly Contents Contents;
        /// The calls a Patrol Shift sends: no tutorial, no story call, nothing from the calls folder. In the demo, the demo's.
        public readonly List<Sim.IIncident> ShiftCalls;
        public readonly Sim.Equipment Equipment;
        /// One number for the rules and the content, for the co-op server (`RoomUnity`); written by packages/unity/build/content.mjs. Null: not there.
        public readonly string Number;
        readonly Sim.Table<Sim.RagdollStyle> ragdolls;
        readonly List<string> levels;

        /// `content`: the folder on this computer. `calls`: the player's own calls folder; null where there is none.
        public GameFiles(string content, string calls, bool demo)
        {
            Sim.Content.Read = path => File.ReadAllText(Path.Combine(content, path));
            var number = Path.Combine(content, "rules.txt");
            Number = File.Exists(number) ? File.ReadAllText(number).Trim() : null;
            List<string> All(string folder) => Names(Path.Combine(content, folder)).Select(File.ReadAllText).ToList();
            levels = All("levels");
            Book = CallBook.Read(levels, All("incidents"), All("real"));
            // The police station's rooms are painted from its plan as written.
            Town.Loose.level = id => levels.Select(t => Sim.Json.Read(t)).Where(l => (l as Sim.Table<object>)?["id"] as string == id).Select(Sim.SharedLevel.LoadLevel).FirstOrDefault();
            Equipment = Sim.Content.Load<Sim.Equipment>("equipment/default.json");
            ragdolls = Sim.Content.Load<Sim.Table<Sim.RagdollStyle>>("physics/ragdoll.json");

            var ordinary = Book.Incidents.FindAll(i => i.tutorial == null && i.@case == null);
            var cases = Sim.Cases.CasesOf(Book.Incidents);
            var listed = demo ? ordinary.FindAll(i => Demo.Calls.Contains(i.id)) : ordinary;
            ShiftCalls = new List<Sim.IIncident>(listed);
            // The march ("Hot Air") comes up in a shift like any other call; in the menus it has its own button.
            if (!demo && Book.Incident(Sim.Horde.HORDE_INCIDENT) is { } street)
            {
                var march = Sim.Protest.Call(street);
                Book.Add(march);
                ShiftCalls.Add(march);
            }
            var own = calls == null ? null : Own(calls);
            var catalog = Book.Incidents.Concat(own == null ? Enumerable.Empty<Sim.IIncident>() : own.Where(c => c.ok).Select(c => c.incident));
            Contents = new Contents
            {
                Calls = Show(listed), Cases = Show(demo ? cases.Take(Demo.Cases) : cases), Real = demo ? Array.Empty<Json>() : Show(Book.Real),
                Catalog = catalog.Select(i => (i.id, i.level)).ToList(), Levels = AsWritten(levels),
                FullCalls = ordinary.Count(i => !i.id.StartsWith("aftermath-", StringComparison.Ordinal)), FullCases = cases.Count,
                Secrets = Show(Sim.SharedSecrets.TOWN_SECRETS), Personalities = Show(Sim.DriverPersonality.PERSONALITIES),
                Community = own == null ? null : Show(own),
            };
        }
        /// In the order the browser game has them.
        static IEnumerable<string> Names(string folder) => Directory.GetFiles(folder, "*.json").OrderBy(f => Path.GetFileName(f), StringComparer.Ordinal);

        /// The calls folder, checked. One that cannot be read is the same as an empty one.
        List<Sim.CommunityCall> Own(string folder)
        {
            var files = new List<Sim.CheckCallFilesFiles>();
            try
            {
                foreach (var f in Names(folder)) files.Add(new Sim.CheckCallFilesFiles { file = Path.GetFileName(f), text = File.ReadAllText(f) });
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { files.Clear(); }
            var all = Sim.SharedCommunity.CheckCallFiles(files, Book.Catalog);
            foreach (var c in all) if (c.ok) Book.Add(c.incident);
            return all;
        }

        /// The rules' own thing as the menus read it.
        public static Json Show(object x) => Json.Parse(Sim.Json.Write(x));
        static List<Json> Show<T>(IEnumerable<T> all) => all.Select(x => Show((object)x)).ToList();
        static Json AsWritten(IEnumerable<string> texts)
        {
            var all = Json.Object();
            foreach (var t in texts)
            {
                var level = Planner.FromRules.LoadLevel(Json.Parse(t));
                all[level["id"].Text] = level;
            }
            return all;
        }

        public Sim.RagdollStyle Ragdoll(string name) => name == null ? null : ragdolls[name];

        /// Plays this level in place of the file of that name; null: the files again. Buildings it places come from the files.
        public void TryOut(Json level)
        {
            Book.TryOut = null;
            if (level == null || !level.IsObject) return;
            var raw = new Sim.Table<Sim.Level>();
            foreach (var t in levels)
            {
                var l = Sim.SharedLevel.LoadLevel(Sim.Json.Read(t));
                raw[l.id] = l;
            }
            var mine = Sim.SharedLevel.LoadLevel(Sim.Json.Read(level.ToString()));
            raw[mine.id] = mine;
            Book.TryOut = Sim.SharedDecor.DecorateLevel(Sim.SharedLevel.PlaceBuildings(mine, raw));
        }
    }
}
