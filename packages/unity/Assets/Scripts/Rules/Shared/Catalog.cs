// From packages/shared/src/catalog.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>Every playable call and the levels they use, checked against each other.</summary>
    public sealed partial class Catalog
    {
        public Table<Level> levels;
        /// <summary>Sorted by mission number.</summary>
        public List<IIncident> incidents;
    }

    public sealed partial class Shape6
    {
        public Table<string> place;
        public string look;
    }

    public static class SharedCatalog
    {
        /// <summary>
        /// Parses all level and incident files and checks the links between them: ids are unique, each
        /// incident's level exists, and that level can host the call (a site of the incident's kind, or
        /// no sites at all, in which case the level's own points are used). Throws on the first problem.
        /// </summary>
        public static Catalog BuildCatalog(List<object> levelFiles, List<object> incidentFiles)
        {
            var levels = new Table<Level>();
            foreach (var raw in levelFiles.Each())
            {
                var l = SharedLevel.LoadLevel(raw);
                if (levels[l.id] != null) throw new Exception($"two levels have the id \"{l.id}\"");
                levels[l.id] = l;
            }
            // Buildings placed from other levels are copied in once every file is known.
            var raw1 = new Table<Level>(levels);
            foreach (var id in levels.Keys())
                levels[id] = SharedDecor.DecorateLevel(SharedLevel.PlaceBuildings(raw1[id], raw1));
            var incidents = new List<IIncident>();
            var situations = new List<object>();
            var walkOns = new List<WalkOn>();
            void Add(IIncident inc)
            {
                if (incidents.Exists(i => i.id == inc.id))
                    throw new Exception($"two incidents have the id \"{inc.id}\"");
                if (incidents.Exists(i => i.mission == inc.mission))
                    throw new Exception($"two incidents are mission {Js.Str(inc.mission)}");
                var level = levels[inc.level];
                if (level == null)
                    throw new Exception($"incident {inc.id} needs level \"{inc.level}\", which doesn't exist");
                if (Js.Truthy(level.sites?.Count) && !level.sites.Exists(s => s.kinds.Contains(inc.site.kind)))
                    throw new Exception($"level {level.id} has no site of kind \"{inc.site.kind}\" for incident {inc.id}");
                var missing = MissingPoints(level, inc);
                if (missing.Count != 0)
                    throw new Exception($"incident {inc.id} uses points its places don't have: {missing.Join(", ")}");
                CheckStage(level, inc);
                incidents.Add(inc);
            }
            foreach (var raw in incidentFiles.Each())
            {
                if (SharedGenerator.IsWalkOnPool(raw))
                    walkOns.AddAll(Schemas.Parse<Shape5>(Schemas.WalkOnPoolSchema, raw).walkOns);
                else if (SharedGenerator.IsSituation(raw))
                    situations.Add(Schemas.Parse<Table<object>>(Schemas.SituationSchema, raw));
                else Add(Schemas.Parse<IIncident>(Schemas.IncidentSchema, raw));
            }
            // New calls built on other calls (the call generator); one may build on another.
            var left = situations.ConvertAll(x1 => (Table<object>)x1);
            while (left.Count != 0)
            {
                var next = left.FindAll(s => !incidents.Exists(i => Js.Same(i.id, s["base"])));
                if (next.Count == left.Count)
                    throw new Exception($"call {Js.Str(left[0]["id"])} builds on \"{Js.Str(left[0]["base"])}\", which doesn't exist");
                foreach (var s in left.FindAll(x => !next.Contains(x)))
                {
                    var parsed = Schemas.SafeParse<IIncident>(
                        Schemas.IncidentSchema,
                        SharedGenerator.AssembleSituation(incidents.Find(i => Js.Same(i.id, s["base"])), s)
                    );
                    if (!parsed.success)
                        throw new Exception($"call {Js.Str(s["id"])}: {((Unfit)parsed.error).issues.ConvertAll(i => $"{i.path}: {i.message}").Join("; ")}");
                    Add(parsed.data);
                }
                left = next;
            }
            for (int i = 0; i < incidents.Count; i++)
                incidents.Put(i, SharedGenerator.WithWalkOns(incidents[i], walkOns));
            incidents.SortJs((a, b) => a.mission - b.mission);
            return new Catalog { levels = levels, incidents = incidents };
        }

        /// <summary>A call's stage must fit every place it can happen, and its acts must name people and pieces it has.</summary>
        internal static void CheckStage(Level level, IIncident inc)
        {
            var people = SharedStageSite.StagePeople(inc);
            // The call's own pieces, and those that are part of the place (a bank's vault).
            var pieces = new JsSet<string>(new List<IPropOrStagePiece>((inc.stage?.pieces ?? new List<StagePiece>()).ConvertAll<IPropOrStagePiece>(x1 => x1)) {
                Js.Spread(level.props.FindAll(p => p.kind == "set").ConvertAll<IPropOrStagePiece>(x2 => x2)),
            }.FlatMap(p => Js.ListOf<string>((object)p.id ?? new List<string>())));
            Exception Wrong(string what) => new Exception($"incident {inc.id}: {what}");
            foreach (var who in (inc.stage?.people ?? new Table<StagePerson>()).Keys())
                if (!people.Contains(who)) throw Wrong($"its stage places \"{who}\", who isn't on the call");
            var sites = (level.sites ?? new List<Site>()).FindAll(s => s.kinds.Contains(inc.site.kind));
            foreach (var s in sites.Each()) SharedStageSite.DressSite(level, s, inc);
            bool Target(string t) =>
                t == "officer"
                || people.Contains(t)
                || pieces.Has(t)
                || sites.TrueForAll(
                    s => s.points?[t] != null
                    || level.points[t] != null
                    || s.adds?.props?.Exists(p => p.id == t) == true
                );
            foreach (var (who, p) in (inc.stage?.people ?? new Table<StagePerson>()).Entries())
                if (Js.Truthy(p.to) && !Target(p.to)) throw Wrong($"{who} faces \"{p.to}\", which isn't there");
            void Check(string where, List<object> steps)
            {
                foreach (var a in steps.Each())
                {
                    if (Js.HasField(a, "place"))
                    {
                        var part3 = (Shape6)a;
                        var place = part3.place;
                        var look = part3.look;
                        foreach (var (who, to) in place.Entries())
                        {
                            if (who != "officer" && !people.Contains(who))
                                throw Wrong($"{where}: nobody is called \"{who}\"");
                            if (!Target(to)) throw Wrong($"{where}: there is no \"{to}\"");
                        }
                        if (Js.Truthy(look) && !Target(look)) throw Wrong($"{where}: there is no \"{look}\"");
                    }
                    if (!Js.HasField(a, "act")) continue;
                    var act = (IActOrPersonAct)((Shape7)a).act;
                    if (act is Act)
                    {
                        if (!pieces.Has(((Act)act).piece))
                            throw Wrong($"{where} changes \"{((Act)act).piece}\", which isn't there");
                    }
                    else if (!people.Contains(((PersonAct)act).who))
                        throw Wrong($"{where}: nobody is called \"{((PersonAct)act).who}\"");
                    else if (Js.Truthy(((PersonAct)act).to) && !Target(((PersonAct)act).to))
                        throw Wrong($"{where}: there is no \"{((PersonAct)act).to}\"");
                }
            }
            foreach (var who in (inc.pain ?? new Table<Table<List<string>>>()).Keys())
                if (!people.Contains(who) && !(inc.personalities == true && who.Starts("type:")))
                    throw Wrong($"pain lines for \"{who}\", who isn't there");
            foreach (var t in inc.triggers ?? new List<Trigger>())
                Check($"trigger {t.id}", t.@do.ConvertAll<object>(x4 => x4));
            foreach (var s in inc.scenes ?? new List<SceneScript>())
                foreach (var n in s.nodes.Each())
                    Check($"scene {s.id}, part {n.id}", n.steps.ConvertAll<object>(x5 => x5));
            var versions = (inc.story?.cast ?? new List<StoryDefCast>()).ConvertAll(c => c.id);
            foreach (var v in new List<string>((inc.stage?.pieces ?? new List<StagePiece>()).FlatMap(
                p => Js.ListOf<string>((object)p.version ?? new List<string>())
            )) {
                Js.Spread((inc.stage?.people ?? new Table<StagePerson>()).Values().FlatMap(
                    p => (p.versions ?? new Table<StagePersonVersions>()).Keys()
                )),
            })
                if (!versions.Contains(v))
                    throw Wrong($"its stage needs version \"{v}\", which its story doesn't have");
        }

        /// <summary>Every level point a call names (where people start, run to and leave by, and `near` checks).</summary>
        public static List<string> PointsUsed(IIncident inc)
        {
            var @out = new JsSet<string>();
            var r = inc.roles;
            foreach (var p in new List<string> { r.driver.seat, r.driver.fleeTo, r.officer?.start })
                if (Js.Truthy(p)) @out.Add(p);
            foreach (var e in r.extras ?? new List<IncidentRolesExtras>())
                foreach (var p in new List<string> { e.start, e.fleeTo }) if (Js.Truthy(p)) @out.Add(p);
            foreach (var c in inc.civilians ?? new List<CivilianDef>()) @out.Add(c.start).Add(c.exit);
            void Walk(Condition c)
            {
                if (c == null) return;
                if (c.near != null) @out.Add(c.near);
                if (c.all != null) c.all.ForAll(a1 => Walk((Condition)a1));
                if (c.any != null) c.any.ForAll(a2 => Walk((Condition)a2));
                if (c.not != null) Walk((Condition)c.not);
            }
            foreach (var o in inc.objectives ?? new List<Objective>())
            {
                Walk(o.done);
                Walk(o.failed);
            }
            foreach (var t in inc.triggers ?? new List<Trigger>()) Walk(t.when);
            return new List<string>(@out);
        }

        /// <summary>Points a call names that some place it can run at doesn't have (a site's own points, then the level's).</summary>
        public static List<string> MissingPoints(Level level, IIncident inc)
        {
            var sites = (level.sites ?? new List<Site>()).FindAll(s => s.kinds.Contains(inc.site.kind));
            var places = sites.Count != 0
                ? sites.ConvertAll(s => s.points ?? new Table<Vec3>())
                : new List<Table<object>> { new Table<object>() }.ConvertAll(x1 => x1.With(x2 => (Vec3)x2));
            // A piece of the call's own scene is a place too.
            var pieces = (inc.stage?.pieces ?? new List<StagePiece>()).ConvertAll(p => p.id);
            return PointsUsed(inc).FindAll(p => !pieces.Contains(p)).FindAll(
                p => places.Exists(own => own[p] == null && level.points[p] == null)
            );
        }
    }
}
