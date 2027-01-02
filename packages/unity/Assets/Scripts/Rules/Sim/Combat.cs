// From packages/sim/src/combat.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class BigGunEntry
    {
        public double rounds;
        public double gap;
        public double hit;
        public List<double> near;
        public List<double> far;
        public List<double> range;
    }

    public sealed partial class Knife
    {
        public double reach;
        public List<double> interval;
        public double hit;
        public List<double> damage;
    }

    public sealed partial class ThreatNowResult
    {
        public bool threat;
        public string reason;
    }

    public sealed partial class DamageDriverHit
    {
        public double part;
        public Vec3 dir;
        public double? dmg;
        public string weapon;
    }

    public sealed partial class Best2
    {
        public double d;
        public double si;
        public string civ;
    }

    public sealed partial class RoundResult
    {
        public List<PaneHit> glass;
        public IBodyHitOrRayHitOrRayHit2 hit;
    }

    public static class Combat
    {
        public static Vec3 OfficerEye(World w) => Player.EyeOf(w.officer);

        public static Vec3 OfficerForward(World w)
        {
            var cp = V8.Cos(w.officer.pitch);
            return new Vec3 {
                x = -V8.Sin(w.officer.yaw) * cp,
                y = V8.Sin(w.officer.pitch),
                z = -V8.Cos(w.officer.yaw) * cp,
            };
        }

        internal static readonly Table<string> STATE_REASON = new Table<string> {
            ["reaching"] = "driver reaching into the car, no weapon visible",
            ["holding"] = "driver holding a cell phone",
            ["hands_up"] = "driver with hands raised",
            ["kneeling"] = "driver kneeling",
            ["prone"] = "driver lying on the ground",
            ["cuffed"] = "driver in handcuffs",
            ["tased"] = "driver on the ground",
            ["struggling"] = "driver struggling on the ground, unarmed",
            ["rising"] = "driver getting back up, unarmed",
            ["flee"] = "driver running away, unarmed",
            ["standing"] = "driver standing, unarmed",
            ["in_car"] = "driver seated in the car",
            ["exiting"] = "driver getting out of the car",
            ["down"] = "driver already down",
        };

        internal static readonly Table<string> BIG_WORDS = new Table<string> {
            ["shotgun"] = "a shotgun",
            ["rifle"] = "a rifle",
            ["lmg"] = "a belt-fed machine gun",
        };

        /// <summary>
        /// What a suspect's long gun does (Eric, Dec 24: "they have big guns"). Rounds come in a burst after one
        /// wind-up; `damage` is each round, near and far (a shotgun's shell spreads out and stings from across a
        /// room). A burst that lands hurts about as much as the pistol's two rounds; the shell up close is the one to fear.
        /// </summary>
        public static readonly Table<BigGunEntry> BIG_GUN = new Table<BigGunEntry> {
            ["shotgun"] = new BigGunEntry {
                rounds = 1,
                gap = 0,
                hit = 0.7,
                near = new List<double> { 44, 58 },
                far = new List<double> { 9, 16 },
                range = new List<double> { 4, 14 },
            },
            ["rifle"] = new BigGunEntry {
                rounds = 3,
                gap = 0.1,
                hit = 0.44,
                near = new List<double> { 13, 19 },
                far = new List<double> { 13, 19 },
                range = new List<double> { 0, 1 },
            },
            ["lmg"] = new BigGunEntry {
                rounds = 6,
                gap = 0.08,
                hit = 0.27,
                near = new List<double> { 11, 16 },
                far = new List<double> { 11, 16 },
                range = new List<double> { 0, 1 },
            },
        };

        internal static double BigDamage(World world, string big, double dist)
        {
            var part1 = BIG_GUN[big];
            var near = part1.near;
            var far = part1.far;
            var range = part1.range;
            var k = SharedMath.Clamp((dist - range[0]) / (range[1] - range[0]), 0, 1);
            return world.rng.Range(near[0] + (far[0] - near[0]) * k, near[1] + (far[1] - near[1]) * k);
        }

        /// <summary>Within this range a knife is a deadly threat (the "21-foot rule").</summary>
        public const double KNIFE_THREAT_RANGE = 6.5;

        /// <summary>Knife attacks: reach (m), time between swings (s), hit chance, damage.</summary>
        public static readonly Knife KNIFE = new Knife {
            reach = 1.25,
            interval = new List<double> { 0.9, 1.4 },
            hit = 0.7,
            damage = new List<double> { 30, 45 },
        };

        /// <summary>Deadly force is justified only by a gun in hand, or a knife close enough to reach the officer.</summary>
        public static ThreatNowResult ThreatNow(World world)
        {
            var d = world.driver;
            if (d.gunOut || DriverShootout.HoldsGun(d))
            {
                var big = d.big ?? (d.gunOut ? null : SharedSchemas.BIG_GUNS.Find(g => g == d.stage?.hold));
                return new ThreatNowResult {
                    threat = true,
                    reason = $"driver holding {(Js.Truthy(big) ? BIG_WORDS[big] : "a handgun")}",
                };
            }
            if (d.knifeOut)
            {
                var near = V8.Hypot(d.pos.x - world.officer.pos.x, d.pos.z - world.officer.pos.z) < KNIFE_THREAT_RANGE;
                return near
                    ? new ThreatNowResult { threat = true, reason = "suspect closing in with a knife" }
                    : new ThreatNowResult { threat = false, reason = "suspect holding a knife, out of reach" };
            }
            // Lunging for the gun he dropped is as good as holding it once he is nearly on it.
            if (d.grab == true && world.groundGun.visible && world.groundGun.item != "knife")
            {
                var g = world.groundGun.pos;
                if (V8.Hypot(d.pos.x - g.x, d.pos.z - g.z) < 2.5)
                    return new ThreatNowResult { threat = true, reason = "suspect grabbing for the dropped gun" };
            }
            if (d.state == "reaching" && ReachIn.DoorWay(world) == null)
                return new ThreatNowResult { threat = false, reason = "a hand going to the waistband, no weapon visible" };
            return new ThreatNowResult { threat = false, reason = STATE_REASON[world.driver.state] ?? "no threat" };
        }

        internal static Hit ToHit(IBodyHitOrRayHitOrRayHit2 h)
        {
            if (h == null) return null;
            if (h.kind == "driver")
                return new Hit {
                    kind = "driver",
                    zone = ((BodyHit)h).zone,
                    part = (double?)h.part,
                    local = ((BodyHit)h).local,
                    p = h.p,
                    n = h.n,
                };
            if (h.kind == "civilian")
                return new Hit {
                    kind = "civilian",
                    id = ((RayHit)h).id,
                    zone = ((RayHit)h).zone,
                    part = (double?)h.part,
                    local = ((RayHit)h).local,
                    p = h.p,
                    n = h.n,
                };
            return Raycast.WorldHit((RayHit2)h);
        }

        internal static Vec3 ChestPos(World world)
        {
            return new Vec3(Raycast.DriverSkeleton(world).spine.p);
        }

        internal static void NoteForce(World world, string kind)
        {
            if (world.mission.firstForce == null)
                world.mission.firstForce = new MissionFirstForce {
                    t = world.t,
                    kind = kind,
                    afterCmd = world.mission.cmdTotal > 0,
                };
        }

        /// <summary>
        /// Applies a hit's damage and its reaction: flinch, knock-down, or death. Knock-downs and deaths
        /// turn the driver into a ragdoll thrown along the shot (`hit`); hits on an already ragdolled
        /// body jolt it.
        /// </summary>
        public static void DamageDriver(World world, string zone, DamageDriverHit hit = null)
        {
            var d = world.driver;
            // A pistol round unless the caller says otherwise (a shotgun pellet, scaled by distance).
            var dmg = DriverWildcards.WildDamage(world, zone, (hit?.dmg ?? world.equipment.pistol.damage[zone]).Value);
            d.hp -= dmg;
            d.wounded = true;
            // Shot in the back seat of the patrol car: hurt enough to fall, they fall out of its open door.
            var door = d.loaded == true && d.hp < 50 ? Points.PointAt(world, "unitDoor") : null;
            if (door != null)
            {
                d.loaded = null;
                d.pos = new Vec3(door);
            }
            Bleed.NoteWound(d, zone, hit?.part, dmg);
            d.flinch = 0.3;
            Push Push(bool fall) =>
                hit != null
                    ? RagdollControl.ShotPush(world, zone, hit.part, hit.dir, fall, hit.weapon ?? "pistol")
                    : null;
            bool? Jolt() => d.ragdoll != null ? RagdollControl.StartRagdoll(world, "shot", Push(false)) : (bool?)null;
            if (d.hp <= 0)
            {
                if (d.deadLogged)
                {
                    Jolt();
                    return;
                }
                d.deadLogged = true;
                DriverActions.DropGun(world);
                d.phoneOut = false;
                var ragdoll = RagdollControl.StartRagdoll(world, "shot", Push(false));
                DriverActions.SetState(world, "down");
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "down",
                        pos = ChestPos(world),
                        dead = true,
                        ragdoll = ragdoll,
                        bleed = d.bleed,
                    }
                );
                return;
            }
            DriverActions.DriverSay(
                world,
                DriverYelps.Yelp(world, DriverYelps.PainOf(world, "shot", DriverYelps.SHOT_YELPS[zone]), d.legHits),
                true
            );
            if (zone == "head") d.staggerUntil = world.t + DriverWoundPose.STAGGER_S;
            // A hit arm drops what it holds six times in ten; a second hit on the arms always does.
            if (zone == "arm" && (d.gunOut || d.knifeOut))
            {
                var lucky = world.rng.Next() >= 0.6;
                var twice = (d.wounds.At(3) ?? 0) + (d.wounds.At(4) ?? 0) + (d.wounds.At(5) ?? 0) + (d.wounds.At(6) ?? 0) >= world.equipment.pistol.damage.arm * 2;
                if (!lucky || twice) DriverActions.DropGun(world);
            }
            if (zone == "leg") d.legHits += 1;
            if (zone == "leg"
                && hit != null
                && world.opts.legShots == true
                && d.ragdoll == null
                && DriverLegShot.OnHisFeet(d.state))
            {
                DriverFight.TakeHurt(d);
                DriverActions.DropGun(world);
                d.phoneOut = false;
                DriverLegShot.LegDrop(world, hit.part, hit.dir);
                var ragdoll = RagdollControl.StartRagdoll(world, "fall", Push(true));
                if (d.ragdoll != null)
                    RagdollForces.PushBody(
                        d.ragdoll,
                        new Vec3 { x = -hit.dir.x, y = 0, z = -hit.dir.z },
                        DriverLegShot.SWEPT
                    );
                DriverActions.SetState(world, "prone");
                world.events.Add(new SimEvent { t = world.t, type = "fall", pos = ChestPos(world), ragdoll = ragdoll });
                return;
            }
            if (d.state != "down" && DriverWildcards.FakeDown(world, ChestPos(world)))
            {
                if (d.gunOut || d.knifeOut) DriverActions.DropGun(world);
                return;
            }
            if (d.state == "armed" && (d.gunOut || d.knifeOut))
            {
                // Dec 19: a gunman who is hurt badly enough may drop it and quit (never on a shootout call).
                DriverFight.ArmedQuits(world, zone, hit);
                return;
            }
            if (d.state == "flee" && zone != "leg" && d.hp > 45) return;
            if (d.state == "down")
            {
                Jolt();
                return;
            }
            // Dec 19: on his feet and not killed, he staggers and fights, runs or clutches before he goes down or quits.
            if (DriverFight.ShotStaggers(world, zone, hit)) return;
            DriverFight.TakeHurt(d);
            if (d.hp < 50)
            {
                d.phoneOut = false;
                var ragdoll = RagdollControl.StartRagdoll(world, "shot", Push(false));
                DriverActions.SetState(world, "down");
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "down",
                        pos = ChestPos(world),
                        dead = false,
                        ragdoll = ragdoll,
                        bleed = d.bleed,
                    }
                );
            }
            else if (d.state != "cuffed" && d.state != "prone")
            {
                d.phoneOut = false;
                var ragdoll = RagdollControl.StartRagdoll(world, "fall", Push(true));
                DriverActions.SetState(world, "prone");
                world.events.Add(new SimEvent { t = world.t, type = "fall", pos = ChestPos(world), ragdoll = ragdoll });
            }
            else
            {
                Jolt();
            }
        }

        /// <summary>The stagger after a shot is over (or he was shot again): the same fall the shot would have caused at once.</summary>
        public static void CollapseDriver(World world, ICollapseDriverH h)
        {
            var d = world.driver;
            Push Push(bool fall) => RagdollControl.ShotPush(world, h.zone, h.part, h.dir, fall, h.weapon ?? "pistol");
            d.phoneOut = false;
            if (d.hp < 50)
            {
                var ragdoll = RagdollControl.StartRagdoll(world, "shot", Push(false));
                DriverActions.SetState(world, "down");
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "down",
                        pos = ChestPos(world),
                        dead = false,
                        ragdoll = ragdoll,
                        bleed = d.bleed,
                    }
                );
            }
            else if (d.state != "cuffed" && d.state != "prone")
            {
                var ragdoll = RagdollControl.StartRagdoll(world, "fall", Push(true));
                DriverActions.SetState(world, "prone");
                world.events.Add(new SimEvent { t = world.t, type = "fall", pos = ChestPos(world), ragdoll = ragdoll });
            }
        }

        /// <summary>
        /// Anybody who is not a suspect or an officer is hit by something. A round leaves them bleeding; spray blinds
        /// them, unless they are a rioter, or already on the ground.
        /// </summary>
        public static void HitCivilian(
            World world,
            string id,
            string zone,
            double dmg,
            string by,
            string weapon = "pistol",
            Blow blow = null
        )
        {
            if (weapon == "spray"
                && HandsOn.SprayPerson(world, id, by, by == "officer" ? world.officer.pos : world.driver.pos))
                return;
            LandOn(world, id, zone, dmg, by, weapon, blow);
            if (weapon == "pistol") Bleed.NoteRound(world, id, zone, blow?.part);
        }

        internal static void LandOn(
            World world,
            string id,
            string zone,
            double dmg,
            string by,
            string weapon = "pistol",
            Blow blow = null
        )
        {
            var wi = Raycast.WalkerIndex(id);
            if (wi >= 0)
            {
                // A passer-by: no story role, so they simply go down where they stand (and the review counts it).
                var w = world.walkers.At(wi);
                if (w == null) return;
                var dead = blow?.dead ?? dmg >= 60;
                if (w.down == true)
                {
                    Bodies.HitAgain(world, id, zone, weapon, new HitAgainArg { blow = blow, by = by, dead = dead });
                    return;
                }
                Bodies.DropPerson(
                    world,
                    id,
                    Bodies.FALLS[weapon],
                    new Drop {
                        zone = zone,
                        blow = blow,
                        dead = dead,
                        up = Bleed.GetsUp(world, id, zone, weapon, dead, blow),
                    }
                );
                w.down = true;
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "civilianHit",
                        id = id,
                        zone = zone,
                        dead = dead,
                        by = by,
                        weapon = weapon,
                    }
                );
                return;
            }
            if (id == Others.HANDLER)
            {
                K9.ShootHandler(world, zone, dmg, by, weapon, blow);
                return;
            }
            if (id.Starts("fire:"))
            {
                FireCrewRules.ShootFireman(world, Js.Num(id.Slice(5)), zone, dmg, by, weapon, blow);
                return;
            }
            if (id.Starts("medic:"))
            {
                Ems.ShootMedic(world, Js.Num(id.Slice(6)), zone, dmg, by, weapon, blow);
                return;
            }
            var c = world.civilians.Find(x => x.id == id);
            if (c == null) return;
            if (c.state != "down")
            {
                CiviliansAi.DamageCivilian(world, c, zone, dmg, by, weapon, blow);
                return;
            }
            c.hp -= dmg;
            Bodies.HitAgain(world, id, zone, weapon, new HitAgainArg { blow = blow, by = by, dead = c.hp <= 0 });
        }

        public static void OfficerHit(World world, string by = "gun", double? dmg = null)
        {
            var o = world.officer;
            // An officer whose player has dropped out cannot be hurt until they are back.
            if (o.away == true) return;
            double oi = world.officers.IndexOf(o);
            var tag = oi > 0 ? new Tag { oi = oi } : new Tag();
            var part1 = by == "knife" ? KNIFE.damage : world.equipment.suspectPistol.damage;
            var d0 = part1[0];
            var d1 = part1[1];
            o.hp -= dmg ?? world.rng.Range(d0, d1);
            // Where it landed: a limp, a shaky aim or a bad bleed (plan O2).
            var zone = OfficerWounds.HitZone(world, oi, by);
            OfficerWounds.WoundOfficer(o, zone);
            // Where it came from, so the screen can show which side (plan W13).
            var at = new XZ {
                x = Js.Round(world.driver.pos.x * 100) / 100,
                z = Js.Round(world.driver.pos.z * 100) / 100,
            };
            world.events.Add(
                Js.Make(new SimEvent {
                    t = world.t,
                    type = "officerHit",
                    hp = o.hp,
                    by = by == "knife" ? (object)by : null,
                    at = at,
                    zone = zone,
                }, o2 =>
                {
                    o2.Assign(tag);
                })
            );
            // Down, not dead: a partner (or Unit 14, once) can get them back up (see `officerDown.ts`).
            if (o.hp <= 0 && o.alive) OfficerDown.OfficerFalls(world, o, world.driver.pos);
        }

        /// <summary>
        /// Friendly fire (plan O9, it stays on): officer `oi` takes a round from partner `by`, where it really
        /// landed and as hard as it hits anybody. An arm is a stagger; anything else puts them on the ground, and if
        /// that was not the end of them they are up again in a moment, hurt. The event names who fired it, for the
        /// review and the awards.
        /// </summary>
        public static void PartnerHit(World world, double oi, double by, string zone, double dmg, Blow blow)
        {
            var o = world.officers.At(oi);
            if (o == null || o.away == true) return;
            var id = $"officer:{Js.Str(oi)}";
            var from = world.officers[(int)by].pos;
            void Drop(bool dead)
            {
                if (o.seated != true)
                    Bodies.DropPerson(world, id, "shot", new Drop { zone = zone, blow = blow, dead = dead });
            }
            // Out already, or waiting for help: the body still takes it.
            if (!o.alive && !OfficerDown.UpSoon(o))
            {
                Drop(true);
                return;
            }
            // In the horde everybody fires past everybody: there a stray round costs what it always did.
            var horde = world.horde != null;
            o.hp -= horde ? Math.Min(dmg, world.equipment.suspectPistol.damage[1]) : dmg;
            OfficerWounds.WoundOfficer(o, zone == "head" ? "torso" : zone);
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "officerHit",
                    hp = o.hp,
                    at = new XZ { x = Js.Round(from.x * 100) / 100, z = Js.Round(from.z * 100) / 100 },
                    zone = zone,
                    ff = by,
                    oi = oi > 0 ? oi : (double?)null,
                }
            );
            if (o.hp <= 0)
            {
                Drop(true);
                o.down = null;
                OfficerDown.OfficerFalls(world, o, from);
            }
            else if (!o.alive)
            {
                // Hit again while flat on the ground: it takes a moment longer.
                Drop(false);
                o.down.until = Math.Max(o.down.until, world.t + Bodies.WINDED_S);
            }
            else if (zone == "arm" || horde) HandsOn.Rocked(world, oi, from);
            else
            {
                Drop(false);
                OfficerDown.OfficerFalls(world, o, from, Bodies.WINDED_S);
            }
        }

        /// <summary>Seconds a tased officer lies rigid on the ground, the same cycle a suspect gets.</summary>
        public const double OFFICER_TASED_S = 5.5;

        /// <summary>
        /// Eric (Dec 12): a partner (player or Unit 14) caught by the probes goes down like anyone else: rigid
        /// on the ground for one cycle, no harm done, then back up on their own (or a partner can help them up).
        /// </summary>
        public static void TasePartner(World world, double oi, double by)
        {
            var o = world.officers.At(oi);
            if (o == null || o.away == true) return;
            // On the ground already: the body still jumps.
            if (!o.alive)
            {
                if (o.seated != true) Bodies.DropPerson(world, $"officer:{Js.Str(oi)}", "tase");
                return;
            }
            var from = world.officers.At(by)?.pos ?? o.pos;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "officerHit",
                    hp = o.hp,
                    by = "taser",
                    at = new XZ { x = Js.Round(from.x * 100) / 100, z = Js.Round(from.z * 100) / 100 },
                    ff = by,
                    oi = oi > 0 ? oi : (double?)null,
                }
            );
            o.alive = false;
            // In a car they go limp in the seat: dropped as a body they came out through the roof.
            if (o.seated != true) Bodies.DropPerson(world, $"officer:{Js.Str(oi)}", "tase");
            o.down = new OfficerDown2 {
                at = world.t,
                until = world.t + OFFICER_TASED_S,
                prog = 0,
                heldAt = -1,
                tased = true,
            };
            world.events.Add(new SimEvent { t = world.t, type = "officerFell", oi = oi > 0 ? oi : (double?)null });
        }

        /// <summary>A beanbag in the back of a partner: flat on their face, winded, and up again in a moment.</summary>
        public static void BeanbagPartner(World world, double oi, double by, Vec3 dir)
        {
            var o = world.officers.At(oi);
            if (o == null || o.away == true) return;
            void Drop()
            {
                if (o.seated != true)
                    Bodies.DropPerson(
                        world,
                        $"officer:{Js.Str(oi)}",
                        "beanbag",
                        new Drop { zone = "torso", blow = new Blow { part = 1, dir = dir, weapon = "beanbag" } }
                    );
            }
            if (!o.alive)
            {
                Drop();
                return;
            }
            var from = world.officers.At(by)?.pos ?? o.pos;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "officerHit",
                    hp = o.hp,
                    by = "beanbag",
                    at = new XZ { x = Js.Round(from.x * 100) / 100, z = Js.Round(from.z * 100) / 100 },
                    ff = by,
                    oi = oi > 0 ? oi : (double?)null,
                }
            );
            Drop();
            OfficerDown.OfficerFalls(world, o, null, Bodies.WINDED_S);
        }

        /// <summary>What the review says of a round spent on a raccoon: nothing.</summary>
        public static readonly ThreatNowResult VERMIN = new ThreatNowResult { threat = true, reason = "raccoons" };

        /// <summary>Rounds fired at raccoons, or that went wide of them once they are all over the place: nobody grades those.</summary>
        public static bool AtCritters(World world, List<IBodyHitOrRayHitOrRayHit2> hits)
        {
            // Nor a round the K9 stopped: everybody there has already said what they think of it.
            if (hits.Exists(h => h?.kind == "world" && ((RayHit2)h).tag == K9Hurt.K9_TAG)
                && hits.TrueForAll(h => h == null || h.kind == "world"))
                return true;
            if (SwarmRules.SwarmUp(world) && !hits.Exists(h => h != null && h.kind != "world")) return true;
            if (world.critters == null || hits.Exists(h => h != null && h.kind != "world")) return false;
            if (hits.Exists(h => h?.kind == "world" && CrittersRules.CritterIndex(((RayHit2)h).tag) >= 0)) return true;
            if (world.critters.flood && world.critters.cleared != true) return true;
            // Before or after that, a miss with a raccoon in the sights was meant for the raccoon.
            return CrittersRules.CrittersInFront(world, world.officer, 25, 0.12).Count > 0;
        }

        /// <summary>A round (or the taser's probes) that found a raccoon, a drone or the K9.</summary>
        public static bool CritterShot(World world, IBodyHitOrRayHitOrRayHit2 hit, string by, Vec3 dir, double dmg = 1)
        {
            if (hit.kind != "world") return false;
            if (((RayHit2)hit).tag == K9Hurt.K9_TAG)
            {
                K9Hurt.HurtDog(world, by, (string)hit.part ?? "body", dir, hit.p);
                return true;
            }
            var drone = SwarmShape.DroneIndex(((RayHit2)hit).tag);
            if (drone >= 0)
            {
                SwarmRules.HurtDrone(world, drone, dir, hit.p, dmg);
                return true;
            }
            var id = CrittersRules.CritterIndex(((RayHit2)hit).tag);
            if (id < 0) return false;
            CrittersRules.HurtCritter(world, id, by, dir, hit.p, dmg, null, (string)hit.part ?? "body", hit.dist);
            return true;
        }

        public static void OfficerFire(World world)
        {
            var o = world.officer;
            if (!o.alive || world.t < o.nextShot || world.t < o.reloadUntil) return;
            var eye = OfficerEye(world);
            var fwd = OfficerForward(world);
            if (o.weapon == 1)
            {
                if (o.ammo <= 0)
                {
                    o.nextShot = world.t + 0.25;
                    world.events.Add(new SimEvent { t = world.t, type = "dryFire" });
                    return;
                }
                var gun = world.equipment.pistol;
                o.ammo -= 1;
                o.nextShot = world.t + gun.fireInterval;
                o.recoil = 1;
                var moving = V8.Hypot(o.vel.x, o.vel.z) / 2.4;
                var spread = ((o.aimBlend > 0.8 ? gun.spreadAim : gun.spreadHip) + moving * gun.spreadMove) * (OfficerWounds.Shaky(
                    o
                )
                || Fists.Reeling(o)
                    ? OfficerWounds.SHAKY_AIM
                    : 1);
                double R() => world.rng.Range(-1, 1) * spread;
                var dir = SharedMath.Normalize(new Vec3 { x = fwd.x + R(), y = fwd.y + R(), z = fwd.z + R() });
                double shooter = world.officers.IndexOf(o);
                var glass = new List<PaneHit>();
                var hit = Raycast.Raycast_(
                    world,
                    eye,
                    dir,
                    gun.range,
                    new RaycastOpts { shooter = shooter, glass = glass }
                );
                CarGlass.BreakPanes(world, glass);
                // The shot is judged on the suspect it hit, or the one it was aimed at.
                var si = hit?.kind == "driver" ? ((BodyHit)hit).si ?? 0 : Suspects.TargetSuspect(world);
                var pest = AtCritters(world, new List<IBodyHitOrRayHitOrRayHit2> { hit });
                Suspects.AsSuspect(
                    world,
                    si,
                    () =>
                    {
                        var th = pest ? VERMIN : ThreatNow(world);
                        Recorder.RememberShot(world, si);
                        if (!pest) NoteForce(world, "shot");
                        world.events.Add(
                            new SimEvent {
                                t = world.t,
                                type = "shot",
                                by = "officer",
                                weapon = "pistol",
                                critter = pest ? true : (bool?)null,
                                from = eye,
                                dir = dir,
                                justified = th.threat,
                                reason = th.reason,
                                state = world.driver.state,
                                hit = ToHit(hit),
                                si = Js.Truthy(si) ? si : (double?)null,
                            }
                        );
                        if (hit?.kind == "driver")
                            DamageDriver(
                                world,
                                ((BodyHit)hit).zone,
                                new DamageDriverHit { part = (double)hit.part, dir = dir }
                            );
                    }
                );
                if (hit?.kind == "civilian")
                    HitCivilian(
                        world,
                        ((RayHit)hit).id,
                        ((RayHit)hit).zone,
                        gun.damage[((RayHit)hit).zone].Value,
                        "officer",
                        "pistol",
                        new Blow { part = (double)hit.part, dir = dir }
                    );
                var cop = Raycast.CopHit(hit);
                if (cop >= 0)
                    PartnerHit(
                        world,
                        cop,
                        shooter,
                        ((RayHit2)hit).zone,
                        gun.damage[((RayHit2)hit).zone].Value,
                        new Blow { part = ((RayHit2)hit).limb.Value, dir = dir }
                    );
                if (hit != null) CritterShot(world, hit, "gun", dir);
            }
            else if (o.weapon == 2)
            {
                if (o.taser <= 0)
                {
                    // The probes are still in him: the trigger sends another cycle down the wires.
                    if (LinkedSuspect(world) >= 0)
                    {
                        RecycleTaser(world, eye);
                        return;
                    }
                    o.nextShot = world.t + 0.25;
                    world.events.Add(new SimEvent { t = world.t, type = "dryFire" });
                    return;
                }
                var tz = world.equipment.taser;
                o.taser = 0;
                o.nextShot = world.t + tz.fireInterval;
                // Eric (Dec 12): the taser works on everybody, partners included.
                var hit = Raycast.Raycast_(
                    world,
                    eye,
                    fwd,
                    tz.range,
                    new RaycastOpts { shooter = world.officers.IndexOf(o), glass = "stop" }
                );
                var pest = AtCritters(world, new List<IBodyHitOrRayHitOrRayHit2> { hit });
                var zapped = hit != null
                && CritterShot(world, hit, "taser", fwd);
                if (!pest) NoteForce(world, "taser");
                var si = hit?.kind == "driver" ? ((BodyHit)hit).si ?? 0 : 0;
                var st = Suspects.SuspectAt(world, si).state;
                // Through an open or broken window it hurts (the seat holds them up); whole glass stops the darts.
                var inSeat = hit?.kind == "driver"
                && !Js.Truthy(si)
                && st == "in_car";
                var hitDriver = hit?.kind == "driver"
                && (inSeat
                || st != "in_car"
                && st != "cuffed"
                && st != "down");
                if (hit?.kind == "civilian") HitCivilian(world, ((RayHit)hit).id, "torso", 0, "officer", "taser");
                var hitCop = hit?.kind == "world"
                && ((RayHit2)hit).tag.Starts("officer:");
                if (hitCop) TasePartner(world, Js.Num(((RayHit2)hit).tag.Slice(8)), world.officers.IndexOf(o));
                var r = tz.range;
                var b = hit != null
                    ? hit.p
                    : new Vec3 { x = eye.x + fwd.x * r, y = eye.y + fwd.y * r, z = eye.z + fwd.z * r };
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "taser",
                        hit = hitDriver
                        || hitCop
                        || zapped,
                        critter = pest ? true : (bool?)null,
                        a = eye,
                        b = b,
                        si = Js.Truthy(si) ? si : (double?)null,
                    }
                );
                o.taserLink = hitDriver && !inSeat ? si : -1;
                if (inSeat) TaseInSeat(world);
                else if (hitDriver) Suspects.AsSuspect(world, si, () => Tase(world));
            }
            else if (o.weapon == 3) Spray(world, eye, fwd);
            else if (o.weapon == 4) Beanbag.FireLongGun(world, eye, fwd);
        }

        /// <summary>States in which a burst of spray settles him: on his feet, or running.</summary>
        internal static readonly List<string> SPRAYABLE = new List<string> {
            "standing",
            "hands_up",
            "holding",
            "reaching",
            "armed",
            "flee",
            "exiting",
        };

        /// <summary>States in which he is already giving up: spraying him is over-aggressive.</summary>
        internal static readonly List<string> GIVING_UP = new List<string> { "hands_up", "kneeling", "prone" };

        /// <summary>Pepper spray: a short cone, and everybody in it gets it, nearest first (Jan 2; it used to be only the nearest).</summary>
        internal static void Spray(World world, Vec3 eye, Vec3 fwd)
        {
            var o = world.officer;
            var pz = world.equipment.pepper;
            if (o.pepper <= 0)
            {
                o.nextShot = world.t + 0.25;
                world.events.Add(new SimEvent { t = world.t, type = "dryFire" });
                return;
            }
            if (Protest.Spray(world, eye, fwd)) return;
            o.pepper -= 1;
            o.nextShot = world.t + pz.fireInterval;
            var stung = CrittersRules.CrittersInFront(world, o, pz.range, pz.cone * 1.6);
            CrittersRules.ScareCritters(world, stung, o.pos, 7);
            if (stung.Count == 0 && !AtCritters(world, new List<IBodyHitOrRayHitOrRayHit2>()))
                NoteForce(world, "spray");
            var cosCone = V8.Cos(pz.cone);
            // Distance to a point if it is inside the cone and in view, else -1.
            double InCone(Vec3 p, bool inCar = false)
            {
                var to = new Vec3 { x = p.x - eye.x, y = p.y - eye.y, z = p.z - eye.z };
                var d = V8.Hypot(to.x, to.y, to.z);
                if (d > pz.range || d < 0.01) return (double)-1;
                if ((to.x * fwd.x + to.y * fwd.y + to.z * fwd.z) / d < cosCone) return (double)-1;
                if (!inCar) return Raycast.LineOfSight(world, eye, p) ? d : -1;
                var hit = Raycast.Raycast_(
                    world,
                    eye,
                    to,
                    d,
                    new RaycastOpts { driver = false, civilians = false, glass = "stop" }
                );
                return hit != null ? -1 : d;
            }
            var wet = new List<Best2>();
            void Consider(double d, double si, string civ = null)
            {
                if (d >= 0) wet.Add(new Best2 { d = d, si = si, civ = Js.Truthy(civ) ? civ : null });
            }
            for (int si = 0; si <= world.extras.Count; si++)
            {
                var s = Suspects.SuspectAt(world, si);
                if (s.escaped) continue;
                if (s.state == "in_car")
                {
                    // Behind whole glass he never feels it; through a window that is open or broken he does.
                    var part1 = SkeletonRules.HitVolumeIn(Raycast.SuspectSkeleton(s), "head");
                    var a = part1.a;
                    var b = part1.b;
                    Consider(
                        InCone(new Vec3 { x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = (a.z + b.z) / 2 }, true),
                        si
                    );
                    continue;
                }
                // Spray goes for the face, so a level aim at arm's length still lands on the short new bodies.
                Consider(InCone(new Vec3 { x = s.pos.x, y = SkeletonRules.HEAD_Y, z = s.pos.z }), si);
            }
            foreach (var p in CarHit.OnFoot(world))
                if (p.kind != "suspect" && !(p.kind == "officer" && world.officers.At(p.i) == o))
                    Consider(
                        InCone(new Vec3 { x = p.pos.x, y = p.pos.y + SkeletonRules.HEAD_Y, z = p.pos.z }),
                        -1,
                        p.id
                    );
            var k = world.k9;
            if (k != null && k.down == null && k.phase != "waiting" && k.phase != "gone")
                Consider(
                    InCone(new Vec3 { x = k.dog.pos.x, y = k.dog.pos.y + 0.35, z = k.dog.pos.z }),
                    -1,
                    K9Hurt.K9_TAG
                );
            Best2 hit1 = null;
            foreach (var w in wet) if (hit1 == null || w.d < hit1.d) hit1 = w;
            var b1 = hit1 != null
                ? new Vec3 { x = eye.x + fwd.x * hit1.d, y = eye.y + fwd.y * hit1.d, z = eye.z + fwd.z * hit1.d }
                : new Vec3 { x = eye.x + fwd.x * pz.range, y = eye.y + fwd.y * pz.range, z = eye.z + fwd.z * pz.range };
            var si1 = hit1 != null && hit1.si > 0 ? hit1.si : 0;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "spray",
                    hit = hit1 != null,
                    a = eye,
                    b = b1,
                    si = Js.Truthy(si1) ? si1 : (double?)null,
                    id = hit1 != null && hit1.civ == null ? "driver" : null,
                }
            );
            if (hit1 == null) return;
            Sprayed(world, hit1);
            foreach (var w in wet)
            {
                // A partner standing by is only in it when it is really meant for them.
                if (w != hit1 && w.civ?.Starts("officer:") != true) Sprayed(world, w);
            }
        }

        /// <summary>One of those a burst reaches.</summary>
        static void Sprayed(World world, Best2 hit1)
        {
            var o = world.officer;
            // The dog wants nothing to do with it: off he goes.
            if (hit1.civ == K9Hurt.K9_TAG)
            {
                K9BoltRules.StartBolt(world, o.pos);
                return;
            }
            Coughs.Start(world, hit1.civ ?? (hit1.si > 0 ? $"extra{Js.Str(hit1.si)}" : "driver"));
            if (hit1.civ?.Starts("officer:") == true)
            {
                HandsOn.SprayPerson(world, hit1.civ, "officer", o.pos);
                return;
            }
            if (Js.Truthy(hit1.civ))
            {
                HitCivilian(world, hit1.civ, "torso", 0, "officer", "spray");
                return;
            }
            Suspects.AsSuspect(
                world,
                hit1.si,
                () =>
                {
                    var d = world.driver;
                    if (GIVING_UP.Contains(d.state) || d.state == "standing" && d.compliance >= 60)
                        DriverMood.Aggression(world, "pepper spray on a compliant suspect");
                    if (d.state == "in_car" && !Js.Truthy(d.slump))
                    {
                        // Shut in there with it: he has to come out for air (once whoever is talking has done).
                        d.phoneOut = false;
                        d.exitAt = Math.Min(d.exitAt, world.t + 1);
                        var lines = DriverYelps.PainOf(world, "sprayed", DriverYelps.SPRAY_LINES);
                        DriverActions.DriverSay(world, lines[(int)(Js.Round(world.t * 30) % lines.Count)], true);
                        return;
                    }
                    if (!SPRAYABLE.Contains(d.state))
                    {
                        // On his knees he topples over; whoever lies there, is cuffed or is being held can only complain.
                        if (d.hp <= 0 || Js.Truthy(d.slump)) return;
                        if (d.state is "kneeling" or "rising" && d.ragdoll == null) DriverFight.Topple(world);
                        DriverActions.DriverSay(
                            world,
                            world.rng.Pick(DriverYelps.PainOf(world, "sprayed", DriverYelps.SPRAY_LINES)),
                            true
                        );
                        return;
                    }
                    DriverActions.DropGun(world);
                    d.phoneOut = false;
                    // Blind already and given some more: that takes the legs from under him.
                    if (d.fight?.blind != null && d.ragdoll == null)
                    {
                        d.fight.sprays += 1;
                        DriverFight.Topple(world);
                        DriverActions.DriverSay(world, world.rng.Pick(DriverYelps.PainOf(world, "sprayed", DriverYelps.SPRAY_LINES)), true);
                        return;
                    }
                    // Dec 19: it blinds him (he flails, stumbles, fights through or quits) unless he was already giving up.
                    if (DriverFight.SprayBlinds(world))
                    {
                        DriverActions.DriverSay(
                            world,
                            world.rng.Pick(DriverYelps.PainOf(world, "sprayed", DriverYelps.SPRAY_LINES)),
                            true
                        );
                        return;
                    }
                    d.stayKneel = true;
                    d.compliance = 100;
                    DriverActions.SetState(world, "kneeling");
                    world.events.Add(new SimEvent { t = world.t, type = "kneel" });
                    DriverActions.DriverSay(
                        world,
                        world.rng.Pick(DriverYelps.PainOf(world, "sprayed", DriverYelps.SPRAY_LINES)),
                        true
                    );
                }
            );
        }

        /// <summary>Tased where they sit: they jolt and yell, and are still behind the wheel afterwards.</summary>
        internal static void TaseInSeat(World world)
        {
            world.driver.tasedCount += 1;
            world.driver.zapped = new Tased { at = world.t };
            world.driver.phoneOut = false;
            world.events.Add(new SimEvent { t = world.t, type = "tased" });
            DriverActions.DriverSay(world, "Aaagh!", true);
        }

        /// <summary>The current suspect takes a taser cycle: rigid, down, and dropping whatever he held.</summary>
        public static void Tase(World world)
        {
            DriverActions.DropGun(world);
            world.driver.phoneOut = false;
            world.driver.tasedCount += 1;
            RagdollControl.StartRagdoll(world, "tase");
            DriverActions.SetState(world, "tased");
            world.events.Add(new SimEvent { t = world.t, type = "tased" });
            DriverActions.DriverSay(world, "Aaagh!", true);
        }

        /// <summary>States in which the probes stay in him (once he is up and moving, they have pulled out).</summary>
        internal static readonly List<string> LINKED = new List<string> { "tased", "struggling", "rising" };

        /// <summary>
        /// The suspect an officer's spent cartridge still has its wires in, or -1. Read-only: the screen
        /// draws the wires from this, so they are there exactly as long as the trigger can send another cycle.
        /// </summary>
        public static double TaserLinkOf(World world, Officer o)
        {
            if (o.taserLink < 0) return -1;
            var s = Suspects.SuspectAt(world, o.taserLink);
            var reach = world.equipment.taser.range + 0.5;
            if (s == null
                || s.fight?.probesOut == true
                || !LINKED.Contains(s.state)
                || V8.Hypot(s.pos.x - o.pos.x, s.pos.z - o.pos.z) > reach)
                return -1;
            return o.taserLink;
        }

        /// <summary>The suspect the spent cartridge's wires still reach, or -1.</summary>
        public static double LinkedSuspect(World world)
        {
            var o = world.officer;
            o.taserLink = TaserLinkOf(world, o);
            return o.taserLink;
        }

        /// <summary>Another cycle through the probes already in him (no new cartridge needed).</summary>
        internal static void RecycleTaser(World world, Vec3 eye)
        {
            var o = world.officer;
            var si = o.taserLink;
            o.nextShot = world.t + world.equipment.taser.fireInterval;
            NoteForce(world, "taser");
            Suspects.AsSuspect(
                world,
                si,
                () =>
                {
                    var p = world.driver.pos;
                    var b = new Vec3 {
                        x = p.x,
                        y = world.driver.ragdoll != null ? 0.3 : SkeletonRules.CHEST_Y,
                        z = p.z,
                    };
                    world.events.Add(
                        new SimEvent {
                            t = world.t,
                            type = "taser",
                            hit = true,
                            a = eye,
                            b = b,
                            si = Js.Truthy(si) ? si : (double?)null,
                        }
                    );
                    Tase(world);
                }
            );
        }

        public static void UpdateReload(World world, bool reload)
        {
            var o = world.officer;
            var pistol = world.equipment.pistol;
            var taser = world.equipment.taser;
            if (o.reloadDoneAt > 0 && world.t >= o.reloadDoneAt)
            {
                o.ammo = pistol.magSize;
                o.reloadDoneAt = 0;
            }
            if (o.taserDoneAt > 0 && world.t >= o.taserDoneAt)
            {
                o.taser = 1;
                o.taserDoneAt = 0;
                // A fresh cartridge: the old wires are let go.
                o.taserLink = -1;
            }
            if (!reload || world.t < o.reloadUntil) return;
            if (o.weapon == 1 && o.ammo < pistol.magSize && o.mags > 0)
            {
                o.reloadUntil = world.t + pistol.reloadTime;
                o.reloadDoneAt = world.t + pistol.reloadReadyAt;
                o.mags -= 1;
                world.events.Add(new SimEvent { t = world.t, type = "reload", weapon = "pistol" });
            }
            else if (o.weapon == 2 && o.taser == 0 && o.taserSpares > 0 && o.taserDoneAt == 0)
            {
                o.taserSpares -= 1;
                o.reloadUntil = world.t + taser.reloadTime;
                o.taserDoneAt = world.t + taser.reloadReadyAt;
                world.events.Add(new SimEvent { t = world.t, type = "reload", weapon = "taser" });
            }
        }

        /// <summary>
        /// Every armed suspect shows it for at least this long before the first shot or swing (plan W13):
        /// the reach, the weapon coming out. A player always gets a beat to react to what is on screen.
        /// </summary>
        public const double TELL_S = 0.6;

        /// <summary>Further off the middle of the officer's view than this (about 65 degrees) counts as off screen.</summary>
        internal const double OFF_SCREEN_COS = 0.42;

        /// <summary>False while the suspect whose turn it is has not yet shown their hand for `TELL_S`.</summary>
        internal static bool ToldEnough(World world)
        {
            var d = world.driver;
            if (d.toldAt == null)
            {
                var tell = world.events.Find(e => (e.type == "reach" || e.type == "reveal") && (e.si ?? 0) == world.si);
                // No tell on record (a scripted draw): the clock starts now, with the weapon in view.
                d.toldAt = tell != null ? tell.t : world.t;
            }
            return world.t >= d.toldAt.Value + TELL_S - 1e-9;
        }

        public static void DriverFire(World world)
        {
            if (!ToldEnough(world)) return;
            var s = Raycast.DriverSkeleton(world);
            var m = SkeletonRules.Apply(s.handR.R, new Vec3 { x = 0, y = -0.2, z = 0.03 });
            var muzzle = new Vec3 { x = s.handR.p.x + m.x, y = s.handR.p.y + m.y, z = s.handR.p.z + m.z };
            var o = world.officer;
            var e = Player.EyeOf(o);
            var target = new Vec3 { x = e.x, y = e.y - 0.1, z = e.z };
            var to = new Vec3 { x = target.x - muzzle.x, y = target.y - muzzle.y, z = target.z - muzzle.z };
            var dist = V8.Hypot(to.x, to.y, to.z);
            var dir = SharedMath.Normalize(to);
            var moving = V8.Hypot(o.vel.x, o.vel.z) > 1;
            var sp = world.equipment.suspectPistol;
            var big = world.driver.big;
            var p = SharedMath.Clamp(
                (Js.Truthy(big) ? BIG_GUN[big].hit : sp.baseHit) - dist * sp.hitFalloff - (moving
                    ? sp.movingPenalty
                    : 0) - (o.crouch ? sp.crouchPenalty : 0),
                sp.hitRange[0],
                sp.hitRange[1]
            );
            // The windows each round he lets off goes through: those come down once it is known which way it went.
            RoundResult Round(Vec3 d, double range)
            {
                var glass = new List<PaneHit>();
                return new RoundResult {
                    glass = glass,
                    hit = Raycast.Raycast_(
                        world,
                        muzzle,
                        d,
                        range,
                        new RaycastOpts { driver = false, critters = true, glass = glass }
                    ),
                };
            }
            var straight = Round(dir, dist);
            var glass1 = straight.glass;
            var block = straight.hit;
            Hit hit = null;
            IBodyHitOrRayHitOrRayHit2 stray = null;
            // Fair play (plan W13): a suspect's first shot never hits an officer who does not have them on
            // screen. It cracks past instead, and from then on the officer knows.
            var first = world.driver.firedAt == null;
            world.driver.firedAt ??= world.t;
            var offScreen = first && -V8.Sin(o.yaw) * -dir.x + -V8.Cos(o.yaw) * -dir.z < OFF_SCREEN_COS;
            if (block != null && block.dist < dist - 0.4) hit = ToHit(stray = block);
            else if (world.rng.Next() < p && !offScreen) hit = new Hit { kind = "officer" };
            else if (offScreen)
            {
                var md = SharedMath.Normalize(new Vec3 { x = dir.x + 0.07, y = dir.y + 0.02, z = dir.z - 0.07 });
                var wide = Round(md, 80);
                var far = wide.hit;
                glass1 = wide.glass;
                stray = far;
                // A warning shot must not drop a bystander either.
                hit = far?.kind == "civilian" ? null : ToHit(far);
            }
            else
            {
                var md = SharedMath.Normalize(
                    new Vec3 {
                        x = dir.x + world.rng.Range(-0.08, 0.08),
                        y = dir.y + world.rng.Range(-0.06, 0.03),
                        z = dir.z + world.rng.Range(-0.08, 0.08),
                    }
                );
                var part1 = Round(md, 80);
                stray = part1.hit;
                glass1 = part1.glass;
                hit = ToHit(stray);
            }
            CarGlass.BreakPanes(world, glass1);
            if (Js.Truthy(big))
            {
                var part2 = BIG_GUN[big];
                var rounds = part2.rounds;
                var gap = part2.gap;
                var left = (world.driver.burst?.left ?? rounds) - 1;
                if (left > 0) world.driver.burst = new DriverBurst { left = left, at = world.t + gap };
                else world.driver.burst = null;
            }
            // The rest of a shell goes into whatever is behind you.
            var pellets = big == "shotgun"
                ? Js.Range<SimEventPellets>(
                    5,
                    () =>
                    {
                        var md = SharedMath.Normalize(
                            new Vec3 {
                                x = dir.x + world.rng.Range(-0.09, 0.09),
                                y = dir.y + world.rng.Range(-0.06, 0.06),
                                z = dir.z + world.rng.Range(-0.09, 0.09),
                            }
                        );
                        var part3 = Round(md, 60);
                        var far = part3.hit;
                        var also = part3.glass;
                        CarGlass.BreakPanes(world, also);
                        return new SimEventPellets { dir = md, hit = far?.kind == "world" ? ToHit(far) : null };
                    }
                ).FindAll(x => x.hit != null)
                : new List<SimEventPellets>();
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "shot",
                    by = "driver",
                    weapon = "pistol",
                    gun = Js.Truthy(big) ? (big == "shotgun" ? big : "rifle") : null,
                    pellets = pellets.Count != 0 ? pellets : null,
                    si = Js.Truthy(world.si) ? world.si : (double?)null,
                    from = muzzle,
                    dir = dir,
                    justified = true,
                    reason = "",
                    state = world.driver.state,
                    hit = hit,
                }
            );
            if (stray?.kind == "world" && ((RayHit2)stray).tag == K9Hurt.K9_TAG)
                K9Hurt.HurtDog(world, "gun", (string)stray.part ?? "body", dir, stray.p, "driver");
            if (hit?.kind == "officer")
                OfficerHit(world, "gun", Js.Truthy(big) ? BigDamage(world, big, dist) : (double?)null);
            else if (hit?.kind == "civilian")
            {
                var d0 = sp.damage[0];
                var d1 = sp.damage[1];
                var dmg = Js.Truthy(big) ? BigDamage(world, big, dist) : world.rng.Range(d0, d1);
                HitCivilian(
                    world,
                    hit.id,
                    hit.zone,
                    dmg,
                    "driver",
                    "pistol",
                    new Blow {
                        part = hit.part ?? 1,
                        dir = dir,
                        weapon = Js.Truthy(big) ? (big == "shotgun" ? "shotgun" : "rifle") : null,
                    }
                );
            }
        }

        /// <summary>One knife swing at the officer (the caller checks reach).</summary>
        public static void DriverStab(World world)
        {
            if (!ToldEnough(world)) return;
            var hit = world.rng.Next() < KNIFE.hit - (world.officer.crouch ? 0.1 : 0);
            world.events.Add(new SimEvent { t = world.t, type = "stab", hit = hit });
            if (hit) OfficerHit(world, "knife");
        }
    }
}
