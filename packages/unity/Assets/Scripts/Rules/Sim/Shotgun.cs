// From packages/sim/src/shotgun.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Pellet
    {
        public Vec3 dir;
        public IBodyHitOrRayHitOrRayHit2 hit;
        public double dmg;
    }

    public sealed partial class Shape24
    {
        public double? part;
    }

    public sealed partial class Civs2
    {
        public string zone;
        public double dmg;
        public double top;
        public Blow blow;
    }

    public static class Shotgun
    {
        /// <summary>
        /// The shotgun (plan 08, step L4). One trigger pull throws a cone of pellets, each its own ray: up
        /// close they land together and carve one big wound and throw the body back, far off they spread
        /// and pepper whatever is there. Pellets that miss the suspect hit what is behind. One `shot` event
        /// per pull (the review counts rounds, not pellets) with the other pellets listed on it.
        /// </summary>
        public static EquipmentShotgun ShotgunStats(World w) =>
            w.equipment.shotgun ?? EquipmentRules.DEFAULT_EQUIPMENT.shotgun;

        /// <summary>How much of a pellet's damage is left at `dist`: all of it up close, `farScale` from far on.</summary>
        public static double PelletScale(double dist, List<double> falloff, double farScale)
        {
            var near = falloff[0];
            var far = falloff[1];
            if (dist <= near) return 1;
            if (dist >= far) return farScale;
            return 1 - (dist - near) / (far - near) * (1 - farScale);
        }

        /// <summary>Where the ring of pellets starts, as a share of the cone.</summary>
        internal const double RING_INNER = 0.65;

        internal static Vec3 Cross(Vec3 a, Vec3 b) =>
            new Vec3 { x = a.y * b.z - a.z * b.y, y = a.z * b.x - a.x * b.z, z = a.x * b.y - a.y * b.x };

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
            return new Hit { kind = "world", p = h.p, n = h.n, tag = ((RayHit2)h).tag };
        }

        /// <summary>The trigger with the shotgun up and a shell in it (the caller has checked both).</summary>
        public static void FireShotgun(World world, Vec3 eye, Vec3 fwd)
        {
            var o = world.officer;
            var lg = o.longGun;
            var sg = ShotgunStats(world);
            lg.mag -= 1;
            lg.loadAt = 0;
            o.nextShot = world.t + sg.fireInterval;
            o.recoil = 1;
            // Two directions square to the barrel, to spread the pellets around it.
            var side = SharedMath.Normalize(Cross(fwd, new Vec3 { x = 0, y = 1, z = 0 }));
            var up = Cross(side, fwd);
            var pellets = new List<Pellet>();
            for (int i = 0; i < sg.pellets; i++)
            {
                var a = world.rng.Range(0, Math.PI * 2);
                // A shot pattern is a ring more than a disc: one pellet goes where the gun points and the rest
                // spread around it. Up close the ring is chest-sized; far off it is wider than a person.
                var u = world.rng.Next();
                var rad = sg.cone * (i == 0 ? 0.15 * u : RING_INNER + (1 - RING_INNER) * u);
                var dir = SharedMath.Normalize(
                    new Vec3 {
                        x = fwd.x + (side.x * V8.Cos(a) + up.x * V8.Sin(a)) * rad,
                        y = fwd.y + (side.y * V8.Cos(a) + up.y * V8.Sin(a)) * rad,
                        z = fwd.z + (side.z * V8.Cos(a) + up.z * V8.Sin(a)) * rad,
                    }
                );
                var glass = new List<PaneHit>();
                var hit = Raycast.Raycast_(
                    world,
                    eye,
                    dir,
                    sg.range,
                    new RaycastOpts { shooter = world.officers.IndexOf(o), glass = glass }
                );
                CarGlass.BreakPanes(world, glass);
                var zone = hit != null && hit.kind != "world" ? ((IBodyHitOrRayHit)hit).zone : null;
                var dmg = Js.Truthy(zone)
                && hit != null
                    ? sg.damage[zone].Value * PelletScale(hit.dist, sg.falloff, sg.farScale)
                    : 0;
                pellets.Add(new Pellet { dir = dir, hit = hit, dmg = dmg });
            }
            // The pull is judged on the suspect it hit hardest, or the one it was aimed at.
            var onSuspect = pellets.FindAll(p => p.hit?.kind == "driver");
            var main = ((new List<Pellet>(onSuspect).SortJs(
                (x, y) => y.dmg - x.dmg
            ).At(0) ?? pellets.Find(p => p.hit?.kind == "civilian")) ?? pellets.Find(
                p => p.hit?.kind == "world"
                && Js.Truthy(p.hit.part)
            )) ?? pellets[0];
            var si = main.hit?.kind == "driver" ? ((BodyHit)main.hit).si ?? 0 : Suspects.TargetSuspect(world);
            var pest = Combat.AtCritters(world, pellets.ConvertAll(p => p.hit));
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
                            gun = "shotgun",
                            critter = pest ? true : (bool?)null,
                            from = eye,
                            dir = main.dir,
                            justified = th.threat,
                            reason = th.reason,
                            state = world.driver.state,
                            hit = SharedHit(main.hit),
                            pellets = pellets.FindAll(p => p != main).ConvertAll(
                                p => new SimEventPellets { dir = p.dir, hit = SharedHit(p.hit) }
                            ),
                            si = Js.Truthy(si) ? si : (double?)null,
                        }
                    );
                }
            );
            // Each suspect hit takes all their pellets at once: the lighter ones as wounds, then the heaviest
            // decides how they react (stagger, drop the gun, fall), thrown back when it was close.
            var suspects = new List<double>(new JsSet<double>(onSuspect.ConvertAll(
                p => ((IDripTag)p.hit).si ?? 0
            ))).SortJs((x, y) => x - y);
            foreach (var k in suspects.Each())
            {
                var all = onSuspect.FindAll(p => (((IDripTag)p.hit).si ?? 0) == k);
                Suspects.AsSuspect(
                    world,
                    k,
                    () =>
                    {
                        var d = world.driver;
                        // Very close, enough of the pattern on a forearm or a lower leg takes it off. Those pellets
                        // are spent on the limb: losing it puts him down, it does not kill him by itself.
                        var hits = all.ConvertAll(p => (BodyHit)p.hit);
                        var off = Limbs.LimbFrom(hits, sg.limbRange);
                        var dir = new List<Pellet>(all).SortJs((x, y) => y.dmg - x.dmg)[0].dir;
                        if (off != null
                            && Limbs.TakeLimb(world, off.limb, off.part, hits.Find(h => h.part == off.part).p, dir))
                            foreach (var p in all) if (((IShape24)p.hit).part == off.part) p.dmg = 0;
                        var mine = new List<Pellet>(all).SortJs((x, y) => x.dmg - y.dmg);
                        var last = mine.Pop();
                        foreach (var p in mine.Each())
                        {
                            if (p.dmg <= 0) continue;
                            var h = (BodyHit)p.hit;
                            d.hp -= p.dmg;
                            d.wounded = true;
                            Bleed.NoteWound(d, h.zone, h.part, p.dmg);
                            if (h.zone == "leg") d.legHits += 1;
                        }
                        var h1 = (BodyHit)last.hit;
                        Combat.DamageDriver(
                            world,
                            h1.zone,
                            new DamageDriverHit {
                                part = h1.part,
                                dir = last.dir,
                                dmg = last.dmg,
                                weapon = h1.dist <= sg.falloff[1] ? "shotgun" : "pistol",
                            }
                        );
                    }
                );
            }
            // A bystander is hit once, by everything that reached them.
            var civs = new JsMap<string, Civs2>();
            foreach (var p in pellets)
            {
                if (p.hit?.kind != "civilian") continue;
                var c = civs.Get(((RayHit)p.hit).id) ?? new Civs2 {
                    zone = ((RayHit)p.hit).zone,
                    dmg = 0,
                    top = 0,
                    blow = new Blow { part = (double)p.hit.part, dir = p.dir },
                };
                c.dmg += p.dmg;
                if (p.dmg > c.top)
                {
                    c.top = p.dmg;
                    c.zone = ((RayHit)p.hit).zone;
                    c.blow = new Blow {
                        part = (double)p.hit.part,
                        dir = p.dir,
                        weapon = p.hit.dist <= sg.falloff[1] ? "shotgun" : "pistol",
                    };
                }
                civs.Set(((RayHit)p.hit).id, c);
            }
            foreach (var (id, c) in civs) Combat.HitCivilian(world, id, c.zone, c.dmg, "officer", "pistol", c.blow);
            // Crossfire: a partner or backup officer in the pattern takes one hit, however many pellets.
            var cops = new JsSet<string>(pellets.FlatMap(
                p => p.hit?.kind == "world"
                && ((RayHit2)p.hit).tag.Starts("officer:")
                    ? new List<string> { ((RayHit2)p.hit).tag }
                    : new List<string>()
            ));
            foreach (var p in pellets.Each()) if (p.hit != null) Combat.CritterShot(world, p.hit, "shotgun", p.dir);
            foreach (var tag in cops) Combat.PartnerHit(world, Js.Num(tag.Slice(8)), world.officers.IndexOf(o));
        }
    }
}
