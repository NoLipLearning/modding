// From packages/sim/src/beanbag.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Beanbag
    {
        /// <summary>
        /// Long guns fired from the hands (weapon 4). Plan 08, step L3: the beanbag shotgun. One heavy
        /// beanbag per shot: a body hit puts a person flat without hurting them, however far off, and a head hit is a
        /// serious injury. Changed by hand (Jan 2): past 15 m, and on anybody already down, it used to do nothing that
        /// could be seen. The review grades it like the taser.
        /// The shotgun's own firing is in `shotgun.ts` (L4) and the rifle's in `rifle.ts` (L5).
        /// </summary>
        internal static EquipmentBeanbag BeanbagStats(World w) =>
            w.equipment.beanbag ?? EquipmentRules.DEFAULT_EQUIPMENT.beanbag;

        /// <summary>States in which a beanbag can still put him down (not already down, cuffed or in a car).</summary>
        internal static readonly List<string> STANDING = new List<string> {
            "standing",
            "hands_up",
            "holding",
            "reaching",
            "armed",
            "flee",
            "exiting",
            "kneeling",
            "rising",
            "struggling",
            "fighting",
        };

        internal static readonly List<string> KNOCKED = new List<string> {
            "OOF!",
            "Agh! My ribs!",
            "Ow! What was that, a sock?!",
            "Okay! Okay! I felt that one!",
        };

        internal static readonly List<string> STAGGER = new List<string> {
            "Ow! Hey!",
            "Ow! That stings!",
            "Did you just throw a bean bag at me?!",
        };

        /// <summary>The trigger with a long gun up.</summary>
        public static void FireLongGun(World world, Vec3 eye, Vec3 fwd)
        {
            var o = world.officer;
            var lg = o.longGun;
            if (lg == null) return;
            // A rifle with the magazine out does nothing at all.
            if (lg.id == "rifle" && Js.Truthy(lg.loadAt)) return;
            if (lg.mag <= 0)
            {
                o.nextShot = world.t + 0.25;
                world.events.Add(new SimEvent { t = world.t, type = "dryFire" });
                return;
            }
            if (lg.id == "shotgun")
            {
                Shotgun.FireShotgun(world, eye, fwd);
                return;
            }
            if (lg.id == "rifle")
            {
                Rifle.FireRifle(world, eye, fwd);
                return;
            }
            var bb = BeanbagStats(world);
            lg.mag -= 1;
            lg.loadAt = 0;
            o.nextShot = world.t + bb.fireInterval;
            o.recoil = 1;
            double R() => world.rng.Range(-1, 1) * bb.spread;
            var dir = SharedMath.Normalize(new Vec3 { x = fwd.x + R(), y = fwd.y + R(), z = fwd.z + R() });
            var hit = Raycast.Raycast_(
                world,
                eye,
                dir,
                bb.range,
                new RaycastOpts { critters = true, shooter = world.officers.IndexOf(o), glass = "stop" }
            );
            if (hit?.kind == "world" && ((RayHit2)hit).pane != null)
                CarGlass.BreakPanes(world, new List<PaneHit> { ((RayHit2)hit).pane });
            var cop = hit?.kind == "world"
            && ((RayHit2)hit).tag.Starts("officer:")
                ? Js.Num(((RayHit2)hit).tag.Slice(8))
                : -1;
            if (cop >= 0) Combat.BeanbagPartner(world, cop, world.officers.IndexOf(o), dir);
            var pest = Combat.AtCritters(world, new List<IBodyHitOrRayHitOrRayHit2> { hit });
            var thumped = hit != null && Combat.CritterShot(world, hit, "beanbag", dir, 2);
            if (world.mission.firstForce == null && !pest)
                world.mission.firstForce = new MissionFirstForce {
                    t = world.t,
                    kind = "beanbag",
                    afterCmd = world.mission.cmdTotal > 0,
                };
            var b = hit != null
                ? hit.p
                : new Vec3 { x = eye.x + dir.x * bb.range, y = eye.y + dir.y * bb.range, z = eye.z + dir.z * bb.range };
            if (hit?.kind == "civilian")
            {
                // A bystander goes down either way; only a head hit hurts.
                Combat.HitCivilian(
                    world,
                    ((RayHit)hit).id,
                    ((RayHit)hit).zone,
                    ((RayHit)hit).zone == "head" ? bb.headDamage : 0,
                    "officer",
                    "beanbag",
                    new Blow { part = (double)hit.part, dir = dir, weapon = "beanbag" }
                );
            }
            if (hit?.kind != "driver")
            {
                var si = Suspects.TargetSuspect(world);
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "beanbag",
                        a = eye,
                        b = b,
                        hit = thumped
                        || cop >= 0,
                        down = cop >= 0,
                        critter = pest ? true : (bool?)null,
                        si = Js.Truthy(si) ? si : (double?)null,
                        id = hit?.kind == "civilian" ? ((RayHit)hit).id : null,
                        dir = dir,
                        dist = hit?.dist,
                    }
                );
                return;
            }
            var si1 = ((BodyHit)hit).si ?? 0;
            Suspects.AsSuspect(
                world,
                si1,
                () =>
                {
                    var d = world.driver;
                    var st = Suspects.SuspectAt(world, si1).state;
                    var head = ((BodyHit)hit).zone == "head";
                    var down = STANDING.Contains(st);
                    var kills = head
                    && d.hp > 0
                    && d.hp <= bb.headDamage;
                    if (head && !kills) d.hp -= bb.headDamage;
                    world.events.Add(
                        new SimEvent {
                            t = world.t,
                            type = "beanbag",
                            a = eye,
                            b = b,
                            hit = true,
                            down = down,
                            zone = ((BodyHit)hit).zone,
                            si = Js.Truthy(si1) ? si1 : (double?)null,
                            id = "driver",
                            dir = dir,
                            dist = hit.dist,
                        }
                    );
                    // One to the head can finish a man who was already badly hurt: he dies of it like of any other hit.
                    if (kills)
                    {
                        Combat.DamageDriver(
                            world,
                            "head",
                            new DamageDriverHit {
                                part = (double)hit.part,
                                dir = dir,
                                dmg = bb.headDamage,
                                weapon = "beanbag",
                            }
                        );
                    }
                    else if (down)
                    {
                        DriverActions.DropGun(world);
                        d.phoneOut = false;
                        RagdollControl.StartRagdoll(
                            world,
                            "beanbag",
                            RagdollControl.ShotPush(world, ((BodyHit)hit).zone, (double)hit.part, dir, false, "beanbag")
                        );
                        DriverActions.SetState(world, "tased");
                        DriverActions.DriverSay(world, world.rng.Pick(KNOCKED), true);
                    }
                    else
                    {
                        // Already down: whatever still lies loose is knocked about, and whoever can feel it says so.
                        if (d.ragdoll != null)
                            RagdollControl.StartRagdoll(
                                world,
                                "beanbag",
                                RagdollControl.ShotPush(world, ((BodyHit)hit).zone, (double)hit.part, dir, false, "beanbag")
                            );
                        if (d.hp > 0 && !Js.Truthy(d.slump))
                            DriverActions.DriverSay(world, STAGGER[(int)(world.tick % STAGGER.Count)], true);
                    }
                }
            );
        }

        /// <summary>
        /// Reload with a long gun up: shells go in one at a time from the spares while R was pressed, until
        /// the gun is full or the spares run out. Firing stops the loading.
        /// </summary>
        public static void UpdateLongGunLoad(World world, bool reload)
        {
            var o = world.officer;
            var lg = o.longGun;
            if (lg == null) return;
            if (lg.id == "rifle")
            {
                // A magazine change: the rounds come from the spares once the new one is seated.
                var rf = Rifle.RifleStats(world);
                if (Js.Truthy(lg.loadAt) && world.t >= lg.loadAt.Value)
                {
                    var n = Math.Min(rf.magSize - lg.mag, lg.spare);
                    lg.mag += n;
                    lg.spare -= n;
                    lg.loadAt = 0;
                }
                if (reload && o.weapon == 4 && !Js.Truthy(lg.loadAt) && lg.mag < rf.magSize && lg.spare > 0)
                    lg.loadAt = world.t + rf.reloadReadyAt;
                return;
            }
            // Both shotguns load the same way, one shell at a time.
            var bb = lg.id == "shotgun" ? (IBb)Shotgun.ShotgunStats(world) : BeanbagStats(world);
            if (Js.Truthy(lg.loadAt) && world.t >= lg.loadAt.Value)
            {
                lg.mag += 1;
                lg.spare -= 1;
                lg.loadAt = lg.mag < bb.shells && lg.spare > 0 ? world.t + bb.shellTime : 0;
            }
            if (reload && o.weapon == 4 && !Js.Truthy(lg.loadAt) && lg.mag < bb.shells && lg.spare > 0)
                lg.loadAt = world.t + bb.shellTime;
        }
    }
}
