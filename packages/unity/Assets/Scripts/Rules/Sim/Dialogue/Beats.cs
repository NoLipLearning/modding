// From packages/sim/src/dialogue/beats.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DialogueBeats
    {
        /// <summary>
        /// The rhythm of a conversation (plans/10-dialogue-flow.md, step 3): how long each kind of person
        /// takes to start answering once the officer has finished, and the tiny reactions dropped in under
        /// someone else's line. None of it uses the dice, so adding rhythm never changes how a call goes.
        /// </summary>
        /// <summary>Seconds between the end of the officer's line and the start of the reply, by mood.</summary>
        public static readonly Table<List<double>> BEATS = new Table<List<double>> {
            ["hostile"] = new List<double> { 0.12, 0.35 },
            ["calm"] = new List<double> { 0.35, 0.7 },
            ["nervous"] = new List<double> { 0.5, 1 },
            ["drunk"] = new List<double> { 0.9, 1.6 },
        };

        /// <summary>Panicking, there is almost no pause at all, whoever they are.</summary>
        public static readonly List<double> PANIC_BEAT = new List<double> { 0.05, 0.2 };

        public const double PANIC_AT = 70;

        /// <summary>A lie takes a little longer to come out.</summary>
        public static readonly List<double> LIE_BEAT = new List<double> { 0.3, 0.6 };

        /// <summary>A bystander answering a question.</summary>
        public static readonly List<double> BYSTANDER_BEAT = new List<double> { 0.3, 0.7 };

        /// <summary>A number from 0 to 1 that is the same for the same call, tick and purpose (no dice rolled).</summary>
        public static double Chance(World world, double salt)
        {
            var h = Js.Ushr(
                Js.Xor32(Js.Xor32(world.seed, Js.Imul(world.tick + 1, 2654435761d)), Js.Imul(salt + 1, 2246822507d)),
                0
            );
            h = Js.Ushr(Js.Imul(Js.Xor32(h, Js.Ushr(h, 15)), 0x2c1b3c6d), 0);
            h = Js.Ushr(Js.Imul(Js.Xor32(h, Js.Ushr(h, 12)), 0x297a2d39), 0);
            return Js.Ushr(Js.Xor32(h, Js.Ushr(h, 15)), 0) / 4294967296d;
        }

        internal static double Within(List<double> r, double k) => Js.Round((r[0] + (r[1] - r[0]) * k) * 100) / 100;

        /// <summary>How long the suspect in play takes to start an answer.</summary>
        public static double ReplyBeat(World world, bool lying = false)
        {
            var d = world.driver;
            var @base = d.mood.panic >= PANIC_AT ? PANIC_BEAT : BEATS[d.temper.kind];
            // Bias the existing mood window without advancing either random stream.
            var traits = d.brain?.traits;
            var bias = traits != null
            && @base != PANIC_BEAT
                ? (traits["nervous"].Value - traits["bold"].Value) * 0.35
                : 0;
            var pause = Within(@base, Math.Max(0, Math.Min(1, Chance(world, 1) + bias)));
            return (Js.Truthy(world.floor.spokenAsk)
                ? Math.Min(0.36, pause)
                : pause) + (lying ? Within(LIE_BEAT, Chance(world, 2)) : 0);
        }

        public static double BystanderBeat(World world) => Within(BYSTANDER_BEAT, Chance(world, 3));

        /// <summary>The officer's line has to be at least this long for anyone to react during it.</summary>
        public const double REACT_MIN_LINE = 2.5;

        /// <summary>At least this long between two reactions.</summary>
        public const double REACT_EVERY = 6;

        /// <summary>How often each mood reacts to a line long enough to react to.</summary>
        public static readonly Table<double?> REACT_ODDS = new Table<double?> {
            ["calm"] = 0.45,
            ["nervous"] = 0.6,
            ["drunk"] = 0.55,
            ["hostile"] = 0.65,
        };

        /// <summary>An answer this long gets an "Okay." from the officer if the player says nothing next.</summary>
        public const double ACK_MIN_ANSWER = 2.5;

        /// <summary>How long the player has to say something first, how often he bothers, and how far apart.</summary>
        public const double ACK_AFTER = 0.6;

        public const double ACK_ODDS = 0.5;

        public const double ACK_EVERY = 8;

        internal static readonly List<string> LISTENING = new List<string> {
            "in_car",
            "standing",
            "hands_up",
            "kneeling",
            "prone",
            "cuffed",
            "holding",
        };

        /// <summary>
        /// Once a tick: the suspect may drop a word in while an officer is talking to him, and the officer
        /// acknowledges a long answer when nothing else follows it. A reaction is its own kind of event: it
        /// is never in the queue, so it cannot delay a line or cut one off.
        /// </summary>
        public static void UpdateReactions(World world)
        {
            var f = world.floor;
            var r = f.react;
            var now = f.now.talk;
            var d = world.driver;
            if (now != null && now.until > world.t && now.from != r.seen)
            {
                r.seen = now.from;
                r.due = null;
                var dur = now.until - now.from;
                var oi = now.who.Starts("officer:") ? Js.Num(now.who.Slice(8)) : -1;
                if (now.conv == true && oi >= 0)
                {
                    // The suspect, part-way through the officer's line.
                    var o = world.officers.At(oi) ?? world.officer;
                    var can = (f.exchange == null
                    || f.exchange.until != null)
                    && dur >= REACT_MIN_LINE
                    && world.t >= r.nextAt
                    && LISTENING.Contains(d.state)
                    && !Js.Truthy(d.slump)
                    && SharedMath.Dist2d(o.pos, d.pos) < 10
                    && Chance(world, 4) < REACT_ODDS[d.temper.kind].Value;
                    if (can)
                    {
                        var lines = DialogueStory.COMMON.reactions[d.temper.kind];
                        var text = lines.At(Math.Floor(Chance(world, 5) * lines.Count));
                        if (Js.Truthy(text))
                            r.due = new FloorReactDue {
                                at = now.from + dur * (0.4 + 0.25 * Chance(world, 6)),
                                who = "driver",
                                text = text,
                                line = now.from,
                            };
                    }
                }
                else if (f.exchange?.until != now.until
                    && now.who.Starts("driver:")
                    && dur >= ACK_MIN_ANSWER
                    && world.t - r.askedAt < 30
                    && Chance(world, 8) < ACK_ODDS)
                {
                    // The officer who asked, just after a long answer.
                    var lines = DialogueStory.COMMON.reactions.officer;
                    var text = lines.At(Math.Floor(Chance(world, 7) * lines.Count));
                    if (Js.Truthy(text))
                        r.due = new FloorReactDue {
                            at = now.until + ACK_AFTER,
                            who = "officer",
                            text = text,
                            line = now.from,
                            oi = r.askedBy,
                        };
                }
            }
            if (now?.conv == true && now.from == world.t)
            {
                r.askedAt = world.t;
                r.askedBy = Js.Or(Js.Num(now.who.Slice(8)), 0);
            }
            var due = r.due;
            if (due == null || world.t < due.at) return;
            r.due = null;
            if (due.must != true && world.t < (due.who == "driver" ? r.nextAt : r.ackAt)) return;
            var dur1 = ReactSeconds(world, due);
            if (due.who == "driver")
            {
                // Only under the line it was a reaction to, and done before that line is.
                if (now == null || now.from != due.line || due.must != true && now.until < world.t + dur1) return;
            }
            else
            {
                // Only into silence: nobody speaking, nothing waiting, no key held back.
                var quiet = !(now != null
                && now.until > world.t)
                && !f.waiting.Exists(w => w.lane == "talk");
                if (!quiet || f.held.Keys().Count > 0 || world.officers.At(due.oi ?? 0)?.alive != true) return;
            }
            if (due.who == "driver") r.nextAt = world.t + REACT_EVERY;
            else r.ackAt = world.t + ACK_EVERY;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "react",
                    who = due.who,
                    text = due.text,
                    dur = dur1,
                    oi = Js.Truthy(due.oi) ? due.oi : (double?)null,
                }
            );
        }

        /// <summary>
        /// How long a reaction line takes, by the voice that will really say it: a suspect cast with their
        /// own actor is timed by that actor's take, not the generic recording (ChatGPT's bug list, Dec 19:
        /// character recordings were cut short). The client plays a 'react' from the driver's slot.
        /// </summary>
        public static double ReactSeconds(World world, IActionSay due)
        {
            return due.who == "driver"
                ? DialogueFloor.LineSeconds(
                    due.text,
                    "driver",
                    SharedVoiceCast.SuspectSlot(world.incident.id, 0, world.driver?.personality?.id)
                )
                : DialogueFloor.LineSeconds(due.text, "officer");
        }
    }
}
