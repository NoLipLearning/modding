// From packages/sim/src/k9Calm.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The K9 calms people down (Eric's K9 plan). Somebody at the call is frightened or in tears, with empty
    /// hands and standing still: he walks over by himself, sits, and leans on their leg. While he is there
    /// their fear, panic and anger come down a little every second, and they talk more easily, up to a limit.
    /// Once per person per call. He never goes near a weapon: if one comes out he goes back to his handler.
    /// </summary>
    public sealed partial class K9Calm
    {
        /// <summary>Who: "s0" is the main suspect, "s1" the next one, "c:&lt;id&gt;" a bystander.</summary>
        public string who;
        public string phase;
        /// <summary>When he set off (this time).</summary>
        public double goAt;
        public double pathAt;
        /// <summary>Which side of them he sits on (a direction from them).</summary>
        public XZ side;
        /// <summary>Seconds he has leaned, how much easier they talk for it, and how many of their two lines are said.</summary>
        public double leaned;
        public double eased;
        public double said;
        public double saidAt;
    }

    public sealed partial class K9CalmRulesTarget
    {
        public Driver d;
        public Civilian c;
    }

    public static class K9CalmRules
    {
        internal const double WALK = 1.7;

        /// <summary>From the middle of them to the middle of him: standing, and sitting on the ground.</summary>
        internal const double SIDE_M = 0.4;

        internal const double SIDE_LOW_M = 0.46;

        internal const double AHEAD_M = 0.2;

        /// <summary>They have moved this far from where he sat down: he gets up and comes along.</summary>
        internal const double LEFT_M = 0.35;

        internal const double LEAN_S = 20;

        /// <summary>He gives them this much longer if they have not got a word in yet.</summary>
        internal const double LEAN_MORE_S = 12;

        /// <summary>How far off he notices somebody, and how much lead his handler gives him.</summary>
        internal const double NOTICE_M = 22;

        internal const double LEAD_M = 6;

        /// <summary>Mood a second, and how low he can bring it; what he adds to a suspect's compliance, and up to where.</summary>
        internal static readonly Table<List<double>> EASE = new Table<List<double>> {
            ["fear"] = new List<double> { 2.6, 20 },
            ["panic"] = new List<double> { 2.4, 10 },
            ["anger"] = new List<double> { 1.5, 10 },
        };

        internal const double COMPLY_S = 2;

        internal const double COMPLY_ADDS = 20;

        internal const double COMPLY_TOP = 70;

        /// <summary>A bystander has pulled themselves together after this long.</summary>
        internal const double SETTLE_S = 8;

        /// <summary>He gives up walking to somebody after this long.</summary>
        internal const double GO_S = 15;

        internal const double FIRST_LINE_S = 1.2;

        internal const double SECOND_LINE_S = 7;

        /// <summary>On the person-in-crisis call he waits this far off until there is nothing in anybody's hand.</summary>
        internal const double WAIT_M = 8;

        internal static readonly List<string> CRYING = new List<string> {
            "tearful",
            "chokingUp",
            "sniffling",
            "devastated",
            "terrified",
            "panicked",
            "trembling",
        };

        internal static readonly List<string> WEAPONS = new List<string> {
            "knife",
            "boxCutter",
            "pinchedPistol",
            "pistol",
            "shotgun",
            "rifle",
            "lmg",
        };

        /// <summary>Said to the dog, then to the officer. The man by the pond has his own, and nobody makes a joke there.</summary>
        public static readonly List<string> CALM_DOG_LINES = new List<string> {
            "Oh. Hey. Hi, buddy.",
            "Okay. Okay, you're heavy.",
            "He's just leaning on me. Hi.",
        };

        public static readonly List<string> CALM_OFFICER_LINES = new List<string> {
            "Okay. I'm okay. What do you wanna know?",
            "Can he stay? I'll talk. Just, can he stay?",
            "You should've sent him over first.",
        };

        public static readonly List<string> CALM_CIV_DOG_LINES = new List<string> {
            "Hi, puppy. Hi. Oh my God, hi.",
            "Oh, you're so warm. Okay. Okay.",
            "Are you supposed to be over here?",
        };

        public static readonly List<string> CALM_CIV_OFFICER_LINES = new List<string> {
            "Sorry. I can talk now. What do you need?",
            "Nobody else came over. Just him.",
            "I'm okay. Don't take him yet, though.",
        };

        public static readonly List<string> CRISIS_DOG_LINES = new List<string> { "Hey, buddy.", "Hi. You're warm." };

        public static readonly List<string> CRISIS_OFFICER_LINES = new List<string> {
            "Can he stay?",
            "He's just sitting here.",
        };

        public const string CRISIS_RADIO = "K9 Unit 9 on scene. No sniffing. Sergeant Biscuit's just here to sit. He's the only one of us who took the class.";

        /// <summary>The person-in-crisis call: he may come, only for this, and he is never sent after anybody there.</summary>
        public static bool IsCrisis(World world) =>
            world.incident.id == "person-in-crisis"
            && world.incident.real == null
            && world.horde == null;

        internal static K9CalmRulesTarget TargetOf(World world, string who)
        {
            if (who.Starts("c:"))
            {
                var c = world.civilians.Find(x => x.id == who.Slice(2));
                return c != null ? new K9CalmRulesTarget { c = c } : new K9CalmRulesTarget();
            }
            var d = Suspects.SuspectAt(world, Js.Num(who.Slice(1)));
            return d != null ? new K9CalmRulesTarget { d = d } : new K9CalmRulesTarget();
        }

        internal static bool HoldsWeapon(ICivilianOrDriver p) => WEAPONS.Contains(p.stage?.hold ?? "");

        /// <summary>A weapon in anybody's hand, or an officer aiming: no place for a dog.</summary>
        internal static bool Danger(World world)
        {
            return new List<Driver> { world.driver, Js.Spread(world.extras) }.Exists(
                d => d.hp > 0
                && !d.escaped
                && (d.gunOut
                || d.knifeOut
                || HoldsWeapon(d)
                || new List<string> { "armed", "reaching", "holding" }.Contains(d.state))
            ) || world.civilians.Exists(c => CiviliansAi.CivActive(c) && (c.fighter != null || HoldsWeapon(c))) || world.officers.Exists(
                o => o.alive
                && o.weapon != 0
                && o.aimBlend > 0.6
            );
        }

        /// <summary>Somebody he can sit with: on their feet or knees, not running, fighting or in cuffs.</summary>
        internal static bool Sittable(World world, K9CalmRulesTarget arg)
        {
            if (arg.c != null)
                return CiviliansAi.CivActive(arg.c)
                && arg.c.hp > 0
                && arg.c.fighter == null
                && arg.c.stagger <= 0
                && arg.c.goal != "flee"
                && arg.c.goal != "leave"
                && !new List<Driver> { world.driver, Js.Spread(world.extras) }.Exists(x => x.brawl == arg.c.id);
            return arg.d != null && arg.d.hp > 0 && !arg.d.escaped && arg.d.hide?.phase != "down" && arg.d.ragdoll == null && !Js.Truthy(
                arg.d.brawl
            ) && arg.d.windup == null && !Js.Truthy(arg.d.fight?.stage) && (arg.d.fist?.windAt ?? -1) < 0 && new List<string> {
                "standing",
                "hands_up",
                "kneeling",
            }.Contains(arg.d.state);
        }

        internal static bool Upset(World world, K9CalmRulesTarget arg)
        {
            var face = ((ICivilianOrDriver)arg.d ?? arg.c)?.stage?.face;
            if (face != null && (face.release ?? 0) > world.t && CRYING.Contains(face.name)) return true;
            if (arg.c != null) return arg.c.scared || arg.c.behavior == "panic" || arg.c.behavior == "freeze";
            return arg.d != null && arg.d.mood.anger < 70 && (arg.d.mood.fear >= 50 || arg.d.mood.panic >= 40);
        }

        /// <summary>Everybody he might go to, in a fixed order.</summary>
        internal static List<string> People(World world) =>
            new List<string> {
                "s0",
                Js.Spread(world.extras.Map((_x, i) => $"s{Js.Str(i + 1)}")),
                Js.Spread(world.civilians.ConvertAll(c => $"c:{c.id}")),
            };

        /// <summary>Whoever is worst off and nearest, or nobody.</summary>
        internal static string NextOne(World world)
        {
            var k = world.k9;
            string best = null;
            var bestM = NOTICE_M;
            foreach (var who in IsCrisis(world) ? new List<string> { "s0" } : People(world))
            {
                if (k.calmed?.Contains(who) == true) continue;
                var t = TargetOf(world, who);
                if (!Sittable(world, t) || !(IsCrisis(world) || Upset(world, t))) continue;
                var m = SharedMath.Dist2d(k.dog.pos, ((ICivilianOrDriver)t.d ?? t.c).pos);
                if (m < bestM) (best, bestM) = (who, m);
            }
            return best;
        }

        internal static bool Low(ICivilianOrDriver p) => p.stage?.body == "sitFloor";

        /// <summary>
        /// The side of them he sits on: always the one where he can lean on them and still look the same way as
        /// they do, so whoever they are talking to gets his face and not his back.
        /// </summary>
        internal static XZ SideOf(ICivilianOrDriver p)
        {
            return new XZ { x = -V8.Cos(p.yaw), z = V8.Sin(p.yaw) };
        }

        /// <summary>Walks him to a spot, round the walls. True when he is there.</summary>
        internal static bool WalkTo(World world, K9Calm calm, Vec3 to)
        {
            var k = world.k9;
            var far = SharedMath.Dist2d(k.dog.pos, to);
            if (far < 0.05) return true;
            k.dog.mode = "walk";
            if (far < 0.9)
            {
                // The last steps, right up against them.
                var s = Math.Min(1, WALK * 0.6 * Types.DT / far);
                k.dog.yaw = V8.Atan2(to.x - k.dog.pos.x, to.z - k.dog.pos.z);
                k.dog.pos.x += (to.x - k.dog.pos.x) * s;
                k.dog.pos.z += (to.z - k.dog.pos.z) * s;
                return false;
            }
            if (world.t >= calm.pathAt || k.path.Count == 0)
            {
                k.path = Nav.FindPath(world.level, k.dog.pos, to) ?? new List<Vec3>();
                calm.pathAt = world.t + 0.4;
            }
            if (k.path.Count != 0) k.dog.yaw = WalkRules.WalkStep(world, k.dog.pos, k.path, WALK, 0.2).yaw;
            return false;
        }

        /// <summary>His handler lets him get on with it: he stays back, and only follows when the lead runs out.</summary>
        internal static void HandlerWaits(World world)
        {
            var dog = world.k9.dog;
            var h = world.k9.handler;
            var d = SharedMath.Dist2d(h.pos, dog.pos);
            h.yaw = V8.Atan2(dog.pos.x - h.pos.x, dog.pos.z - h.pos.z);
            if (d <= LEAD_M) return;
            WalkRules.WalkStep(world, h.pos, new List<Vec3> { new Vec3(dog.pos) }, WALK, 0.25);
        }

        /// <summary>One of their lines, only into a silence. On a call with a scene playing, only if its next line is far enough off.</summary>
        internal static bool Speak(World world, K9Calm calm, List<string> lines)
        {
            var f = world.floor;
            if (f.now.talk != null
                || f.now.radio != null
                || world.t < f.freeAt.talk
                || f.waiting.Exists(w => w.lane == "talk"))
                return false;
            var text = RngRules.CreateRng(
                Js.Ushr(Js.Xor32(world.seed, BrainTraits.HashId($"k9calm:{calm.who}:{Js.Str(calm.said)}")), 0)
            ).Pick(lines);
            var si = calm.who.Starts("s") ? Js.Num(calm.who.Slice(1)) : 0;
            var civ = calm.who.Starts("c:") ? calm.who.Slice(2) : null;
            var line = Js.Truthy(civ)
                ? (ILine)new Line { type = "speak", who = "civilian", civ = civ, text = text }
                : new Line { type = "speak", who = "driver", text = text, si = Js.Truthy(si) ? si : (double?)null };
            if (SceneRules.ScenePlaying(world))
            {
                var s = world.scene;
                var node = world.incident.scenes[(int)s.on].nodes.Find(n => n.id == s.node);
                var until = s.forkAt >= 0 ? s.forkAt + (node?.fork?.silence?.after ?? 99) : s.at;
                if (s.away.since >= 0 || until - world.t < DialogueFloor.LineSeconds(text, line.who) + 0.25)
                    return false;
                return DialogueFloor.SceneLine(world, line) > 0;
            }
            if (!DialogueFloor.Say(world, line, new SayOpts { how = "remark" })) return false;
            var part1 = TargetOf(world, calm.who);
            var d = part1.d;
            var c = part1.c;
            ((ICivilianOrDriver)d ?? c).speakAt = Math.Max(((ICivilianOrDriver)d ?? c).speakAt, world.t + 6);
            return true;
        }

        internal static void Talk(World world, K9Calm calm, Vec3 at)
        {
            if (calm.said >= 2 || world.mission.ended) return;
            var crisis = IsCrisis(world);
            var civ = calm.who.Starts("c:");
            if (calm.said == 0)
            {
                if (calm.leaned < FIRST_LINE_S) return;
                if (!Speak(world, calm, crisis ? CRISIS_DOG_LINES : civ ? CALM_CIV_DOG_LINES : CALM_DOG_LINES)) return;
            }
            else
            {
                // The man by the pond has less time: the talk is nearly done when he puts the blade down.
                if (calm.leaned < (crisis ? 3 : SECOND_LINE_S) || world.t < calm.saidAt + (crisis ? 2 : 5)) return;
                if (!world.officers.Exists(o => o.alive && SharedMath.Dist2d(o.pos, at) < 10)) return;
                if (!Speak(
                        world,
                        calm,
                        crisis ? CRISIS_OFFICER_LINES : civ ? CALM_CIV_OFFICER_LINES : CALM_OFFICER_LINES
                    ))
                    return;
            }
            calm.said++;
            calm.saidAt = world.t;
        }

        /// <summary>What a second of him does for them.</summary>
        internal static void Ease(World world, K9Calm calm, K9CalmRulesTarget arg)
        {
            var was = calm.leaned;
            calm.leaned += Types.DT;
            if (arg.c != null)
            {
                if (was < SETTLE_S && calm.leaned >= SETTLE_S) CiviliansAi.CivSettle(world, arg.c);
                return;
            }
            Suspects.AsSuspect(
                world,
                Js.Num(calm.who.Slice(1)),
                () =>
                {
                    foreach (var m in new List<string> { "fear", "panic", "anger" })
                        if (arg.d.mood[m].Value > EASE[m][1]) DriverMood.Bump(world, m, -EASE[m][0] * Types.DT);
                }
            );
            if (calm.eased < COMPLY_ADDS && arg.d.compliance < COMPLY_TOP)
            {
                calm.eased += COMPLY_S * Types.DT;
                arg.d.compliance += COMPLY_S * Types.DT;
            }
        }

        /// <summary>The person-in-crisis call: he comes up quietly behind the officer and sits down to wait. True while he walks.</summary>
        internal static bool Arrive(World world)
        {
            var k = world.k9;
            if (k.phase == "waiting")
            {
                // Dispatch gets its first word in before his handler does.
                if (world.t < k.at || world.mission.dispatchIdx < 1 || world.floor.now.radio != null) return true;
                if (world.mission.ended || world.driver.escaped)
                {
                    k.phase = "gone";
                    return true;
                }
                MissionRules.Radio(world, CRISIS_RADIO);
                world.events.Add(new SimEvent { t = world.t, type = "k9", result = "arrived" });
                var him = Suspects.MainSuspect(world).pos;
                var d = Js.Or(SharedMath.Dist2d(k.home, him), 1);
                var t = Math.Min(1, WAIT_M / d);
                var spot = new Vec3 { x = him.x + (k.home.x - him.x) * t, y = 0, z = him.z + (k.home.z - him.z) * t };
                k.path = Nav.FindPath(world.level, k.dog.pos, spot) ?? new List<Vec3>();
                k.phase = "approach";
                k.dog.mode = "walk";
            }
            if (k.phase != "approach") return false;
            if (k.path.Count != 0) k.dog.yaw = WalkRules.WalkStep(world, k.dog.pos, k.path, WALK, 0.2).yaw;
            if (k.path.Count == 0)
            {
                k.phase = "result";
                k.since = world.t;
                k.dog.mode = "sit";
            }
            // Two steps behind him, not on top of the man they came for.
            var h = k.handler.pos;
            if (SharedMath.Dist2d(h, k.dog.pos) > 1.8)
                WalkRules.WalkStep(world, h, new List<Vec3> { new Vec3(k.dog.pos) }, WALK, 0.25);
            k.handler.yaw = V8.Atan2(k.dog.pos.x - h.x, k.dog.pos.z - h.z);
            return true;
        }

        internal static bool Free(K9Unit k) => k.phase == "result" || k.phase == "leaving";

        /// <summary>Runs all of it. True while the dog is busy with somebody (the rest of his visit waits).</summary>
        public static bool UpdateCalm(World world)
        {
            var k = world.k9;
            if (world.incident.real != null || world.horde != null) return false;
            if (IsCrisis(world) && k.calm == null && Arrive(world)) return true;
            if (k.calm == null)
            {
                if (!Free(k) || world.mission.ended) return false;
                // He waits for the man by the pond as long as it takes.
                var state = world.driver.state;
                var escaped = world.driver.escaped;
                var hp = world.driver.hp;
                if (IsCrisis(world) && k.calmed == null && state != "cuffed" && !escaped && hp > 0) k.since = world.t;
                if (Danger(world)) return false;
                var who = NextOne(world);
                if (!Js.Truthy(who)) return false;
                var part1 = TargetOf(world, who);
                var d = part1.d;
                var c = part1.c;
                k.calm = new K9Calm {
                    who = who,
                    phase = "go",
                    goAt = world.t,
                    pathAt = 0,
                    side = SideOf((ICivilianOrDriver)d ?? c),
                    leaned = 0,
                    eased = 0,
                    said = 0,
                    saidAt = 0,
                };
                k.path = new List<Vec3>();
            }
            var calm = k.calm;
            HandlerWaits(world);
            var t = TargetOf(world, calm.who);
            // At the pond he stays with him to the end.
            var done = calm.leaned > LEAN_S + (calm.said < 2 ? LEAN_MORE_S : 0) && !IsCrisis(world);
            // A shut door in the way, or somebody who keeps walking off: he leaves them be.
            var lost = calm.phase == "go" && world.t - calm.goAt > GO_S;
            if (lost && !IsCrisis(world)) k.calmed = new List<string>(k.calmed ?? new List<string>()) { calm.who };
            if (calm.phase != "back" && (done || lost || Danger(world) || !Sittable(world, t)))
            {
                calm.phase = "back";
                calm.goAt = world.t;
                calm.pathAt = 0;
                k.path = new List<Vec3>();
            }
            if (calm.phase == "back")
            {
                var h = k.handler.pos;
                var d = SharedMath.Dist2d(h, k.dog.pos);
                var at = new Vec3 {
                    x = h.x + (k.dog.pos.x - h.x) / Js.Or(d, 1) * 1.2,
                    y = 0,
                    z = h.z + (k.dog.pos.z - h.z) / Js.Or(d, 1) * 1.2,
                };
                if (d > 1.3 && world.t - calm.goAt < GO_S && !WalkTo(world, calm, at)) return true;
                k.dog.mode = calm.leaned > 0 && !IsCrisis(world) ? "play" : "sit";
                k.calm = null;
                k.path = new List<Vec3>();
                k.phase = "result";
                k.since = world.t;
                return true;
            }
            var p = (ICivilianOrDriver)t.d ?? t.c;
            var gap = Low(p) ? SIDE_LOW_M : SIDE_M;
            // Until he is close he follows them if they turn.
            if (calm.phase == "go" && SharedMath.Dist2d(k.dog.pos, p.pos) > 1.4) calm.side = SideOf(p);
            // A little ahead of their leg, so their hands don't hide his face.
            var spot = new Vec3 {
                x = p.pos.x + calm.side.x * gap + calm.side.z * AHEAD_M,
                y = 0,
                z = p.pos.z + calm.side.z * gap - calm.side.x * AHEAD_M,
            };
            if (calm.phase == "lean" && SharedMath.Dist2d(k.dog.pos, spot) > LEFT_M)
            {
                calm.phase = "go";
                calm.goAt = world.t;
                calm.pathAt = 0;
            }
            if (calm.phase == "go")
            {
                if (!WalkTo(world, calm, spot)) return true;
                calm.phase = "lean";
                k.path = new List<Vec3>();
                if (k.calmed?.Contains(calm.who) != true)
                {
                    k.calmed = new List<string>(k.calmed ?? new List<string>()) { calm.who };
                    // Word of him that never found a quiet moment is no news by now.
                    var f = world.floor;
                    f.waiting = f.waiting.FindAll(w => w.e.text != CRISIS_RADIO);
                    var si = calm.who.Starts("s") ? Js.Num(calm.who.Slice(1)) : 0;
                    world.events.Add(
                        new SimEvent {
                            t = world.t,
                            type = "k9",
                            result = "calm",
                            si = Js.Truthy(si) ? si : (double?)null,
                        }
                    );
                }
            }
            // Seated with them on his left: that is the side he leans to (`k9Motion.ts`).
            k.dog.mode = "lean";
            k.dog.yaw = V8.Atan2(calm.side.z, -calm.side.x);
            Ease(world, calm, t);
            Talk(world, calm, p.pos);
            return true;
        }
    }
}
