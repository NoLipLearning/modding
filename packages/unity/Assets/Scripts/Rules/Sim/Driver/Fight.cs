// From packages/sim/src/driver/fight.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Blind
    {
        public double until;
        /// <summary>give: stumbles then kneels. fight: swings blind. flee: runs blind. recover: sees again, still hurting.</summary>
        public string mode;
        /// <summary>When a `give` ends in the kneel, or a blind `fight` runs out of steam.</summary>
        public double endAt;
        /// <summary>When a blind runner trips (-1: he does not).</summary>
        public double tripAt;
        /// <summary>Phase for the staggering (a number from his own dice).</summary>
        public double phase;
    }

    public sealed partial class Hurt
    {
        public double until;
        public string mode;
        public string end;
        public string zone;
        public double part;
        public Vec3 dir;
        public string weapon;
    }

    public sealed partial class Fight
    {
        /// <summary>His own dice (a `createRng` state).</summary>
        public double rng;
        // The ladder.
        public string stage;
        public double at;
        public double len;
        /// <summary>How far up the ladder he has talked himself, and how high it has to go before he commits.</summary>
        public double rung;
        public double need;
        /// <summary>Circling and pacing side, +1 or -1.</summary>
        public double dir;
        /// <summary>His charge's top speed this time (m/s).</summary>
        public double top;
        /// <summary>When his charge got going (-1: still gathering himself).</summary>
        public double rushAt;
        /// <summary>Officer distance a moment ago and how fast it is closing (m/s, negative = backing off).</summary>
        public double lastDist;
        public double lastAt;
        public double closing;
        /// <summary>Set on a tick he walked, so the legs step. Cleared by the pose code.</summary>
        public bool? walk;
        // Under force.
        public double sprays;
        public Blind blind;
        public Hurt hurt;
        /// <summary>He tore the taser wires out (the trigger can no longer send another cycle).</summary>
        public bool? probesOut;
        public bool? pullRolled;
        // Comply-then-bolt.
        public bool? sly;
        public double? slyAt;
        /// <summary>Runner's top speed multiplier, rolled the first time he runs.</summary>
        public double? fleeMul;
    }

    public sealed partial class Speed
    {
        public double pace;
        public double step;
        public double back;
        public double circle;
    }

    public sealed partial class LadderResult
    {
        public List<double> pose;
        public double yaw;
        public bool swing;
    }

    public sealed partial class BlindRunner
    {
        public double mul;
        public double veer;
        public bool trip;
        public bool quit;
    }

    public sealed partial class ArmedQuitsHit
    {
        public double part;
        public Vec3 dir;
        public string weapon;
    }

    /// <summary>What `hurtTick` needs from the combat code at the end of a stagger.</summary>
    public sealed partial class HurtEnd
    {
        public Action<Hurt> collapse;
    }

    public static class DriverFight
    {
        /// <summary>
        /// Eric (Dec 19): "make the game interactions feel more dynamic than the suspect just always breaking
        /// out into a full sprint at an officer when they get angry or violent, and more struggle instead of
        /// just giving up when pepper sprayed or tased or shot."
        ///
        /// Three things live here, all plain JSON on `driver.fight`, all rolled from the suspect's own stream
        /// (never `world.rng`, so no other system's dice move and a co-op twin agrees):
        ///
        /// 1. THE LADDER. An angry, fist-fighting suspect no longer charges the moment he is wound up. He squares
        ///    up, paces, steps in and out, circles, feints, and only commits (with the old charge tell and then
        ///    the old hook wind-up) once he has talked himself up to it. How fast depends on his mood (anger,
        ///    fear), how far away the officer is, whether a gun is on him, whether the officer is talking or
        ///    backing off. The charge itself ramps up; full sprint is only for the very angry.
        /// 2. STRUGGLE UNDER FORCE. Pepper spray blinds: he flails, stumbles, swings wildly or runs blind, and
        ///    some of them quit while others fight through until it wears off. A taser drops
        ///    everyone the same way (Eric, Dec 23), but a man on the ground can tear the wires out. A man who is shot (and not killed) staggers, clutches the
        ///    wound, may keep coming for a moment, then either gives up or collapses.
        /// 3. COMPLY-THEN-BOLT. Some runners keep their hands up and bolt when the officer's attention drifts
        ///    (or the cuffs come out).
        ///
        /// Everything dangerous still winds up first (the `tell`s in `tells.ts`), and nothing here is invincible.
        /// </summary>
        /// <summary>Mixed into the suspect's stream so it never lines up with another system's `seed ^ salt`.</summary>
        internal const double SALT = 0x3f1c7a95;

        internal static double Next(Fight f)
        {
            var r = RngRules.CreateRng(f.rng);
            var v = r.Next();
            f.rng = r.State();
            return v;
        }

        internal static double Between(Fight f, double a, double b) => a + Next(f) * (b - a);

        /// <summary>His fight record, made the first time anything needs it.</summary>
        public static Fight FightOf(World world, Driver d)
        {
            if (d.fight != null) return d.fight;
            var rng = RngRules.CreateRng(
                Js.Ushr(Js.Xor32(Js.Xor32(world.seed, BrainTraits.HashId($"fight{Js.Str(world.si)}")), SALT), 0)
            );
            // The first draws are spent here so the ladder's first rolls are not the seed's first output.
            rng.Next();
            var f = new Fight {
                rng = 0,
                at = 0,
                len = 0,
                rung = 0,
                need = 2 + rng.Next() * 2.5,
                dir = rng.Next() < 0.5 ? 1 : -1,
                top = 3,
                rushAt = -1,
                lastDist = -1,
                lastAt = 0,
                closing = 0,
                sprays = 0,
            };
            f.rng = rng.State();
            d.fight = f;
            return f;
        }

        /// <summary>Is the officer talking him down (a question, a calm word, or an order that is landing)?</summary>
        internal static bool Calmed(World world, Driver d)
        {
            return DialogueFloor.OfficerConversing(world) || world.t - d.lastCmd < 3 && d.compliance >= 35;
        }

        // ---------------------------------------------------------------------------------------------------
        // Poses
        // ---------------------------------------------------------------------------------------------------
        /// <summary>Both hands over the eyes, coughing.</summary>
        internal static List<double> EyesPose(double t, double cough)
        {
            var @out = SkeletonRules.POSES["agitated"].Slice();
            @out.Put(2, (@out.At(2) ?? 0) + 0.35 + V8.Sin(t * 15) * 0.07 * cough);
            @out.Put(4, (@out.At(4) ?? 0) + 0.25);
            @out.Put(6, -2.5);
            @out.Put(7, 0.35);
            @out.Put(8, -2.1);
            @out.Put(9, -2.5);
            @out.Put(10, -0.35);
            @out.Put(11, -2.1);
            return @out;
        }

        /// <summary>
        /// Reeling from a hit: arms loose, a little bent, swaying. The wound itself (a hand pressed to a torso
        /// hit, a hanging arm, a bad leg, a hand to the head) is drawn on top of this by `woundPose.ts`.
        /// </summary>
        internal static List<double> ClutchPose(double t)
        {
            var @out = SkeletonRules.POSES["idle"].Slice();
            @out.Put(2, (@out.At(2) ?? 0) + 0.12 + V8.Sin(t * 6) * 0.04);
            @out.Put(13, 0.15);
            @out.Put(15, 0.1);
            return @out;
        }

        /// <summary>True when this man walked this tick (and clears it): the legs should step.</summary>
        public static bool WalkedThisTick(Driver d)
        {
            var w = d.fight?.walk == true;
            if (d.fight != null) d.fight.walk = false;
            return w;
        }

        internal static readonly Table<List<double>> LEN = new Table<List<double>> {
            ["square"] = new List<double> { 1, 2.4 },
            ["pace"] = new List<double> { 1.2, 2.4 },
            ["step"] = new List<double> { 0.9, 1.6 },
            ["back"] = new List<double> { 0.7, 1.3 },
            ["circle"] = new List<double> { 1.5, 2.8 },
            ["feint"] = new List<double> { 0.5, 0.5 },
            ["rush"] = new List<double> { 9, 9 },
        };

        /// <summary>Metres per second for each rung of walking.</summary>
        internal static readonly Speed SPEED = new Speed { pace = 0.9, step = 1.3, back = 1.2, circle = 1.5 };

        /// <summary>A feint is a quick step in and out, never a hit.</summary>
        internal const double FEINT_IN = 0.22;

        /// <summary>Where he thinks he is on the ladder, stated plainly (for QA and the notebook).</summary>
        public static string StageOf(Driver d) => d.fight?.stage;

        internal static string PickStage(World world, Fight f, Driver d, double dist, double reach)
        {
            var heat = SharedMath.Clamp((d.mood.anger - 35) / 65, 0, 1);
            var calm = Calmed(world, d);
            var aimed = DriverActions.AimedAtDriver(world);
            var backingOff = f.closing > 0.7 && world.officer.weapon == 0;
            var resting = (d.fist?.cd ?? 0) > 0;
            if (!calm && !resting && d.flinch <= 0 && f.rung >= f.need && dist < 7) return "rush";
            var fear = SharedMath.Clamp(d.mood.fear / 100, 0, 1);
            var w = new Table<double?> {
                ["square"] = 0.25,
                ["pace"] = 0.2,
                ["step"] = 0.2,
                ["back"] = 0.1,
                ["circle"] = 0.2,
                ["feint"] = 0.05,
            };
            if (dist > 4.5)
            {
                w["step"] += 0.3;
                w["pace"] += 0.1;
                w["back"] = 0;
                w["feint"] = 0;
            }
            else if (dist < reach * 2.2)
            {
                w["back"] += 0.3 + fear * 0.3;
                w["feint"] += 0.15 + heat * 0.2;
                w["step"] = 0.05;
            }
            else
            {
                w["feint"] += heat * 0.15;
                w["circle"] += 0.1;
            }
            if (aimed)
            {
                w["back"] += 0.35 + fear * 0.3;
                w["step"] *= 0.3;
                w["feint"] *= 0.4;
            }
            // An officer who backs off gives him the nerve to follow; one who talks gets posturing, not a charge.
            if (backingOff) w["step"] += 0.35;
            if (calm)
            {
                w["square"] += 0.4;
                w["pace"] += 0.2;
                w["feint"] = 0;
                w["step"] *= 0.4;
            }
            if (resting)
            {
                w["back"] += 0.35;
                w["circle"] += 0.2;
                w["step"] = 0;
            }
            double sum = 0;
            foreach (var k in w.Keys()) sum += w[k].Value;
            var r = Next(f) * sum;
            foreach (var k in w.Keys())
            {
                r -= w[k].Value;
                if (r <= 0) return k;
            }
            return "square";
        }

        /// <summary>
        /// One tick of the build-up to a fist fight. Moves him (through `walk`), and says what he is doing.
        /// `swing` is true when he is close enough and wound up enough to throw the hook now.
        /// </summary>
        public static LadderResult Ladder(
            World world,
            double dist,
            double face,
            Func<Vec3, double, double> walk,
            double reach
        )
        {
            var d = world.driver;
            var o = world.officer;
            var f = FightOf(world, d);
            var t = world.t;
            // How fast the officer is closing (half-second readings).
            if (f.lastDist < 0 || t - f.lastAt >= 0.5)
            {
                if (f.lastDist >= 0) f.closing = (f.lastDist - dist) / (t - f.lastAt);
                f.lastDist = dist;
                f.lastAt = t;
            }
            var calm = Calmed(world, d);
            if (calm)
            {
                DriverMood.Bump(world, "anger", -1.6 * Types.DT);
                f.rung = Math.Max(0, f.rung - 0.5 * Types.DT);
            }
            if (!Js.Truthy(f.stage)
                || t >= f.at + f.len
                || dist < reach * 1.5
                && f.stage != "rush"
                && f.stage != "back"
                && f.stage != "feint"
                && t - f.at > 0.4)
            {
                // A stage is over: it taught him something. Talking or a gun cools him; being crowded and backing off heat him.
                if (Js.Truthy(f.stage) && f.stage != "rush")
                {
                    var heat = SharedMath.Clamp((d.mood.anger - 35) / 65, 0, 1);
                    f.rung = Math.Max(
                        0,
                        f.rung + (calm ? -0.7 : 0.35 + heat * 0.9) - (DriverActions.AimedAtDriver(world)
                            ? 0.25
                            : 0) + (f.closing > 0.7 ? 0.2 : 0)
                    );
                }
                if (f.stage == "rush")
                {
                    // The charge is spent (a hook was thrown): back to the beginning, with a fresh nerve to find.
                    f.rung = 0;
                    f.need = Between(f, 1.2, 4.2);
                    d.windupDone = null;
                    f.rushAt = -1;
                }
                var heat1 = SharedMath.Clamp((d.mood.anger - 35) / 65, 0, 1);
                if (!Js.Truthy(f.stage)) f.need = Between(f, 1.2, 4.2) * (1.3 - heat1);
                f.stage = PickStage(world, f, d, dist, reach);
                f.at = t;
                f.len = Between(f, LEN[f.stage][0], LEN[f.stage][1]);
                if (f.stage == "rush")
                {
                    f.rushAt = -1;
                    // Full sprint only when he is very angry; otherwise a jog that builds.
                    f.top = SharedMath.Clamp(2.3 + (d.mood.anger - 55) * 0.032 + Between(f, 0, 0.9), 2.2, 4.4);
                }
                if (f.stage == "circle" || f.stage == "pace") f.dir = Next(f) < 0.5 ? 1 : -1;
                if (f.stage == "square" && Next(f) < 0.5)
                {
                    var line = SQUARE_UP[(int)Math.Floor(Next(f) * SQUARE_UP.Count)];
                    DriverActions.DriverSay(world, line);
                }
            }
            var stage = f.stage;
            Vec3 Around(double rate)
            {
                // A point on the circle round the officer, a step further along it.
                var a = V8.Atan2(d.pos.x - o.pos.x, d.pos.z - o.pos.z) + f.dir * rate;
                var r = SharedMath.Clamp(dist, reach * 2, 5);
                return new Vec3 { x = o.pos.x + V8.Sin(a) * r, y = 0, z = o.pos.z + V8.Cos(a) * r };
            }
            Vec3 Away()
            {
                var dx = d.pos.x - o.pos.x;
                var dz = d.pos.z - o.pos.z;
                var l = Js.Or(V8.Hypot(dx, dz), 1);
                return new Vec3 { x = d.pos.x + dx / l * 2, y = 0, z = d.pos.z + dz / l * 2 };
            }
            var age = t - f.at;
            switch (stage)
            {
                case "square":
                    return new LadderResult { pose = SkeletonRules.POSES["agitated"], yaw = face, swing = false };
                case "pace":
                    walk(Around(0.45), SPEED.pace);
                    return new LadderResult { pose = SkeletonRules.POSES["agitated"], yaw = face, swing = false };
                case "circle":
                    walk(Around(0.6), SPEED.circle);
                    return new LadderResult { pose = SkeletonRules.POSES["agitated"], yaw = face, swing = false };
                case "step":
                    if (dist > reach * 1.9)
                        walk(o.pos, SharedMath.Lerp(0.8, SPEED.step, SharedMath.Clamp(age / 0.8, 0, 1)));
                    else if (!calm && f.rung >= f.need * 0.7 && (d.fist?.cd ?? 0) <= 0 && d.flinch <= 0)
                        return new LadderResult {
                            pose = SkeletonRules.POSES["agitated"],
                            yaw = face,
                            swing = dist <= reach * 0.9,
                        };
                    return new LadderResult { pose = SkeletonRules.POSES["agitated"], yaw = face, swing = false };
                case "back":
                    walk(Away(), SPEED.back);
                    return new LadderResult { pose = SkeletonRules.POSES["agitated"], yaw = face, swing = false };
                case "feint":
                    if (age < FEINT_IN)
                    {
                        // A fake wind-up and a lunge that stops short. It never lands: no arm comes round.
                        if (dist > reach * 1.4) walk(o.pos, 3.2);
                        return new LadderResult {
                            pose = SkeletonRules.POSES["hookWindR"],
                            yaw = face - 0.4,
                            swing = false,
                        };
                    }
                    walk(Away(), 1.8);
                    return new LadderResult { pose = SkeletonRules.POSES["agitated"], yaw = face, swing = false };
                case "rush":
                {
                    // The old charge tell (shoulders drop, eyes fix) first; then he builds up speed instead of bolting.
                    if (!Tells.WindupOnce(world, d, "charge"))
                        return new LadderResult { pose = SkeletonRules.POSES["agitated"], yaw = face, swing = false };
                    if (f.rushAt < 0) f.rushAt = t;
                    if (dist <= reach * 0.9)
                        return new LadderResult { pose = SkeletonRules.POSES["agitated"], yaw = face, swing = true };
                    var k = SharedMath.Clamp((t - f.rushAt) / 1.1, 0, 1);
                    walk(o.pos, SharedMath.Lerp(1.3, f.top, k));
                    return new LadderResult {
                        pose = k < 0.4 ? SkeletonRules.POSES["agitated"] : SkeletonRules.POSES["run"],
                        yaw = face,
                        swing = false,
                    };
                }
            }
            return new LadderResult { pose = SkeletonRules.POSES["agitated"], yaw = face, swing = false };
        }

        internal static readonly List<string> SQUARE_UP = new List<string> {
            "Come on then!",
            "You want some?!",
            "Square up, pig!",
        };

        /// <summary>A hook has been thrown: this stage is spent, and he picks what to do next (back off, circle, go again).</summary>
        public static void SwingThrown(Driver d)
        {
            if (Js.Truthy(d.fight?.stage)) d.fight.len = 0;
        }

        /// <summary>He is no longer in the mood to fight: forget the ladder (the next one starts from the bottom).</summary>
        public static void LadderOver(Driver d)
        {
            var f = d.fight;
            if (!Js.Truthy(f?.stage)) return;
            f.stage = null;
            f.rung = 0;
            f.rushAt = -1;
        }

        // ---------------------------------------------------------------------------------------------------
        // Charge speed for the knife (the knife man still comes, but he builds up)
        // ---------------------------------------------------------------------------------------------------
        /// <summary>Speed of a knife charge `seconds` after the wind-up: from a quick walk up to the old pace.</summary>
        public static double KnifeSpeed(double seconds, double top) =>
            SharedMath.Lerp(1.6, top, SharedMath.Clamp(seconds / 1, 0, 1));

        // ---------------------------------------------------------------------------------------------------
        // 2a. Pepper spray
        // ---------------------------------------------------------------------------------------------------
        /// <summary>States in which a burst blinds him instead of kneeling him straight away.</summary>
        internal static readonly List<string> BLINDABLE = new List<string> {
            "standing",
            "holding",
            "reaching",
            "armed",
            "flee",
        };

        /// <summary>
        /// A burst of spray reaches the current suspect (the weapon is already knocked out of his hand).
        /// Returns false when it should just settle him as it always did (he was already giving up).
        /// </summary>
        public static bool SprayBlinds(World world)
        {
            var d = world.driver;
            if (!BLINDABLE.Contains(d.state)) return false;
            if (d.state != "flee" && d.compliance >= 70 && d.intent != "fight" && d.mood.anger < 50) return false;
            var f = FightOf(world, d);
            var t = world.t;
            var n = f.sprays += 1;
            var running = d.state == "flee";
            DriverMood.Bump(world, "panic", 22);
            DriverMood.Bump(world, "fear", 12);
            if (d.intent == "fight") DriverMood.Bump(world, "anger", 6);
            // Some quit at once; the angriest fight through; each further burst makes quitting likelier.
            var giveP = d.intent == "comply" ? 0.9 : d.intent == "flee" ? 0.45 : 0.35;
            giveP += (n - 1) * 0.35 + (d.hp < 60 ? 0.15 : 0) + (d.compliance >= 50
                ? 0.2
                : 0) - (d.mood.anger >= 75 ? 0.15 : 0);
            var give = Next(f) < giveP;
            var mode = give ? "give" : running || d.intent == "flee" ? "flee" : "fight";
            var blind = new Blind {
                until = t + Between(f, 7, 12) + (n - 1) * 2,
                mode = mode,
                endAt = t + (mode == "give" ? Between(f, 1.4, 3) : Between(f, 3.5, 7)),
                tripAt = mode == "flee" && Next(f) < 0.6 ? t + Between(f, 1, 2.5) : -1,
                phase = Between(f, 0, 6.28),
            };
            f.blind = blind;
            f.hurt = null;
            LadderOver(d);
            if (mode == "flee")
            {
                if (!running)
                {
                    d.fledOnce = true;
                    DriverActions.SetState(world, "flee");
                    world.events.Add(new SimEvent { t = t, type = "flee" });
                }
            }
            else if (d.state != "standing") DriverActions.SetState(world, "standing");
            d.compliance = Math.Max(d.compliance, mode == "give" ? 60 : 25);
            return true;
        }

        /// <summary>Why the blind man's swings and aim are poor, from 0 (sees fine) to 1 (cannot see at all).</summary>
        public static double Blindness(Driver d, double t)
        {
            var b = d.fight?.blind;
            if (b == null || t >= b.until) return 0;
            return b.mode == "recover" ? SharedMath.Clamp((b.until - t) / 5, 0.15, 0.5) : 1;
        }

        /// <summary>The blind man gives up: down on his knees, coughing.</summary>
        internal static void QuitKneeling(World world, string line)
        {
            var d = world.driver;
            if (d.fight != null) d.fight.blind = null;
            d.stayKneel = true;
            d.compliance = 100;
            DriverActions.SetState(world, "kneeling");
            world.events.Add(new SimEvent { t = world.t, type = "kneel" });
            DriverActions.DriverSay(world, line, true);
        }

        /// <summary>He goes over like a sack, hands on his eyes, and stays there.</summary>
        internal static void Topple(World world)
        {
            var d = world.driver;
            BlindTripped(world);
            var limp = RagdollControl.StartRagdoll(world, "fall");
            DriverActions.SetState(world, "prone");
            world.events.Add(new SimEvent { t = world.t, type = "fall", pos = new Vec3(d.pos), ragdoll = limp });
        }

        /// <summary>
        /// One tick of a blinded man who is standing: stumbling, coughing, swinging at where he thinks the
        /// officer is. Null once it has worn off (the ladder takes over). `fists` throws his hook.
        /// </summary>
        public static IEmsCallLiftWas BlindTick(
            World world,
            double dist,
            Func<Vec3, double, double> walk,
            Func<IEmsCallLiftWas> fists,
            string giveLine
        )
        {
            var d = world.driver;
            var f = d.fight;
            var b = f?.blind;
            if (f == null || b == null) return null;
            var t = world.t;
            if (d.state != "standing" || t >= b.until)
            {
                f.blind = null;
                if (d.state == "standing" && !d.escaped)
                {
                    // Eyes clear: the fight is back on, a bit angrier, and he is no longer where he started.
                    DriverMood.Bump(world, "anger", 8);
                    f.rung = Math.Max(f.rung, f.need * 0.5);
                }
                return null;
            }
            var o = world.officer;
            var face = V8.Atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z);
            var wobble = V8.Sin(t * 1.9 + b.phase) * 0.9;
            if (b.mode == "give")
            {
                if (t >= b.endAt)
                {
                    // Half of them find the ground with their face instead of their knees.
                    if (Next(f) < 0.5)
                    {
                        Topple(world);
                        DriverActions.DriverSay(world, giveLine, true);
                    }
                    else QuitKneeling(world, giveLine);
                    return null;
                }
                // Staggering about with his hands over his eyes.
                var heading = face + Math.PI * 0.7 + wobble;
                walk(new Vec3 { x = d.pos.x + V8.Sin(heading) * 3, y = 0, z = d.pos.z + V8.Cos(heading) * 3 }, 0.55);
                return new EmsCallLiftWas { pose = EyesPose(t, 1), yaw = face + wobble * 0.6 };
            }
            if (b.mode == "fight")
            {
                if (t >= b.endAt)
                {
                    if (f.sprays >= 2 || d.hp < 60)
                    {
                        b.mode = "give";
                        b.endAt = t + 0.8;
                    }
                    else
                    {
                        // He has fought it off enough to see shapes: still hurting, but back at it.
                        b.mode = "recover";
                        b.until = Math.Min(b.until, t + 5);
                    }
                    return null;
                }
                // Swinging at where he last saw the officer: the guess drifts, so some swings go wide.
                var swing = fists();
                if (swing != null) return new EmsCallLiftWas { pose = swing.pose, yaw = swing.yaw + wobble * 0.5 };
                var guess = new Vec3 {
                    x = o.pos.x + V8.Sin(t * 1.3 + b.phase) * 1.7,
                    y = 0,
                    z = o.pos.z + V8.Cos(t * 1.1 + b.phase) * 1.7,
                };
                if (dist > 0.8) walk(guess, 0.9);
                return new EmsCallLiftWas { pose = EyesPose(t, 0.6), yaw = face + wobble * 0.7 };
            }
            // 'recover' (and the blind runner, handled in the flee branch): he sees again, still hurting.
            return null;
        }

        /// <summary>For a blind runner: how much slower, which way he veers, whether he trips, or stops and gives up.</summary>
        public static BlindRunner BlindRun(World world)
        {
            var d = world.driver;
            var f = d.fight;
            var b = f?.blind;
            var t = world.t;
            if (f == null || b == null || t >= b.until)
                return new BlindRunner { mul = 1, veer = 0, trip = false, quit = false };
            var trip = b.tripAt >= 0 && t >= b.tripAt;
            if (trip) b.tripAt = -1;
            var quit = false;
            if (b.mode == "flee" && b.endAt >= 0 && t >= b.endAt)
            {
                // Part-way along he stops: still half blind, he either gives up or fights through and keeps going.
                b.endAt = -1;
                quit = Next(f) < 0.5 + (f.sprays - 1) * 0.3;
                if (!quit) b.mode = "recover";
            }
            if (b.mode == "recover") return new BlindRunner { mul = 0.85, veer = 0, trip = trip, quit = quit };
            return new BlindRunner { mul = 0.6, veer = V8.Sin(t * 2.1 + b.phase) * 1.8, trip = trip, quit = quit };
        }

        /// <summary>The blind runner stops and gives up, coughing on his knees.</summary>
        public static void BlindQuits(World world, string line)
        {
            QuitKneeling(world, line);
        }

        /// <summary>A blind man who tripped is down for good: coughing on the ground, done.</summary>
        public static void BlindTripped(World world)
        {
            var d = world.driver;
            if (d.fight != null) d.fight.blind = null;
            d.stayKneel = true;
            d.compliance = 100;
        }

        // ---------------------------------------------------------------------------------------------------
        // 2b. The taser
        // ---------------------------------------------------------------------------------------------------
        /// <summary>On the ground with the wires in him: does he tear them out? Rolled once, as he starts to get up.</summary>
        public static void PullProbes(World world)
        {
            var d = world.driver;
            var f = FightOf(world, d);
            if (f.pullRolled == true || f.probesOut == true || d.rise < 0.45) return;
            f.pullRolled = true;
            var p = d.intent == "fight" ? 0.6 : d.intent == "flee" ? 0.45 : 0.1;
            if (Next(f) < p) f.probesOut = true;
        }

        /// <summary>Fighting spirit: a man this wound up shrugs off a cycle faster than a scared one.</summary>
        public static bool Adrenaline(Driver d) => d.intent == "fight" && d.mood.anger >= 70 && d.hp > 70;

        // ---------------------------------------------------------------------------------------------------
        // 2c. Shot, not killed
        // ---------------------------------------------------------------------------------------------------
        /// <summary>States in which a shot man can stagger on his feet before he goes down or gives up.</summary>
        internal static readonly List<string> STAGGERS = new List<string> { "standing", "holding", "reaching" };

        /// <summary>
        /// A non-lethal hit on the current suspect. If he is on his feet and unarmed he does not drop on the
        /// spot: he staggers, clutches the wound, and (if he was in the mood) keeps coming or runs for a
        /// moment, then gives up or collapses. Returns true when it took over (the caller does nothing more).
        /// </summary>
        public static bool ShotStaggers(World world, string zone, IArmedQuitsHit hit = null)
        {
            var d = world.driver;
            if (!STAGGERS.Contains(d.state) || d.ragdoll != null) return false;
            // A shotgun or rifle round, or a limb blown off, throws him down on the spot.
            if (Js.Truthy(hit?.weapon) && hit.weapon != "pistol" || (d.lost?.Count ?? 0) > 0) return false;
            var f = FightOf(world, d);
            var t = world.t;
            // A second hit while he is still reeling puts him down.
            if (f.hurt != null) return false;
            d.phoneOut = false;
            DriverActions.SetState(world, "standing");
            var fighting = d.intent == "fight" && d.mood.anger >= 45;
            var mode = fighting ? "fight" : d.intent == "flee" ? "flee" : "clutch";
            var legs = zone == "leg";
            // Badly hurt (under half) ends on the ground, bleeding; a lighter wound may end in giving up.
            var end = "collapse";
            if (!legs && d.hp >= 50)
            {
                var quit = d.intent == "comply" ? 0.85 : d.intent == "flee" ? 0.6 : 0.4;
                if (Next(f) < quit) end = "surrender";
            }
            var len = legs ? Between(f, 0.6, 1.2) : mode == "fight" ? Between(f, 1.4, 3.2) : Between(f, 1, 2.2);
            f.hurt = new Hurt {
                until = t + len,
                mode = mode,
                end = end,
                zone = zone,
                part = hit?.part ?? 2,
                dir = hit != null ? new Vec3(hit.dir) : new Vec3 { x = 0, y = 0, z = 1 },
                weapon = Js.Truthy(hit?.weapon) ? hit.weapon : null,
            };
            DriverMood.Bump(world, "panic", 18);
            DriverMood.Bump(world, "fear", 15);
            LadderOver(d);
            f.blind = null;
            return true;
        }

        /// <summary>
        /// An armed man who is hit and hurting may drop what he holds and quit (not on a shootout call, where
        /// the shooters fight to the end). Returns true when he did.
        /// </summary>
        public static bool ArmedQuits(World world, string zone, IArmedQuitsHit hit = null)
        {
            var d = world.driver;
            if (d.shooter != null || Js.Truthy(world.incident.shootout) || d.hp > 45 || d.ragdoll != null) return false;
            var f = FightOf(world, d);
            if (Next(f) >= 0.5) return false;
            DriverActions.DropGun(world);
            DriverActions.SetState(world, "standing");
            if (!ShotStaggers(world, zone, hit)) return false;
            f.hurt.end = "surrender";
            f.hurt.mode = "clutch";
            return true;
        }

        /// <summary>
        /// One tick of the staggering after a shot. Moves him slowly and returns his pose and heading, or
        /// null when it is over (or he was ordered down in the meantime).
        /// </summary>
        public static IEmsCallLiftWas HurtTick(
            World world,
            double dist,
            Func<Vec3, double, double> walk,
            Func<IEmsCallLiftWas> fists,
            HurtEnd end,
            string giveLine
        )
        {
            var d = world.driver;
            var f = d.fight;
            var h = f?.hurt;
            if (f == null || h == null) return null;
            var t = world.t;
            var o = world.officer;
            if (d.state != "standing")
            {
                // Ordered down or something else took over while he was reeling: the wound still does its work.
                f.hurt = null;
                if (h.end == "collapse" && d.state != "down" && d.state != "cuffed") end.collapse(h);
                return null;
            }
            var face = V8.Atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z);
            if (t >= h.until)
            {
                f.hurt = null;
                if (h.end == "surrender")
                {
                    DriverActions.DropGun(world);
                    d.stayKneel = true;
                    d.compliance = 100;
                    DriverActions.SetState(world, "kneeling");
                    world.events.Add(new SimEvent { t = t, type = "kneel" });
                    DriverActions.DriverSay(world, giveLine, true);
                }
                else end.collapse(h);
                return null;
            }
            var k = SharedMath.Clamp((h.until - t) / 2, 0, 1);
            if (h.mode == "fight")
            {
                // He keeps coming, slower and worse as it sinks in. His swing (if he gets there) is a poor one.
                var swing = fists();
                if (swing != null) return swing;
                if (dist > 1) walk(o.pos, 0.6 + 0.6 * k);
                return new EmsCallLiftWas { pose = ClutchPose(t), yaw = face };
            }
            if (h.mode == "flee")
            {
                var dx = d.pos.x - o.pos.x;
                var dz = d.pos.z - o.pos.z;
                var l = Js.Or(V8.Hypot(dx, dz), 1);
                walk(new Vec3 { x = d.pos.x + dx / l * 3, y = 0, z = d.pos.z + dz / l * 3 }, 0.7 + 0.8 * k);
                return new EmsCallLiftWas { pose = ClutchPose(t), yaw = V8.Atan2(dx, dz) };
            }
            // Clutching the wound, swaying in place.
            var sway = V8.Sin(t * 2.3 + dist) * 0.35;
            walk(
                new Vec3 { x = d.pos.x + V8.Sin(face + 2.4) * 2, y = 0, z = d.pos.z + V8.Cos(face + 2.4) * 2 },
                0.25 + sway * 0.1
            );
            return new EmsCallLiftWas { pose = ClutchPose(t), yaw = face };
        }

        /// <summary>Someone shot him again while he reeled: he goes down now. Returns the pending stagger, if any.</summary>
        public static Hurt TakeHurt(Driver d)
        {
            var h = d.fight?.hurt;
            if (h != null) d.fight.hurt = null;
            return h;
        }

        // ---------------------------------------------------------------------------------------------------
        // 3. Comply, then bolt
        // ---------------------------------------------------------------------------------------------------
        /// <summary>How long a sly runner will wait for his moment (s).</summary>
        internal const double SLY_WAIT = 8;

        /// <summary>
        /// A runner who is close enough to bolt: some of them (from their own dice) hold it back, hands up and
        /// quiet, until the officer is not looking or the cuffs come out. Returns true while he waits.
        /// </summary>
        public static bool SlyWaits(World world)
        {
            var d = world.driver;
            var o = world.officer;
            if (d.extra != null || Js.Truthy(world.incident.shootout)) return false;
            var f = FightOf(world, d);
            if (f.sly == null) f.sly = Next(f) < 0.4;
            if (f.sly != true) return false;
            f.slyAt ??= world.t;
            if (world.t - f.slyAt.Value > SLY_WAIT) return false;
            // The moment: cuffs coming out, or the officer's head turned away from him.
            var cuffing = world.officers.Exists(x => x.alive && x.cuffProg > 0);
            var toX = d.pos.x - o.pos.x;
            var toZ = d.pos.z - o.pos.z;
            var l = Js.Or(V8.Hypot(toX, toZ), 1);
            var looking = (-V8.Sin(o.yaw) * toX + -V8.Cos(o.yaw) * toZ) / l;
            if (cuffing || looking < 0.3) return false;
            return true;
        }

        /// <summary>True while a sly runner is holding his bolt, hands up (for the pose).</summary>
        public static bool SlyHolding(Driver d) =>
            d.fight?.sly == true
            && d.fight.slyAt != null
            && d.intent == "flee"
            && !d.fledOnce;

        /// <summary>Seconds of running before he starts to flag, and how long it takes until he has nothing left.</summary>
        internal const double TIRES_AFTER = 5;

        internal const double TIRES_OVER = 7;

        /// <summary>How much of his speed goes with it.</summary>
        internal const double TIRED_BY = 0.3;

        /// <summary>0 fresh, 1 worn out: how long this run has gone on.</summary>
        public static double Winded(Driver d) => SharedMath.Clamp((d.t - TIRES_AFTER) / TIRES_OVER, 0, 1);

        /// <summary>A runner's top speed this time: not every runner is a sprinter.</summary>
        public static double FleeSpeed(World world, double @base)
        {
            var d = world.driver;
            var f = FightOf(world, d);
            f.fleeMul ??= 0.85 + Next(f) * 0.15;
            // He gets going: a quick start, not an instant top speed.
            var top = @base * f.fleeMul.Value * (Js.Truthy(d.sore) ? Gait.LIMP_PACE : 1) * (1 - TIRED_BY * Winded(d));
            return SharedMath.Lerp(2.4, top, SharedMath.Clamp(d.t / 0.9, 0, 1));
        }
    }
}
