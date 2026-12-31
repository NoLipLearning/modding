// From packages/sim/src/driver/brawl.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DriverBrawl
    {
        /// <summary>
        /// A fight the officer walks in on (a bar fight's `brawlWith`): the suspect is on the other man,
        /// throwing punches, until the officer breaks it up: any order to him, walking right up, the other
        /// man leaving, or a few seconds of the officer standing there watching.
        /// </summary>
        /// <summary>He stops on his own this long after he first sees the officer.</summary>
        internal const double NOTICE_S = 5;

        /// <summary>He takes in the officer only this close (the street is farther).</summary>
        internal const double NOTICE_M = 7;

        /// <summary>Close enough to pull them apart.</summary>
        internal const double SEPARATE_M = 2.5;

        /// <summary>Arm's length: closer than this and he swings.</summary>
        internal const double REACH_M = 0.95;

        internal const double PUNCH_S = 0.25;

        internal static readonly List<string> TAUNTS = new List<string> {
            "Get up! Get up!",
            "You done? Huh? You done?",
            "Say it again! Say it again!",
            "Stay down!",
        };

        internal static readonly List<string> HURT = new List<string> {
            "Get off me!",
            "Get him off me! Get him off me!",
            "My nose! Ow, my nose!",
            "Okay! Okay! Enough!",
        };

        /// <summary>
        /// One tick of the fight: the pose and heading he should take, or null once it's over (and he
        /// turns to the officer like any standing suspect).
        /// </summary>
        public static IEmsCallLiftWas Brawl(World world, double dist)
        {
            var d = world.driver;
            var o = world.officer;
            var c = world.civilians.Find(x => x.id == d.brawl);
            // He notices the officer only once he's close: from the street, the fight goes on.
            if (d.brawlSeenAt < 0
                && dist < NOTICE_M
                && Raycast.LineOfSight(world, Raycast.Above(world, d.pos, 1.6), Raycast.Above(world, o.pos, 1.6)))
                d.brawlSeenAt = world.t;
            var over = c == null || !CiviliansAi.CivActive(c) || c.state == "walk" || (DriverPull.TakesAll(world)
                ? DriverPull.PulledApart(world)
                : !o.alive
                || d.lastCmd > 0
                || dist < SEPARATE_M
                || d.brawlSeenAt >= 0
                && world.t - d.brawlSeenAt > NOTICE_S);
            if (over)
            {
                EndBrawl(world);
                return null;
            }
            var face = V8.Atan2(c.pos.x - d.pos.x, c.pos.z - d.pos.z);
            var drag = DriverPull.PulledTo(world, "driver");
            if (drag != null && DriverPull.IsHeld(world, "driver"))
            {
                var to = new Vec3 { x = drag.x, y = d.pos.y, z = drag.z };
                if (SharedMath.Dist2d(to, d.pos) > 0.15) DriverActions.Chase(world, to, DriverPull.PULL.speed);
                return new EmsCallLiftWas { pose = DriverPile.HAULED, yaw = face };
            }
            // The other man is behind an officer: nobody to hit, so he only squares up.
            if (DriverPull.IsHeld(world, c.id))
                return new EmsCallLiftWas { pose = SkeletonRules.POSES["agitated"], yaw = face };
            if (SharedMath.Dist2d(c.pos, d.pos) > REACH_M)
            {
                return new EmsCallLiftWas {
                    pose = SkeletonRules.POSES["agitated"],
                    yaw = DriverActions.Chase(world, c.pos, 1.6),
                };
            }
            d.punchT = Math.Max(0, d.punchT - Types.DT);
            d.fireCd -= Types.DT;
            // Plan 16 N3: the fist goes back (a visible wind-up) before every punch.
            if (Tells.WindupReady(world, d, "swing", Tells.WindupSeconds(d), d.fireCd))
            {
                d.fireCd = world.rng.Range(0.7, 1.4);
                d.punchT = PUNCH_S;
                c.stagger = 0.45;
                world.events.Add(new SimEvent { t = world.t, type = "brawlHit", by = "driver", id = c.id });
                if (world.rng.Next() < 0.35) DriverActions.DriverSay(world, world.rng.Pick(TAUNTS));
                else if (world.rng.Next() < 0.3) CiviliansAi.CivSay(world, c, world.rng.Pick(HURT));
            }
            return new EmsCallLiftWas {
                pose = d.punchT > 0
                    ? SkeletonRules.POSES["punch"]
                    : Tells.WindingUp(d, "swing") ? SkeletonRules.POSES["hookWindR"] : SkeletonRules.POSES["agitated"],
                yaw = face,
            };
        }

        /// <summary>Broken up: he turns on the officer, and the call's reach beat starts counting.</summary>
        public static void EndBrawl(World world)
        {
            var d = world.driver;
            MissionRules.RaiseFlag(world, "brokenUp");
            d.brawl = null;
            d.punchT = 0;
            d.fireCd = 0;
            var beat = world.incident.beats.Find(b => b.id == "reach");
            if (beat != null && !d.beatDone && d.beatAt <= 0)
                d.beatAt = world.t + world.rng.Range(beat.after[0], beat.after[1]);
            DriverActions.DriverSay(world, DriverLines.FreshLine(world, "agit"), true);
        }
    }
}
