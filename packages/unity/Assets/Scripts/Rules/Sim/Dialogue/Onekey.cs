// From packages/sim/src/dialogue/onekey.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FirmEntry
    {
        public double pressure;
        public double anger;
        public double panic;
    }

    public static class DialogueOnekey
    {
        /// <summary>
        /// One key holds a conversation (plans/10-dialogue-flow.md, step 7). The line a tap of the talk key
        /// says is the one a sensible officer would say next, so a new player can work a whole traffic stop
        /// with one key: why I stopped you, license, run it, and then what the answer calls for. Holding
        /// the key a moment longer says the same line firmly. Asking what was already answered gets told so.
        /// </summary>
        /// <summary>
        /// The next step of a traffic stop with the driver still seated: the thing the stop is waiting on.
        /// Null when there is nothing the stop itself needs (small talk fills the time), or off a stop.
        /// </summary>
        public static string StopNext(World w)
        {
            var d = w.driver;
            if (!StopRules.IsStop(w) || w.mission.ended || d.story == null || Js.Truthy(d.slump) || d.state != "in_car")
                return null;
            bool Asked(string id) => d.askedQ.Contains(id);
            if (!StopRules.HasLicense(w) && !Asked("why") && !Asked("license") && !w.proc.explained) return "ask:why";
            // A lie about drinking that the evidence caught out: he comes out of the car for the tests.
            if (d.story.facts.Exists(f => f.id == "drinking" && f.caught && f.lying)) return "out";
            // No license in hand: ask once. Someone who "left it at home" is not asked for ever.
            if (!StopRules.HasLicense(w)) return Asked("license") ? null : "ask:license";
            if (StopRules.CanRunByRadio(w)) return StopRules.AtPatrolCar(w) ? "laptop" : "runLicense";
            // Waiting on dispatch.
            if (!StopRules.LicenseRan(w)) return null;
            var record = StopRules.RecordOf(w);
            // Wanted, a stolen car or a drunk: he comes out of the car.
            if (StopRules.WANTED.Contains(record)) return "out";
            if (!w.proc.explained) return "explain";
            return record == "clean" ? "warn" : "ticket";
        }

        /// <summary>What saying a line firmly does to each mood: nervous people jump to it, hostile ones bristle.</summary>
        public static readonly Table<FirmEntry> FIRM = new Table<FirmEntry> {
            ["calm"] = new FirmEntry { pressure = 1.15, anger = 0, panic = 0 },
            ["nervous"] = new FirmEntry { pressure = 1.5, anger = 0, panic = 4 },
            ["drunk"] = new FirmEntry { pressure = 1.15, anger = 0, panic = 0 },
            ["hostile"] = new FirmEntry { pressure = 1, anger = 6, panic = 0 },
        };

        /// <summary>A line said firmly: moves the mood, and gives back how much harder an order lands.</summary>
        public static double Firmly(World world, string group)
        {
            // The radio does not care how you say it.
            if (group == "radio") return 1;
            var f = FIRM[world.driver.temper.kind];
            if (Js.Truthy(f.anger)) DriverMood.Bump(world, "anger", f.anger);
            if (Js.Truthy(f.panic)) DriverMood.Bump(world, "panic", f.panic);
            world.events.Add(new SimEvent { t = world.t, type = "firm", mood = world.driver.temper.kind });
            return group == "order" ? f.pressure : 1;
        }

        /// <summary>How asking the same thing again lands, by mood.</summary>
        public static readonly Table<InterruptMoodEntry> AGAIN_MOOD = new Table<InterruptMoodEntry> {
            ["calm"] = new InterruptMoodEntry { anger = 1, panic = 0 },
            ["nervous"] = new InterruptMoodEntry { anger = 0, panic = 3 },
            ["drunk"] = new InterruptMoodEntry { anger = 0, panic = 0 },
            ["hostile"] = new InterruptMoodEntry { anger = 4, panic = 0 },
        };

        /// <summary>The officer asked something they have already answered: they say so, by mood.</summary>
        public static void SaidAlready(World world)
        {
            var mood = world.driver.temper.kind;
            var lines = DialogueStory.COMMON.alreadyAsked[mood];
            var m = AGAIN_MOOD[mood];
            if (Js.Truthy(m.anger)) DriverMood.Bump(world, "anger", m.anger);
            if (Js.Truthy(m.panic)) DriverMood.Bump(world, "panic", m.panic);
            world.events.Add(new SimEvent { t = world.t, type = "again", mood = mood });
            // Remember the last objection even if a different question came between repetitions.
            var previous = world.events.Slice(-80).Reversed().Find(
                e => e.type == "speak"
                && Js.Same(e.who, "driver")
                && (e.si ?? 0) == world.si
                && lines.Contains(e.text)
            );
            var fresh = previous?.type == "speak"
            && lines.Count > 1
                ? lines.FindAll(text => text != previous.text)
                : lines;
            DriverActions.DriverSay(world, fresh[(int)Math.Floor(DialogueBeats.Chance(world, 41) * fresh.Count)], true);
        }
    }
}
