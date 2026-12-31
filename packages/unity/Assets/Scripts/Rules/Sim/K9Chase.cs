// From packages/sim/src/k9Chase.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class K9Chase
    {
        /// <summary>
        /// The K9 after a runner (Eric's K9 plan, step 2). Somebody on foot runs, the officer sends the dog (or
        /// his handler does, a few seconds later), he runs the man down and gets him by the pants. The pants
        /// come down, the man goes down with them, and the dog hangs on until the cuffs are on.
        /// He is never sent at a gun or a knife, and he leaves a man alone once he is cuffed.
        /// </summary>
        /// <summary>Faster than anybody on two legs (a healthy runner does about 4.9).</summary>
        internal const double SPRINT = 6.6;

        internal const double BITE_M = 0.85;

        /// <summary>The handler sends him by himself after this long.</summary>
        internal const double HANDLER_SENDS_S = 3.5;

        /// <summary>From his ankles to the dog's middle, while he pulls.</summary>
        internal const double PULL_M = 0.62;

        /// <summary>A chase he can't finish is called off.</summary>
        internal const double GIVE_UP_S = 25;

        /// <summary>How long he hangs on to the pants if nobody comes with the cuffs.</summary>
        internal const double HOLD_S = 25;

        public static readonly List<string> SEND_LINES = new List<string> {
            "Get him! Get him, Biscuit!",
            "Biscuit! Go!",
            "Sir, that's a dog. You can't outrun a dog.",
        };

        public const string CAUGHT_RADIO = "K9 Unit 9: Sergeant Biscuit has him by the pants. It's just the pants. We think.";

        public static readonly List<string> CAUGHT_LINES = new List<string> {
            "Ow! He's got my pants! He's got my pants!",
            "Okay! Okay! My pants! Get him off my pants!",
            "Dude, my pants! I'm not wearing the good ones!",
        };

        /// <summary>Somebody the dog may be sent after: on foot, running, with nothing in his hands. Suspect index, or -1.</summary>
        public static double Runner(World world)
        {
            // Nobody sets a dog on the man by the pond.
            if (K9CalmRules.IsCrisis(world)) return -1;
            bool Runs(Driver d) => d.state == "flee" && !d.escaped && !d.gunOut && !d.knifeOut && d.hp > 0;
            // An officer's order comes in the turn of the suspect it is about: that one first.
            return Runs(world.driver) ? world.si : Suspects.AllSuspects(world).FindIndex(Runs);
        }

        /// <summary>Where the cloth is: between his ankles.</summary>
        internal static XZ FeetOf(Driver d)
        {
            var p = d.ragdoll?.pos;
            if (p == null) return new XZ { x = d.pos.x - V8.Sin(d.yaw) * 0.6, z = d.pos.z - V8.Cos(d.yaw) * 0.6 };
            var l = RagdollBody.P.footL * 3;
            var r = RagdollBody.P.footR * 3;
            return new XZ { x = (p[(int)l] + p[(int)r]) / 2, z = (p[(int)(l + 2)] + p[(int)(r + 2)]) / 2 };
        }

        internal static bool Free(K9Unit k) =>
            k.phase != "waiting"
            && k.phase != "gone"
            && k.chase == null
            && k.bolt == null
            && k.down == null
            && !Js.Truthy(k.lame);

        /// <summary>True when this officer can send the dog right now.</summary>
        public static bool CanSendDog(World world)
        {
            var k = world.k9;
            var o = world.officer;
            return k != null && Free(k) && o.alive && o.down == null && o.seated != true && Runner(world) >= 0;
        }

        internal static void Send(World world, double who)
        {
            var k = world.k9;
            k.chase = new K9UnitChase { who = who, at = world.t, pathAt = 0, caught = -1 };
            k.petUntil = null;
            k.path = new List<Vec3>();
            k.dog.mode = "walk";
            world.events.Add(new SimEvent { t = world.t, type = "k9", result = "sent" });
        }

        /// <summary>The officer's order.</summary>
        public static void SendDog(World world)
        {
            var n = world.k9.sent ?? 0;
            world.k9.sent = n + 1;
            world.k9.tired = null;
            Send(world, Runner(world));
            MissionRules.OfficerSay(world, SEND_LINES[(int)((Js.Ushr(world.seed, 4) + n) % SEND_LINES.Count)]);
        }

        /// <summary>He is done with the man: back to waiting about, pleased with himself.</summary>
        internal static void LetGo(World world, string mode)
        {
            var k = world.k9;
            k.chase = null;
            k.phase = "result";
            k.since = world.t;
            k.dog.mode = mode;
        }

        /// <summary>Runs the chase and the hold. True while the dog is busy with it (the rest of his visit waits).</summary>
        public static bool UpdateChase(World world)
        {
            var k = world.k9;
            if (k.chase == null)
            {
                var who = Free(k) ? Runner(world) : -1;
                if (who < 0)
                {
                    k.sawRun = null;
                    return false;
                }
                k.sawRun ??= world.t;
                if (k.tired == true || world.t - k.sawRun.Value < HANDLER_SENDS_S) return false;
                Send(world, who);
            }
            var c = k.chase;
            var d = Suspects.SuspectAt(world, c.who);
            if (d == null || d.escaped || d.hp <= 0 || d.state == "cuffed")
            {
                LetGo(world, d?.state == "cuffed" && c.caught >= 0 ? "play" : "stand");
                return true;
            }
            var dog = k.dog;
            if (c.caught < 0)
            {
                // He stopped, fell or pulled something: that is the officers' business again.
                // Beaten once, his handler doesn't send him again. An officer still can.
                if (world.t - c.at > GIVE_UP_S) k.tired = true;
                if (d.state != "flee" || d.gunOut || d.knifeOut || k.tired == true)
                {
                    LetGo(world, "stand");
                    return true;
                }
                if (SharedMath.Dist2d(dog.pos, d.pos) > BITE_M)
                {
                    if (world.t >= c.pathAt || k.path.Count == 0)
                    {
                        k.path = Nav.FindPath(world.level, dog.pos, d.pos) ?? new List<Vec3> { new Vec3(d.pos) };
                        c.pathAt = world.t + 0.3;
                    }
                    dog.yaw = WalkRules.WalkStep(world, dog.pos, k.path, SPRINT, 0.25).yaw;
                    return true;
                }
                c.caught = world.t;
                k.path = new List<Vec3>();
                dog.mode = "tug";
                Suspects.AsSuspect(
                    world,
                    c.who,
                    () =>
                    {
                        RagdollControl.StartRagdoll(world, "takedown");
                        DriverActions.SetState(world, "prone");
                        world.driver.pantsDown = true;
                        world.events.Add(
                            new SimEvent {
                                t = world.t,
                                type = "k9",
                                result = "grab",
                                si = Js.Truthy(c.who) ? c.who : (double?)null,
                            }
                        );
                        DriverActions.DriverSay(
                            world,
                            CAUGHT_LINES[(int)(Js.Ushr(world.seed, 5) % CAUGHT_LINES.Count)],
                            true
                        );
                    }
                );
                MissionRules.Radio(world, CAUGHT_RADIO);
                return true;
            }
            // Back on his feet, or something in his hand: the dog lets go and gets clear, and the pants come up.
            if (d.gunOut
                || d.knifeOut
                || new List<string> { "flee", "rising", "armed", "reaching", "standing" }.Contains(d.state))
            {
                d.pantsDown = null;
                LetGo(world, "stand");
                return true;
            }
            // Hanging on: he backs off with the cloth in his teeth, always at the ankles.
            var feet = FeetOf(d);
            var @out = Js.Or(V8.Hypot(feet.x - d.pos.x, feet.z - d.pos.z), 1);
            var spot = new XZ {
                x = feet.x + (feet.x - d.pos.x) / @out * PULL_M,
                z = feet.z + (feet.z - d.pos.z) / @out * PULL_M,
            };
            var far = V8.Hypot(spot.x - dog.pos.x, spot.z - dog.pos.z);
            var s = far > 0.03 ? Math.Min(1, 2 * Types.DT / far) : 0;
            dog.pos.x += (spot.x - dog.pos.x) * s;
            dog.pos.z += (spot.z - dog.pos.z) * s;
            dog.yaw = V8.Atan2(feet.x - dog.pos.x, feet.z - dog.pos.z);
            if (world.t - c.caught > HOLD_S) LetGo(world, "sit");
            return true;
        }
    }
}
