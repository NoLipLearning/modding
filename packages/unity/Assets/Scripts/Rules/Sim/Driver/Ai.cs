// From packages/sim/src/driver/ai.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class DriverHooks
    {
        public Action<World> fire;
        public Action<World> stab;
    }

    public static class DriverAi
    {
        /// <summary>Calls where the man with the knife is in his own home, and says so.</summary>
        internal static readonly JsSet<string> AT_HOME = new JsSet<string>(new List<string> {
            "domestic-3b",
            "barricaded-man",
            "welfare-check",
            "gamer-welfare",
        });

        /// <summary>What a man says when pepper spray makes him quit (one of the lines it always had).</summary>
        internal const string SPRAY_GIVE_UP = "*coughing* Okay! Okay! Stop! I give up!";

        /// <summary>Pulled out of the car by the arm: from the seat to the ground (seconds).</summary>
        public const double PULL_S = 1.5;

        internal static double Smooth(double k) => k * k * (3 - 2 * k);

        /// <summary>States a scripted move may play in. Anything else (a fight, a taser, a run) has the body to itself.</summary>
        internal static readonly List<string> ACTS_IN = new List<string> { "in_car", "standing", "prone", "cuffed" };

        /// <summary>How fast he walks when the call's stage sends him somewhere (m/s).</summary>
        internal const double STAGE_WALK = 1.25;

        /// <summary>Knife reach, kept in step with combat's KNIFE.reach.</summary>
        internal const double STAB_REACH = 1.25;

        /// <summary>Someone in cuffs has reached the patrol SUV, or sits in it: its rear door swings open.</summary>
        internal static void OpenRear(World world)
        {
            var car = world.cars.Find(c => c.id == "unit" && c.suv == true);
            var door = car != null ? Points.PointAt(world, "unitDoor") : null;
            if (car != null
                && door != null
                && (world.driver.loaded == true
                || SharedMath.Dist2d(world.driver.pos, door) < 2.5))
                car.rear = SharedMath.Damp(car.rear ?? 0, REAR_OPEN, 4, Types.DT);
        }

        internal const double REAR_OPEN = 1.15;

        /// <summary>The driver's car spots; a call that starts in a car must have them (checked when it starts).</summary>
        internal static Vec3 Spot(World world, string name)
        {
            var seatName = world.incident.roles.driver.seat;
            var p = Points.PointAt(world, name == "driverSeat" && Js.Truthy(seatName) ? seatName : name);
            if (p == null) throw new Exception($"level {world.level.id} has no point \"{name}\"");
            return p;
        }

        /// <summary>
        /// Hit at the wheel or halfway out: the door swings open and he tumbles out of it, limp, like anybody else who
        /// is hit. (He used to lie down flat and stiff where he sat, through the floor of the car.) Not from a car that
        /// is still rolling. True while he is still slumped in the seat.
        /// </summary>
        internal static bool OutOfTheSeat(World world, Vec3 seat)
        {
            var d = world.driver;
            d.doorAngle = SharedMath.Damp(d.doorAngle, -1.05, 9, Types.DT);
            if (world.t < d.fallOut.Value || StopCar.StopCarMoving(world))
            {
                d.pos = new Vec3(seat);
                return true;
            }
            d.fallOut = null;
            var door = Spot(world, "driverStand");
            var l = Js.Or(SharedMath.Dist2d(door, d.pos), 1);
            var dir = new Vec3 { x = (door.x - d.pos.x) / l, y = 0.1, z = (door.z - d.pos.z) / l };
            RagdollControl.StartRagdoll(
                world,
                d.state == "tased" ? "tase" : "fall",
                new Push { particle = RagdollBody.P.neck, dir = dir, speed = 1.5 }
            );
            return false;
        }

        internal static readonly List<string> DECAY_EXEMPT = new List<string> {
            "in_car",
            "exiting",
            "down",
            "cuffed",
            "prone",
            "tased",
            "struggling",
            "kneeling",
        };

        /// <summary>The most that talking can put off what he is about to do, in seconds.</summary>
        internal const double TALK_HOLD = 40;

        internal static void CheckBeat(World world)
        {
            var d = world.driver;
            var rising = d.compliance > d.lastBeatCompliance;
            d.lastBeatCompliance = d.compliance;
            if (d.beatDone || d.beatAt <= 0) return;
            // A real subject doesn't escalate while the officer is actively talking them down.
            // He also hears a question or a calm word out, and answers it, before he does anything. Lines
            // take as long as they take to say, so talking can hold him longer than a burst of orders can.
            var talking = DialogueFloor.OfficerConversing(world);
            if ((world.t - d.lastCmd <= 3 && rising || talking) && d.beatExt < (talking ? TALK_HOLD : 20))
            {
                d.beatAt += Types.DT;
                d.beatExt += Types.DT;
            }
            if (world.t < d.beatAt) return;
            d.beatDone = true;
            // It is all said and he means to come quietly: a hand going into a pocket now has nothing to do with it.
            if (SceneRules.TalkedOut(world) && d.intent == "comply") return;
            var beat = world.incident.beats.Find(b => b.id == "reach");
            if (beat == null) return;
            // Faithfulness rule: the real incident's beat fires only if its preconditions still hold.
            var ok = beat.requires.states.Contains(d.state) && d.compliance < beat.requires.maxCompliance;
            if (!ok)
            {
                world.events.Add(new SimEvent { t = world.t, type = "beatSkipped" });
                return;
            }
            // It has been in his hand all along: there is nothing to reach for.
            if (DriverShootout.HoldsGun(d))
            {
                // There is nothing to reach for: the gun is in his hand already.
                if (d.intent == "fight") DriverShootout.Drawn(world, d, world.si);
                return;
            }
            DriverActions.SetState(world, "reaching");
            world.events.Add(ReachIn.Event(world));
            DriverActions.DriverSay(world, DriverLines.FreshLine(world, "reach"), true);
        }

        /// <summary>In a shootout, a runner doesn't wait for the officer to walk up: once the guns are out he goes.</summary>
        internal static bool ShootoutRunner(World world)
        {
            var d = world.driver;
            return Js.Truthy(world.incident.shootout) && d.intent == "flee" && !d.fledOnce && new List<Driver> {
                world.driver,
                Js.Spread(world.extras),
            }.Exists(x => x.shooter != null);
        }

        internal static void CheckFlee(World world, double dist)
        {
            var d = world.driver;
            if (SceneRules.SceneHeld(world)) return;
            if (d.intent != "flee" || d.fledOnce || d.t < 1 || StageRules.Tied(d)) return;
            if (dist < 3.1 || ShootoutRunner(world) && d.t > 2.5)
            {
                // Dec 19: some runners comply first and bolt when the officer's attention drifts or the cuffs come out.
                if (DriverFight.SlyWaits(world)) return;
                // Plan 16 N3: he shows he is about to bolt (weight shifts, eyes dart) before he goes.
                if (!Tells.WindupReady(world, d, "bolt")) return;
                d.fledOnce = true;
                DriverActions.DropPhone(world);
                DriverActions.SetState(world, "flee");
                world.events.Add(new SimEvent { t = world.t, type = "flee" });
                DriverActions.DriverSay(
                    world,
                    DriverYelps.PainOf(world, "running", new List<string> { "Nah, man! I ain't doing this!" })[0],
                    true
                );
            }
        }

        /// <summary>
        /// An `onSight` suspect waits (idle, quiet) until he can see the officer; then the beat clock starts.
        /// Returns true while he's still waiting.
        /// </summary>
        internal static bool WaitingForOfficer(World world, double dist)
        {
            var d = world.driver;
            if (world.incident.roles.driver.onSight != true || d.beatAt > 0 || d.beatDone) return false;
            // A runner in a shootout doesn't wait to be seen: the gunfire is his cue.
            if (ShootoutRunner(world)) return false;
            var o = world.officer;
            if (dist > 12
                || !Raycast.LineOfSight(world, Raycast.Above(world, d.pos, 1.6), Raycast.Above(world, o.pos, 1.6)))
                return true;
            var beat = world.incident.beats.Find(b => b.id == "reach");
            d.beatAt = beat != null ? world.t + world.rng.Range(beat.after[0], beat.after[1]) : 1000000000;
            DriverActions.DriverSay(world, DriverLines.FreshLine(world, "agit"), true);
            return false;
        }

        /// <summary>Muttering to himself: nobody says the same thing over and over, nor what the man next to him keeps saying.</summary>
        internal const double MUTTER_AGAIN = 2;

        internal static void Mutter(World world, string about)
        {
            var line = DriverLines.FreshLine(world, about);
            double n = 0;
            foreach (var e in world.events) if (e.type == "speak" && Js.Same(e.who, "driver") && e.text == line) n++;
            if (n < MUTTER_AGAIN) DriverActions.DriverSay(world, line);
        }

        /// <summary>
        /// A call with written scenes: a man muttering across the lot (or through a wall) would hold up the
        /// scene that is meant to play out here with someone else, so he keeps it to himself until you're near.
        /// </summary>
        internal const double MUTTER_FAR = 8;

        internal static bool TooFarToMutter(World world, double dist)
        {
            return Js.Truthy(world.incident.scenes?.Count) && dist > MUTTER_FAR;
        }

        public static void Escape(World world, bool car = false)
        {
            world.driver.escaped = true;
            world.events.Add(new SimEvent { t = world.t, type = "escaped", car = car ? (object)true : null });
            var extra = world.driver.extra;
            if (extra != null)
            {
                // One of several got away: the call goes on with the others.
                MissionRules.Radio(
                    world,
                    $"Unit 12, copy, the {extra.label.ToLowerInvariant().Replace1(Js.Re(@"^the ", ""), "")} got away on foot. Units will keep an eye out."
                );
                return;
            }
            MissionRules.Radio(
                world,
                car
                    ? "Copy, Twelve. He drove off. I have the plate, units are looking for the car."
                    : world.incident.roles.driver.escapeRadio ?? "Unit 12, copy, suspect fled on foot northbound. Units are setting up a perimeter."
            );
            MissionRules.EndMission(world, 3, "escaped");
        }

        internal static readonly double SEED = Unsteady.SeedOf("driver");

        /// <summary>
        /// How close he is to falling over as he goes: what the scene says, or a bad leg and a lot of blood gone. Hands
        /// in cuffs stay in them, and by himself he keeps a weapon steady and his hands up.
        /// </summary>
        internal static double IsUnsteady(Driver d)
        {
            if (d.state == "cuffed") return 0;
            var asked = d.stage?.walk?.stagger;
            if (asked != null) return asked.Value;
            if (d.bleed <= 0 || d.hp <= 0 || d.gunOut || d.knifeOut) return 0;
            if (d.state == "armed" || d.state == "hands_up") return 0;
            if (!DriverWoundPose.LegHurt(d, "L") && !DriverWoundPose.LegHurt(d, "R")) return 0;
            return d.hp < 50 || DriverWoundPose.TorsoHurt(d) ? 0.7 : 0.4;
        }

        /// <summary>How much he twitches: what the scene says, or a nervous man losing it.</summary>
        internal static double Twitchy(Driver d)
        {
            if (d.hp <= 0 || d.state == "tased") return 0;
            if (d.stage?.twitch != null) return d.stage.twitch.Value;
            if (d.gunOut || d.knifeOut || d.temper.kind != "nervous" || d.state != "standing" && d.state != "hands_up")
                return 0;
            return SharedMath.Clamp((d.mood.panic - 60) / 60, 0, 0.6);
        }

        public static void UpdateDriver(World world, DriverHooks hooks)
        {
            var d = world.driver;
            var o = world.officer;
            var seat = Spot(world, "driverSeat");
            // The way the car they sit in points.
            var ahead = StopCar.StopCarYaw(world);
            var prevT = d.t;
            d.prevPose = d.pose.Slice();
            d.prevPos = new Vec3(d.pos);
            d.prevYaw = d.yaw;
            // On the gurney (or in the ambulance): the medics move him now.
            if (Ems.OnGurney(world, Js.Truthy(world.si) ? $"extra{Js.Str(world.si)}" : "driver"))
            {
                d.stride = null;
                return;
            }
            d.t += Types.DT;
            d.flinch = Math.Max(0, d.flinch - Types.DT);
            Fists.TickDriverFists(d);
            var dist = SharedMath.Dist2d(o.pos, d.pos);
            // They look at whoever spoke to them last.
            var eyes = DialogueDelivery.LookedAt(world).pos;
            var faceYaw = V8.Atan2(eyes.x - d.pos.x, eyes.z - d.pos.z);
            var waiting = WaitingForOfficer(world, dist);
            var target = SkeletonRules.POSES["idle"];
            var yawT = d.yaw;
            double yawRate = 6;
            double poseRate = 7;
            IEmsCallLiftWas staged = null;
            if (!DECAY_EXEMPT.Contains(d.state) && world.t - d.lastCmd > 8)
                d.compliance = Math.Max(5, d.compliance - 1 * Types.DT);

            var grip = Scuffle.Held(world);
            if (grip != null) (target, yawT, yawRate, poseRate) = (grip.Value.pose, grip.Value.yaw, 12, grip.Value.rate);
            else switch (d.state)
            {
                case "in_car":
                    target = Js.Truthy(d.slump) ? SkeletonRules.POSES["slump"] : SkeletonRules.POSES["sit"];
                    d.pos = new Vec3(seat);
                    yawT = ahead;
                    if (Js.Truthy(d.slump))
                    {
                        DriverSlump.Slumped(world);
                        break;
                    }
                    // Locked up behind the wheel: he goes nowhere until the cycle is over.
                    if (TasedRules.Zapped(world, d)) break;
                    if (StopCar.DrivingAway(world))
                    {
                        d.yaw = ahead;
                        break;
                    }
                    if (SceneRules.SceneHeld(world))
                    {
                        // He stays put while people are talking, turned to whoever is at the window.
                        if (StopCar.StopCarMoving(world)) d.yaw = ahead;
                        else if (SharedMath.Dist2d(o.pos, Spot(world, "driverDoor")) < 2.6)
                            yawT = ahead + SharedMath.Clamp(SharedMath.WrapAngle(faceYaw - ahead), -0.7, 0.7);
                    }
                    else if (world.t > d.exitAt) DriverActions.StartExit(world);
                    else if (world.incident.roles.driver.staysInCar == true)
                    {
                        // Staying put is normal. Turn toward the officer at the window; getting out unasked is a twist.
                        var atWindow = SharedMath.Dist2d(o.pos, Spot(world, "driverDoor")) < 2.6;
                        if (atWindow) yawT = ahead + SharedMath.Clamp(SharedMath.WrapAngle(faceYaw - ahead), -0.7, 0.7);
                        DriverTwists.UpdateJumpOut(world, atWindow, seat);
                        // His personality: greets you at the window, shows tells while you're near, mutters while you're away.
                        if (d.state == "in_car")
                        {
                            DriverPersonality.UpdateSeated(
                                world,
                                SharedMath.Dist2d(o.pos, Spot(world, "driverDoor")),
                                atWindow
                            );
                            target = DriverPersonality.SeatPose(d);
                            var look = DriverPersonality.SeatLook(d, faceYaw, ahead);
                            if (look != null) yawT = look.Value;
                        }
                    }
                    else if (SharedMath.Dist2d(o.pos, Spot(world, "driverDoor")) < 2.6)
                    {
                        // Twist: a staller stays put when you walk up, until the stop is explained or ordered twice.
                        if (!world.twists.Contains("stall") || world.proc.explained || d.stallOuts >= 2)
                            DriverActions.StartExit(world);
                        else if (!world.twistsFired.Contains("stall"))
                        {
                            DriverTwists.FireTwist(world, "stall");
                            DriverActions.DriverSay(world, DriverLines.FreshLine(world, "stall"), true);
                        }
                    }
                    break;
                case "exiting":
                {
                    if (d.pulled == true)
                    {
                        d.doorAngle = SharedMath.Damp(d.doorAngle, -1.05, 7, Types.DT);
                        var at = Points.PointAt(world, "driverGround") ?? Spot(world, "driverStand");
                        var k = Smooth(SharedMath.Clamp((d.t - 0.35) / (PULL_S - 0.35), 0, 1));
                        d.pos = new Vec3 {
                            x = SharedMath.Lerp(seat.x, at.x, k),
                            y = SharedMath.Lerp(seat.y, 0, k),
                            z = SharedMath.Lerp(seat.z, at.z, k),
                        };
                        yawT = ahead + Math.PI / 2;
                        yawRate = 9;
                        poseRate = 16;
                        target = Acting.PulledOut(d.t / PULL_S);
                        if (d.t >= PULL_S)
                        {
                            d.pulled = null;
                            DriverActions.SetState(world, "standing");
                            StageRules.RunAct(world, new PersonAct { who = "driver", @do = "wristHeld" });
                            world.mission.flags.Add("pulledOut");
                            world.events.Add(new SimEvent { t = world.t, type = "flag", name = "pulledOut" });
                        }
                        break;
                    }
                    target = d.t < 0.6 ? SkeletonRules.POSES["sit"] : SkeletonRules.POSES["idle"];
                    yawRate = 4;
                    d.doorAngle = SharedMath.Damp(d.doorAngle, -1.05, 4, Types.DT);
                    if (d.t > 0.6)
                    {
                        var k = SharedMath.Clamp((d.t - 0.6) / 1.2, 0, 1);
                        var stand = Spot(world, "driverStand");
                        d.pos = new Vec3 {
                            x = SharedMath.Lerp(seat.x, stand.x, k),
                            y = SharedMath.Lerp(seat.y, 0, k),
                            z = SharedMath.Lerp(seat.z, stand.z, k),
                        };
                        yawT = k < 0.5 ? ahead + Math.PI / 2 : faceYaw;
                    }
                    if (d.t > 1.9 && d.givesUp == true)
                    {
                        d.givesUp = null;
                        DriverActions.SetState(world, "hands_up");
                        DriverActions.TurnForCuffs(d);
                    }
                    else if (d.t > 1.9)
                    {
                        DriverActions.SetState(world, "standing");
                        var beat = world.incident.beats.Find(b => b.id == "reach");
                        if (beat != null && d.beatAt <= 0)
                            d.beatAt = world.t + world.rng.Range(beat.after[0], beat.after[1]);
                        if (!SceneRules.TalkedOut(world))
                            DriverActions.DriverSay(world, DriverLines.FreshLine(world, "agit"), true);
                    }
                    break;
                }
                case "standing":
                {
                    // Dec 19: shot and reeling, or blinded by spray: he is busy with that, not the usual routine.
                    double WalkF(Vec3 to, double speed)
                    {
                        DriverFight.FightOf(world, d).walk = true;
                        return DriverActions.Chase(world, to, speed);
                    }
                    var hurt = DriverFight.HurtTick(
                        world,
                        dist,
                        WalkF,
                        () => Fists.SuspectFists(world, dist, WalkF, "hurt"),
                        new HurtEnd { collapse = h => Combat.CollapseDriver(world, h) },
                        DriverYelps.PainOf(world, "givesUp", DriverYelps.GIVE_UP_LINES)[0]
                    );
                    if (hurt != null)
                    {
                        target = hurt.pose;
                        yawT = hurt.yaw;
                        yawRate = 10;
                        poseRate = 12;
                        break;
                    }
                    var blind = DriverFight.BlindTick(
                        world,
                        dist,
                        WalkF,
                        () => Fists.SuspectFists(world, dist, WalkF, "blind"),
                        SPRAY_GIVE_UP
                    );
                    if (blind != null)
                    {
                        target = blind.pose;
                        yawT = blind.yaw;
                        yawRate = 8;
                        poseRate = 12;
                        break;
                    }
                    // A fight in progress (bar fight): he's busy with the other man until it's broken up.
                    var fight = Js.Truthy(d.brawl) ? (IEmsCallLiftWas)DriverBrawl.Brawl(world, dist) : null;
                    if (fight != null)
                    {
                        target = fight.pose;
                        yawT = fight.yaw;
                        yawRate = 10;
                        poseRate = 14;
                        break;
                    }
                    // Plan 13 step 9: both hands out for the officer's gun, leaning in.
                    if (world.grab != null && !Js.Truthy(world.si))
                    {
                        target = SkeletonRules.POSES["aim"];
                        yawT = faceYaw;
                        poseRate = 14;
                        break;
                    }
                    // Plan 13: a fighty, unarmed man who is wound up enough rushes in with the big hook.
                    var fists = SceneRules.SceneHeld(world)
                        ? null
                        : Fists.SuspectFists(world, dist, (to, speed) => DriverActions.Chase(world, to, speed));
                    if (fists != null)
                    {
                        StageRules.EndDoing(world, d, true);
                        target = fists.pose;
                        yawT = fists.yaw;
                        yawRate = 10;
                        poseRate = 14;
                        break;
                    }
                    // Plan C9: how he stands says how he feels (folded arms, fidgeting, swaying), not arms out.
                    // The call's stage may have him busy with something instead: sitting, crouched, holding a glass.
                    staged = d.facingAway
                        ? null
                        : StageRules.StageTick(world, d, STAGE_WALK * (Js.Truthy(d.sore) ? Gait.LIMP_PACE : 1), 0.3);
                    target = staged?.pose ?? Faces.MoodPose(d, world.t, DriverActions.AimedAtDriver(world));
                    yawT = staged?.yaw ?? faceYaw;
                    if (waiting)
                    {
                        if (staged == null) yawT = d.yaw;
                        // Answering them across the parking lot, he still turns round to them.
                        if (d.stage?.hears?.says == true && !d.facingAway && !DriverActions.AimedAtDriver(world))
                            yawT = StageRules.TurnToTalk(d, yawT);
                        break;
                    }
                    if (!d.facingAway && !DriverActions.AimedAtDriver(world)) yawT = StageRules.TurnToTalk(d, yawT);
                    if (DriverActions.AimedAtDriver(world) && world.rng.Next() < Types.DT * 0.2)
                        DriverActions.DriverSay(world, DriverLines.FreshLine(world, "gunOut"));
                    else if (world.rng.Next() < Types.DT * (d.temper.kind == "hostile" ? 0.25 : 0.15)
                        && !TooFarToMutter(world, dist)
                        && !SceneRules.TalkedOut(world))
                        Mutter(world, "agit");
                    CheckFlee(world, dist);
                    if (Tells.WindingUp(d, "bolt")) target = SkeletonRules.POSES["agitated"];
                    if (DriverFight.SlyHolding(d)) target = SkeletonRules.POSES["handsUp"];
                    break;
                }
                case "reaching":
                {
                    // Back to the open door first, if it is the car he goes for.
                    var to = ReachIn.Going(world, prevT);
                    if (to != null)
                    {
                        yawT = to.Value;
                        yawRate = 9;
                        break;
                    }
                    var car = ReachIn.DoorWay(world) != null;
                    var goesFor = world.incident.reachItem?[d.intent];
                    target = SkeletonRules.POSES[car ? "reachIn" : goesFor == "knife" ? "reach" : "waistband"];
                    // The hand going for the waistband is the wind-up; the item shows a second later.
                    if (prevT <= 0) Tells.TellNow(world, "draw", 1);
                    // Turned half away, so that the hand is on the far side of him.
                    yawT = car || goesFor == "knife" ? ahead - Math.PI / 2 : faceYaw + 0.9;
                    if (d.t > 1 && !d.gunOut && !d.knifeOut && !d.phoneOut)
                    {
                        var item = d.reachGun == true
                            ? "gun"
                            : d.extra?.unarmed == true
                            || world.wildcard?.id == "tough"
                            && !Js.Truthy(world.si)
                                ? "phone"
                                : Modifiers.ModReachItem(
                                    world.opts.mods,
                                    world.seed,
                                    world.incident.reachItem[d.intent]
                                );
                        if (item == "gun") d.gunOut = true;
                        else if (item == "knife") d.knifeOut = true;
                        else d.phoneOut = true;
                        world.events.Add(new SimEvent { t = world.t, type = "reveal", item = item });
                    }
                    // Up first, and only then round: turning bent over, his face went past the road.
                    if (car && d.t > 1) target = SkeletonRules.POSES[d.phoneOut ? "holdPhone" : "idle"];
                    if (d.t > (car ? 1.25 : 1)) yawT = faceYaw;
                    if (d.t > 1.45)
                    {
                        if (d.gunOut || d.knifeOut)
                        {
                            DriverActions.SetState(world, "armed");
                            d.fireCd = d.gunOut ? d.firstShot : 0.5;
                        }
                        else
                        {
                            DriverActions.SetState(world, "holding");
                            DriverActions.DriverSay(
                                world,
                                world.incident.lines?["recording"]?.At(0) ?? "I'm recording this! I'm recording you!",
                                true
                            );
                        }
                    }
                    break;
                }
                case "holding":
                    target = SkeletonRules.POSES["holdPhone"];
                    yawT = faceYaw;
                    if (world.rng.Next() < Types.DT * 0.12 && !SceneRules.TalkedOut(world)) Mutter(world, "recording");
                    CheckFlee(world, dist);
                    break;
                case "armed":
                    target = SkeletonRules.POSES["aim"];
                    yawT = faceYaw;
                    yawRate = 9;
                    if (!d.gunOut && !d.knifeOut)
                    {
                        // Disarmed but still up for it: he goes back for it unless the officer gets there first.
                        if (DriverStruggle.WantsWeapon(world)) DriverStruggle.GoForWeapon(world);
                        else DriverActions.SetState(world, "hands_up");
                        break;
                    }
                    // The rest of a burst: the finger is already on it.
                    if (d.burst != null && (!d.gunOut || !o.alive || d.flinch > 0)) d.burst = null;
                    else if (d.burst != null && world.t >= d.burst.at) hooks.fire(world);
                    if (d.knifeOut)
                    {
                        // Closes in and swings; slower with a leg wound.
                        target = SkeletonRules.POSES["agitated"];
                        if (prevT < 0.2 && d.t >= 0.2)
                            DriverActions.DriverSay(
                                world,
                                AT_HOME.Has(world.incident.id) ? "Get out! Get out of my house!" : "Get away from me!",
                                true
                            );
                        if (dist > STAB_REACH * 0.85 && o.alive && d.flinch <= 0)
                        {
                            // Plan 16 N3: shoulders drop and he fixes on the officer before he comes at him.
                            if (!Tells.WindupOnce(world, d, "charge")) break;
                            yawT = DriverActions.Chase(
                                world,
                                o.pos,
                                d.legHits > 0 ? 1.4 : DriverFight.KnifeSpeed(d.t - 0.7, 2.7)
                            );
                        }
                        d.fireCd -= Types.DT;
                        if (dist <= STAB_REACH && o.alive && d.flinch <= 0)
                        {
                            // The knife goes back before it comes forward.
                            if (Tells.WindupReady(world, d, "swing", Tells.WindupSeconds(d), d.fireCd))
                            {
                                hooks.stab(world);
                                d.fireCd = world.rng.Range(0.9, 1.4);
                            }
                            else if (Tells.WindingUp(d, "swing")) target = SkeletonRules.POSES["hookWindR"];
                        }
                        break;
                    }
                    // Plan 13 step 7: on a shootout call he fights from cover.
                    if (Js.Truthy(world.incident.shootout) && d.gunOut)
                    {
                        var s = DriverShootout.ShooterTick(world, faceYaw, hooks.fire);
                        if (s != null)
                        {
                            target = s.pose;
                            yawT = s.yaw;
                            if (s.moved == true) yawRate = 12;
                            break;
                        }
                        break;
                    }
                    if (prevT < 0.2 && d.t >= 0.2) DriverActions.DriverSay(world, "Back up! Back up!", true);
                    d.fireCd -= Types.DT;
                    // Plan 16 N3: the gun comes up and settles on the officer for 0.5 to 1.0 s before it fires.
                    if (o.alive
                        && d.flinch <= 0
                        && Tells.WindupReady(world, d, "fire", Tells.WindupSeconds(d), d.fireCd))
                    {
                        hooks.fire(world);
                        var f0 = world.equipment.suspectPistol.fireInterval[0];
                        var f1 = world.equipment.suspectPistol.fireInterval[1];
                        d.fireCd = world.rng.Range(f0, f1);
                    }
                    break;
                case "hands_up":
                    target = d.handsBehind
                        ? StageRules.CuffedArms(SkeletonRules.POSES["idle"])
                        : HandsUp.SuspectPose(world);
                    yawT = faceYaw;
                    if (d.compliance < 22) DriverActions.SetState(world, "standing");
                    else if (d.intent == "flee" && d.compliance < 60) CheckFlee(world, dist);
                    break;
                case "kneeling":
                    target = d.hide?.phase == "down" ? StageRules.BODY_POSES["crouch"] : SkeletonRules.POSES["kneel"];
                    if (d.handsBehind && d.hide == null) target = StageRules.CuffedArms(target);
                    if (d.t > 1.7 && !d.stayKneel) DriverActions.SetState(world, "prone");
                    break;
                case "prone":
                    target = d.handsBehind
                        ? StageRules.CuffedArms(SkeletonRules.POSES["prone"])
                        : SkeletonRules.POSES["prone"];
                    poseRate = 5;
                    // A ragdolled (tased / tackled / shot) driver never gets back up.
                    if (!SceneRules.SceneHeld(world)
                        && d.intent == "flee"
                        && !d.fledOnce
                        && !d.wounded
                        && !d.ragdolled
                        && dist > 5
                        && d.t > 6)
                    {
                        // Plan 16 N3: a glance at the exits before he bolts.
                        if (!Tells.WindupReady(world, d, "bolt")) break;
                        d.fledOnce = true;
                        DriverActions.SetState(world, "flee");
                        world.events.Add(new SimEvent { t = world.t, type = "flee" });
                        DriverActions.DriverSay(
                            world,
                            DriverYelps.PainOf(world, "running", new List<string> { "I ain't going back!" })[0],
                            true
                        );
                    }
                    break;
                case "flee":
                {
                    var drone = FpvRules.FpvRun(world);
                    if (drone != null)
                    {
                        target = drone.pose;
                        (yawT, yawRate, poseRate) = (drone.yaw, drone.turn, drone.rate);
                        break;
                    }
                    target = SkeletonRules.POSES["run"];
                    poseRate = 10;
                    // The ride-along's runner gives up after a few metres, out of breath.
                    var bolt = world.incident.roles.driver.boltFor;
                    if (Js.Truthy(bolt) && d.extra == null)
                    {
                        d.boltFrom ??= new XZ { x = d.pos.x, z = d.pos.z };
                        if (V8.Hypot(d.pos.x - d.boltFrom.x, d.pos.z - d.boltFrom.z) >= bolt.Value)
                        {
                            d.intent = "comply";
                            d.compliance = 100;
                            DriverActions.SetState(world, "hands_up");
                            DriverActions.DriverSay(
                                world,
                                DriverYelps.PainOf(
                                    world,
                                    "givesUp",
                                    new List<string> { "Okay! Okay! I'm out of shape. I'm done." }
                                )[0],
                                true
                            );
                            break;
                        }
                    }
                    var fleeTo = d.extra?.fleeTo ?? world.incident.roles.driver.fleeTo;
                    var hideAt = d.hide?.phase == "run" ? d.hide.at : null;
                    var goal = ((hideAt ?? d.dashTo) ?? DriverHeadedOff.WayOut(
                        world
                    )) ?? (Js.Truthy(fleeTo) && !(d.extra != null && d.runTo != null)
                        ? Points.PointAt(world, fleeTo)
                        : DriverRunOff.RunOffTo(world));
                    // Dec 19: a runner blinded by spray is slow and veers, and may trip; a healthy one gets going over a second.
                    var blindRunner = DriverFight.BlindRun(world);
                    if (blindRunner.quit)
                    {
                        DriverFight.BlindQuits(world, SPRAY_GIVE_UP);
                        break;
                    }
                    if (blindRunner.trip)
                    {
                        DriverFight.BlindTripped(world);
                        var ragdoll = RagdollControl.StartRagdoll(world, "fall");
                        DriverActions.SetState(world, "prone");
                        world.events.Add(
                            new SimEvent { t = world.t, type = "fall", pos = new Vec3(d.pos), ragdoll = ragdoll }
                        );
                        break;
                    }
                    // Hands on his eyes, not running like an athlete.
                    if (Js.Truthy(blindRunner.veer)) target = DriverFight.EyesPose(world.t, 0.8);
                    if (goal != null && DriverHeadedOff.HeadedOff(world))
                    {
                        // He tries to stop, and his feet don't.
                        SceneRules.Slip(world);
                        break;
                    }
                    if (goal != null)
                    {
                        var aim = Js.Truthy(blindRunner.veer)
                            ? new Vec3(goal) { x = goal.x + blindRunner.veer, z = goal.z - blindRunner.veer }
                            : goal;
                        Doors.BurstDoors(world, d.pos);
                        yawT = DriverActions.Chase(
                            world,
                            aim,
                            (d.legHits > 0 ? 2.4 : DriverFight.FleeSpeed(world, 4.4)) * blindRunner.mul
                        );
                        if (d.legHits >= 1 && world.rng.Next() < Types.DT * 1.5)
                        {
                            var ragdoll = RagdollControl.StartRagdoll(world, "fall");
                            DriverActions.SetState(world, "prone");
                            world.events.Add(
                                new SimEvent { t = world.t, type = "fall", pos = new Vec3(d.pos), ragdoll = ragdoll }
                            );
                        }
                        else if (SharedMath.Dist2d(d.pos, goal) < 0.6
                            && !d.escaped
                            && d.dashTo == null
                            && hideAt == null)
                        {
                            // One of several: his place is often just outside the back door, and the call goes on. He only
                            // got away once he is a street off, not while he stands there facing the wall.
                            if (d.extra == null || d.runTo != null || DriverRunOff.RunOffTo(world) == null) Escape(world);
                        }
                        break;
                    }
                    var ax = d.pos.x - o.pos.x;
                    var az = d.pos.z - o.pos.z;
                    var al = Js.Or(V8.Hypot(ax, az), 1);
                    var dx = ax / al * 0.4 + blindRunner.veer * 0.2;
                    double dz = 1;
                    var dl = V8.Hypot(dx, dz);
                    dx /= dl;
                    dz /= dl;
                    if (d.pos.z < 10.5 && d.pos.x < -3.4) dx = Math.Max(dx, 0.3);
                    var speed = (d.legHits > 0 ? 2.6 : DriverFight.FleeSpeed(world, 4.9)) * blindRunner.mul;
                    d.pos = new Vec3 {
                        x = SharedMath.Clamp(d.pos.x + dx * speed * Types.DT, -12, 7.5),
                        y = 0,
                        z = d.pos.z + dz * speed * Types.DT,
                    };
                    d.pos.y = SharedTerrain.HeightAt(world.level, d.pos.x, d.pos.z);
                    yawT = V8.Atan2(dx, dz);
                    if (d.legHits >= 1 && world.rng.Next() < Types.DT * 1.5)
                    {
                        var ragdoll = RagdollControl.StartRagdoll(world, "fall");
                        DriverActions.SetState(world, "prone");
                        world.events.Add(
                            new SimEvent { t = world.t, type = "fall", pos = new Vec3(d.pos), ragdoll = ragdoll }
                        );
                    }
                    // Out of road: he is gone at the edge of the map, never past it (even with the officer on his heels).
                    var edge = world.level.bounds.maxZ - 3;
                    if (d.pos.z > edge) d.pos = new Vec3(d.pos) { z = edge };
                    if ((dist > 60 || d.pos.z >= edge) && !d.escaped) Escape(world);
                    break;
                }
                case "tased":
                    // The body itself is a ragdoll (`ragdoll/control.ts`).
                    target = d.t < 0.6 ? SkeletonRules.POSES["tased"] : SkeletonRules.POSES["prone"];
                    poseRate = d.t < 0.6 ? 20 : 9;
                    DriverStruggle.TaseScreams(world);
                    if (d.t > world.equipment.taser.tasedFor) DriverStruggle.AfterTase(world);
                    break;
                case "struggling":
                    // The ragdoll moves him; if he makes it up this tick, the animated body starts on hands and knees.
                    target = SkeletonRules.POSES["crawl"];
                    DriverStruggle.Struggle(world);
                    break;
                case "rising":
                {
                    var r = DriverStruggle.Rising(world);
                    target = r.pose;
                    poseRate = r.rate;
                    yawT = r.yaw ?? faceYaw;
                    yawRate = r.yaw == null ? 3 : 9;
                    break;
                }
                case "down":
                    target = Tended.LyingPose(
                        world,
                        Js.Truthy(world.si) ? $"extra{Js.Str(world.si)}" : "driver",
                        d.pos
                    );
                    poseRate = 6;
                    if (d.stage?.busy == true)
                    {
                        // Found sitting where the call put him (legs asleep, not a fall): he stays that way until he
                        // is shot. Nobody walks anywhere from the floor.
                        if (d.hp <= 0 || d.ragdoll != null || d.wounds.Exists(x => x > 0) || d.stage.walk != null)
                            StageRules.EndDoing(world, d, false);
                        else if (world.incident.roles.driver.startsDown == true && d.stage.body != "stand")
                        {
                            var sat = StageRules.StageTick(world, d, 0.9, 0.3);
                            if (sat != null)
                            {
                                target = sat.pose;
                                yawT = sat.yaw;
                            }
                        }
                    }
                    if (world.incident.roles.driver.startsDown == true
                        && !d.aided
                        && dist < 6
                        && world.rng.Next() < Types.DT * 0.08)
                        DriverActions.DriverSay(world, DriverLines.FreshLine(world, "agit"));
                    if (d.hp > 0 && !d.aided && !EmsPatient.EmsCared(world))
                    {
                        // Shot and down: the aid clock runs at the bleed rate. Found down (a fall, an overdose):
                        // the old slow slide.
                        if (d.bleed > 0)
                        {
                            d.bleedClock += Types.DT / Bleed.BleedOutSeconds(d.bleed);
                            if (d.bleedClock >= 1) d.hp = 0;
                        }
                        else d.hp -= Types.DT * (world.incident.roles.driver.startsDown == true ? 0.2 : 0.8);
                        if (d.hp <= 0 && !d.bledOut)
                        {
                            d.bledOut = true;
                            world.events.Add(new SimEvent { t = world.t, type = "bledOut", after = Js.Round(d.t) });
                        }
                    }
                    break;
                case "cuffed":
                    // Cuffed standing up, he stays on his feet until something puts him on the ground.
                    if (d.ragdoll != null || d.wounded) d.onFeet = false;
                    target = d.onFeet == true
                        ? StageRules.CuffedArms(SkeletonRules.POSES["idle"])
                        : SkeletonRules.POSES["cuffed"];
                    OpenRear(world);
                    if (d.ragdoll != null && (d.loaded == true || d.stage?.busy == true) && d.t > 1)
                        DriverStruggle.OffTheGround(world);
                    if (d.loaded == true)
                    {
                        // In the back of the patrol car, turned to whoever stands at the open door.
                        var back = Spot(world, "unitSeat");
                        var car = world.cars.Find(c => c.id == "unit");
                        d.pos = new Vec3(back);
                        yawT = (car?.yaw ?? 0) + SharedMath.Clamp(
                            SharedMath.WrapAngle(faceYaw - (car?.yaw ?? 0)),
                            -0.9,
                            0.9
                        );
                        target = StageRules.CuffedArms(SkeletonRules.POSES["sit"]);
                    }
                    else if (d.stage?.busy == true && d.stage.move == null)
                    {
                        // Helped up, walked along, sat down: what the call has them doing, hands behind the back.
                        staged = StageRules.StageTick(world, d, 0.9, 0.3);
                        if (staged != null)
                        {
                            target = StageRules.CuffedArms(staged.pose);
                            yawT = staged.yaw;
                        }
                    }
                    break;
            }
            if (d.fallOut != null && OutOfTheSeat(world, seat))
                (target, yawT, poseRate) = (SkeletonRules.POSES["slump"], ahead, 14);
            if (d.state == "in_car" && !Js.Truthy(d.slump)) target = StageRules.SeatedArms(world, d, target);
            if (d.state == "in_car" && TasedRules.Zapped(world, d))
                (target, poseRate) = (TasedRules.LockedPose(target), 24);
            // The script has him in the middle of a move (acting.ts), in the seat, on the ground or in cuffs.
            var acted = ACTS_IN.Contains(d.state)
            && !Js.Truthy(d.slump)
            && d.ragdoll == null
                ? StageRules.ActedPose(world, d, StopCar.SeatHeading(world, d))
                : null;
            if (acted != null)
            {
                target = acted.pose;
                yawT = acted.yaw;
                poseRate = acted.rate;
            }
            // Told to show his hands, and he won't: arms folded, a shrug, a wave, a finger pointed back.
            var nay = d.state == "standing" || d.state == "holding" && !d.phoneOut ? HandsUp.No(world, HandsUp.Suspect(world)) : null;
            if (nay != null) target = nay;
            // And whatever he was eating or fiddling with has to wait.
            if (Js.Truthy(world.scene?.pose) && !(HandsUp.On && (nay != null || d.state == "hands_up"))) target = SceneRules.ScenePose(world, target);
            // A hand sliding to the waistband (the draw wind-up) shows whatever he was doing.
            if (Tells.WindingUp(d, "draw") && d.state != "reaching") target = SkeletonRules.POSES["waistband"];
            if (d.state == "hands_up" || d.state == "standing")
            {
                if (d.facingAway && !waiting)
                {
                    // Back to the officer. Walking back, he backs up to them (slowly, hands where they can be seen).
                    yawT = SharedMath.WrapAngle(faceYaw + Math.PI);
                    yawRate = 4;
                    if (d.walkBack && dist > DriverActions.WALKBACK_STOP) DriverActions.Chase(world, o.pos, 0.75);
                    else if (d.walkBack)
                    {
                        d.walkBack = false;
                        d.path = new List<Vec3>();
                        DriverActions.DriverSay(world, "Okay. I'm here.", true);
                    }
                }
            }
            else if (d.state != "kneeling" && d.state != "prone" && d.state != "cuffed")
            {
                // Reaching, armed, running, down: he has turned to face things again.
                d.facingAway = false;
                d.walkBack = false;
            }
            var turned = DriverTurned.TurnedRound(world);
            if (turned != null) (yawT, yawRate) = (turned.Value, 9);
            if (d.state != "in_car" && d.state != "exiting") CheckBeat(world);
            if (d.ragdoll != null)
            {
                d.stride = null;
                RagdollControl.UpdateRagdollFollow(world);
                return;
            }

            if (StageRules.Tied(d)) d.pos = new Vec3(d.prevPos);
            if (DriverWoundPose.TorsoHurt(d)) yawRate *= DriverWoundPose.HUNCH_TURN;
            d.yaw = SharedMath.WrapAngle(
                d.yaw + SharedMath.WrapAngle(yawT - d.yaw) * (1 - V8.Exp(-yawRate * Types.DT))
            );
            for (int i = 0; i < target.Count; i++)
                d.blend.Put(i, SharedMath.Damp(d.blend.At(i) ?? 0, target.At(i) ?? 0, poseRate, Types.DT));
            var @out = d.blend.Slice();
            // A drunk sways whatever he is doing; the other moods' fidgets would undo a staged pose.
            if (staged == null && acted == null && nay == null || d.temper.kind == "drunk") DriverTemper.TemperPose(world, d, @out);
            // Running, charging, pacing, circling, being shoved: whatever moves him, the legs step with it.
            DriverFight.WalkedThisTick(d);
            var afoot = d.state != "in_car" && !StageRules.Tied(d) && (d.blend.At(0) ?? 0) > 0.75 && Math.Abs(
                d.blend.At(1) ?? 0
            ) < 0.3;
            var mv = SharedMath.Dist2d(d.pos, d.prevPos) / Types.DT;
            var stepping = d.stride != null;
            d.stride = null;
            var loose = IsUnsteady(d);
            if (afoot && mv > Gait.WALK_FROM && mv < 12)
            {
                if (!stepping) d.runPhase = Gait.SetOff(d.runPhase);
                d.runPhase += Types.DT * Gait.StrideRate(mv);
                var limp = Js.Truthy(Js.Let(DriverWoundPose.LimpOf(d), out var t1)) ? t1 : d.stage?.walk?.limp == true
                    ? "L"
                    : "";
                d.stride = new Stride {
                    phase = d.runPhase,
                    amt = Gait.StrideAmount(mv),
                    limp = Js.Truthy(limp) ? limp : null,
                    loose = Js.Truthy(loose) ? loose : (double?)null,
                };
            }
            if (d.state == "cuffed") d.sway = null;
            var sway = Unsteady.SwayTo(d, d.stride != null ? loose : 0);
            Gait.StrideUnder(
                @out,
                d.stride,
                () =>
                {
                    if (Js.Truthy(sway))
                        Unsteady.StaggerPose(@out, SEED, world.t, sway, StageRules.WalkedFor(world, d));
                    DriverWoundPose.WoundPose(d, @out, world.t, d.stride != null ? d.runPhase : (double?)null);
                    if (d.state == "tased" && d.t < 1.2)
                        for (int i = 2; i < 12; i++) @out[i] += world.rng.Range(-0.08, 0.08);
                    if (d.flinch > 0)
                    {
                        @out[2] -= d.flinch * 0.8;
                        @out[4] -= d.flinch * 0.5;
                    }
                    // Out of breath: the longer he runs, the more he bends over it.
                    if (d.state == "flee") @out[2] += 0.22 * DriverFight.Winded(d);
                    StageRules.LayBeats(world, d, @out);
                }
            );
            // On top of the swing of the arms, not instead of it.
            // Not halfway through a window or in the heap under it: a jerk there puts a hand through the ground.
            var through = d.stage?.move?.name == "tumbleOut" || d.stage?.move?.name == "climbOut";
            Unsteady.TwitchPose(@out, SEED, world.t, through ? 0 : Twitchy(d));
            d.pose = @out;
        }
    }
}
