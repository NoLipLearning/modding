// From packages/shared/src/generator.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class WalkOn
    {
        /// <summary>Shown in captions and the review ("Neighbor", "Caller").</summary>
        public string name;
        public string id;
        public string asHappened;
        public Table<double?> odds;
        public double chance;
        public string gag;
        public IIncidentRolesExtrasLook look;
        /// <summary>What they say when idle, instead of the stock lines for their behavior.</summary>
        public List<string> say;
        /// <summary>Not at the call yet, and too far off to be scared by any of it, until this flag is up.</summary>
        public string until;
        public string cap;
        /// <summary>Man or woman, when the call's words say so ("Troy's Mom"); otherwise rolled from the seed.</summary>
        public string sex;
        /// <summary>In the pile round a `brawlWith` fight, swinging this (see `driver/pile.ts`), with this on their head.</summary>
        public string brawls;
        /// <summary>Conversations they bring with them (see scene.ts), after the call's own.</summary>
        public List<SceneScript> scenes;
    }

    public sealed partial class Shape7
    {
        /// <summary>Shown in captions and the review ("Neighbor", "Caller").</summary>
        public string name;
        public string id;
        public string asHappened;
        public Table<double?> odds;
        public double chance;
        public string gag;
        public IIncidentRolesExtrasLook look;
        /// <summary>What they say when idle, instead of the stock lines for their behavior.</summary>
        public List<string> say;
        /// <summary>Not at the call yet, and too far off to be scared by any of it, until this flag is up.</summary>
        public string until;
        public string cap;
        /// <summary>Man or woman, when the call's words say so ("Troy's Mom"); otherwise rolled from the seed.</summary>
        public string sex;
        /// <summary>In the pile round a `brawlWith` fight, swinging this (see `driver/pile.ts`), with this on their head.</summary>
        public string brawls;
    }

    public static class SharedGenerator
    {
        /// <summary>Is this content file a situation (built on another call) rather than a whole call?</summary>
        public static bool IsSituation(object raw) =>
            Js.Truthy(raw)
            && Js.IsKind(raw, "object")
            && ((Table<object>)raw)["base"] is string;

        /// <summary>Is this content file the shared walk-on pool?</summary>
        public static bool IsWalkOnPool(object raw) =>
            Js.Truthy(raw)
            && Js.IsKind(raw, "object")
            && Js.IsList(((Table<object>)raw)["walkOns"]);

        /// <summary>Keys whose arrays of `{ id }` can be changed one id at a time.</summary>
        internal static readonly JsSet<string> BY_ID = new JsSet<string>(new List<string> {
            "civilians",
            "objectives",
            "triggers",
        });

        /// <summary>Keys a situation replaces whole when it gives them (its own words, never mixed with the base's).</summary>
        internal static readonly JsSet<string> WHOLE = new JsSet<string>(new List<string> {
            "story",
            "lines",
            "commandText",
            "radioText",
        });

        /// <summary>Keys replaced whole wherever they are: odds that must add up to 1, and looks.</summary>
        internal static readonly JsSet<string> WHOLE_ANYWHERE = new JsSet<string>(new List<string> {
            "odds",
            "intents",
            "look",
        });

        /// <summary>What a situation never takes from its base: the tutorial, the case file, how the scene is staged and scripted, and its own id. (Nor its brawlers.)</summary>
        internal static readonly List<string> NOT_INHERITED = new List<string> {
            "tutorial",
            "trip",
            "case",
            "endings",
            "stage",
            "crew",
            "id",
            "mission",
            "from",
            "scenes",
            "real",
            "pain",
            "stopCar",
            "passing",
        };

        internal static bool IsObj(object v) => Js.Truthy(v) && Js.IsKind(v, "object") && !Js.IsList(v);

        internal static T Clone<T>(T v) => Json.Read<T>(Json.Write(v));

        internal static object Plain(object v) => Json.Read(Json.Write(v));

        internal static object Merge(object @base, object patch)
        {
            if (patch == null) return Clone(@base);
            if (!IsObj(patch) || !IsObj(@base)) return Clone(patch);
            var @out = Clone((Table<object>)@base);
            foreach (var (k, v) in ((Table<object>)patch).Entries())
            {
                if (v == null) @out.Remove(k);
                else @out[k] = WHOLE_ANYWHERE.Has(k) ? (object)Clone(v) : Merge(@out[k], v);
            }
            return @out;
        }

        internal static object MergeById(object list, object patch, string where)
        {
            if (!IsObj(patch)) return Clone(patch);
            var @out = (Js.IsList(list)
                ? Clone((List<object>)list)
                : new List<object>())?.ConvertAll(x1 => (Table<object>)x1);
            foreach (var (id, change) in ((Table<object>)patch).Entries())
            {
                double i = @out.FindIndex(x => Js.Same(x["id"], id));
                if (change == null)
                {
                    if (i < 0) throw new Exception($"{where}: there is no \"{id}\" to remove");
                    @out.Splice(i, 1);
                }
                else if (i >= 0) @out.Put(i, (Table<object>)Merge(@out.At(i), change));
                else
                {
                    @out.Add(
                        Js.Make(new Table<object> { ["id"] = id }, o2 =>
                        {
                            o2.Merge((Table<object>)change);
                        })
                    );
                }
            }
            return @out;
        }

        /// <summary>The situation laid over its base, as plain JSON (parse it with IncidentSchema to check it).</summary>
        public static Table<object> AssembleSituation(IIncident @base, Table<object> situation)
        {
            var @out = (Table<object>)Plain(@base);
            foreach (var k in NOT_INHERITED.Each()) @out.Remove(k);
            // Nor whoever is only there to throw things in the base's own fight.
            @out["civilians"] = (@base.civilians ?? new List<CivilianDef>()).FindAll(
                c => !Js.Truthy(c.brawls)
            ).ConvertAll(c => Plain(c));
            var changes = situation.Without("base");
            foreach (var (k, v) in changes.Entries())
            {
                if (v == null) @out.Remove(k);
                else if (BY_ID.Has(k)) @out[k] = MergeById(@out[k], v, $"{Js.Str(situation["id"])}.{k}");
                else if (WHOLE.Has(k) || WHOLE_ANYWHERE.Has(k)) @out[k] = Clone(v);
                else @out[k] = Merge(@out[k], v);
            }
            @out["id"] = situation["id"];
            @out["mission"] = situation["mission"];
            @out["from"] = @base.from ?? @base.id;
            return @out;
        }

        /// <summary>
        /// Adds the shared walk-ons to a call, listed last so the call's own people keep their rolls. They
        /// come in at the exit of the call's first regular bystander; a call with nobody else there (a traffic
        /// stop), the tutorial, or one that opts out with `walkOns: false` gets none.
        /// </summary>
        public static IIncident WithWalkOns(IIncident inc, List<WalkOn> pool)
        {
            if (inc.tutorial != null || inc.walkOns == false || pool.Count == 0) return inc;
            var anchor = inc.civilians?.Find(c => c.chance == null && !Js.Truthy(c.twist))?.exit;
            if (!Js.Truthy(anchor)) return inc;
            var ids = new JsSet<string>(inc.civilians.ConvertAll(c => c.id));
            var here = pool.FindAll(w => !ids.Has(w.id)).ConvertAll(w => Clone(w));
            var add = here.ConvertAll(
                arg =>
                {
                    var w = new Shape7(arg);
                    return new CivilianDef(w) { start = anchor, exit = anchor };
                }
            );
            var scenes = new List<SceneScript>(inc.scenes ?? new List<SceneScript>()) {
                Js.Spread(here.FlatMap(w => w.scenes ?? new List<SceneScript>())),
            };
            return Js.Make(new Incident(inc) {
                civilians = new List<CivilianDef>(inc.civilians) { Js.Spread(add) },
            }, o1 =>
            {
                if (scenes.Count != 0) {
                    o1.scenes = scenes;
                }
            });
        }

        /// <summary>The id an incident's call-specific code keys on: the call it was built from, or its own.</summary>
        public static string CallKey(ICallKeyInc inc) => inc.from ?? inc.id;
    }
}
