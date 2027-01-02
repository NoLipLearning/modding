// From packages/sim/src/civilians/ai.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class WalksOnDef
    {
        public string id;
        public double? chance;
    }

    public static class CiviliansAi
    {
        internal const double RADIUS = 0.28;

        internal const double WALK = 1.35;

        internal const double RUN = 3.6;

        /// <summary>Times an order must be given before a reluctant civilian obeys.</summary>
        internal static readonly Table<double?> NEEDS = new Table<double?> {
            ["calm"] = 1,
            ["panic"] = 1,
            ["freeze"] = 1,
            ["film"] = 2,
            ["refuse"] = 3,
        };

        internal static string RollBehavior(World world, CivilianDef def)
        {
            if (world.opts.driverMode == "asHappened") return def.asHappened;
            var r = world.rng.Next();
            foreach (var b in SharedSchemas.CIVILIAN_BEHAVIORS)
            {
                var p = def.odds[b] ?? 0;
                if (r < p) return b;
                r -= p;
            }
            return def.asHappened;
        }

        /// <summary>A comic walk-on (a civilian with a `chance`) is there only on a run that rolls twists, by the seed alone.</summary>
        internal static bool WalksOn(World world, IWalksOnDef def)
        {
            if (def.chance == null || def.chance.Value >= 1) return true;
            return Js.Same(world.opts.twists, "random") && Modifiers.HashSeed(
                $"gag:{Js.Str(world.seed)}:{def.id}"
            ) % 1000 / 1000 < def.chance.Value;
        }

        /// <summary>Builds the call's civilians and logs how each one was rolled.</summary>
        public static List<Civilian> CreateCivilians(World world)
        {
            var taken = new List<Vec3>();
            return (world.incident.civilians ?? new List<CivilianDef>()).FindAll(
                def => (!Js.Truthy(def.twist)
                || world.twists.Contains(def.twist))
                && !Mobs.Is(def.id)
                && WalksOn(world, def)
            ).ConvertAll(def => Place(world, def, taken, RollBehavior(world, def)));
        }

        /// <summary>Somebody who joins the call as it starts, because there are more officers on it (crew.ts).</summary>
        public static void ArriveLate(World world, CivilianDef def)
        {
            var taken = world.civilians.FindAll(c => c.state != "gone").ConvertAll(c => c.pos);
            world.civilians.Add(Place(world, def, taken, def.asHappened));
        }

        internal static Civilian Place(World world, CivilianDef def, List<Vec3> taken, string behavior)
        {
            var p = Points.PointAt(world, SharedStageSite.SpotOf(def.id)) ?? Points.PointAt(world, def.start);
            if (p == null)
                throw new Exception($"level {world.level.id} has no point \"{def.start}\" for civilian {def.id}");
            if (Points.PointAt(world, def.exit) == null)
                throw new Exception($"level {world.level.id} has no point \"{def.exit}\" for civilian {def.id}");
            // Only somebody who walks in on the call gives way: the others stand where the call has them.
            var pos = def.chance == null ? new Vec3(p) : PersonalSpace.FreeSpot(world, p, taken);
            taken.Add(pos);
            world.events.Add(new SimEvent { t = 0, type = "civilian", id = def.id, behavior = behavior });
            var pose = SkeletonRules.POSES["idle"];
            return new Civilian {
                id = def.id,
                name = def.name,
                behavior = behavior,
                state = "idle",
                t = 0,
                pos = pos,
                yaw = 0,
                hp = 100,
                pose = pose.Slice(),
                blend = pose.Slice(),
                path = new List<Vec3>(),
                goal = null,
                told = new Table<double?>(),
                scared = false,
                phoneOut = false,
                speakAt = 0,
                runPhase = 0,
                stagger = 0,
                brain = BrainTraits.MakeBrain(world.seed, $"civ:{def.id}", BrainHints.CivilianHint(behavior)),
            };
        }

        internal static readonly Table<string> HURT_BY = new Table<string> {
            ["pistol"] = "shot",
            ["taser"] = "tased",
            ["spray"] = "sprayed",
            ["beanbag"] = "hit",
            ["car"] = "hit",
            ["fist"] = "hit",
        };

        /// <summary>Hurt, but nobody was shot: the lines that say neither that nor blood.</summary>
        internal static readonly List<string> STUNG = CiviliansLines.CIV_LINES.hurt.FindAll(
            l => !Js.Re(@"shot|hit!|blood", "").IsMatch(l)
        );

        /// <summary>What a bystander yells when this lands on them.</summary>
        public static string StungLine(World world, Civilian c, string weapon) =>
            world.rng.Pick(
                DriverYelps.PainOf(
                    world,
                    HURT_BY[weapon],
                    weapon == "pistol" ? CiviliansLines.CIV_LINES.hurt : STUNG,
                    c.id
                )
            );

        public static bool CivActive(Civilian c) => c.state != "gone" && c.state != "down";

        /// <summary>The same remark twice is a person; the same remark eight times is a broken record.</summary>
        internal const double SAY_AGAIN = 2;

        internal static bool SaidEnough(World world, Civilian c, string text)
        {
            double n = 0;
            foreach (var e in world.events) if (e.type == "speak" && e.civ == c.id && e.text == text) n++;
            return n >= SAY_AGAIN;
        }

        public static void CivSay(World world, Civilian c, string text, bool force = false)
        {
            if (!force && world.t < c.speakAt) return;
            c.speakAt = world.t + 6 + world.rng.Range(0, 4);
            // Leave space for an overdue suspect prompt. Direct replies and alarms still take priority.
            if (!force && DialogueSilence.PromptDue(world)) return;
            if (!force && (SceneRules.TalkedOut(world) || SaidEnough(world, c, text))) return;
            DialogueFloor.Say(
                world,
                new Line { type = "speak", who = "civilian", civ = c.id, text = text },
                force ? new SayOpts { beat = DialogueBeats.BystanderBeat(world) } : new SayOpts { how = "remark" }
            );
        }

        public static void SetState(World world, Civilian c, string s)
        {
            if (c.state == s) return;
            c.state = s;
            c.t = 0;
            // Knocked down in the pile he hangs on to the fish.
            StageRules.EndDoing(world, c, s != "walk" && !(s == "down" && DriverPile.InPile(world, c) != null));
        }

        /// <summary>Starts walking (or running) to a point along a path around walls; returns false if there's no way.</summary>
        internal static bool WalkTo(World world, Civilian c, Vec3 to, string goal)
        {
            var path = Nav.FindPath(world.level, c.pos, to);
            if (path == null) return false;
            c.path = path;
            c.goal = goal;
            SetState(world, c, "walk");
            c.phoneOut = false;
            return true;
        }

        internal static bool Frightened(World world, Civilian c)
        {
            var until = world.incident.civilians?.Find(d => d.id == c.id)?.until;
            if (Js.Truthy(until) && !world.mission.flags.Contains(until)) return false;
            var now = world.events.FindAll(e => e.t >= world.t - Types.DT / 2);
            if (now.Exists(e => e.type == "shot" || e.type == "taser" || e.type == "door" && e.how == "kick"))
                return true;
            var d1 = world.driver;
            return (d1.gunOut || d1.knifeOut) && SharedMath.Dist2d(c.pos, d1.pos) < 10 && Raycast.LineOfSight(
                world,
                Raycast.Above(world, c.pos, 1.5),
                Raycast.Above(world, d1.pos, 1.3)
            );
        }

        /// <summary>On hands and knees again after being knocked flat: whatever they were up to, now they are scared.</summary>
        public static void CivUp(World world, Civilian c)
        {
            c.fighter = null;
            if (c.mob != null)
            {
                Mobs.GotUp(world, c);
                return;
            }
            if (DriverPile.InPile(world, c) != null)
            {
                // Only bowled over in the pile: straight back into it, fish in hand.
                c.state = "idle";
                c.t = 0;
                return;
            }
            SetState(world, c, "idle");
            OnScared(world, c);
        }

        /// <summary>Curled up on their knees, hands by their head. Half way to standing they would hang in the air.</summary>
        internal static readonly List<double> COWER = SkeletonRules.POSES["kneel"].Map(
            (v, i) => i > 5 && i < 12 ? v + ((SkeletonRules.POSES["handsUp"].At(i) ?? 0) - v) * 0.55 : v
        );

        /// <summary>Their way out of the call: beside anybody who is standing there, not inside them.</summary>
        internal static Vec3 WayOut(World world, Civilian c)
        {
            var def = world.incident.civilians.Find(d => d.id == c.id);
            var there = world.civilians.FindAll(o => o != c && o.state != "gone" && o.state != "walk");
            return PersonalSpace.FreeSpot(world, Points.PointAt(world, def.exit), there.ConvertAll(o => o.pos));
        }

        /// <summary>Off to the way out, or back `to` where they were, without a word (crew.ts).</summary>
        public static bool Stroll(World world, Civilian c, Vec3 to) =>
            WalkTo(world, c, to ?? WayOut(world, c), to != null ? "come" : "leave");

        /// <summary>Stopped on the way: they stand there.</summary>
        public static void HoldUp(World world, Civilian c)
        {
            c.path = new List<Vec3>();
            c.goal = null;
            SetState(world, c, "idle");
        }

        internal static void OnScared(World world, Civilian c)
        {
            c.scared = true;
            CivSay(
                world,
                c,
                world.rng.Pick(DriverYelps.PainOf(world, "scared", CiviliansLines.CIV_LINES.scared[c.behavior], c.id)),
                true
            );
            if (c.state == "walk" && c.goal == "leave") return;
            switch (c.behavior)
            {
                case "panic":
                {
                    var exit = WayOut(world, c);
                    if (!WalkTo(world, c, exit, "flee")) SetState(world, c, "cower");
                    break;
                }
                case "film":
                    break;
                case "refuse":
                    SetState(world, c, "handsUp");
                    break;
                default:
                    SetState(world, c, "cower");
                    break;
            }
        }

        internal static List<string> IdleLines(World world, Civilian c) =>
            world.incident.civilians?.Find(d => d.id == c.id)?.say ?? CiviliansLines.CIV_LINES.idle[c.behavior];

        /// <summary>One tick for every civilian: react, walk, pose.</summary>
        public static void UpdateCivilians(World world)
        {
            var aid = CiviliansAssist.ChooseHelper(
                world,
                EmsPatient.SceneSafe,
                (a1, a2, a3) => Raycast.LineOfSight(a1, a2, a3)
            );
            DriverPull.UpdatePull(world);
            DriverPile.UpdatePile(world);
            foreach (var c in world.civilians.Each())
            {
                c.t += Types.DT;
                if (c.state == "gone" || c.fighter != null || c.mob != null) continue;
                if (Ems.OnGurney(world, c.id))
                {
                    c.stride = null;
                    continue;
                }
                if (c.sent == true && c.state != "down")
                {
                    c.sent = null;
                    Stroll(world, c, null);
                }
                var from = new Vec3(c.pos);
                var blind = HandsOn.Blinded(world, c.id);
                if (!blind && c.state != "down" && !c.scared && Frightened(world, c)) OnScared(world, c);
                var o = world.officer;
                var toOfficer = V8.Atan2(o.pos.x - c.pos.x, o.pos.z - c.pos.z);
                var near = SharedMath.Dist2d(o.pos, c.pos) < 9
                && o.alive;
                var twist = world.incident.civilians?.Find(d => d.id == c.id)?.twist;
                if (Js.Truthy(twist) && near) DriverTwists.FireTwist(world, twist);
                var gag = world.incident.civilians?.Find(d => d.id == c.id)?.gag;
                if (Js.Truthy(gag)
                    && near
                    && !world.events.Exists(e => e.type == "twist" && e.id == "gag" && e.text == gag))
                    world.events.Add(new SimEvent { t = world.t, type = "twist", id = "gag", text = gag });
                var pace = Js.Truthy(c.sore) ? Gait.LIMP_PACE : 1;
                var drag = DriverPull.PulledTo(world, c.id);
                var piled = (c.state == "idle"
                || drag != null
                && c.state == "argue")
                && !blind
                    ? DriverPile.InPile(world, c)
                    : null;
                var target = SkeletonRules.POSES["idle"];
                var yawT = c.yaw;
                if (aid?.helper == c && (c.state == "idle" || c.state == "cower"))
                {
                    target = SkeletonRules.POSES["assist"];
                    yawT = V8.Atan2(aid.patient.pos.x - c.pos.x, aid.patient.pos.z - c.pos.z);
                }
                else if (piled != null)
                {
                    target = piled.pose;
                    yawT = piled.yaw;
                    if (piled.to != null)
                        yawT = WalkRules.WalkStep(
                            world,
                            c.pos,
                            new List<Vec3> { new Vec3(piled.to) { y = c.pos.y } },
                            drag != null ? DriverPull.PULL.speed : WALK,
                            RADIUS
                        ).yaw;
                    if (drag != null && piled.to != null) yawT = piled.yaw;
                }
                else if (!blind)
                {
                    switch (c.state)
                    {
                        case "idle":
                        {
                            // The call's stage has them busy with something: they keep at it.
                            var staged = c.scared ? null : StageRules.StageTick(world, c, WALK * pace, RADIUS);
                            if (staged != null)
                            {
                                target = staged.pose;
                                yawT = StageRules.TurnToTalk(c, staged.yaw);
                                if (near && world.rng.Next() < Types.DT * 0.12)
                                    CivSay(world, c, world.rng.Pick(IdleLines(world, c)));
                                break;
                            }
                            if (near) yawT = toOfficer;
                            yawT = StageRules.TurnToTalk(c, yawT);
                            if (near && c.behavior == "film" && !c.scared)
                            {
                                SetState(world, c, "film");
                                c.phoneOut = true;
                            }
                            else if (near && c.behavior == "refuse" && !c.scared) SetState(world, c, "argue");
                            if (near && world.rng.Next() < Types.DT * 0.12)
                                CivSay(world, c, world.rng.Pick(IdleLines(world, c)));
                            break;
                        }
                        case "film":
                        case "argue":
                            target = c.state == "film"
                                ? SkeletonRules.POSES["holdPhone"]
                                : SkeletonRules.POSES["agitated"];
                            yawT = c.state == "argue" ? StageRules.TurnToTalk(c, toOfficer) : toOfficer;
                            if (near && world.rng.Next() < Types.DT * 0.2)
                                CivSay(world, c, world.rng.Pick(IdleLines(world, c)));
                            break;
                        case "handsUp":
                            target = HandsUp.CivilianPose(world, c);
                            yawT = toOfficer;
                            break;
                        case "cower":
                        case "kneel":
                            target = SkeletonRules.POSES["kneel"];
                            if (c.state == "cower") target = COWER;
                            if (Woozy.Swaying(world, c.id)) target = SkeletonRules.POSES["idle"];
                            yawT = toOfficer;
                            break;
                        case "down":
                            target = Tended.LyingPose(world, c.id, c.pos);
                            break;
                        case "walk":
                            target = c.goal == "flee" ? SkeletonRules.POSES["run"] : SkeletonRules.POSES["idle"];
                            yawT = StepAlong(world, c, (c.goal == "flee" ? RUN : WALK) * pace);
                            break;
                    }
                }
                if (piled == null && (c.state == "idle" || c.state == "argue" || c.state == "film") && HandsUp.No(world, c.id) is { } no) (target, yawT) = (no, toOfficer);
                var d1 = world.driver;
                if (piled == null && d1.brawl == c.id && (c.state == "idle" || c.state == "argue"))
                {
                    // In the fight: squared up to the suspect, reeling when a punch lands.
                    yawT = V8.Atan2(d1.pos.x - c.pos.x, d1.pos.z - c.pos.z);
                    target = c.stagger > 0
                        ? Mix(SkeletonRules.POSES["agitated"], SkeletonRules.POSES["kneel"], 0.35)
                        : SkeletonRules.POSES["agitated"];
                }
                c.stagger = Math.Max(0, c.stagger - Types.DT);
                c.yaw = SharedMath.WrapAngle(c.yaw + SharedMath.WrapAngle(yawT - c.yaw) * (1 - V8.Exp(-6 * Types.DT)));
                for (int i = 0; i < target.Count; i++)
                    c.blend.Put(i, SharedMath.Damp(c.blend.At(i) ?? 0, target.At(i) ?? 0, piled?.k ?? 7, Types.DT));
                var @out = c.blend.Slice();
                // Whatever moves them (fleeing, leaving, walked about by the call), the legs step with it.
                // Shoved or blind, it is not their own doing, but their feet still have to keep up.
                var push = CarHit.Reeling(world, c.id) ? world.going?[c.id] : null;
                var speed = Math.Max(
                    SharedMath.Dist2d(c.pos, from) / Types.DT,
                    push != null ? V8.Hypot(push.vx, push.vz) : 0
                );
                var stepping = c.stride != null;
                c.stride = null;
                var loose = c.stage?.walk?.stagger ?? 0;
                if (c.state != "down" && speed > Gait.WALK_FROM && speed < 12 && (c.blend.At(0) ?? 0) > 0.75)
                {
                    if (!stepping) c.runPhase = Gait.SetOff(c.runPhase);
                    c.runPhase += Types.DT * Gait.StrideRate(speed);
                    var limp = c.sore ?? (c.stage?.walk?.limp == true ? "L" : null);
                    c.stride = new Stride {
                        phase = c.runPhase,
                        amt = Gait.StrideAmount(speed),
                        limp = Js.Truthy(limp) ? limp : null,
                        loose = Js.Truthy(loose) ? loose : (double?)null,
                    };
                }
                var sway = Unsteady.SwayTo(c, c.stride != null ? loose : 0);
                Gait.StrideUnder(
                    @out,
                    c.stride,
                    () =>
                    {
                        if (Js.Truthy(c.sore) && Gait.OnFeet(@out))
                            Gait.LimpPose(@out, c.sore, c.stride != null ? c.runPhase : (double?)null);
                        if (Js.Truthy(sway))
                            Unsteady.StaggerPose(
                                @out,
                                Unsteady.SeedOf(c.id),
                                world.t,
                                sway,
                                StageRules.WalkedFor(world, c)
                            );
                        StageRules.LayBeats(world, c, @out);
                    }
                );
                if (c.state != "down") Unsteady.TwitchPose(@out, Unsteady.SeedOf(c.id), world.t, c.stage?.twitch ?? 0);
                c.pose = @out;
            }
        }

        /// <summary>Blend of two poses.</summary>
        internal static List<double> Mix(List<double> a, List<double> b, double k) =>
            a.Map((v, i) => v + ((b.At(i) ?? 0) - v) * k);

        /// <summary>Walks along the path; opens closed (unlocked) doors in the way. Returns the facing to turn to.</summary>
        internal static double StepAlong(World world, Civilian c, double speed)
        {
            if (c.path.Count == 0) return Arrive(world, c);
            var yaw = WalkRules.WalkStep(world, c.pos, c.path, speed, RADIUS).yaw;
            if (c.left != null && CiviliansOnward.HeldUp(world, c))
            {
                c.path = new List<Vec3>();
                return Arrive(world, c);
            }
            return yaw;
        }

        internal static double Arrive(World world, Civilian c)
        {
            var goal = c.goal;
            c.goal = null;
            if (goal == "leave" || goal == "flee")
            {
                if (c.left == null) world.events.Add(new SimEvent { t = world.t, type = "civilianLeft", id = c.id });
                c.left ??= world.t;
                var on = CiviliansOnward.Onward(world, c);
                c.leaving = null;
                if (on == null) SetState(world, c, "gone");
                else
                {
                    c.path = on;
                    c.goal = goal;
                }
            }
            else SetState(world, c, "idle");
            return c.yaw;
        }

        /// <summary>Somebody has calmed them down (the K9): off the floor, and they listen the first time from now on.</summary>
        public static void CivSettle(World world, Civilian c)
        {
            c.scared = false;
            if (c.behavior == "panic" || c.behavior == "freeze") c.behavior = "calm";
            if (c.state == "cower") SetState(world, c, "idle");
        }

        /// <summary>Gets the phone out and films the officer, unless they are busy running or lying down.</summary>
        public static void CivFilm(World world, Civilian c)
        {
            if (c.state != "idle" && c.state != "argue" && c.state != "cower") return;
            SetState(world, c, "film");
            c.phoneOut = true;
        }

        /// <summary>The officer's raised weapon points at them.</summary>
        static bool AimedAt(World world, Civilian c)
        {
            var o = world.officer;
            if (o.weapon == 0 || o.aimBlend < 0.5) return false;
            double dx = c.pos.x - o.pos.x, dz = c.pos.z - o.pos.z;
            return V8.Hypot(dx, dz) < 25 && Math.Abs(SharedMath.WrapAngle(V8.Atan2(-dx, -dz) - o.yaw)) < 0.22;
        }

        /// <summary>An order aimed at a civilian. Reluctant people need telling more than once.</summary>
        public static void CivilianOrder(World world, Civilian c, string id)
        {
            if (!CivActive(c) || c.mob != null && Mobs.Order(world, c, id)) return;
            var n = c.told[id] = (c.told[id] ?? 0) + 1;
            var ok = n.Value >= NEEDS[c.behavior].Value || c.scared && c.behavior != "refuse";
            var o = world.officer;
            switch (id)
            {
                case "leave":
                case "comeHere":
                {
                    if (!ok)
                    {
                        CivSay(
                            world,
                            c,
                            world.rng.Pick(
                                id == "leave"
                                && c.behavior == "refuse"
                                    ? CiviliansLines.CIV_LINES.refuseLeave
                                    : CiviliansLines.CIV_LINES.stall
                            ),
                            true
                        );
                        return;
                    }
                    var to = id == "leave"
                        ? WayOut(world, c)
                        : ((Func<Vec3>)(() =>
                        {
                            // Stop a step short of the officer, on their side.
                            var dx = c.pos.x - o.pos.x;
                            var dz = c.pos.z - o.pos.z;
                            var l = Js.Or(V8.Hypot(dx, dz), 1);
                            return new Vec3 { x = o.pos.x + dx / l * 1.2, y = 0, z = o.pos.z + dz / l * 1.2 };
                        }))();
                    // Off the call already and on their way: that is what they are doing.
                    if (id == "leave" && c.left != null && c.state == "walk") return;
                    if (WalkTo(world, c, to, id == "leave" ? "leave" : "come"))
                        CivSay(
                            world,
                            c,
                            world.rng.Pick(
                                id == "leave" ? CiviliansLines.CIV_LINES.comply : CiviliansLines.CIV_LINES.come
                            ),
                            true
                        );
                    return;
                }
                case "getBack":
                {
                    if (!ok && c.behavior == "refuse")
                    {
                        CivSay(world, c, world.rng.Pick(CiviliansLines.CIV_LINES.stall), true);
                        return;
                    }
                    var dx = c.pos.x - o.pos.x;
                    var dz = c.pos.z - o.pos.z;
                    var l = Js.Or(V8.Hypot(dx, dz), 1);
                    var to = new Vec3 { x = c.pos.x + dx / l * 2.5, y = 0, z = c.pos.z + dz / l * 2.5 };
                    if (WalkTo(world, c, to, "back"))
                        CivSay(world, c, world.rng.Pick(CiviliansLines.CIV_LINES.comply), true);
                    return;
                }
                case "hands":
                case "stop":
                    // Not everybody thinks he has to. A gun on him, and everybody does.
                    if (HandsUp.On && !ok && !AimedAt(world, c) && c.state != "handsUp" && c.state != "walk")
                    {
                        HandsUp.Refuse(world, c.id);
                        CivSay(world, c, world.rng.Pick(CiviliansLines.CIV_LINES.stall), true);
                        return;
                    }
                    HandsUp.Told(world, c.id);
                    c.path = new List<Vec3>();
                    c.goal = null;
                    c.phoneOut = false;
                    SetState(world, c, "handsUp");
                    CivSay(world, c, "Okay! Okay!", true);
                    return;
                case "ground":
                case "knees":
                    c.path = new List<Vec3>();
                    c.goal = null;
                    c.phoneOut = false;
                    SetState(world, c, "kneel");
                    CivSay(world, c, world.rng.Pick(CiviliansLines.CIV_LINES.comply), true);
                    return;
                default:
                    CivSay(world, c, world.rng.Pick(CiviliansLines.CIV_LINES.confused), true);
                    break;
            }
        }

        /// <summary>A civilian hit by a round (or a taser). They go down and stay down.</summary>
        public static void DamageCivilian(
            World world,
            Civilian c,
            string zone,
            double dmg,
            string by,
            string weapon,
            Blow blow = null
        )
        {
            c.hp -= dmg;
            var dead = c.hp <= 0;
            c.path = new List<Vec3>();
            c.goal = null;
            c.phoneOut = false;
            StopCar.ShotAtWheel(world, c);
            // Winded or stung, not wounded: they get up again. A rioter is out of it either way.
            Bodies.DropPerson(
                world,
                c.id,
                Bodies.FALLS[weapon],
                new Drop {
                    zone = zone,
                    blow = blow,
                    dead = dead,
                    up = !Protest.StaysDown(world)
                    && Bleed.GetsUp(world, c.id, zone, weapon, dead, blow),
                }
            );
            SetState(world, c, "down");
            // Plan 13: a bystander who joined the fight is no longer a bystander (armed: fair game).
            var iv = c.fighter != null
            && world.horde == null
                ? (IIv)new Iv { intervener = c.fighter.weapon == "fist" ? "unarmed" : "armed" }
                : new Tag();
            world.events.Add(
                Js.Make(new SimEvent {
                    t = world.t,
                    type = "civilianHit",
                    id = c.id,
                    zone = zone,
                    dead = dead,
                    by = by,
                    weapon = weapon,
                }, o1 =>
                {
                    o1.Assign(iv);
                })
            );
            if (!dead) CivSay(world, c, StungLine(world, c, weapon), true);
        }
    }
}
