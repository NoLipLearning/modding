// From packages/sim/src/fists.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Shove
    {
        public double reach;
        public double cone;
        public double cd;
        public double push;
        public double stagger;
        public double knockDown;
    }

    public sealed partial class Punch
    {
        public double windup;
        public double reach;
        public double cone;
        public List<double> damage;
        public double stagger;
        public double knockDown;
        public double recover;
        public double missRecover;
    }

    public sealed partial class Hook
    {
        public double windup;
        public double rushFrom;
        public double reach;
        public double dodge;
        public double hit;
        public List<double> damage;
        public double follow;
        public double missFollow;
        public List<double> cd;
        /// <summary>Aim wobbles this long after a fist lands.</summary>
        public double reel;
    }

    // Nearest person in front of him, suspect or bystander.
    public sealed partial class FistsTarget
    {
        public string kind;
        public double? i;
        public double dist;
        public OnFoot p;
        public double? oi;
    }

    public static class Fists
    {
        /// <summary>
        /// Plan 13, step 1: hands as a small supporting move, not a second combat system.
        ///
        /// - Shove (its own key): a quick two-handed push that makes space and knocks a charging man off
        ///   balance.
        /// - Punch (fire with nothing drawn): the house punch, a huge pitcher's wind-up hook, left or right.
        /// - He punches back: a fighty, unarmed suspect who is wound up enough rushes in and throws the
        ///   same hook. The long wind-up is the tell: step back, shove or shoot before it lands.
        ///
        /// All rules live here in the sim, so solo and co-op agree.
        /// </summary>
        /// <summary>Officer shove: reach (m), half-cone (rad), cooldown (s), push-back (m), stagger (s).</summary>
        public static readonly Shove SHOVE = new Shove {
            reach = 1.4,
            cone = Math.PI / 6,
            cd = 0.8,
            push = 1,
            stagger = 0.7,
            knockDown = 0.35,
        };

        /// <summary>Officer punch: wind-up (s), reach (m), damage, stagger (s), knock-down chance on a staggered man.</summary>
        public static readonly Punch PUNCH = new Punch {
            windup = 0.3,
            reach = 1.2,
            cone = Math.PI / 4,
            damage = new List<double> { 12, 18 },
            stagger = 0.5,
            knockDown = 0.25,
            recover = 0.35,
            missRecover = 0.5,
        };

        /// <summary>A suspect's hook: the wind-up is the tell, and stepping away during it dodges it.</summary>
        public static readonly Hook HOOK = new Hook {
            windup = 0.5,
            rushFrom = 6,
            reach = 1.1,
            dodge = 0.6,
            hit = 0.75,
            damage = new List<double> { 8, 14 },
            follow = 0.5,
            missFollow = 0.9,
            cd = new List<double> { 1.1, 1.8 },
            reel = 0.4,
        };

        /// <summary>States where he has given up: hitting him then costs points (see `review.ts`).</summary>
        public static readonly List<string> COMPLIANT = new List<string> { "hands_up", "kneeling", "prone", "cuffed" };

        /// <summary>Takedowns work this much better on a man who is off balance (capped at 0.95).</summary>
        public const double STAGGER_TAKEDOWN = 1.6;

        public static readonly List<string> SWING_LINES = new List<string> {
            "Come here!",
            "You want some? You want some?",
            "I'll knock you out!",
            "Get away from me!",
            "Come on, then! Come on!",
        };

        public static OfficerFists OfficerFistsOf(Officer o)
        {
            return o.fist ??= new OfficerFists {
                windAt = -1,
                hand = "R",
                nextAt = 0,
                nextShoveAt = 0,
                lastFire = false,
                lastShove = false,
                reel = 0,
            };
        }

        public static DriverFists DriverFists(Driver d)
        {
            return d.fist ??= new DriverFists {
                windAt = -1,
                hand = "R",
                from = new XZ { x = 0, z = 0 },
                cd = 0,
                follow = 0,
                missed = false,
                landed = 0,
                stagger = 0,
            };
        }

        /// <summary>Is this point in front of the officer, inside `cone` either side of where he looks?</summary>
        internal static bool InFront(Officer o, XZ p, double reach, double cone)
        {
            var dx = p.x - o.pos.x;
            var dz = p.z - o.pos.z;
            var dist = V8.Hypot(dx, dz);
            if (dist > reach || dist < 1e-3) return dist < 1e-3;
            // The officer faces -z at yaw 0 (see officerForward).
            var fx = -V8.Sin(o.yaw);
            var fz = -V8.Cos(o.yaw);
            return (dx * fx + dz * fz) / dist >= V8.Cos(cone);
        }

        internal static bool CanBeHit(Driver d) =>
            !d.escaped
            && d.state != "down"
            && d.state != "in_car"
            && d.state != "exiting"
            && d.ragdoll == null;

        /// <summary>Is he running at the officer (knife charge or a fist rush)?</summary>
        internal static bool Charging(Driver d) =>
            d.state == "armed"
            && d.knifeOut
            || d.fist != null
            && d.fist.windAt >= 0
            || d.fight?.stage == "rush"
            || d.state == "flee";

        /// <summary>One tick of the officer's hands: shove on its key, a punch on fire with nothing drawn.</summary>
        public static void UpdateOfficerFists(World world, PlayerInput input)
        {
            var o = world.officer;
            var f = OfficerFistsOf(o);
            f.reel = Math.Max(0, f.reel - Types.DT);
            var firePress = input.fire && !f.lastFire;
            var shovePress = input.shove == true && !f.lastShove;
            f.lastFire = input.fire;
            f.lastShove = input.shove == true;
            if (!o.alive || o.seated == true)
            {
                f.windAt = -1;
                return;
            }
            // Drawing a tool cancels a punch at once.
            if (o.weapon != 0) f.windAt = -1;
            if (shovePress && world.t >= f.nextShoveAt) Shove(world, o, f);
            if (firePress && o.weapon == 0 && f.windAt < 0 && world.t >= f.nextAt)
            {
                f.windAt = world.t;
                Combo.Next(world, f, world.rng.Next() < 0.5 ? "L" : "R");
                world.events.Add(
                    Js.Make(new SimEvent {
                        t = world.t,
                        type = "punch",
                        by = "officer",
                        hand = f.hand,
                        kind = f.blow,
                        phase = "windup",
                        hit = false,
                    }, o1 =>
                    {
                        o1.Assign(Tag(world));
                    })
                );
            }
            if (f.windAt >= 0 && world.t - f.windAt >= Combo.Like(f.blow).windup - 1e-6)
            {
                f.windAt = -1;
                LandOfficerPunch(world, o, f);
            }
        }

        internal static Tag Tag(World w)
        {
            double oi = w.officers.IndexOf(w.officer);
            return oi > 0 ? new Tag { oi = oi } : new Tag();
        }

        internal static void Shove(World world, Officer o, OfficerFists f)
        {
            f.nextShoveAt = world.t + SHOVE.cd;
            f.windAt = -1;
            double hit = 0;
            double compliantHits = 0;
            Suspects.AllSuspects(world).ForAll(
                (x, i) =>
                {
                    if (!CanBeHit(x) || !InFront(o, x.pos, SHOVE.reach, SHOVE.cone)) return;
                    hit++;
                    Suspects.AsSuspect(
                        world,
                        i,
                        () =>
                        {
                            var d = world.driver;
                            var wasCharging = Charging(d);
                            var df = DriverFists(d);
                            df.stagger = SHOVE.stagger;
                            // Breaks his swing: a wind-up in progress is lost, and the next one waits.
                            df.windAt = -1;
                            df.cd = Math.Max(df.cd, SHOVE.stagger + 0.3);
                            d.flinch = Math.Max(d.flinch, SHOVE.stagger);
                            d.fireCd = Math.Max(d.fireCd, SHOVE.stagger + 0.3);
                            PushBack(world, d.pos, o, SHOVE.push);
                            if (COMPLIANT.Contains(d.state))
                            {
                                compliantHits++;
                                NoteCompliantHit(world, "shove");
                            }
                            if (wasCharging && world.rng.Next() < SHOVE.knockDown) KnockDown(world);
                            else DriverMood.Bump(world, "anger", 6);
                        }
                    );
                }
            );
            foreach (var p in Others(world, o))
            {
                if (!InFront(o, p.pos, SHOVE.reach, SHOVE.cone)) continue;
                hit++;
                var c = p.kind == "civ" ? world.civilians[(int)p.i] : null;
                // A rioter only loses his balance: nobody clears the street with one key.
                if (c?.fighter != null)
                {
                    c.stagger = SHOVE.stagger;
                    CarHit.Reel(world, p.id, Away(o, p.pos), HandsOn.HANDS.shove);
                }
                else HandsOn.ShoveAway(world, o, p);
            }
            if (DogInReach(world, o, SHOVE.reach, SHOVE.cone))
            {
                hit++;
                K9BoltRules.StartBolt(world, o.pos);
            }
            var small = CrittersRules.CrittersInFront(world, o, SHOVE.reach + 0.8, SHOVE.cone * 2);
            CrittersRules.ScareCritters(world, small, o.pos, 1.2);
            hit += small.Count;
            if (small.Count == 0) Combat.NoteForce(world, "shove");
            world.events.Add(
                Js.Make(new SimEvent {
                    t = world.t,
                    type = "shove",
                    hit = hit,
                    compliant = Js.Truthy(compliantHits) ? (object)compliantHits : null,
                }, o1 =>
                {
                    o1.Assign(Tag(world));
                })
            );
        }

        /// <summary>Moves `p` away from the officer by up to `m`, stopping short of walls.</summary>
        public static void PushBack(World world, Vec3 p, Officer o, double m)
        {
            var dx = p.x - o.pos.x;
            var dz = p.z - o.pos.z;
            var l = Js.Or(V8.Hypot(dx, dz), 1);
            for (double k = m; k > 0.15; k -= 0.25)
            {
                var to = new Vec3 { x = p.x + dx / l * k, y = p.y, z = p.z + dz / l * k };
                if (Raycast.LineOfSight(world, Raycast.Above(world, p, 1), Raycast.Above(world, to, 1)))
                {
                    p.x = to.x;
                    p.z = to.z;
                    return;
                }
            }
        }

        /// <summary>Everybody but the suspects and the officer himself: who his hands can land on.</summary>
        internal static List<OnFoot> Others(World world, Officer o) =>
            CarHit.OnFoot(world).FindAll(
                p => p.kind != "suspect"
                && !(p.kind == "officer"
                && world.officers.At(p.i) == o)
            );

        internal static XZ Away(Officer o, XZ p)
        {
            var l = Js.Or(V8.Hypot(p.x - o.pos.x, p.z - o.pos.z), 1);
            return new XZ { x = (p.x - o.pos.x) / l, z = (p.z - o.pos.z) / l };
        }

        /// <summary>Only somebody looking down at the dog means the dog.</summary>
        internal static bool DogInReach(World world, Officer o, double reach, double cone)
        {
            var k = world.k9;
            return k != null && k.phase != "waiting" && k.phase != "gone" && o.pitch < -0.3 && k.down == null && InFront(
                o,
                k.dog.pos,
                reach,
                cone
            );
        }

        internal static void LandOfficerPunch(World world, Officer o, OfficerFists f)
        {
            var PUNCH = Combo.Like(f.blow);
            var small = CrittersRules.CrittersInFront(world, o, PUNCH.reach + 0.5, PUNCH.cone).At(0);
            if (small != null)
            {
                f.nextAt = world.t + PUNCH.recover;
                Combo.Done(world, f, true);
                var dir = new Vec3 { x = -V8.Sin(o.yaw), y = 0.4, z = -V8.Cos(o.yaw) };
                CrittersRules.HurtCritter(world, small.id, "punch", dir);
                world.events.Add(
                    Js.Make(new SimEvent {
                        t = world.t,
                        type = "punch",
                        by = "officer",
                        hand = f.hand,
                        kind = f.blow,
                        phase = "land",
                        hit = true,
                        target = "critter",
                    }, o1 =>
                    {
                        o1.Assign(Tag(world));
                    })
                );
                return;
            }
            Combat.NoteForce(world, "punch");
            IBest4 best = null;
            Suspects.AllSuspects(world).ForAll(
                (x, i) =>
                {
                    if (!CanBeHit(x) || !InFront(o, x.pos, PUNCH.reach, PUNCH.cone)) return;
                    var dist = SharedMath.Dist2d(o.pos, x.pos);
                    if (best == null || dist < best.dist)
                        best = new FistsTarget { kind = "driver", i = i, dist = dist };
                }
            );
            var held = Horde.Carried(world);
            var reach = held != null ? Horde.PROP_KINDS[held.kind].reach : PUNCH.reach;
            foreach (var p in Others(world, o))
            {
                if (p.kind == "officer" || !InFront(o, p.pos, p.kind == "civ" ? reach : PUNCH.reach, PUNCH.cone))
                    continue;
                var dist = SharedMath.Dist2d(o.pos, p.pos);
                if (best == null || dist < best.dist) best = new Best4 { kind = "other", p = p, dist = dist };
            }
            // Eric (Dec 12): partners are fair game too (player vs player).
            world.officers.ForAll(
                (x, oi) =>
                {
                    if (x == o
                        || !x.alive
                        || x.away == true
                        || x.seated == true
                        || x.down != null
                        || !InFront(o, x.pos, PUNCH.reach, PUNCH.cone))
                        return;
                    var dist = SharedMath.Dist2d(o.pos, x.pos);
                    if (best == null || dist < best.dist) best = new FistsTarget { kind = "cop", oi = oi, dist = dist };
                }
            );
            var t = best;
            if (t?.kind == "cop")
            {
                f.nextAt = world.t + PUNCH.recover;
                Combo.Done(world, f, true);
                PunchPartner(world, o, t.oi.Value);
                world.events.Add(
                    Js.Make(new SimEvent {
                        t = world.t,
                        type = "punch",
                        by = "officer",
                        hand = f.hand,
                        kind = f.blow,
                        phase = "land",
                        hit = true,
                        target = "officer",
                    }, o2 =>
                    {
                        o2.Assign(Tag(world));
                    })
                );
                return;
            }
            if (t == null && DogInReach(world, o, PUNCH.reach, PUNCH.cone))
            {
                f.nextAt = world.t + PUNCH.recover;
                Combo.Done(world, f, true);
                K9Hurt.HurtDog(world, "punch", "body", new Vec3 { x = -V8.Sin(o.yaw), y = 0.3, z = -V8.Cos(o.yaw) });
                world.events.Add(
                    Js.Make(new SimEvent {
                        t = world.t,
                        type = "punch",
                        by = "officer",
                        hand = f.hand,
                        kind = f.blow,
                        phase = "land",
                        hit = true,
                        target = "k9",
                    }, o3 =>
                    {
                        o3.Assign(Tag(world));
                    })
                );
                return;
            }
            if (t == null)
            {
                f.nextAt = world.t + PUNCH.missRecover;
                Combo.Done(world, f, false);
                world.events.Add(
                    Js.Make(new SimEvent {
                        t = world.t,
                        type = "punch",
                        by = "officer",
                        hand = f.hand,
                        kind = f.blow,
                        phase = "land",
                        hit = false,
                    }, o4 =>
                    {
                        o4.Assign(Tag(world));
                    })
                );
                return;
            }
            f.nextAt = world.t + PUNCH.recover;
            Combo.Done(world, f, true);
            if (t.kind == "other")
            {
                var c = t.p.kind == "civ" ? world.civilians.At(t.p.i) : null;
                if (c?.fighter == null) HandsOn.Punched(world, o, t.p);
                else
                {
                    c.stagger = PUNCH.stagger;
                    CarHit.Reel(world, c.id, Away(o, c.pos), HandsOn.HANDS.punch);
                    // A horde fighter: fists wear him down, and a staggered man can go over.
                    var d0 = PUNCH.damage[0];
                    var d1 = PUNCH.damage[1];
                    var wasStaggered = c.fighter.follow > 0
                    || c.fighter.missed;
                    // Plan 13 step 11: something in hand (a bottle, a chair, a pool cue) hits harder.
                    var prop = Horde.Carried(world);
                    var kind = prop != null ? Horde.PROP_KINDS[prop.kind] : null;
                    c.hp -= world.rng.Range(d0, d1) * 1.6 * (kind?.mult ?? 1);
                    if (prop != null) Horde.CarryHit(world);
                    if (c.hp <= 0
                        || world.rng.Next() < (kind?.down ?? 0)
                        || wasStaggered
                        && world.rng.Next() < PUNCH.knockDown * 2)
                    {
                        Bodies.DropPerson(world, c.id, "takedown", new Drop { up = !Protest.StaysDown(world) && c.hp > 0 });
                        c.state = "down";
                        c.t = 0;
                        world.events.Add(
                            new SimEvent {
                                t = world.t,
                                type = "civilianHit",
                                id = c.id,
                                zone = "head",
                                dead = false,
                                by = "officer",
                                weapon = "fist",
                            }
                        );
                    }
                }
                world.events.Add(
                    Js.Make(new SimEvent {
                        t = world.t,
                        type = "punch",
                        by = "officer",
                        hand = f.hand,
                        kind = f.blow,
                        phase = "land",
                        hit = true,
                        target = t.p.id,
                    }, o5 =>
                    {
                        o5.Assign(Tag(world));
                    })
                );
                if (c == null) return;
                CiviliansAi.CivSay(
                    world,
                    c,
                    world.rng.Pick(
                        DriverYelps.PainOf(
                            world,
                            "hit",
                            Cast.CastFor(world.seed, c.id)?.hurt ?? new List<string> {
                                "Ow! What did I do?",
                                "Ow! Hey!",
                                "Ow! What'd you hit me for?",
                            },
                            c.id
                        )
                    )
                );
                return;
            }
            var si = t.i;
            Suspects.AsSuspect(
                world,
                si.Value,
                () =>
                {
                    var d = world.driver;
                    var df = DriverFists(d);
                    var wasStaggered = df.stagger > 0;
                    var compliant = COMPLIANT.Contains(d.state);
                    var d0 = PUNCH.damage[0];
                    var d1 = PUNCH.damage[1];
                    // Fists alone never kill: they put him down.
                    d.hp = Math.Max(1, d.hp - world.rng.Range(d0, d1));
                    df.stagger = PUNCH.stagger;
                    df.windAt = -1;
                    df.cd = Math.Max(df.cd, PUNCH.stagger);
                    d.flinch = Math.Max(d.flinch, PUNCH.stagger);
                    d.fireCd = Math.Max(d.fireCd, PUNCH.stagger);
                    PushBack(world, d.pos, o, Combo.Push(f.blow));
                    var down = !compliant
                    && (wasStaggered
                    && world.rng.Next() < PUNCH.knockDown
                    || !wasStaggered && Combo.Fresh(world, f.blow)
                    || d.hp <= 1);
                    world.events.Add(
                        Js.Make(new SimEvent {
                            t = world.t,
                            type = "punch",
                            by = "officer",
                            hand = f.hand,
                            kind = f.blow,
                            phase = "land",
                            hit = true,
                            target = "driver",
                            compliant = compliant ? (object)true : null,
                            down = down ? true : (bool?)null,
                        }, o6 =>
                        {
                            o6.Assign(Tag(world));
                            if (Js.Truthy(world.si)) {
                                o6.si = world.si;
                            }
                        })
                    );
                    if (compliant) NoteCompliantHit(world, "punch");
                    if (down) KnockDown(world);
                    else
                    {
                        DriverMood.Bump(world, "anger", 10);
                        if (world.rng.Next() < 0.5)
                            DriverActions.DriverSay(
                                world,
                                world.rng.Pick(
                                    DriverYelps.PainOf(world, "hit", CastLines(world, "hurt") ?? DriverYelps.HIT_LINES)
                                ),
                                true
                            );
                    }
                }
            );
        }

        internal static void NoteCompliantHit(World world, string how)
        {
            DriverMood.Bump(world, "anger", 15);
            DriverMood.Bump(world, "panic", 10);
            world.driver.compliance = Math.Max(0, world.driver.compliance - (how == "punch" ? 15 : 5));
        }

        /// <summary>Off his feet: a ragdoll fall, then on the ground like a takedown.</summary>
        internal static void KnockDown(World world)
        {
            var d = world.driver;
            if (d.state == "cuffed") return;
            var df = DriverFists(d);
            df.windAt = -1;
            RagdollControl.StartRagdoll(world, "takedown");
            DriverActions.SetState(world, "prone");
            d.knifeOut = false;
            DriverActions.DriverSay(world, world.rng.Pick(DriverYelps.GRUNTS), true);
        }

        /// <summary>Takedown chance with the stagger bonus.</summary>
        public static double TakedownBonus(Driver d, double chance)
        {
            return d.fist != null && d.fist.stagger > 0 ? Math.Min(0.95, chance * STAGGER_TAKEDOWN) : chance;
        }

        /// <summary>Ticks his balance and the follow-through; call every tick for every suspect.</summary>
        public static void TickDriverFists(Driver d)
        {
            if (d.fist == null) return;
            d.fist.stagger = Math.Max(0, d.fist.stagger - Types.DT);
            d.fist.follow = Math.Max(0, d.fist.follow - Types.DT);
            d.fist.cd = Math.Max(0, d.fist.cd - Types.DT);
        }

        /// <summary>Does this standing suspect want to fight the officer with his fists right now?</summary>
        public static bool WantsFistFight(World world, double dist)
        {
            var d = world.driver;
            if (d.intent != "fight"
                || d.gunOut
                || d.knifeOut
                || d.phoneOut
                || Js.Truthy(d.brawl)
                || d.extra?.unarmed == false)
                return false;
            if (!world.officer.alive || dist > HOOK.rushFrom) return false;
            // Wound up enough: angry, or a hostile type who has stopped listening.
            return d.mood.anger >= 55 || d.temper.kind == "hostile" && d.compliance < 30;
        }

        /// <summary>
        /// One tick of a fist fight with the officer: rush in, wind up the big hook (the tell), let it fly.
        /// Returns the pose and heading, or null if he is not fist-fighting this tick.
        /// </summary>
        public static IEmsCallLiftWas SuspectFists(
            World world,
            double dist,
            Func<Vec3, double, double> chaseTo,
            string force = null
        )
        {
            var d = world.driver;
            var o = world.officer;
            var f = DriverFists(d);
            var face = V8.Atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z);
            if (f.follow > 0)
            {
                // Follow-through: a miss spins him half round.
                double s = f.hand == "R" ? 1 : -1;
                // The whole body follows the fist round; a miss spins him half round.
                var spin = f.missed ? s * 1.6 * (1 - f.follow / HOOK.missFollow) : 0;
                return new EmsCallLiftWas {
                    pose = f.hand == "R" ? SkeletonRules.POSES["hookR"] : SkeletonRules.POSES["hookL"],
                    yaw = face + s * 0.5 + spin,
                };
            }
            var windLen = f.windLen ?? HOOK.windup;
            // A wind-up he was pulled out of (tased, tackled, dropped) is over; it never carries into a later swing.
            if (f.windAt >= 0 && world.t - f.windAt > windLen + Types.DT * 2) f.windAt = -1;
            if (f.windAt >= 0)
            {
                if (world.t - f.windAt >= windLen - 1e-6) return ThrowHook(world, f, face);
                // Wound right back: shoulders turned away from the officer.
                return new EmsCallLiftWas {
                    pose = f.hand == "R" ? SkeletonRules.POSES["hookWindR"] : SkeletonRules.POSES["hookWindL"],
                    yaw = face - (f.hand == "R" ? 0.6 : -0.6),
                };
            }
            if (f.stagger > 0) return new EmsCallLiftWas { pose = SkeletonRules.POSES["shoved"], yaw = face };
            if (Js.Truthy(force))
            {
                // Blind or reeling: the caller walks him in; he swings once he is there.
                if (dist > HOOK.reach * 0.9) return null;
            }
            else
            {
                if (!WantsFistFight(world, dist))
                {
                    DriverFight.LadderOver(d);
                    return null;
                }
                // Plan 16 N3 + Dec 19: the build-up. He squares up, paces, steps in and out, circles, feints, and
                // only charges (shoulders drop first, then a speed that builds) once he has talked himself up.
                double Walk(Vec3 to, double speed)
                {
                    DriverFight.FightOf(world, d).walk = true;
                    return chaseTo(to, speed);
                }
                var step = DriverFight.Ladder(world, dist, face, Walk, HOOK.reach);
                if (!step.swing) return new EmsCallLiftWas { pose = step.pose, yaw = step.yaw };
            }
            if (f.cd > 0 || d.flinch > 0)
                return new EmsCallLiftWas { pose = SkeletonRules.POSES["agitated"], yaw = face };
            // The tell: arm cocked back, a shout.
            f.windAt = world.t;
            f.windLen = Tells.WindupSeconds(d);
            f.hand = world.rng.Next() < 0.5 ? "L" : "R";
            f.from = new XZ { x = o.pos.x, z = o.pos.z };
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "punch",
                    by = "driver",
                    hand = f.hand,
                    phase = "windup",
                    hit = false,
                }
            );
            Tells.TellNow(world, "swing", f.windLen.Value);
            if (world.rng.Next() < 0.6)
                DriverActions.DriverSay(
                    world,
                    world.rng.Pick(DriverYelps.PainOf(world, "charging", CastLines(world, "swing") ?? SWING_LINES)),
                    true
                );
            return new EmsCallLiftWas {
                pose = f.hand == "R" ? SkeletonRules.POSES["hookWindR"] : SkeletonRules.POSES["hookWindL"],
                yaw = face,
            };
        }

        internal static IEmsCallLiftWas ThrowHook(World world, DriverFists f, double face)
        {
            var d = world.driver;
            var o = world.officer;
            f.windAt = -1;
            var moved = V8.Hypot(o.pos.x - f.from.x, o.pos.z - f.from.z);
            var hit = o.alive && o.away != true && SharedMath.Dist2d(o.pos, d.pos) <= HOOK.reach && moved <= HOOK.dodge && world.rng.Next() < HOOK.hit * (1 - 0.65 * DriverFight.Blindness(
                d,
                world.t
            )) * (d.fight?.hurt != null ? 0.6 : 1);
            f.missed = !hit;
            DriverFight.SwingThrown(d);
            f.follow = hit ? HOOK.follow : HOOK.missFollow;
            var c0 = HOOK.cd[0];
            var c1 = HOOK.cd[1];
            f.cd = world.rng.Range(c0, c1) + f.follow;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "punch",
                    by = "driver",
                    hand = f.hand,
                    phase = "land",
                    hit = hit,
                    target = hit ? "officer" : null,
                }
            );
            if (hit) FistOnOfficer(world, f);
            return new EmsCallLiftWas {
                pose = f.hand == "R" ? SkeletonRules.POSES["hookR"] : SkeletonRules.POSES["hookL"],
                yaw = face,
            };
        }

        /// <summary>A fist lands: some damage, a reel. His first two hits of a call can't put the officer down.</summary>
        internal static void FistOnOfficer(World world, DriverFists f)
        {
            var o = world.officer;
            var d0 = HOOK.damage[0];
            var d1 = HOOK.damage[1];
            f.landed += 1;
            var dmg = world.rng.Range(d0, d1);
            o.hp = f.landed <= 2 ? Math.Max(1, o.hp - dmg) : o.hp - dmg;
            OfficerFistsOf(o).reel = HOOK.reel;
            double oi = world.officers.IndexOf(o);
            var tagged = oi > 0 ? new Tag { oi = oi } : new Tag();
            var at = new XZ {
                x = Js.Round(world.driver.pos.x * 100) / 100,
                z = Js.Round(world.driver.pos.z * 100) / 100,
            };
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "officerHit", hp = o.hp, by = "fist", at = at }, o1 =>
                {
                    o1.Assign(tagged);
                })
            );
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "officerStagger" }, o2 =>
                {
                    o2.Assign(tagged);
                })
            );
            if (o.hp <= 0 && o.alive) OfficerDown.OfficerFalls(world, o, world.driver.pos);
        }

        /// <summary>One officer's punch lands on a partner: the same hook a suspect throws, reel and all.</summary>
        internal static void PunchPartner(World world, Officer by, double oi)
        {
            var o = world.officers[(int)oi];
            var d0 = HOOK.damage[0];
            var d1 = HOOK.damage[1];
            o.hp -= world.rng.Range(d0, d1);
            OfficerFistsOf(o).reel = HOOK.reel;
            CarHit.Reel(world, $"officer:{Js.Str(oi)}", Away(by, o.pos), HandsOn.HANDS.punch);
            var tagged = oi > 0 ? new Tag { oi = oi } : new Tag();
            var at = new XZ { x = Js.Round(by.pos.x * 100) / 100, z = Js.Round(by.pos.z * 100) / 100 };
            double ff = world.officers.IndexOf(by);
            world.events.Add(
                Js.Make(new SimEvent {
                    t = world.t,
                    type = "officerHit",
                    hp = o.hp,
                    by = "fist",
                    at = at,
                    ff = ff,
                }, o1 =>
                {
                    o1.Assign(tagged);
                })
            );
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "officerStagger" }, o2 =>
                {
                    o2.Assign(tagged);
                })
            );
            if (o.hp <= 0 && o.alive) OfficerDown.OfficerFalls(world, o, by.pos);
        }

        /// <summary>Aim wobbles while he reels from a punch (see `officerFire`).</summary>
        public static bool Reeling(Officer o) => (o.fist?.reel ?? 0) > 0;

        /// <summary>The main suspect's own lines when he was cast as a comic type (extra suspects keep the plain ones).</summary>
        internal static List<string> CastLines(World world, string kind)
        {
            if (Js.Truthy(world.si)) return null;
            return Js.ListOf<string>(Cast.CastFor(world.seed, "driver")?[kind]);
        }
    }
}
