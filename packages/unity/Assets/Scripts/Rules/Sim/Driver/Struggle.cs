// From packages/sim/src/driver/struggle.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class DriverStruggleShape
    {
        public List<double> pose;
        public double rate;
        public double? yaw;
    }

    public static class DriverStruggle
    {
        /// <summary>
        /// After a taser cycle ends, a suspect who doesn't want to go to jail fights to get back up: he
        /// thrashes, pushes up onto his hands and knees, and gets to his feet unless the officer holds him
        /// down (holding F on him pins him while the cuffs go on), sends another cycle down the wires, or
        /// talks him into giving up.
        /// </summary>
        /// <summary>Seconds of fighting it takes him to get up when nobody holds him down.</summary>
        internal static readonly Table<double?> RISE_S = new Table<double?> {
            ["fight"] = 2.8,
            ["flee"] = 2.3,
            ["comply"] = 3.6,
        };

        /// <summary>Chance he fights on once a cycle ends, by intent (halved for each cycle after the first).</summary>
        internal static readonly Table<double?> RESIST = new Table<double?> {
            ["fight"] = 0.9,
            ["flee"] = 0.8,
            ["comply"] = 0.12,
        };

        /// <summary>An officer this close who is cuffing him has him pinned.</summary>
        internal const double PIN_M = 1.6;

        /// <summary>Ground he loses per second while pinned.</summary>
        internal const double PIN_LOSS = 0.6;

        /// <summary>Pelvis this high (m) means he is up on hands and knees.</summary>
        internal const double UP_Y = 0.28;

        /// <summary>No body point further than this (m) from the hands-and-knees pose when he gets up.</summary>
        internal const double MATCH_M = 0.2;

        /// <summary>Seconds between his shouts while he struggles.</summary>
        internal const double SHOUT_S = 2.2;

        /// <summary>He takes this long, once up on hands and knees, to get to his feet.</summary>
        internal const double RISE_POSE_S = 1.2;

        /// <summary>The first words come this long into a cycle, once the scream itself is out of the way (s).</summary>
        internal const double WORDS_S = 2;

        /// <summary>A breath between one thing screamed and the next (s).</summary>
        internal const double BREATH_S = 0.35;

        /// <summary>Nothing is screamed twice within this long (s).</summary>
        internal const double SAID_S = 12;

        /// <summary>
        /// While the cycle runs he screams words: one thing at a time, each of them to its end, and never the same one
        /// again (Eric, Dec 26: "almost robot sound reaction and it repeated 3 times". A line of three and a half
        /// seconds was started again every second and a half). Out of words, he only shakes.
        /// </summary>
        public static void TaseScreams(World world)
        {
            var d = world.driver;
            if (d.t < WORDS_S || d.t > world.equipment.taser.tasedFor - 0.8 || world.t < (d.screamAt ?? 0)) return;
            // He doesn't wait his turn, but an officer mid-order is not shouted down, and neither is he by himself.
            var now = world.floor.now.talk;
            var me = $"driver::{Js.Str(world.si)}";
            if (now != null && now.until > world.t && (now.who.Starts("officer:") || now.who == me)) return;
            var said = new JsSet<string>();
            for (int i = world.events.Count - 1; i >= 0
            && world.events[i].t > world.t - SAID_S; i--)
            {
                var e = world.events[i];
                if (e.type == "speak") said.Add(e.text);
            }
            var screams = DriverYelps.PainOf(world, "tased", DriverYelps.TASE_SCREAMS);
            var at = d.tasedCount * 3 + 1;
            var text = screams.Map((_, i) => screams[(int)((at + i) % screams.Count)]).Find(x => !said.Has(x));
            if (!Js.Truthy(text)) return;
            DialogueFloor.Say(
                world,
                new Line { type = "speak", who = "driver", text = text },
                new SayOpts { how = "cut" }
            );
            d.screamAt = Math.Max(world.t, world.floor.now.talk?.until ?? 0) + BREATH_S;
        }

        /// <summary>The cycle is over: he gives up and stays down, or starts fighting to get back up.</summary>
        public static void AfterTase(World world)
        {
            var d = world.driver;
            var odds = RESIST[d.intent].Value * V8.Pow(
                0.5,
                Math.Max(0, d.tasedCount - 1)
            ) * (d.compliance >= 70 ? 0.4 : 1);
            if (d.wounded || d.hp <= 40 || world.rng.Next() >= odds)
            {
                DriverActions.SetState(world, "prone");
                d.compliance = 100;
                return;
            }
            DriverActions.SetState(world, "struggling");
            d.rise = 0;
            d.compliance = Math.Min(d.compliance, 15);
            DriverActions.DriverSay(
                world,
                world.rng.Pick(DriverYelps.Fitting(DriverYelps.PainOf(world, "held", DriverYelps.STRUGGLE_LINES), false)),
                true
            );
        }

        /// <summary>An officer is on him, putting the cuffs on: he can thrash but can't get up.</summary>
        public static bool Pinned(World world)
        {
            var d = world.driver;
            return world.officers.Exists(o => o.alive && o.cuffProg > 0 && SharedMath.Dist2d(o.pos, d.pos) < PIN_M);
        }

        /// <summary>One tick of the fight on the ground (the state machine side; the body is moved by `struggleDrive`).</summary>
        public static void Struggle(World world)
        {
            var d = world.driver;
            var pin = Pinned(world);
            // Dec 19: a man this wound up shrugs it off faster, and may tear the wires out as he gets going.
            d.rise = SharedMath.Clamp(
                d.rise + (pin
                    ? -PIN_LOSS * Types.DT
                    : Types.DT / (RISE_S[d.intent].Value * (DriverFight.Adrenaline(d) ? 0.8 : 1))),
                0,
                1
            );
            DriverFight.PullProbes(world);
            if (Math.Floor(d.t / SHOUT_S) != Math.Floor((d.t - Types.DT) / SHOUT_S))
                DriverActions.DriverSay(
                    world,
                    world.rng.Pick(
                        DriverYelps.Fitting(DriverYelps.PainOf(world, "held", pin ? DriverYelps.PINNED_LINES : DriverYelps.STRUGGLE_LINES), pin)
                    ),
                    true
                );
            var rd = d.ragdoll;
            // Up on hands and knees, and the body is close to that pose, so the switch to animation is smooth.
            var up = rd != null && rd.pos[(int)(RagdollBody.P.pelvis * 3 + 1)] > UP_Y && (rd.drive == null || OffPose(
                rd.pos,
                rd.drive.target
            ) < MATCH_M);
            // Wedged somewhere he can't push up (against a car, say), he still gets up in the end.
            if (d.rise >= 1 && !pin && (up || d.t > RISE_S[d.intent].Value * 2.2)) StandUp(world);
        }

        internal static double OffPose(double[] pos, double[] target)
        {
            double m = 0;
            for (int i = 0; i < pos.Length; i += 3)
                m = Math.Max(m, V8.Hypot(pos[i] - target[i], pos[i + 1] - target[i + 1], pos[i + 2] - target[i + 2]));
            return m;
        }

        /// <summary>Muscles for the ragdoll while he struggles: pushes toward hands and knees, with kicks and thrashing.</summary>
        public static void StruggleDrive(World world)
        {
            var d = world.driver;
            var rd = d.ragdoll;
            if (rd == null) return;
            // Under the drone's net they have their own ways of getting nowhere.
            if (FpvNetActs.NetBody(world, rd)) return;
            if (d.state != "struggling")
            {
                rd.drive = DriverLegShot.Crawling(world, Pinned(world)) ? DriverLegShot.CrawlDrive(world, rd) : null;
                return;
            }
            var px = rd.pos[(int)(RagdollBody.P.pelvis * 3)];
            var pz = rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)];
            var target = RagdollBody.ParticlesFromSkeleton(
                SkeletonRules.ForwardKinematics(
                    SkeletonRules.POSES["crawl"],
                    new Vec3 { x = px, y = SharedTerrain.HeightAt(world.level, px, pz), z = pz },
                    d.yaw
                )
            );
            // Effort comes in heaves, and grows as he gets closer to making it.
            var heave = 0.45 + 0.55 * Math.Max(0, V8.Sin(d.t * 2.6));
            var strength = Pinned(world) ? 0.08 : heave * Math.Min(1, 0.4 + d.rise);
            rd.drive = new RagdollDrive { target = target, strength = strength };
            rd.sleeping = false;
            if (world.rngFx.Next() < 0.15) RagdollForces.Twitch(rd, world.rngFx, rd.style.twitch * 0.5);
        }

        /// <summary>A body that was lying there loose is animated again, starting on hands and knees.</summary>
        public static void OffTheGround(World world)
        {
            var d = world.driver;
            d.ragdoll = null;
            d.ragdolled = false;
            d.settledLogged = false;
            d.pose = SkeletonRules.POSES["crawl"].Slice();
            d.blend = SkeletonRules.POSES["crawl"].Slice();
            d.prevPose = SkeletonRules.POSES["crawl"].Slice();
            d.prevPos = new Vec3(d.pos);
            d.prevYaw = d.yaw;
        }

        /// <summary>He made it onto hands and knees and is getting to his feet.</summary>
        public static void StandUp(World world)
        {
            var d = world.driver;
            d.handsBehind = false;
            OffTheGround(world);
            Woozy.Woozy_(world, $"suspect:{Js.Str(world.si)}", false);
            DriverActions.SetState(world, "rising");
            world.events.Add(new SimEvent { t = world.t, type = "getUp", pos = new Vec3(d.pos) });
        }

        /// <summary>How close (m) he must get to the dropped weapon to snatch it up, and how fast he scrambles.</summary>
        internal const double GRAB_M = 0.55;

        internal const double GRAB_SPEED = 2.3;

        /// <summary>Seconds bent over it before it is back in his hand: the officer's last window.</summary>
        internal const double GRAB_S = 0.7;

        /// <summary>What he says when the gun he went back for is gone.</summary>
        public const string GRAB_GIVE_UP = "Okay! Okay! Don't shoot!";

        public static readonly List<string> GRAB_LINES = new List<string> {
            "That's mine! That's mine!",
            "Where is it?! Where'd it go?!",
            "I ain't done! I ain't done!",
        };

        /// <summary>
        /// True when he should go back for the weapon he dropped: he meant to fight, it is still lying
        /// there (nobody secured it), and he is in shape to try. No dice, so the same seed plays the same.
        /// </summary>
        public static bool WantsWeapon(World world)
        {
            var d = world.driver;
            return world.groundGun.visible && d.intent == "fight" && !d.wounded && d.hp > 40 && d.extra?.unarmed != true;
        }

        /// <summary>He drops everything else and goes for the weapon on the ground.</summary>
        public static void GoForWeapon(World world)
        {
            var d = world.driver;
            DriverActions.SetState(world, "rising");
            d.grab = true;
            d.rise = 0;
            world.events.Add(new SimEvent { t = world.t, type = "grabTry", pos = new Vec3(world.groundGun.pos) });
            DriverActions.DriverSay(world, world.rng.Pick(GRAB_LINES), true);
        }

        /// <summary>One tick of the scramble for the dropped weapon.</summary>
        internal static DriverStruggleShape Grabbing(World world)
        {
            var d = world.driver;
            var g = world.groundGun;
            // Someone picked it up first: the fight goes out of him.
            if (!g.visible)
            {
                d.grab = null;
                DriverActions.SetState(world, "hands_up");
                d.compliance = Math.Max(d.compliance, 60);
                DriverActions.DriverSay(world, GRAB_GIVE_UP, true);
                return new DriverStruggleShape { pose = SkeletonRules.POSES["handsUp"], rate = 8 };
            }
            if (SharedMath.Dist2d(d.pos, g.pos) > GRAB_M)
            {
                d.rise = 0;
                return new DriverStruggleShape {
                    pose = SkeletonRules.POSES["agitated"],
                    rate = 8,
                    yaw = DriverActions.Chase(world, g.pos, d.legHits > 0 ? 1.3 : GRAB_SPEED),
                };
            }
            d.rise += Types.DT / GRAB_S;
            if (d.rise >= 1)
            {
                d.grab = null;
                g.visible = false;
                var item = g.item ?? "gun";
                if (item == "knife") d.knifeOut = true;
                else
                {
                    d.gunOut = true;
                    if (Js.Truthy(g.big)) d.big = g.big;
                }
                world.events.Add(new SimEvent { t = world.t, type = "reveal", item = item });
                DriverActions.SetState(world, "armed");
                d.fireCd = item == "gun" ? d.firstShot : 0.5;
            }
            return new DriverStruggleShape { pose = SkeletonRules.POSES["crawl"], rate = 7 };
        }

        /// <summary>Getting to his feet; then he goes for his dropped weapon, runs if he wanted to, or squares up.</summary>
        public static DriverStruggleShape Rising(World world)
        {
            var d = world.driver;
            if (d.grab == true) return Grabbing(world);
            if (d.t >= RISE_POSE_S)
            {
                if (world.incident.real != null && SceneRules.ScenePlaying(world))
                {
                    // The script has him from here.
                    DriverActions.SetState(world, "standing");
                }
                else if (WantsWeapon(world))
                {
                    GoForWeapon(world);
                }
                else if (d.intent == "flee" && !d.escaped)
                {
                    // Plan 16 N3: he looks for the way out before he bolts.
                    if (!Tells.WindupReady(world, d, "bolt"))
                        return new DriverStruggleShape { pose = SkeletonRules.POSES["agitated"], rate = 6 };
                    d.fledOnce = true;
                    DriverActions.SetState(world, "flee");
                    world.events.Add(new SimEvent { t = world.t, type = "flee" });
                    DriverActions.DriverSay(
                        world,
                        DriverYelps.PainOf(world, "running", new List<string> { "I ain't going back!" })[0],
                        true
                    );
                }
                else
                {
                    DriverActions.SetState(world, "standing");
                    d.compliance = 5;
                    DriverActions.DriverSay(
                        world,
                        DriverYelps.PainOf(world, "charging", new List<string> { "Come on then! Come on!" })[0],
                        true
                    );
                }
            }
            return new DriverStruggleShape {
                pose = d.t < RISE_POSE_S * 0.55 ? SkeletonRules.POSES["getUp"] : SkeletonRules.POSES["agitated"],
                rate = 6,
            };
        }

        /// <summary>He stops fighting (an order got through): down on the ground, done.</summary>
        public static void GiveUp(World world)
        {
            var d = world.driver;
            DriverActions.SetState(world, "prone");
            d.compliance = 100;
            DriverActions.DriverSay(
                world,
                world.rng.Pick(DriverYelps.PainOf(world, "givesUp", DriverYelps.GIVE_UP_LINES)),
                true
            );
        }
    }
}
