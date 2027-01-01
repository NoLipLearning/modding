// From packages/sim/src/dialogue/story.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>One fact of a suspect's story, and what the officer knows about it.</summary>
    public sealed partial class StoryFact
    {
        public string id;
        public string label;
        /// <summary>What is really so.</summary>
        public string truth;
        /// <summary>What the suspect says when asked (the truth, unless they are lying).</summary>
        public string claim;
        public bool lying;
        /// <summary>Said out loud to the officer at some point.</summary>
        public bool said;
        /// <summary>Evidence the officer has seen: where from and what it shows.</summary>
        public List<StoryFactEv> ev;
        /// <summary>The officer called out the lie (or a caught liar owned up).</summary>
        public bool caught;
    }

    public sealed partial class StoryFactEv
    {
        public string src;
        public string text;
    }

    /// <summary>A suspect's story for this call.</summary>
    public sealed partial class Story
    {
        public Table<string> vars;
        public List<StoryFact> facts;
        /// <summary>Which version of the story it is this time (the id of the rolled `cast` entry).</summary>
        public string cast;
        /// <summary>Dialogue's own dice (tells, answer wording), so talking never reshuffles the rest of the call.</summary>
        public double rng;
    }

    public static class DialogueStory
    {
        internal static readonly JsonCommon JsonCommon = Content.Load<JsonCommon>("dialogue/common.json");

        /// <summary>The shared questions and lines (content/dialogue/common.json).</summary>
        public static readonly CommonDialogue COMMON = Schemas.Parse<CommonDialogue>(
            Schemas.CommonDialogueSchema,
            JsonCommon
        );

        /// <summary>Upper-cases the first letter, for an answer that starts with a filled-in value.</summary>
        internal static string Cap(string s) => s.CharOr(0).ToUpperInvariant() + s.Slice(1);

        /// <summary>
        /// Rolls a suspect's story from the call's `story` block. `which` keeps each suspect's dice apart.
        /// Returns null on a call without a story.
        /// </summary>
        public static Story RollStory(World world, Driver d, double which)
        {
            var def = world.incident.story;
            if (def == null) return null;
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0x51a7e + which * 0x9e37), 0));
            var vars = new Table<string>();
            foreach (var (k, v) in (def.vars ?? new Table<List<string>>()).Entries())
            {
                vars[k] = rng.Pick(v);
            }
            var cast = PickCast(def, d.intent, rng.Next(), world.opts?.driverMode == "asHappened", world.opts?.record);
            foreach (var (k, v) in (cast?.vars ?? new Table<List<string>>()).Entries())
            {
                vars[k] = rng.Pick(v);
            }
            // First and last names go together as listed (the third first name has the third last name), so a
            // call has a dozen full names, not a hundred, and every line that says one can be recorded.
            var names = Js.Make(new Table<List<string>>(def.vars), o1 =>
            {
                o1.Merge(cast?.vars);
            });
            var at = names["first"]?.IndexOf(vars["first"] ?? "") ?? -1;
            if (at >= 0 && names["last"] != null)
            {
                vars["last"] = names["last"][(int)(at % names["last"].Count)];
            }
            // Vars may refer to vars ("{first} {last}"): fill twice so one level of nesting resolves.
            // Pinned vars (an on-view stop is for speeding) win over whatever was rolled.
            vars.Merge(world.opts?.storyVars);
            foreach (var k in vars.Keys())
            {
                vars[k] = SharedDialogue.FillText(SharedDialogue.FillText(vars[k], vars, true), vars, true);
            }
            // His personality is rolled once the record is known (a stoner leans to the drinking cast).
            d.personality = DriverPersonality.RollPersonality(world, d.intent, vars["record"] ?? "");
            foreach (var (k, v) in (def.byType?[d.personality?.id ?? ""] ?? new Table<List<string>>()).Entries())
            {
                if (world.opts?.storyVars?[k] == null)
                {
                    vars[k] = rng.Pick(v);
                }
            }
            var lieMult = DriverPersonality.LieMultiplier(d);
            var facts = def.facts.ConvertAll(
                f =>
                {
                    var truth = SharedDialogue.FillText(
                        f.truth is string ? (string)f.truth : rng.Pick(Js.ListOf<string>(f.truth)),
                        vars,
                        true
                    );
                    var odds = cast?.lies?[f.id] ?? f.lieOdds;
                    var forced = f.id == "car"
                    && world.twists.Contains("liesCar");
                    var lies = (f.lie ?? new List<string>()).ConvertAll(
                        l => SharedDialogue.FillText(l, vars, true)
                    ).FindAll(l => !SharedDialogue.SameAnswer(l, truth));
                    var lying = lies.Count > 0
                    && (forced
                    || rng.Next() < (odds?[d.intent] ?? 0) * lieMult);
                    return new StoryFact {
                        id = f.id,
                        label = f.label,
                        truth = truth,
                        claim = lying ? rng.Pick(lies) : truth,
                        lying = lying,
                        said = false,
                        ev = new List<StoryFactEv>(),
                        caught = false,
                    };
                }
            );
            // What the officer knows before saying a word (the plate return in the dispatch call).
            foreach (var src in def.known ?? new List<string>())
            {
                foreach (var f in facts.Each())
                {
                    var raw = def.facts.Find(x => x.id == f.id)?.evidence?[src];
                    var text = Js.Truthy(raw)
                        ? Cap(SharedDialogue.FillText(raw, new Table<string>(vars) { ["truth"] = f.truth }))
                        : "";
                    if (Js.Truthy(text.Trim())) f.ev.Add(new StoryFactEv { src = src, text = text });
                }
            }
            return new Story { vars = vars, facts = facts, cast = cast != null ? cast.id : null, rng = rng.State() };
        }

        internal static StoryDefCast PickCast(
            StoryDef def,
            string intent,
            double r,
            bool asHappened = false,
            string pinned = null
        )
        {
            var list = def.cast ?? new List<StoryDefCast>();
            if (list.Count == 0) return null;
            var pin = Js.Truthy(pinned) ? list.Find(c => c.id == pinned) : null;
            if (pin != null) return pin;
            var @fixed = asHappened ? list.Find(c => c.asHappened == true) : null;
            if (@fixed != null) return @fixed;
            var weights = list.ConvertAll(c => c.weight?[intent] ?? 1);
            var total = weights.Reduce(0d, (a, b) => a + b);
            var x = r * total;
            for (int i = 0; i < list.Count; i++)
            {
                x -= weights[i];
                if (x < 0) return list[i];
            }
            return list[list.Count - 1];
        }

        /// <summary>Runs `fn` with the story's own dice, saving where they got to.</summary>
        public static T WithStoryRng<T>(Story story, Func<Rng, T> fn)
        {
            var rng = RngRules.CreateRng(0);
            rng.SetState(story.rng);
            var @out = fn(rng);
            story.rng = rng.State();
            return @out;
        }

        public static void WithStoryRng(Story story, Action<Rng> fn) =>
            WithStoryRng(story, a1 => { fn(a1); return true; });

        /// <summary>Every question this call offers, shared ones first (in the call's chosen order), then its own.</summary>
        public static List<QuestionDef> QuestionsFor(World world)
        {
            var def = world.incident.story;
            if (def == null) return new List<QuestionDef>();
            // The display asks for them several times a picture, and a call's story doesn't change. Nobody changes the list.
            var known = asked.Get(def);
            if (known.list != null && known.own == def.questions && known.common == def.common && known.facts == def.facts) return known.list;
            var list = Questions(def);
            asked.Set(def, (list, def.questions, def.common, def.facts));
            return list;
        }
        static readonly WeakMap<StoryDef, (List<QuestionDef> list, object own, object common, object facts)> asked =
            new WeakMap<StoryDef, (List<QuestionDef> list, object own, object common, object facts)>();

        static List<QuestionDef> Questions(StoryDef def)
        {
            var has = new JsSet<string>(def.facts.ConvertAll(f => f.id));
            var own = def.questions;
            // A call's `common` list is the order, and may name its own questions too (to lead with one).
            var named = def.common != null
                ? def.common.ConvertAll(
                    id => own.Find(o => o.id == id) ?? COMMON.questions.Find(q => q.id == id)
                ).FindAll(q => q != null)
                : COMMON.questions.FindAll(q => Js.Truthy(q.fact) ? has.Has(q.fact) : true);
            // A call's own question replaces a shared one with the same id.
            var rest = own.FindAll(o => !named.Exists(q => q.id == o.id));
            return new List<QuestionDef>(named.ConvertAll(q => own.Find(o => o.id == q.id) ?? q)) { Js.Spread(rest) };
        }

        public static QuestionDef QuestionById(World world, string id) => QuestionsFor(world).Find(q => q.id == id);

        /// <summary>Fills a story line: the story's vars, plus {claim} and {truth} for one fact.</summary>
        public static string StoryText(Story story, string text, StoryFact fact = null)
        {
            var vars = story.vars;
            return Cap(fact == null ? SharedDialogue.FillText(text, vars) : SharedDialogue.FillText(text, k => k == "claim" ? fact.claim : k == "truth" ? fact.truth : vars[k]));
        }

        /// <summary>A fact the officer can call out: said, contradicted by evidence, and not dealt with yet.</summary>
        public static bool Contradicted(StoryFact f)
        {
            return f.said && !f.caught && f.ev.Count > 0 && !SharedDialogue.SameAnswer(f.claim, f.truth);
        }

        /// <summary>The facts the officer has some note on, for the notebook.</summary>
        public static List<StoryFact> NotedFacts(Story story) =>
            story != null ? story.facts.FindAll(f => f.said || f.ev.Count > 0) : new List<StoryFact>();
    }
}
