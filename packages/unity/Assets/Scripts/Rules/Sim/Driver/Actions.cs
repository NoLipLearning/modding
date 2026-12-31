// From packages/sim/src/driver/actions.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class DriverSayReply
    {
        public bool? lying;
        public double? pause;
    }

    public static class DriverActions
    {
        /// <summary>"Walk back" brings him this close to the officer (metres), then he stops.</summary>
        public const double WALKBACK_STOP = 2.4;

        /// <summary>How wide he is, walking around walls.</summary>
        internal const double BODY_RADIUS = 0.3;

        /// <summary>Getting out, he has left the seat after this long (s); hit before that, he slumps this long and falls out.</summary>
        public const double OUT_OF_SEAT_S = 0.6;

        internal const double SLUMP_S = 0.45;

        /// <summary>On his feet with his back to the officer and his hands behind him: he can be cuffed as he stands.</summary>
        public static void TurnForCuffs(Driver d)
        {
            d.handsBehind = true;
            d.facingAway = true;
            d.walkBack = false;
        }

        public static void SetState(World world, string s)
        {
            var d = world.driver;
            if (StageRules.Tied(d) && (s == "flee" || s == "kneeling" || s == "prone")) s = "hands_up";
            if (d.state == s) return;
            if (d.state == "cuffed" && s == "down") d.inCuffs = true;
            else if (s != "down") d.inCuffs = null;
            // Knocked flat while still reeling from a shot: that is the fall it was going to end in. (Left on, it
            // dropped him a second time, out of nowhere, once he had fought his way back up.)
            if (s == "down" || s == "prone" || s == "tased")
            {
                if (d.fight != null) d.fight.hurt = null;
            }
            // Hit at the wheel he slumps for a moment first; halfway out of the door he drops right there.
            d.fallOut = null;
            if (s == "down" || s == "prone" || s == "tased")
            {
                if (d.state == "in_car" || d.state == "exiting" && d.t < OUT_OF_SEAT_S) d.fallOut = world.t + SLUMP_S;
                else if (d.state == "exiting") d.fallOut = world.t;
            }
            if (!new List<string> { "cuffed", "kneeling", "prone", "hands_up" }.Contains(s)) d.handsBehind = false;
            if (s != "standing") StageRules.EndDoing(world, d, s != "flee");
            d.state = s;
            d.t = 0;
            d.grab = null;
            // A wind-up belongs to the state he was in.
            d.windup = null;
            d.windupDone = null;
        }

        /// <summary>
        /// The suspect says something. `force` is an answer or anything else that must be heard: it takes
        /// its turn, after the pause this person takes before speaking (longer for a lie, plus `pause`).
        /// Without it the line is a passing remark.
        /// </summary>
        public static void DriverSay(World world, string text, bool force = false, DriverSayReply reply = null)
        {
            reply ??= new DriverSayReply();
            var d = world.driver;
            if (!force && world.t < d.speakAt) return;
            if (force && world.floor.lostPlace)
            {
                // Flustered by being cut off: they have to find their place first.
                world.floor.lostPlace = false;
                var lost = DialogueStory.COMMON.lostPlace.At(Math.Floor(
                    DialogueBeats.Chance(world, 16) * DialogueStory.COMMON.lostPlace.Count
                ));
                if (Js.Truthy(lost) && DialogueBeats.Chance(world, 12) < DialogueInterrupt.LOST_PLACE_ODDS)
                    text = $"{lost} {text}";
            }
            if (force && world.floor.confused)
            {
                // Two officers asked at once: they say so, then answer the second.
                world.floor.confused = false;
                var lines = DialogueStory.COMMON.oneAtATime[d.temper.kind];
                text = $"{lines[(int)Math.Floor(DialogueBeats.Chance(world, 51) * lines.Count)]} {text}";
            }
            // Don't queue talk faster than it can be heard: spoken length plus a pause.
            double words = text.SplitBy(Js.Re(@"\s+", "")).FindAll(x => Js.Truthy(x)).Count;
            d.speakAt = world.t + words / 2.6 + world.rng.Range(6, 10);
            var tag = DriverTemper.TemperTag(world, d);
            var line = new Line { type = "speak", who = "driver", text = text, tag = Js.Truthy(tag) ? tag : null };
            if (!force) DialogueFloor.Say(world, line, new SayOpts { how = "remark" });
            else
                DialogueFloor.Say(
                    world,
                    line,
                    new SayOpts { beat = DialogueBeats.ReplyBeat(world, reply.lying ?? false) + (reply.pause ?? 0) }
                );
        }

        /// <summary>What he says as the cuffs go on, by mood.</summary>
        public static void CuffWords(World world)
        {
            var lines = DialogueStory.COMMON.cuffing[world.driver.temper.kind];
            DriverSay(world, lines[(int)Math.Floor(DialogueBeats.Chance(world, 63) * lines.Count)], true);
        }

        public static void StartExit(World world)
        {
            // Nobody steps out of a moving car. Standing (somebody is in front of it), he can still be got out.
            if (world.driver.state != "in_car" || StopCar.StopCarMoving(world)) return;
            SetState(world, "exiting");
            world.events.Add(new SimEvent { t = world.t, type = "exit" });
        }

        /// <summary>The officer takes them by the arm and has them out of the seat and on the ground.</summary>
        public static bool PullOut(World world)
        {
            if (world.driver.state != "in_car") return false;
            world.driver.pulled = true;
            StartExit(world);
            return true;
        }

        /// <summary>Drops whatever weapon is in hand (gun or knife) where the officer can pick it up.</summary>
        public static void DropGun(World world)
        {
            var d = world.driver;
            if (!d.gunOut && !d.knifeOut) return;
            var item = d.gunOut ? "gun" : "knife";
            var big = d.gunOut && Js.Truthy(d.big) ? (IBig)new Big { big = d.big } : new Tag();
            d.gunOut = false;
            d.knifeOut = false;
            d.big = null;
            d.burst = null;
            var hand = Raycast.DriverSkeleton(world).handR.p;
            var pos = new Vec3 {
                x = hand.x + world.rng.Range(-0.3, 0.3),
                y = 0.02,
                z = hand.z + world.rng.Range(-0.3, 0.3),
            };
            pos.y += SharedTerrain.HeightAt(world.level, pos.x, pos.z);
            var ry = world.rng.Range(0, 6);
            world.groundGun = Js.Make(new GroundGun { visible = true, pos = pos, ry = ry, item = item }, o1 =>
            {
                o1.Assign(big);
            });
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "drop", pos = pos, ry = ry, item = item }, o2 =>
                {
                    o2.Assign(big);
                })
            );
        }

        public static void DropPhone(World world)
        {
            if (!world.driver.phoneOut) return;
            world.driver.phoneOut = false;
            world.events.Add(new SimEvent { t = world.t, type = "dropItem" });
        }

        /// <summary>True when the officer's raised weapon points at the driver's chest (within ~12.6°, under 25 m).</summary>
        public static bool AimedAtDriver(World world)
        {
            var o = world.officer;
            // Nobody is aiming at somebody they have not found yet.
            if (o.weapon == 0 || o.aimBlend < 0.6 || world.driver.hide?.phase == "down") return false;
            var s = Raycast.DriverSkeleton(world);
            var c = SkeletonRules.Apply(s.spine.R, new Vec3 { x = 0, y = 0.3, z = 0 });
            var chest = new Vec3 { x = s.spine.p.x + c.x, y = s.spine.p.y + c.y, z = s.spine.p.z + c.z };
            var eye = Player.EyeOf(o);
            var to = new Vec3 { x = chest.x - eye.x, y = chest.y - eye.y, z = chest.z - eye.z };
            var d = V8.Hypot(to.x, to.y, to.z);
            var cp = V8.Cos(o.pitch);
            var f = new Vec3 { x = -V8.Sin(o.yaw) * cp, y = V8.Sin(o.pitch), z = -V8.Cos(o.yaw) * cp };
            var cos = (f.x * to.x + f.y * to.y + f.z * to.z) / Js.Or(d, 1);
            return d < 25 && V8.Acos(Math.Max(-1, Math.Min(1, cos))) < 0.22;
        }

        /// <summary>Walks or runs toward a point around walls (re-planning twice a second). Returns the heading.</summary>
        public static double Chase(World world, Vec3 to, double speed)
        {
            var d = world.driver;
            if (world.t >= d.pathAt || d.path.Count == 0)
            {
                d.path = Nav.FindPath(world.level, d.pos, to) ?? new List<Vec3> { new Vec3(to) };
                d.pathAt = world.t + 0.5;
            }
            d.pos = new Vec3(d.pos);
            return WalkRules.WalkStep(
                world,
                d.pos,
                d.path,
                speed * Modifiers.ModStamina(world.t, world.opts.mods),
                BODY_RADIUS,
                d.state == "flee"
            ).yaw;
        }
    }
}
