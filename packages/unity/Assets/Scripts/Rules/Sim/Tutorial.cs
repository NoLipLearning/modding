// From packages/sim/src/tutorial.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Tutorial
    {
        /// <summary>How far the officer walks, and how far they turn (radians), before "move" and "look" count.</summary>
        internal const double WALK_M = 1.5;

        internal const double TURN_RAD = 0.6;

        /// <summary>Seconds a step stays up before it can finish, unless the step says otherwise.</summary>
        internal const double HOLD_S = 1.5;

        public static void SetFlag(World w, string name)
        {
            if (w.mission.flags.Contains(name)) return;
            w.mission.flags.Add(name);
            w.events.Add(new SimEvent { t = w.t, type = "flag", name = name });
        }

        /// <summary>
        /// The ride-along tutorial (an incident with `tutorial` steps). Watches what the first officer does
        /// and sets `did:*` flags the steps' conditions can use: moved, looked, light (flashlight switched), pistol, taser,
        /// holster, notes. Then it walks the steps in order: each is announced with a `tutorial` event
        /// when it comes up, and finishes once it has been up for its `hold` time and its `done` holds.
        /// Pure sim: the same inputs always give the same steps.
        /// </summary>
        public static void UpdateTutorial(World world, PlayerInput input)
        {
            var tut = world.mission.tut;
            var steps = world.incident.tutorial;
            var o = world.officers.At(0);
            if (tut == null || steps == null || o == null || world.opts.patrol == true && world.opts.rideAlong != true)
                return;
            if (world.tick == 1 && tut.step == 0)
            {
                tut.x = o.pos.x;
                tut.z = o.pos.z;
                tut.yaw = o.yaw;
            }
            if (V8.Hypot(o.pos.x - tut.x, o.pos.z - tut.z) > WALK_M) SetFlag(world, "did:moved");
            if (Math.Abs(SharedMath.WrapAngle(o.yaw - tut.yaw)) > TURN_RAD) SetFlag(world, "did:looked");
            if (input?.flashlightToggle == true) SetFlag(world, "did:light");
            if (o.weapon == 1) SetFlag(world, "did:pistol");
            if (o.weapon == 2) SetFlag(world, "did:taser");
            if (o.weapon == 0 && world.mission.flags.Contains("did:taser")) SetFlag(world, "did:holster");
            if (input?.notes == true) SetFlag(world, "did:notes");

            var step = steps.At(tut.step);
            if (step == null) return;
            if (tut.at < 0)
            {
                tut.at = world.t;
                world.events.Add(
                    new SimEvent { t = world.t, type = "tutorial", id = step.id, n = tut.step, text = step.say }
                );
            }
            else if (world.t - tut.at >= (step.hold ?? HOLD_S) && MissionRules.CheckCondition(world, step.done))
            {
                tut.step += 1;
                tut.at = -1;
            }
        }
    }
}
