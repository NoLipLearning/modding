// From packages/shared/src/scene.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class SceneStep
    {
        public string who;
        public object say;
        public object @if;
        public double? gap;
        public double? over;
        /// <summary>Said again: the second recording of it, the third... (the first plays if there is none).</summary>
        public double? take;
        /// <summary>How loud, for a line that is yelled or muttered: 3 a real shout. Left out, the words decide.</summary>
        public double? loud;
        /// <summary>What they (and whoever is listening) do on the words: docs/staging.md.</summary>
        public List<LineBeat> beats;
        /// <summary>The same in short, for the ordinary calls: `caught@badge, driver:sideeye`.</summary>
        public string acting;
        public double? wait;
        public object until;
        public double? max;
        public string drive;
        /// <summary>Who is at the wheel when it isn't its driver: `officer` (whoever made the last choice) or a bystander's id.</summary>
        public string by;
        public bool? pass;
        public double? window;
        public bool? siren;
        public string @do;
        public string pose;
        public string cam;
        public string later;
        public Table<string> place;
        public string look;
        public string clock;
        public string prop;
        public Vec3 to;
        public string sound;
        public string splat;
        public string at;
        public double? range;
        public string flag;
        public double? @in;
        public IActOrPersonAct act;
    }

    public sealed partial class SceneChoice
    {
        /// <summary>What the player reads (short).</summary>
        public string label;
        public string next;
        public object @if;
        /// <summary>What the officer then says; left out, he says nothing and just does it.</summary>
        public string say;
        public List<LineBeat> beats;
        public string acting;
        /// <summary>An order or a talk key that means the same thing ("out", "ticket"), so giving it picks this choice.</summary>
        public string cmd;
        /// <summary>Done with the hands: the use key does it too, standing beside them.</summary>
        public bool? use;
        /// <summary>With `use`: the point, person or piece it is done at, when that isn't whoever the scene is with.</summary>
        public string at;
        /// <summary>Asked once, then gone: for a side question that comes back to the same choice.</summary>
        public bool? once;
        /// <summary>Only for the officer who lost the last `duel` on this call (anybody, when there was none).</summary>
        public bool? loser;
        /// <summary>
        /// With two officers or more, every one of them has to take hold (F) before it happens (sim `heave.ts`). What
        /// the person says as the second, third and fourth hand lands; may be empty. For a `use` choice.
        /// </summary>
        public List<string> together;
    }

    public sealed partial class SceneNode
    {
        /// <summary>It travels in a co-op player's message when they choose, which takes only these letters.</summary>
        public string id;
        public List<ISceneStep> steps;
        /// <summary>The player decides. `silence`: what happens if they say nothing for this long.</summary>
        public SceneNodeFork fork;
        public string next;
        /// <summary>The first of these whose `if` holds (the last needs none).</summary>
        public List<SceneNodeBranch> branch;
        /// <summary>One of these, by the luck of the call.</summary>
        public List<string> random;
        /// <summary>The scene is finished, and so is the call, this many seconds later.</summary>
        public double? end;
        /// <summary>With `end`: how the call goes on the record. Left out, it is simply over.</summary>
        public string reason;
        /// <summary>The scene is finished; the call goes on by the game's ordinary rules.</summary>
        public bool? done;
    }

    public sealed partial class SharedSceneShape
    {
        public string start;
        public List<SceneNode> nodes;
        public Table<object> props;
        public Table<string> orders;
    }

    public static class SharedScene
    {
        /// <summary>Small things a person does with their body while the script runs (see `scenePose` in the sim).</summary>
        public static readonly List<string> SCENE_POSES = new List<string> {
            "chest",
            "phone",
            "reachOver",
            "eat",
            "none",
        };

        public static readonly List<string> SCENE_SOUNDS = new List<string> { "phone", "carDoor", "crinkle", "squish" };

        public static readonly List<string> SCENE_PROPS = new List<string> { "cake" };

        public static readonly List<string> SCENE_ACTS = new List<string> {
            "exit",
            "pull",
            "handsUp",
            "giveUp",
            "kneel",
            "layDown",
            "load",
            "run",
            "reach",
            "gone",
            "wake",
            "aid",
            "disarm",
            "attack",
            "getUp",
            "shootout",
            "blown",
            "slip",
        };

        /// <summary>What a script can ask about without raising a flag for it. Anything else in an `if` is a flag.</summary>
        public static readonly List<string> SCENE_WORDS = new List<string> {
            "drunk",
            "nervous",
            "hostile",
            "calm",
            "fight",
            "comply",
            "flee",
            "lied",
            "asleep",
            "seated",
            "standing",
            "handsUp",
            "kneeling",
            "prone",
            "cuffed",
            "down",
            "armed",
            "shot",
            "gunOut",
            "driving",
            "coop",
            "crew3",
            "crew4",
        };

        /// <summary>Why a script stopped: what the player (or the suspect) did that it wasn't written for.</summary>
        public static readonly List<string> SCENE_CAUSES = new List<string> {
            "gun",
            "shot",
            "tased",
            "hit",
            "cuffed",
            "order",
            "ran",
            "weapon",
        };

        /// <summary>What can be all over a bodycam.</summary>
        public static readonly List<string> MUCK_KINDS = new List<string> { "dye", "sugar" };

        /// <summary>A voice out of somebody's phone: heard at the main suspect, belonging to nobody at the call.</summary>
        public static bool IsPhoneVoice(string who) => who?.Starts("phone:") == true;

        /// <summary>Where a node can lead.</summary>
        public static List<string> SceneExits(SceneNode n) =>
            new List<string> {
                Js.Spread(Js.Truthy(n.next) ? new List<string> { n.next } : new List<string>()),
                Js.Spread((n.branch ?? new List<SceneNodeBranch>()).ConvertAll(b => b.next)),
                Js.Spread(n.random ?? new List<string>()),
                Js.Spread((n.fork?.choices ?? new List<SceneChoice>()).ConvertAll(c => c.next)),
                Js.Spread(n.fork?.silence != null ? new List<string> { n.fork.silence.next } : new List<string>()),
                Js.Spread(n.fork?.duel != null ? new List<string> { n.fork.duel.tie } : new List<string>()),
            };

        /// <summary>Mistakes in a script: links to nowhere, parts nothing leads to, loops, dead ends, unknown props.</summary>
        public static List<string> SceneFaults(ISharedSceneShape s)
        {
            var @out = new List<string>();
            var byId = new JsMap<string, SceneNode>(s.nodes.ConvertAll(n => (n.id, n)));
            if (byId.Count != s.nodes.Count) @out.Add("two parts have the same id");
            var starts = new List<string> { s.start, Js.Spread((s.orders ?? new Table<string>()).Values()) };
            foreach (var id in starts) if (!byId.Has(id)) @out.Add($"it leads to \"{id}\", which doesn't exist");
            foreach (var n in s.nodes.Each())
            {
                foreach (var to in SceneExits(n))
                    if (!byId.Has(to)) @out.Add($"\"{n.id}\" leads to \"{to}\", which doesn't exist");
                double ways = new List<object> {
                    n.fork,
                    n.next,
                    n.branch,
                    n.random,
                    n.end,
                    n.done,
                }.FindAll(x => x != null).Count;
                if (ways != 1) @out.Add($"\"{n.id}\" needs exactly one of fork, next, branch, random, end or done");
                if (Js.Truthy(n.reason) && n.end == null) @out.Add($"\"{n.id}\" has a reason but no end");
                if (n.branch?.FromEnd(1)?.@if != null) @out.Add($"the last branch of \"{n.id}\" must have no \"if\"");
                if (n.fork?.choices.TrueForAll(c => c.@if != null) == true && n.fork.silence == null)
                    @out.Add($"every choice in \"{n.id}\" has an \"if\", so it needs a silence too");
                if (n.fork?.duel != null && n.fork.choices.Count != 3)
                    @out.Add($"\"{n.id}\" is a duel, so it needs three choices");
                foreach (var st in n.steps)
                    if (st.prop != null && !Js.Truthy(s.props?[st.prop]))
                        @out.Add($"\"{n.id}\" moves \"{st.prop}\", which isn't a prop");
            }
            // Every part is reached, and nothing goes round in a circle without the player choosing to.
            var seen = new JsSet<string>();
            var todo = new List<string>(starts);
            while (todo.Count != 0)
            {
                var n = byId.Get(todo.Pop());
                if (n == null || seen.Has(n.id)) continue;
                seen.Add(n.id);
                todo.AddAll(SceneExits(n));
            }
            foreach (var n in s.nodes) if (!seen.Has(n.id)) @out.Add($"nothing leads to \"{n.id}\"");
            foreach (var n in s.nodes)
            {
                var trail = new JsSet<string>();
                var at = n;
                while (Js.Truthy(at?.next)
                && !trail.Has(at.id))
                {
                    trail.Add(at.id);
                    at = byId.Get(at.next);
                }
                if (at != null && trail.Has(at.id))
                {
                    @out.Add($"\"{n.id}\" goes round in circles");
                    break;
                }
            }
            return @out;
        }
    }
}
