// From packages/sim/src/copBarks.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CopBarks
    {
        /// <summary>How many of `world.events` he has seen, when he last remarked on something, and how often so far.</summary>
        public double at;
        public double last;
        public double n;
        /// <summary>When he may try again: a remark that found no gap is dropped.</summary>
        public double next;
        /// <summary>Cues he has already answered on this call.</summary>
        public List<string> done;
        /// <summary>When the suspect began running, or when he began standing about.</summary>
        public CopBarksSince since;
    }

    public sealed partial class CopBarksSince
    {
        public string what;
        public double t;
    }

    public static class CopBarksRules
    {
        public static readonly Table<List<string>> COP_LINES = new Table<List<string>> {
            ["chase"] = new List<string> {
                "Come on, man! I just ate!",
                "I've got a knee! Stop! I've got a knee!",
                "Why do they always run? Why is it always when I have the good shoes on?",
                "You're under arrest! Are you listening? Slow down!",
                "I am right behind you! I am sort of behind you!",
                "You go left! No, my left!",
                "I swear to God, if I throw up again!",
            },
            ["taser"] = new List<string> {
                "Oh! Right in the wallet!",
                "Okay! Okay, he felt that one.",
                "Stay down, sir. Trust me. They did me at the academy.",
                "Do not make it go twice. I had it go twice.",
                "Jeez. Is mine that loud?",
            },
            ["shots"] = new List<string> {
                "Shots fired! Who fired? Did I fire?",
                "Oh, God. Okay. Okay. Which one of us was that?",
                "That's two weeks off! Get behind something!",
                "I had a dentist appointment! I almost went!",
            },
            ["takedown"] = new List<string> {
                "I got him! I got him! Ow! I got him!",
                "I'm on him! That's my elbow! That's my own elbow!",
                "Got him! Did your camera get that?",
            },
            ["cuffed"] = new List<string> {
                "There you go. That wasn't so bad. Was that bad?",
                "Cuffs are on. Whose are those? Are those mine? I want them back.",
                "Okay. So I drove here, so you do the report.",
                "You have the right to remain silent. Nobody ever does it.",
                "Watch your head when you get in. I have to say that. Last guy sued.",
            },
            ["down"] = new List<string> {
                "Okay. Nobody write anything down yet.",
                "Is he... Okay. Is your camera on? Is mine?",
                "Call the union. Then call the ambulance. No, ambulance. Ambulance first.",
            },
            ["idle"] = new List<string> {
                "You need me to do anything? I'm okay just standing here.",
                "Is this gonna be long? I've got a sandwich in the car.",
                "My wife's lawyer called. During lunch. Who calls during lunch?",
                "Do you have gum? No, after. After.",
                "I'm not supposed to stand on this leg. Take your time, though.",
                "I thought you said this was the other guy.",
                "There has got to be a bathroom around here.",
            },
        };

        internal static readonly JsMap<string, string> CUE_OF = new JsMap<string, string>(COP_LINES.Entries().FlatMap(
            pair => pair.Item2.ConvertAll(l => (l, pair.Item1))
        ));

        /// <summary>Seconds between two remarks, and the most he makes on one call.</summary>
        public const double BARK_GAP = 10;

        public const double BARK_MAX = 5;

        /// <summary>He has to have been running this long to complain about it, or standing about this long to get bored.</summary>
        internal const double RUN_S = 1.5;

        internal const double BORED_S = 25;

        /// <summary>One tick, while acting as him.</summary>
        public static void CopBarks(World world, Officer o, BackupBrain brain)
        {
            if (world.incident.real != null || DialogueTakes.NO_JOKE.Contains(world.incident.id) || brain.onSceneAt < 0)
                return;
            var b = brain.barks ??= new CopBarks {
                at = world.events.Count,
                last = brain.onSceneAt,
                n = 0,
                next = 0,
                done = new List<string>(),
            };
            var d = world.driver;
            double me = world.officers.IndexOf(o);
            string cue = null;
            for (; b.at < world.events.Count; b.at++)
            {
                var e = world.events[(int)b.at];
                // It is only said once it is heard: a remark waiting for a gap can be dropped.
                var mine = e.type == "speak" && e.oi == me ? CUE_OF.Get(e.text) : null;
                if (Js.Truthy(mine))
                {
                    b.done.Add(mine);
                    b.last = world.t;
                    b.n++;
                }
                if (e.type == "shot") cue = "shots";
                else if (e.type == "taser" && Js.Truthy(e.hit) && cue != "shots") cue = "taser";
                else if (e.type == "takedown" && e.ok == true && e.oi == me) cue = "takedown";
                else if (e.type == "cuffed") cue = "cuffed";
            }
            var what = d.state == "flee" ? "chase" : "idle";
            if (b.since?.what != what) b.since = new CopBarksSince { what = what, t = world.t };
            var waited = world.t - b.since.t;
            var near = SharedMath.Dist2d(o.pos, d.pos) < 20;
            var armed = d.gunOut || d.knifeOut;
            if (!Js.Truthy(cue) && d.hp <= 0) cue = "down";
            if (!Js.Truthy(cue) && what == "chase" && waited > RUN_S && !armed) cue = "chase";
            if (!Js.Truthy(cue) && what == "idle" && waited > BORED_S && !armed) cue = "idle";
            if (!Js.Truthy(cue) || !near || b.done.Contains(cue) || b.n >= BARK_MAX) return;
            // Somebody hurt or a gun going off comes quickly; the rest waits its turn.
            if (world.t - b.last < (cue == "shots" || cue == "down" ? 3 : BARK_GAP)) return;
            if (world.t < b.next) return;
            b.next = world.t + DialogueFloor.REMARK_KEEP + 0.5;
            var lines = COP_LINES[cue];
            MissionRules.OfficerSay(
                world,
                lines[(int)(Modifiers.HashSeed($"cop:{Js.Str(world.seed)}:{cue}") % lines.Count)]
            );
        }
    }
}
