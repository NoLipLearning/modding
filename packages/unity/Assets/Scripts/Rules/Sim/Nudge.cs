// From packages/sim/src/nudge.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class NextObjectiveResult
    {
        public string id;
        public string text;
        public string nudge;
    }

    public sealed partial class Open2
    {
        public Objective ob;
        public double i;
    }

    public static class Nudge
    {
        /// <summary>
        /// Never stuck (plan W5). On a call, when nothing moves the call forward for a while, the game
        /// helps, in three steps, all inside the sim so co-op players see the same thing:
        ///  1. at 40 s dispatch names the next step in plain words (the objective's `nudge`, or its text);
        ///  2. at 80 s the objective pulses and the marker points at the person (the client draws it);
        ///  3. at 150 s dispatch offers a hand, and the answer key sends Unit 14.
        /// Anything that counts as doing something starts the clock again.
        /// </summary>
        public static readonly List<double> NUDGE_AT = new List<double> { 40, 80, 150 };

        /// <summary>Events that count as moving the call along (things the officer does; not timers).</summary>
        internal static readonly JsSet<string> PROGRESS = new JsSet<string>(new List<string> {
            "objective",
            "cmd",
            "ask",
            "cuffed",
            "search",
            "secured",
            "note",
            "fpvPhase",
            "fpvSwipe",
        });

        internal static readonly List<Func<string, string>> OPENERS = new List<Func<string, string>> {
            (x => $"Unit 12, the Sergeant is watching your feed live. He says {x}."),
            (x => $"Unit 12, friendly reminder from dispatch: {x}."),
        };

        internal static string Lower(string s) => s.CharOr(0).ToLowerInvariant() + s.Slice(1);

        /// <summary>The open objective the player most likely needs to do next (never the "go home safe" one).</summary>
        public static NextObjectiveResult NextObjective(World w)
        {
            var obs = w.incident.objectives ?? new List<Objective>();
            var open = obs.Map((ob, i) => new Open2 { ob = ob, i = i }).FindAll(
                arg => w.mission.objectives.At(arg.i) == "active"
                && arg.ob.id != "home"
            );
            var pick = open.Find(arg => arg.ob.optional != true) ?? open.At(0);
            if (pick == null) return null;
            return new NextObjectiveResult {
                id = pick.ob.id,
                text = pick.ob.text,
                nudge = pick.ob.nudge ?? pick.ob.text,
            };
        }

        public static void UpdateNudge(World w, List<PlayerInput> inputs)
        {
            if (w.opts.patrol == true || w.mission.ended || w.mission.tut != null || !w.officer.alive) return;
            var n = w.mission.nudge ??= new MissionNudge { since = 0, level = 0, seen = 0 };
            for (; n.seen < w.events.Count; n.seen++)
            {
                if (PROGRESS.Has(w.events[(int)n.seen].type))
                {
                    n.since = w.t;
                    n.level = 0;
                }
            }
            // People are in the middle of a scripted conversation: dispatch keeps out of it.
            // Left hanging with a choice open, the officer gets the same help as anywhere else.
            if (SceneRules.ScenePlaying(w) && (w.incident.real != null || w.scene.forkAt < 0))
            {
                n.since = w.t;
                n.level = 0;
                return;
            }
            var quiet = w.t - n.since;
            if (n.level < 3 && quiet >= NUDGE_AT[(int)n.level])
            {
                n.level += 1;
                var next = NextObjective(w);
                // Some are written as the whole thing dispatch says; the rest are what to do, and get a way in.
                if (n.level == 1 && next != null)
                    MissionRules.Radio(
                        w,
                        Js.Re(@"^(twelve|unit 12)\b", "i").IsMatch(next.nudge)
                            ? next.nudge
                            : OPENERS[(int)(Math.Floor(w.t / 7) % OPENERS.Count)](
                                Lower(next.nudge.Replace1(Js.Re(@"\.$", ""), ""))
                            )
                    );
                if (n.level == 3 && w.backup == null)
                    MissionRules.Radio(w, "Unit 12, need a hand? Answer and we will send Unit 14.");
                n.seen = w.events.Count;
            }
            if (n.level == 3 && w.backup == null && inputs.Exists(i => i?.answer == true))
            {
                Backup.RequestBackup(w, 5);
                n.seen = w.events.Count;
            }
        }
    }
}
