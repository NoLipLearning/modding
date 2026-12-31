// From packages/sim/src/dialogue/interrupt.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class InterruptMoodEntry
    {
        public double anger;
        public double panic;
    }

    public static class DialogueInterrupt
    {
        /// <summary>
        /// Interruptions (plans/10-dialogue-flow.md, step 4). The officer can always speak: a question over
        /// someone's answer stops them mid-word (floor.ts does that part) and here the person takes it the
        /// way their mood says. Two moods also cut into the officer's longer lines now and then. Like the
        /// beats, none of it uses the dice.
        /// </summary>
        /// <summary>What being talked over does to them: a little anger for everyone, more for some.</summary>
        public static readonly Table<InterruptMoodEntry> INTERRUPT_MOOD = new Table<InterruptMoodEntry> {
            ["calm"] = new InterruptMoodEntry { anger = 1, panic = 0 },
            ["nervous"] = new InterruptMoodEntry { anger = 1, panic = 4 },
            ["drunk"] = new InterruptMoodEntry { anger = 0, panic = 0 },
            ["hostile"] = new InterruptMoodEntry { anger = 5, panic = 0 },
        };

        /// <summary>How far into the officer's line their word comes: the drunk one takes a while to notice.</summary>
        internal static readonly Table<double?> NOTICE = new Table<double?> {
            ["calm"] = 0.3,
            ["nervous"] = 0.2,
            ["hostile"] = 0.12,
            ["drunk"] = 0.9,
        };

        /// <summary>How often a flustered (nervous) person has to find their place before the next answer.</summary>
        public const double LOST_PLACE_ODDS = 0.5;

        /// <summary>
        /// The officer's line has to be this long for anyone to cut into it. Was 2.8 until his VoxCPM voice, which
        /// talks faster: the same share of his lines (about 6 in 10) is long enough at 2.1.
        /// </summary>
        public const double BUTT_MIN_LINE = 2.1;

        /// <summary>How often the two moods that do it cut in, and the least time between two.</summary>
        public static readonly Table<double?> BUTT_ODDS = new Table<double?> { ["hostile"] = 0.3, ["drunk"] = 0.25 };

        public const double BUTT_EVERY = 25;

        internal static readonly List<string> LISTENING = new List<string> {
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

        /// <summary>Once a tick, after the floor and the reactions.</summary>
        public static void UpdateInterruptions(World world)
        {
            var f = world.floor;
            var d = world.driver;
            var now = f.now.talk;

            // The officer just cut in on the suspect's line.
            var c = f.cutIn;
            f.cutIn = null;
            if (c != null && c.who.Starts("driver:") && now != null)
            {
                var mood = d.temper.kind;
                var m = INTERRUPT_MOOD[mood];
                if (Js.Truthy(m.anger)) DriverMood.Bump(world, "anger", m.anger);
                if (Js.Truthy(m.panic)) DriverMood.Bump(world, "panic", m.panic);
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "interrupt",
                        by = "officer",
                        mood = mood,
                        oi = Js.Truthy(c.by) ? c.by : (double?)null,
                    }
                );
                var text = Pick(world, DialogueStory.COMMON.interruptions[mood], 11);
                // Their word lands under the line that cut them off; it holds nothing up.
                if (Js.Truthy(text))
                    f.react.due = new FloorReactDue {
                        at = world.t + Math.Min(NOTICE[mood].Value, Math.Max(0.1, now.until - world.t - 0.3)),
                        who = "driver",
                        text = text,
                        line = now.from,
                        must = true,
                    };
            }

            // A hostile or drunk person cutting into a long line of the officer's.
            if (now != null && now.conv == true && now.from == world.t)
            {
                f.butt = null;
                var dur = now.until - now.from;
                var odds = BUTT_ODDS[d.temper.kind];
                var o = world.officers.At(Js.Or(Js.Num(now.who.Slice(8)), 0)) ?? world.officer;
                if (odds != null
                    && (f.exchange == null
                    || f.exchange.until != null)
                    && c == null
                    && dur >= BUTT_MIN_LINE
                    && world.t >= f.buttAt
                    && LISTENING.Contains(d.state)
                    && !Js.Truthy(d.slump)
                    && SharedMath.Dist2d(o.pos, d.pos) < 10
                    && DialogueBeats.Chance(world, 13) < odds.Value)
                {
                    var text = Pick(world, DialogueStory.COMMON.buttIn[d.temper.kind], 14);
                    if (Js.Truthy(text))
                        f.butt = new FloorButt {
                            at = now.from + dur * (0.5 + 0.2 * DialogueBeats.Chance(world, 15)),
                            line = now.from,
                            text = text,
                        };
                }
            }
            var b = f.butt;
            if (b == null || world.t < b.at) return;
            f.butt = null;
            // Only into the line it was aimed at, while he is still saying it and they are still listening.
            if (now == null
                || now.from != b.line
                || now.until - world.t < 0.5
                || !LISTENING.Contains(d.state)
                || Js.Truthy(d.slump))
                return;
            f.buttAt = world.t + BUTT_EVERY;
            f.react.due = null;
            world.events.Add(new SimEvent { t = world.t, type = "interrupt", by = "driver", mood = d.temper.kind });
            DialogueFloor.Say(
                world,
                new Line { type = "speak", who = "driver", text = b.text },
                new SayOpts { how = "butt" }
            );
        }
    }
}
