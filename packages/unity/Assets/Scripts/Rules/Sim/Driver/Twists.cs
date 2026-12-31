// From packages/sim/src/driver/twists.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DriverTwists
    {
        /// <summary>Narration for each twist, used by the event log, the incident video and the review.</summary>
        public static readonly Table<string> TWIST_TEXT = new Table<string> {
            ["waistband"] = "The driver pulls a handgun from his waistband.",
            ["pullAway"] = "While being handcuffed, the driver pulls away.",
            ["boltPatdown"] = "During the pat-down, the driver breaks away and runs.",
            ["fakeSurrender"] = "The driver raises his hands, then suddenly reaches back into the car.",
            ["stall"] = "The driver refuses to get out of the car.",
            ["liesCar"] = "The driver's story about the car doesn't match the registration.",
            ["grandson"] = "His drunk grandson is inside and does not want police there.",
            ["jumpsOut"] = "The driver gets out without being told.",
        };

        /// <summary>Secretly picks 0-2 twists for this run. Uses its own seeded stream so other rolls are unchanged.</summary>
        public static List<string> RollTwists(World world)
        {
            object mode = (object)world.opts.twists ?? "none";
            if (Js.Same(mode, "none")) return new List<string>();
            if (Js.IsList(mode)) return new List<string>(Js.ListOf<string>(mode));
            if (Js.Same(mode, "asHappened"))
                return new List<string>(world.incident.asHappened.twists ?? new List<string>());
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 2654435769d), 0));
            var max = world.incident.maxTwists ?? 2;
            var @out = new List<string>();
            foreach (var t in world.incident.twists ?? new List<IncidentTwists>())
            {
                var roll = rng.Next();
                if (@out.Count < max && t.intents.Contains(world.driver.intent) && roll < t.odds) @out.Add(t.id);
            }
            return @out;
        }

        public static bool HasTwist(World w, string id) => w.twists.Contains(id) && !w.twistsFired.Contains(id);

        /// <summary>Logs a twist as it happens (each fires once, and only if its preconditions still hold).</summary>
        public static void FireTwist(World world, string id)
        {
            if (world.twistsFired.Contains(id)) return;
            world.twistsFired.Add(id);
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "twist",
                    id = id,
                    text = Suspects.AboutSuspectText(world, TWIST_TEXT[id]),
                }
            );
        }

        /// <summary>Sets up twist state at the start of the run.</summary>
        public static void ApplyTwists(World world)
        {
            var d = world.driver;
            if (world.twists.Contains("waistband"))
            {
                d.waistGun = true;
                // The gun is on him, not in the car: no reach into the car.
                d.beatDone = true;
            }
            if (world.twists.Contains("stall")) d.exitAt += 40;
            if (world.twists.Contains("jumpsOut"))
            {
                var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0x5bd1e995), 0));
                d.jumpMode = Math.Floor(rng.Next() * 3);
                d.jumpDelay = rng.Range(2, 8);
            }
        }

        /// <summary>How long the "got out without being told" cue shows.</summary>
        internal const double BAILED_CUE_S = 8;

        /// <summary>
        /// A driver with the jump-out twist, still seated, gets out unasked at his own moment: as the officer
        /// closes in, a few seconds after reaching the window, or as the officer walks back to the car.
        /// </summary>
        public static void UpdateJumpOut(World world, bool atWindow, Vec3 seat)
        {
            var d = world.driver;
            if (!HasTwist(world, "jumpsOut") || d.state != "in_car") return;
            if (atWindow && d.atWindowAt < 0) d.atWindowAt = world.t;
            var away = SharedMath.Dist2d(world.officer.pos, seat);
            var go = d.jumpMode == 0
                ? away < 6
                : d.jumpMode == 1
                    ? d.atWindowAt >= 0
                    && world.t >= d.atWindowAt + d.jumpDelay
                    : d.atWindowAt >= 0
                    && !atWindow
                    && away > 8;
            if (!go) return;
            FireTwist(world, "jumpsOut");
            DriverActions.StartExit(world);
            d.tell = new PersonalityStateSeatTell { kind = "bailed", until = world.t + BAILED_CUE_S };
            DriverActions.DriverSay(world, DriverLines.FreshLine(world, "agit"), true);
        }

        internal static readonly List<string> DRAW_STATES = new List<string> {
            "standing",
            "hands_up",
            "holding",
            "kneeling",
        };

        /// <summary>Per-tick twist timers: waistband draw and fake surrender.</summary>
        public static void UpdateTwists(World world)
        {
            var d = world.driver;
            if (d.ragdolled || d.state == "cuffed" || d.state == "down") return;
            if (d.state == "standing" && d.waistGun && !Js.Truthy(d.drawAt) && d.t > 0.5)
                d.drawAt = world.t + world.rng.Range(9, 16);
            if (d.waistGun && Js.Truthy(d.drawAt) && world.t >= d.drawAt)
            {
                if (!DRAW_STATES.Contains(d.state))
                {
                    d.drawAt = 0;
                    return;
                }
                // Plan 16 N3: his hand drifts to his waistband for a beat before the gun is out.
                if (!Tells.WindupReady(world, d, "draw")) return;
                d.drawAt = 0;
                d.waistGun = false;
                d.gunOut = true;
                d.phoneOut = false;
                d.intent = "fight";
                FireTwist(world, "waistband");
                world.events.Add(new SimEvent { t = world.t, type = "reveal", item = "gun" });
                DriverActions.SetState(world, "armed");
                d.fireCd = d.firstShot;
                DriverActions.DriverSay(world, "You ain't taking me in!", true);
                return;
            }
            if (HasTwist(world, "fakeSurrender") && d.state == "hands_up" && !Js.Truthy(d.surrenderAt))
                d.surrenderAt = world.t + world.rng.Range(2, 4);
            if (Js.Truthy(d.surrenderAt) && world.t >= d.surrenderAt)
            {
                d.surrenderAt = 0;
                if (d.state != "hands_up" || d.gunOut) return;
                FireTwist(world, "fakeSurrender");
                DriverMood.Bump(world, "deception", 20);
                if (d.waistGun)
                {
                    d.drawAt = world.t;
                    return;
                }
                d.beatDone = true;
                DriverActions.SetState(world, "reaching");
                world.events.Add(new SimEvent { t = world.t, type = "reach" });
                DriverActions.DriverSay(world, "Hold on—", true);
            }
        }
    }
}
