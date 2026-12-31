// From packages/sim/src/dialogue/silence.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class OfficerNearResult
    {
        public double near;
        public bool facing;
        public double weapon;
    }

    public static class DialogueSilence
    {
        /// <summary>
        /// Silence is a move (plans/10-dialogue-flow.md, step 5). An officer who asks something and then
        /// just looks at the person gets a response to the quiet: a liar fills it, a nervous person asks if
        /// they are in trouble, a hostile one takes it as a challenge, a calm one waits and then asks if
        /// that is all. And when nothing has been said to them for a long while, they ask what happens now,
        /// which is also the nudge for a new player who does not know what to do. No dice are rolled.
        /// </summary>
        /// <summary>Seconds of quiet after an exchange before the person does something about it.</summary>
        public const double SILENCE_S = 6;

        /// <summary>A calm person waits longer.</summary>
        public const double SILENCE_CALM_S = 10;

        /// <summary>How often a liar (someone who has told a lie that has not been caught) fills the silence, by mood.</summary>
        public static readonly Table<double?> OVERSHARE_ODDS = new Table<double?> {
            ["nervous"] = 0.8,
            ["drunk"] = 0.65,
            ["calm"] = 0.45,
            ["hostile"] = 0.3,
        };

        /// <summary>What the quiet does to them when they do not overshare.</summary>
        public static readonly Table<InterruptMoodEntry> SILENCE_MOOD = new Table<InterruptMoodEntry> {
            ["calm"] = new InterruptMoodEntry { anger = 0, panic = 0 },
            ["nervous"] = new InterruptMoodEntry { anger = 0, panic = 4 },
            ["drunk"] = new InterruptMoodEntry { anger = 0, panic = 0 },
            ["hostile"] = new InterruptMoodEntry { anger = 3, panic = 0 },
        };

        /// <summary>Seconds with nothing said to them before they ask what happens now; then how long until they ask again.</summary>
        public const double PROMPT_S = 20;

        public const double PROMPT_EVERY = 30;

        public const double PROMPT_MAX = 3;

        /// <summary>In handcuffs there is nothing left to wait for: he starts sooner.</summary>
        public const double CUFFED_S = 8;

        /// <summary>They wait for this much quiet at the scene first, so the question is not lost in the noise.</summary>
        internal const double PROMPT_GAP = 1.5;

        /// <summary>How close an officer has to be for either, and how squarely he has to face them for silence to count.</summary>
        public const double SILENCE_RANGE = 6;

        internal const double FACING = 0.7;

        /// <summary>The cue for an oversharing liar stays up this long.</summary>
        internal const double TELL_S = 2.6;

        public static readonly List<string> CAN_TALK = new List<string> {
            "in_car",
            "standing",
            "hands_up",
            "kneeling",
            "prone",
            "cuffed",
            "holding",
        };

        internal static string Pick(World world, List<string> lines, double salt) =>
            lines.At(Math.Floor(DialogueBeats.Chance(world, salt) * lines.Count));

        public static void Speak(World world, string text, double? continuation = null)
        {
            DialogueFloor.Say(
                world,
                new Line {
                    type = "speak",
                    who = "driver",
                    continuation = continuation != null ? continuation : (double?)null,
                    text = text,
                }
            );
        }

        /// <summary>The nearest officer still standing: how far, whether he is looking at them, and what he is holding.</summary>
        public static OfficerNearResult OfficerNear(World world)
        {
            var d = world.driver;
            var near = double.PositiveInfinity;
            var facing = false;
            double weapon = 0;
            foreach (var o in world.officers.Each())
            {
                if (!o.alive) continue;
                var dd = SharedMath.Dist2d(o.pos, d.pos);
                if (dd >= near) continue;
                near = dd;
                weapon = o.weapon;
                var dx = d.pos.x - o.pos.x;
                var dz = d.pos.z - o.pos.z;
                facing = dd < 0.5
                || (-V8.Sin(o.yaw) * dx - V8.Cos(o.yaw) * dz) / dd > FACING;
            }
            return new OfficerNearResult { near = near, facing = facing, weapon = weapon };
        }

        /// <summary>After they have said something to the quiet, they do not start something else straight away.</summary>
        internal const double THEN_WAIT = 10;

        /// <summary>Let the suspect ask for direction before another idle remark.</summary>
        public static bool PromptDue(World world)
        {
            var s = world.floor.silence;
            return s.prompts < PROMPT_MAX && world.t - s.from >= (Js.Truthy(s.prompts)
                ? PROMPT_EVERY
                : world.driver.state == "cuffed" ? CUFFED_S : PROMPT_S);
        }

        /// <summary>
        /// Not once it is over, and not from a man in the middle of a robbery: he has no question for the police
        /// until one of them has spoken to him or he has given up.
        /// </summary>
        internal static bool WouldAsk(World world)
        {
            var d = world.driver;
            if (world.mission.ended) return false;
            if (!Js.Truthy(world.incident.shootout)
                || d.lastCmd > 0
                || new List<string> { "hands_up", "kneeling", "prone", "cuffed" }.Contains(d.state))
                return true;
            return world.events.Exists(e => e.type == "speak" && Js.Same(e.who, "officer") && Js.Same(e.to, "driver"));
        }

        /// <summary>Once a tick, after the floor.</summary>
        public static void UpdateSilence(World world)
        {
            var f = world.floor;
            var s = f.silence;
            var exchange = f.exchange;
            if (exchange != null
                && (exchange.until == null
                || exchange.step != "done"
                && world.t <= exchange.until.Value + 18))
            {
                s.from = world.t;
                s.moved = s.asked;
                return;
            }
            var d = world.driver;
            var now = f.now.talk;
            // An officer speaking (to anyone) starts the clock again.
            if (now != null && now.until > world.t && now.who.Starts("officer:"))
            {
                s.from = now.until;
                if (now.conv == true) s.asked = now.from;
                return;
            }
            var part1 = OfficerNear(world);
            var near = part1.near;
            var facing = part1.facing;
            var able = CAN_TALK.Contains(d.state) && !Js.Truthy(d.slump) && d.hide?.phase != "down";
            if (!able || near > SILENCE_RANGE)
            {
                // Not a conversation: nothing counts until they are face to face again.
                s.from = world.t;
                return;
            }
            // Only into real quiet: nobody at the scene speaking or about to.
            if (now != null
                && now.until > world.t
                || f.waiting.Exists(w => w.lane == "talk")
                || f.held.Keys().Count != 0)
                return;
            var mood = d.temper.kind;
            var quiet = world.t - Math.Max(s.from, f.endedAt.talk);

            // Silence after an exchange: once for each thing the officer asked.
            if (s.asked >= 0 && s.moved != s.asked && facing && quiet >= (mood == "calm" ? SILENCE_CALM_S : SILENCE_S))
            {
                s.moved = s.asked;
                var lying = d.story?.facts.Exists(x => x.said && x.lying && !x.caught) == true;
                var overshare = lying
                && DialogueBeats.Chance(world, 21) < OVERSHARE_ODDS[mood].Value;
                var text = Pick(
                    world,
                    overshare ? DialogueStory.COMMON.silence.liar : DialogueStory.COMMON.silence[mood],
                    22
                );
                if (!Js.Truthy(text)) return;
                if (overshare)
                {
                    // Filling the silence is a tell, the same as over-explaining an answer.
                    d.tell = new PersonalityStateSeatTell { kind = "overshare", until = world.t + TELL_S };
                    world.events.Add(new SimEvent { t = world.t, type = "tell", kind = "overshare" });
                }
                else
                {
                    var m = SILENCE_MOOD[mood];
                    if (Js.Truthy(m.anger)) DriverMood.Bump(world, "anger", m.anger);
                    if (Js.Truthy(m.panic)) DriverMood.Bump(world, "panic", m.panic);
                }
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "silence",
                        kind = "move",
                        mood = mood,
                        overshare = overshare ? overshare : (bool?)null,
                    }
                );
                f.unasked.nextAt = Math.Max(f.unasked.nextAt, world.t + THEN_WAIT);
                Speak(world, text);
                return;
            }

            // Nothing said to them for a long while: they ask what happens now.
            if (PromptDue(world) && quiet >= PROMPT_GAP && WouldAsk(world))
            {
                // "So can I go?" is no question from a man in handcuffs: he has his own (Eric, Dec 25).
                var text = Pick(
                    world,
                    (d.state == "cuffed" ? DialogueStory.COMMON.cuffed : DialogueStory.COMMON.prompts)[mood],
                    23
                );
                if (!Js.Truthy(text)) return;
                s.prompts++;
                s.from = world.t;
                world.events.Add(new SimEvent { t = world.t, type = "silence", kind = "prompt", mood = mood });
                f.unasked.nextAt = Math.Max(f.unasked.nextAt, world.t + THEN_WAIT);
                Speak(world, text);
            }
        }
    }
}
