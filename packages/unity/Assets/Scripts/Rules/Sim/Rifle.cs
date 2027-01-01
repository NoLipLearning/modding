// From packages/sim/src/rifle.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class RifleTraceResult
    {
        public IBodyHitOrRayHitOrRayHit2 hit;
        public double scale;
    }

    public static class Rifle
    {
        /// <summary>
        /// The patrol rifle (plan 08, step L5). One accurate round, about three times the pistol's damage,
        /// that goes through thin things: interior walls, doors, furniture, car bodies, fences and people.
        /// It loses power each time and stops at the ground or an outside wall. What is behind the target
        /// matters: everyone it reaches is hit, and the review counts them.
        /// </summary>
        public static EquipmentRifle RifleStats(World w) => w.equipment.rifle ?? EquipmentRules.DEFAULT_EQUIPMENT.rifle;

        /// <summary>
        /// True when the wall struck at `p` (facing `n`) has a room's floor on both sides: a partition
        /// inside a building. An outside wall has open ground, or nothing, on one side.
        /// </summary>
        public static bool InnerWall(Level level, Vec3 p, Vec3 n)
        {
            var floors = level.interior?.floors ?? new List<Floor>();
            bool OnFloor(double x, double z) =>
                floors.Exists(f => x >= f.area.minX && x <= f.area.maxX && z >= f.area.minZ && z <= f.area.maxZ);
            return OnFloor(p.x + n.x * 0.5, p.z + n.z * 0.5) && OnFloor(p.x - n.x * 0.5, p.z - n.z * 0.5);
        }

        /// <summary>Whether a rifle round carries on through what it just struck.</summary>
        internal static bool Passes(World world, IBodyHitOrRayHitOrRayHit2 hit, List<string> tags)
        {
            if (hit.kind != "world") return tags.Contains("person");
            var tag = ((RayHit2)hit).tag;
            if (tag == "ground") return false;
            if (Raycast.CopHit(hit) >= 0) return tags.Contains("person");
            if (tag.Starts("critter:") || tag.Starts("drone:")) return true;
            if (tag.Starts("door:")) return tags.Contains("door");
            if (tag.Starts("furniture")) return tags.Contains("furniture");
            if (tag == "wall") return tags.Contains("wall:inner") && InnerWall(world.level, hit.p, hit.n);
            return tags.Contains(tag);
        }

        internal static Hit SharedHit(IBodyHitOrRayHitOrRayHit2 h)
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
                    si = Js.Truthy(((BodyHit)h).si) ? ((BodyHit)h).si : (double?)null,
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

        internal static string PersonOf(IBodyHitOrRayHitOrRayHit2 h) =>
            h.kind == "driver"
                ? $"s{Js.Str(((BodyHit)h).si ?? 0)}"
                : h.kind == "civilian"
                    ? ((RayHit)h).id
                    : ((RayHit2)h).tag.Starts("critter:")
                    || ((RayHit2)h).tag.Starts("drone:")
                    || Raycast.CopHit(h) >= 0
                    || ((RayHit2)h).tag == K9Hurt.K9_TAG
                        ? ((RayHit2)h).tag
                        : null;

        /// <summary>Everything one round strikes, in order, with the share of its damage left at each.</summary>
        public static List<RifleTraceResult> RifleTrace(World world, Vec3 eye, Vec3 dir, List<PaneHit> glass = null)
        {
            glass ??= new List<PaneHit>();
            var rf = RifleStats(world);
            var @out = new List<RifleTraceResult>();
            var seen = new JsSet<string>();
            var origin = eye;
            var left = rf.range;
            double scale = 1;
            double pierced = 0;
            // A body is several shapes: stepping out of one can land on the next of the same person.
            for (int guard = 0; guard < 24
            && left > 0; guard++)
            {
                var hit = Raycast.Raycast_(
                    world,
                    origin,
                    dir,
                    left,
                    new RaycastOpts { shooter = world.officers.IndexOf(world.officer), glass = glass }
                );
                if (hit == null) break;
                var step = hit.dist + 0.02;
                var next = new Vec3 {
                    x = origin.x + dir.x * step,
                    y = origin.y + dir.y * step,
                    z = origin.z + dir.z * step,
                };
                var who = PersonOf(hit);
                if (Js.Truthy(who) && seen.Has(who))
                {
                    origin = next;
                    left -= step;
                    continue;
                }
                if (Js.Truthy(who)) seen.Add(who);
                @out.Add(new RifleTraceResult { hit = hit, scale = scale });
                // A raccoon barely slows it down: a line of them goes in one round.
                var small = hit.kind == "world"
                && Js.Truthy(hit.part);
                if (!small && pierced >= rf.pierce.max || !Passes(world, hit, rf.pierce.tags)) break;
                if (!small)
                {
                    pierced++;
                    scale *= rf.pierce.keep;
                }
                origin = next;
                left -= step;
            }
            return @out;
        }

        /// <summary>The trigger with the rifle up and a round in it (the caller has checked both).</summary>
        public static void FireRifle(World world, Vec3 eye, Vec3 fwd)
        {
            var o = world.officer;
            var lg = o.longGun;
            var rf = RifleStats(world);
            lg.mag -= 1;
            o.nextShot = world.t + rf.fireInterval;
            o.recoil = 1;
            var moving = V8.Hypot(o.vel.x, o.vel.z) / 2.4;
            var spread = (o.aimBlend > 0.8 ? rf.spreadAim : rf.spreadHip) + moving * rf.spreadMove;
            double R() => world.rng.Range(-1, 1) * spread;
            var dir = SharedMath.Normalize(new Vec3 { x = fwd.x + R(), y = fwd.y + R(), z = fwd.z + R() });
            var glass = new List<PaneHit>();
            var trace = RifleTrace(world, eye, dir, glass);
            CarGlass.BreakPanes(world, glass);
            var first = trace.At(0)?.hit;
            // Judged on the first suspect it reached, or the one it was aimed at.
            var onSuspect = (BodyHit)trace.Find(s => s.hit.kind == "driver")?.hit;
            var si = onSuspect != null ? onSuspect.si ?? 0 : Suspects.TargetSuspect(world);
            var pest = Combat.AtCritters(world, trace.ConvertAll(s => s.hit));
            Suspects.AsSuspect(
                world,
                si,
                () =>
                {
                    var th = pest ? Combat.VERMIN : Combat.ThreatNow(world);
                    Recorder.RememberShot(world, si);
                    if (!pest) Combat.NoteForce(world, "shot");
                    world.events.Add(
                        new SimEvent {
                            t = world.t,
                            type = "shot",
                            by = "officer",
                            weapon = "pistol",
                            gun = "rifle",
                            critter = pest ? true : (bool?)null,
                            from = eye,
                            dir = dir,
                            justified = th.threat,
                            reason = th.reason,
                            state = world.driver.state,
                            hit = SharedHit(first),
                            pellets = trace.Count > 1
                                ? trace.Slice(1).ConvertAll(
                                    s => new SimEventPellets { dir = dir, hit = SharedHit(s.hit) }
                                )
                                : null,
                            si = Js.Truthy(si) ? si : (double?)null,
                        }
                    );
                }
            );
            foreach (var item in trace.Each())
            {
                var hit = item.hit;
                var scale = item.scale;
                if (hit.kind == "driver")
                {
                    Suspects.AsSuspect(
                        world,
                        ((BodyHit)hit).si ?? 0,
                        () =>
                        {
                            Combat.DamageDriver(
                                world,
                                ((BodyHit)hit).zone,
                                new DamageDriverHit {
                                    part = (double)hit.part,
                                    dir = dir,
                                    dmg = rf.damage[((BodyHit)hit).zone].Value * scale,
                                    weapon = "rifle",
                                }
                            );
                        }
                    );
                }
                else if (hit.kind == "civilian")
                    Combat.HitCivilian(
                        world,
                        ((RayHit)hit).id,
                        ((RayHit)hit).zone,
                        rf.damage[((RayHit)hit).zone].Value * scale,
                        "officer",
                        "pistol",
                        new Blow { part = (double)hit.part, dir = dir, weapon = "rifle" }
                    );
                else if (Combat.CritterShot(world, hit, "rifle", dir, 3)) continue;
                else if (Raycast.CopHit(hit) >= 0)
                    Combat.PartnerHit(
                        world,
                        Raycast.CopHit(hit),
                        world.officers.IndexOf(world.officer),
                        ((RayHit2)hit).zone,
                        rf.damage[((RayHit2)hit).zone].Value * scale,
                        new Blow { part = ((RayHit2)hit).limb.Value, dir = dir, weapon = "rifle" }
                    );
            }
        }
    }
}
