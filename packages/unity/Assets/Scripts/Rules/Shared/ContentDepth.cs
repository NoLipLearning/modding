// From packages/shared/src/contentDepth.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// How deep one call is, measured against the depth rules in the places-and-calls plan (stage 1):
    /// at least 3 endings the review names differently, at least 2 twists, all four moods possible,
    /// and no line said twice inside one call. Read off the call's data, so it is an estimate of what
    /// can happen, not a record of play.
    /// </summary>
    public sealed partial class CallDepth
    {
        public string id;
        public string title;
        /// <summary>The call this one builds on (call generator), if any.</summary>
        public string @base;
        public string site;
        public List<string> when;
        /// <summary>A story call for the case board.</summary>
        public bool isCase;
        public List<string> twists;
        public List<string> endings;
        /// <summary>Moods the suspect can turn up in: all four when rolled, one when the call pins it.</summary>
        public List<string> moods;
        /// <summary>Lines this call says more than once.</summary>
        public List<string> repeats;
        /// <summary>Every line text the call can say (dispatch, suspect, questions, bystanders).</summary>
        public List<string> lines;
        /// <summary>Rules this call is under, in plain words. Empty when it meets the bar.</summary>
        public List<string> under;
    }

    public sealed partial class DepthBar
    {
        public double endings;
        public double twists;
        public double moods;
    }

    public static class SharedContentDepth
    {
        public static readonly List<string> MOODS = new List<string> { "calm", "nervous", "drunk", "hostile" };

        /// <summary>Calls whose whole premise is the mood (a drunk call), so a pinned mood is the point, not a gap.</summary>
        internal static readonly JsSet<string> MOOD_IS_THE_CALL = new JsSet<string>(new List<string> {
            "drunk-disorderly",
        });

        public static readonly DepthBar DEPTH_BAR = new DepthBar { endings = 3, twists = 2, moods = MOODS.Count };

        /// <summary>Every line text the call can say. Template lines ({first}) are kept as written.</summary>
        public static List<string> CallLines(IIncident inc)
        {
            var @out = new List<string>();
            foreach (var d in inc.dispatch) @out.Add(d.text);
            foreach (var arr in (inc.lines ?? new Table<List<string>>()).Values()) if (arr != null) @out.AddAll(arr);
            foreach (var c in inc.civilians ?? new List<CivilianDef>()) @out.AddAll(c.say ?? new List<string>());
            var s = inc.story;
            if (s != null)
            {
                foreach (var q in s.questions)
                {
                    @out.AddAll(q.truth);
                    @out.AddAll(q.lie ?? new List<string>());
                }
                foreach (var w in (s.witnesses ?? new Table<List<string>>()).Values()) @out.AddAll(w);
            }
            return @out;
        }

        /// <summary>The ending names the review can give this call.</summary>
        public static List<string> CallEndings(IIncident inc)
        {
            if (inc.@case != null) return inc.@case.endings.ConvertAll(e => e.name);
            var @out = new JsSet<string>(new List<string> { "In custody" });
            var d = inc.roles.driver;
            var good = new JsSet<string>(inc.grading?.goodEndings ?? new List<string>());
            var anyFlee = inc.intents.flee > 0 || (inc.roles.extras ?? new List<IncidentRolesExtras>()).Exists(
                e => (e.intents?.flee ?? 0) > 0
            );
            var anyFight = inc.intents.fight > 0 || (inc.roles.extras ?? new List<IncidentRolesExtras>()).Exists(
                e => (e.intents?.fight ?? 0) > 0
            );
            if (anyFlee) @out.Add("Suspect fled");
            if (anyFight && inc.reachItem.fight != "phone") @out.Add("Use of force");
            if (good.Has("talked")) @out.Add("Talked down");
            // Someone who starts out needing help can end two ways the review names apart: aid given on
            // scene with E.M.S. on the way, or taken away by E.M.S.
            if (d.startsDown == true || d.slumped == true) @out.Add("Medical aid on scene").Add("Taken to hospital");
            else if (good.Has("aided") || good.Has("ems")) @out.Add("Medical");
            if (good.Has("warned")) @out.Add("Warning issued");
            if (good.Has("ticketed")) @out.Add("Citation issued");
            return new List<string>(@out);
        }

        public static CallDepth CallDepth(CallDepthInc inc)
        {
            var lines = CallLines(inc);
            var seen = new JsMap<string, double?>();
            // A template line ({claim}) says something different each time, so only plain lines count.
            foreach (var l in lines) if (!l.Contains("{")) seen.Set(l, (seen.Get(l) ?? 0) + 1);
            var repeats = new List<(string, double)>(seen.ToList().ConvertAll(x => (x.Item1, x.Item2.Value))).FindAll(
                pair => pair.Item2 > 1
            ).ConvertAll(pair => pair.Item1);
            var twists = (inc.twists ?? new List<IncidentTwists>()).ConvertAll(t => t.id);
            var endings = CallEndings(inc);
            var pinned = inc.roles.driver.temper;
            var moods = Js.Truthy(pinned) ? new List<string> { pinned } : new List<string>(MOODS);
            var under = new List<string>();
            if (endings.Count < DEPTH_BAR.endings)
                under.Add($"{Js.Str(endings.Count)} endings (needs {Js.Str(DEPTH_BAR.endings)})");
            if (twists.Count < DEPTH_BAR.twists)
                under.Add($"{Js.Str(twists.Count)} twists (needs {Js.Str(DEPTH_BAR.twists)})");
            // A story call sets its suspect's mood on purpose, so the mood rule is for ordinary calls (and
            // not for a call that is about the mood, or one with its own written conversation, which was
            // written for one person: there the choices and the scene's branches are what changes).
            if (inc.@case == null
                && !Js.Truthy(inc.scenes?.Count)
                && !MOOD_IS_THE_CALL.Has(inc.id)
                && moods.Count < DEPTH_BAR.moods)
                under.Add($"mood pinned to {moods.Join(", ")}");
            if (repeats.Count != 0) under.Add($"{Js.Str(repeats.Count)} repeated line{(repeats.Count > 1 ? "s" : "")}");
            return new CallDepth {
                id = inc.id,
                title = inc.title,
                @base = inc.@base,
                site = inc.site.kind,
                when = inc.when != null ? new List<string>(inc.when) : new List<string>(),
                isCase = inc.@case != null,
                twists = twists,
                endings = endings,
                moods = moods,
                repeats = repeats,
                lines = lines,
                under = under,
            };
        }
    }
}
