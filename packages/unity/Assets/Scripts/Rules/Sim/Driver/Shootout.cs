// From packages/sim/src/driver/shootout.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Shoot
    {
        public List<double> hide;
        /// <summary>The shortest peek before a round: the wind-up in `tells.ts` (0.5 to 1.0 s, by temper) sets the real one.</summary>
        public double peekTell;
        public List<double> burst;
        public List<double> gap;
        public List<double> mags;
        public double magSize;
        public double reload;
        public List<double> nerve;
        /// <summary>Nerve lost when a friend goes down, when hit, when there are officers on two sides of him.</summary>
        public double friendDown;
        public double hit;
        public double flanked;
        /// <summary>How far apart two officers have to be, seen from him (radians), and how near.</summary>
        public double flankAngle;
        public double flankNear;
        public double coverRange;
        public double advanceAfter;
        /// <summary>Longest he leans out with nobody in sight (s).</summary>
        public double stale;
        /// <summary>Two of them don't share a corner (m).</summary>
        public double apart;
        public double run;
    }

    public sealed partial class Shooter
    {
        public string phase;
        public double until;
        public Vec3 cover;
        /// <summary>Where he steps out to fire from (beside the cover, toward the open side).</summary>
        public Vec3 peekAt;
        public double rounds;
        public double mags;
        public double left;
        public double nerve;
        public double hp;
        /// <summary>When the peek (the tell) started.</summary>
        public double peekT;
        public double friendsDown;
        /// <summary>How often he leaned out and saw nobody: after the second time he comes looking.</summary>
        public double? lost;
        /// <summary>He has seen that they are on two sides of him.</summary>
        public bool? flanked;
    }

    public sealed partial class ShooterOut
    {
        public List<double> pose;
        public double yaw;
        public bool? moved;
    }

    public static class DriverShootout
    {
        /// <summary>
        /// Plan 13 step 7: shootouts. On a call marked `shootout`, an armed suspect with a gun fights from
        /// cover instead of standing in the open: hide, peek (a visible lean, then a 0.5 to 1.0 s wind-up
        /// before every round: the tell), fire a few rounds, duck. Magazines run out; nerve breaks; one shooter at a time
        /// pushes up. That is what makes each one end differently.
        /// </summary>
        public static readonly Shoot SHOOT = new Shoot {
            hide = new List<double> { 1.5, 3 },
            peekTell = 0.5,
            burst = new List<double> { 2, 4 },
            gap = new List<double> { 0.25, 0.45 },
            mags = new List<double> { 2, 3 },
            magSize = 6,
            reload = 2.2,
            nerve = new List<double> { 55, 100 },
            friendDown = 35,
            hit = 25,
            flanked = 25,
            flankAngle = 0.9,
            flankNear = 16,
            coverRange = 16,
            advanceAfter = 3,
            stale = 4,
            apart = 1.1,
            run = 3.4,
        };

        /// <summary>Off the knee first, then he goes: legs that kneel take no steps, and he slid across the floor.</summary>
        internal const double UP = 0.76;

        internal static double Chase(World world, Vec3 to, double speed)
        {
            var d = world.driver;
            if ((d.blend.At(0) ?? 1) < UP) return V8.Atan2(to.x - d.pos.x, to.z - d.pos.z);
            return DriverActions.Chase(world, to, speed);
        }

        internal static readonly WeakMap<Level, List<Vec3>> covers = new WeakMap<Level, List<Vec3>>();

        /// <summary>Cover spots for a level: just outside the corners of anything chest-high or taller.</summary>
        public static List<Vec3> CoverPoints(Level level)
        {
            var hit = covers.Get(level);
            if (hit != null) return hit;
            var g = SharedInterior.LevelGeometry(level);
            var tops = Jump.SolidTops(level);
            var @out = new List<Vec3>();
            g.solids.ForAll(
                (s, i) =>
                {
                    if (tops[(int)i] < 1) return;
                    if (s.maxX - s.minX > 40 || s.maxZ - s.minZ > 40) return;
                    var m = 0.55;
                    // Only what is beside it can be on one of its corners: a big map has thousands of others.
                    var near = g.solids.FindAll(
                        o => s.maxX + 0.9 > o.minX
                        && s.minX - 0.9 < o.maxX
                        && s.maxZ + 0.9 > o.minZ
                        && s.minZ - 0.9 < o.maxZ
                    );
                    foreach (var item in new List<List<double>> {
                        new List<double> { s.minX - m, s.minZ - m },
                        new List<double> { s.maxX + m, s.minZ - m },
                        new List<double> { s.minX - m, s.maxZ + m },
                        new List<double> { s.maxX + m, s.maxZ + m },
                        new List<double> { (s.minX + s.maxX) / 2, s.minZ - m },
                        new List<double> { (s.minX + s.maxX) / 2, s.maxZ + m },
                        new List<double> { s.minX - m, (s.minZ + s.maxZ) / 2 },
                        new List<double> { s.maxX + m, (s.minZ + s.maxZ) / 2 },
                    })
                    {
                        var x = item[0];
                        var z = item[1];
                        var inside = near.Exists(
                            o => x > o.minX - 0.3
                            && x < o.maxX + 0.3
                            && z > o.minZ - 0.3
                            && z < o.maxZ + 0.3
                        );
                        if (!inside) @out.Add(new Vec3 { x = x, y = 0, z = z });
                    }
                }
            );
            covers.Set(level, @out);
            return @out;
        }

        /// <summary>True when a spot is hidden from the officer.</summary>
        internal static bool Hidden(World world, Vec3 p)
        {
            return !Raycast.LineOfSight(
                world,
                Raycast.Above(world, p, SkeletonRules.CHEST_Y),
                Player.EyeOf(world.officer)
            );
        }

        /// <summary>The nearest hidden spot, optionally closer to the officer than `closerThan`.</summary>
        internal static Vec3 PickCover(World world, Vec3 from, double? closerThanGiven = null)
        {
            double closerThan = closerThanGiven ?? double.PositiveInfinity;
            var o = world.officer.pos;
            // One man to a corner: two behind the same car would stand in each other.
            var taken = Suspects.AllSuspects(world).FlatMap(
                x => x != world.driver
                && x.shooter?.cover != null
                && x.state == "armed"
                    ? new List<Vec3> { x.shooter.cover, x.pos }
                    : new List<Vec3>()
            );
            Vec3 best = null;
            var bestD = double.PositiveInfinity;
            foreach (var c in CoverPoints(world.level))
            {
                var d = SharedMath.Dist2d(c, from);
                if (d > SHOOT.coverRange) continue;
                var toOfficer = SharedMath.Dist2d(c, o);
                if (toOfficer < 4 || toOfficer >= closerThan) continue;
                if (d >= bestD || taken.Exists(p => SharedMath.Dist2d(p, c) < SHOOT.apart) || !Hidden(world, c))
                    continue;
                best = c;
                bestD = d;
            }
            return best;
        }

        /// <summary>A spot beside the cover he can see the officer from (the peek).</summary>
        internal static Vec3 PickPeek(World world, Vec3 c)
        {
            var o = world.officer.pos;
            var ax = o.x - c.x;
            var az = o.z - c.z;
            var l = Js.Or(V8.Hypot(ax, az), 1);
            // Sideways first (lean round the corner), then a half step toward him.
            foreach (var s in new List<double> { 0.8, -0.8, 1.2, -1.2 })
            {
                var p = new Vec3 { x = c.x + -az / l * s, y = 0, z = c.z + ax / l * s };
                if (!Hidden(world, p)) return p;
            }
            var p1 = new Vec3 { x = c.x + ax / l * 0.7, y = 0, z = c.z + az / l * 0.7 };
            return Hidden(world, p1) ? null : p1;
        }

        internal static double Rr(World w, List<double> pair) => w.rng.Range(pair[0], pair[1]);

        /// <summary>
        /// A shooter's style (the cartel call gives each suspect his own): the default hides and peeks; a
        /// `rusher` charges across the open and fires from his feet, reloading where he stands; a `holdout`
        /// digs in behind one piece of cover with extra magazines and never moves up.
        /// </summary>
        public static string StyleOf(World world, Driver d)
        {
            return d.extra != null ? d.extra.style : world.incident.roles.driver.style;
        }

        /// <summary>How close a rusher gets before he stops to fire.</summary>
        internal const double RUSH_STOP = 7;

        internal static readonly List<string> RUSH_LINES = new List<string> {
            "I don't do cover! Cover is for interns!",
            "Here I come, officer!",
            "Stand still!",
        };

        internal static readonly List<string> HOLD_LINES = new List<string> {
            "I'm not moving! This is my spot!",
            "Come and get me!",
            "I got all night!",
        };

        public static Shooter ShooterOf(World world, Driver d)
        {
            if (d.shooter == null)
            {
                d.shooter = new Shooter {
                    phase = "toCover",
                    until = 0,
                    cover = null,
                    peekAt = null,
                    rounds = SHOOT.magSize,
                    mags = Js.Round(Rr(world, SHOOT.mags)),
                    left = 0,
                    nerve = Rr(world, SHOOT.nerve),
                    hp = d.hp,
                    peekT = 0,
                    friendsDown = 0,
                };
                var style = StyleOf(world, d);
                if (style == "holdout")
                {
                    d.shooter.mags += 2;
                    d.shooter.nerve += 30;
                }
                else if (style == "rusher")
                {
                    d.shooter.mags += 1;
                    d.shooter.nerve += 40;
                    d.shooter.phase = "advance";
                }
                DriverActions.DriverSay(
                    world,
                    world.rng.Pick(
                        style == "rusher"
                            ? RUSH_LINES
                            : style == "holdout"
                                ? HOLD_LINES
                                : new List<string> {
                                    "Cover! Get to cover!",
                                    "He's a cop! Light him up!",
                                    "Nobody move!",
                                }
                    ),
                    true
                );
            }
            return d.shooter;
        }

        /// <summary>How many of the call's suspects are down (for nerve).</summary>
        internal static double DownCount(World world)
        {
            var all = new List<Driver> { world.driver, Js.Spread(world.extras) };
            return all.FindAll(x => x.state == "down" || x.state == "cuffed").Count;
        }

        /// <summary>Two officers who can both see him, from different sides: that is what splitting up is for.</summary>
        internal static bool Flanked(World world, Driver d)
        {
            if (world.officers.Count < 2) return false;
            var at = CrewRules.OnDuty(world).FlatMap(
                o => SharedMath.Dist2d(o.pos, d.pos) < SHOOT.flankNear
                && Raycast.LineOfSight(world, Raycast.Above(world, d.pos, SkeletonRules.CHEST_Y), Player.EyeOf(o))
                    ? new List<double> { V8.Atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z) }
                    : new List<double>()
            );
            return at.Exists(a => at.Exists(b => Math.Abs(V8.Atan2(V8.Sin(a - b), V8.Cos(a - b))) > SHOOT.flankAngle));
        }

        /// <summary>
        /// One tick of a shooter in the 'armed' state with a gun. `fire` shoots one round at the officer.
        /// Returns null when he gives up the fight this tick (the caller lets the normal state run).
        /// </summary>
        public static ShooterOut ShooterTick(World world, double faceYaw, Action<World> fire)
        {
            var d = world.driver;
            var s = ShooterOf(world, d);
            var o = world.officer;
            // Nerve.
            if (d.hp < s.hp)
            {
                s.nerve -= SHOOT.hit;
                s.hp = d.hp;
                DriverActions.DriverSay(world, world.rng.Pick(DriverYelps.SHOOTER_HIT), true);
            }
            var down = DownCount(world);
            if (down > s.friendsDown)
            {
                s.nerve -= SHOOT.friendDown * (down - s.friendsDown);
                s.friendsDown = down;
                DriverActions.DriverSay(world, "Man down! This ain't worth it!", true);
            }
            if (s.flanked != true && Flanked(world, d))
            {
                s.flanked = true;
                s.nerve -= SHOOT.flanked;
                DriverActions.DriverSay(world, world.rng.Pick(DriverYelps.SHOOTER_FLANKED), true);
            }
            if (s.nerve <= 0)
            {
                DriverActions.DriverSay(
                    world,
                    world.rng.Pick(new List<string> { "I'm done! I'm done!", "Don't shoot! I give up!" }),
                    true
                );
                DriverActions.DropGun(world);
                d.shooter = null;
                d.compliance = Math.Max(d.compliance, 80);
                d.intent = "comply";
                DriverActions.SetState(world, "hands_up");
                world.events.Add(new SimEvent { t = world.t, type = "shooter", phase = "surrender" });
                return null;
            }
            var t = world.t;
            var style = StyleOf(world, d);
            if (style == "rusher" && (s.phase == "toCover" || s.phase == "advance" || s.phase == "inCover"))
                return RushTick(world, s, faceYaw);
            switch (s.phase)
            {
                case "toCover":
                case "advance":
                {
                    if ((s.lost ?? 0) > 1 && !(world.si == 0 && BankCrew.Active(world)))
                    {
                        // Nobody comes to him, so he goes to them: right up to where they are.
                        if (o.alive
                            && !Raycast.LineOfSight(
                                world,
                                Raycast.Above(world, d.pos, SkeletonRules.CHEST_Y),
                                Player.EyeOf(o)
                            ))
                            return new ShooterOut {
                                pose = SkeletonRules.POSES["run"],
                                yaw = Chase(world, o.pos, SHOOT.run),
                                moved = true,
                            };
                        s.lost = null;
                        // He fights from here, unless one of the others is already standing on the spot.
                        var crowded = Suspects.AllSuspects(world).Exists(
                            x => x != d
                            && x.gunOut
                            && SharedMath.Dist2d(x.pos, d.pos) < SHOOT.apart
                        );
                        s.cover = crowded ? null : new Vec3(d.pos);
                    }
                    s.cover ??= PickCover(
                        world,
                        d.pos,
                        s.phase == "advance" ? SharedMath.Dist2d(d.pos, o.pos) - 2 : double.PositiveInfinity
                    );
                    if (s.cover == null)
                    {
                        // Nowhere to hide: stand and fight in the open (the old behaviour, with the same tell).
                        s.cover = new Vec3(d.pos);
                    }
                    if (SharedMath.Dist2d(d.pos, s.cover) > 0.35)
                    {
                        return new ShooterOut {
                            pose = SkeletonRules.POSES["run"],
                            yaw = Chase(world, s.cover, SHOOT.run),
                            moved = true,
                        };
                    }
                    s.phase = "inCover";
                    s.until = t + Rr(world, SHOOT.hide);
                    world.events.Add(new SimEvent { t = t, type = "shooter", phase = "inCover" });
                    return new ShooterOut { pose = SkeletonRules.POSES["kneel"], yaw = faceYaw };
                }
                case "inCover":
                {
                    if (s.rounds <= 0)
                    {
                        if (s.mags <= 0) return OutOfAmmo(world, s, faceYaw);
                        s.phase = "reloading";
                        s.until = t + SHOOT.reload;
                        DriverActions.DriverSay(
                            world,
                            world.rng.Pick(new List<string> { "Reloading!", "Cover me!" }),
                            true
                        );
                        world.events.Add(new SimEvent { t = t, type = "shooter", phase = "reloading" });
                        return new ShooterOut { pose = SkeletonRules.POSES["kneel"], yaw = faceYaw };
                    }
                    // The push: one shooter at a time moves up while the officer is busy or out of sight.
                    var busy = o.reloadUntil > t || !Raycast.LineOfSight(
                        world,
                        Raycast.Above(world, d.pos, SkeletonRules.CHEST_Y),
                        Player.EyeOf(o)
                    );
                    if (t >= s.until
                        && !(world.si == 0 && BankCrew.Active(world))
                        && MayAdvance(world, d)
                        && busy
                        && (SharedMath.Dist2d(d.pos, o.pos) > 7
                        || (s.lost ?? 0) > 1)
                        && world.rng.Next() < 0.35)
                    {
                        s.phase = "advance";
                        s.cover = null;
                        DriverActions.DriverSay(
                            world,
                            world.rng.Pick(new List<string> { "Moving up!", "Flank him!" }),
                            true
                        );
                        return new ShooterOut { pose = SkeletonRules.POSES["run"], yaw = faceYaw };
                    }
                    if (t < s.until) return new ShooterOut { pose = SkeletonRules.POSES["kneel"], yaw = faceYaw };
                    s.peekAt = PickPeek(world, s.cover) ?? new Vec3(s.cover);
                    s.phase = "peek";
                    s.peekT = t;
                    s.left = Js.Round(Rr(world, SHOOT.burst));
                    world.events.Add(new SimEvent { t = t, type = "shooter", phase = "peek" });
                    return new ShooterOut { pose = SkeletonRules.POSES["aim"], yaw = faceYaw };
                }
                case "peek":
                {
                    // He can't get to that spot, or there is nobody to see from it: he doesn't stand there for good.
                    if (t - s.peekT > SHOOT.stale
                        && d.burst == null
                        && (SharedMath.Dist2d(d.pos, s.peekAt) > 0.2
                        || !Raycast.LineOfSight(
                            world,
                            Raycast.Above(world, d.pos, SkeletonRules.CHEST_Y),
                            Player.EyeOf(o)
                        )))
                    {
                        s.phase = "inCover";
                        s.cover = new Vec3(d.pos);
                        s.until = t;
                        s.lost = (s.lost ?? 0) + 1;
                        return new ShooterOut { pose = SkeletonRules.POSES["kneel"], yaw = faceYaw };
                    }
                    if (SharedMath.Dist2d(d.pos, s.peekAt) > 0.2)
                    {
                        Chase(world, s.peekAt, 2.2);
                        return new ShooterOut { pose = SkeletonRules.POSES["aim"], yaw = faceYaw, moved = true };
                    }
                    d.fireCd -= Types.DT;
                    // The tell (plan 16 N3): aimed and visible for 0.5 to 1.0 s before every round, bursts included.
                    if (o.alive
                        && d.flinch <= 0
                        && s.rounds > 0
                        && Tells.WindupReady(world, d, "fire", Tells.WindupSeconds(d), d.fireCd))
                    {
                        double n = world.events.Count;
                        fire(world);
                        // Tag his rounds with which suspect fired them (a shootout has several).
                        for (double i = n; i < world.events.Count; i++)
                        {
                            var e = world.events[(int)i];
                            if (e.type == "shot" && Js.Truthy(world.si)) e.si = world.si;
                        }
                        s.rounds--;
                        // One blast or one long burst says what a pistol needs a few rounds for.
                        s.left -= Js.Truthy(d.big) ? 2 : 1;
                        d.fireCd = Rr(world, SHOOT.gap) + (Js.Truthy(d.big) ? 0.4 : 0);
                    }
                    if (d.burst == null && (s.left <= 0 || s.rounds <= 0 || d.flinch > 0.25))
                    {
                        // A rusher doesn't duck: he keeps coming.
                        s.phase = style == "rusher" ? "advance" : "toCover";
                        world.events.Add(new SimEvent { t = t, type = "shooter", phase = "duck" });
                    }
                    return new ShooterOut { pose = SkeletonRules.POSES["aim"], yaw = faceYaw };
                }
                case "reloading":
                    if (t >= s.until)
                    {
                        s.mags--;
                        s.rounds = SHOOT.magSize;
                        s.phase = "inCover";
                        s.until = t + 0.4;
                    }
                    return new ShooterOut { pose = SkeletonRules.POSES["kneel"], yaw = faceYaw };
            }
            return null;
        }

        /// <summary>A rusher: closes in across the open, stops a few metres off to fire, reloads where he stands.</summary>
        internal static ShooterOut RushTick(World world, Shooter s, double faceYaw)
        {
            var d = world.driver;
            var o = world.officer;
            var t = world.t;
            if (s.rounds <= 0)
            {
                if (s.mags <= 0) return OutOfAmmo(world, s, faceYaw);
                s.phase = "reloading";
                s.until = t + SHOOT.reload;
                DriverActions.DriverSay(
                    world,
                    world.rng.Pick(new List<string> { "Reloading! Nobody look!", "Hold on, hold on!" }),
                    true
                );
                world.events.Add(new SimEvent { t = t, type = "shooter", phase = "reloading" });
                return new ShooterOut { pose = SkeletonRules.POSES["aim"], yaw = faceYaw };
            }
            var gap = SharedMath.Dist2d(d.pos, o.pos);
            var seen = Raycast.LineOfSight(world, Raycast.Above(world, d.pos, SkeletonRules.CHEST_Y), Player.EyeOf(o));
            if (gap > RUSH_STOP || !seen)
            {
                var destination = o.pos;
                if (!seen && world.si == 1 && BankCrew.Active(world))
                {
                    // Only close on a reported entrance. Never chase a hidden player across the map.
                    if (BankCrew.Contact(world, out var entry) < 0 || SharedMath.Dist2d(d.pos, entry) < 0.8)
                        return new ShooterOut { pose = SkeletonRules.POSES["aim"], yaw = d.yaw };
                    destination = entry;
                }
                if (s.phase != "advance")
                {
                    s.phase = "advance";
                    if (world.rng.Next() < 0.5) DriverActions.DriverSay(world, world.rng.Pick(RUSH_LINES), true);
                }
                return new ShooterOut {
                    pose = SkeletonRules.POSES["run"],
                    yaw = Chase(world, destination, SHOOT.run * 1.1),
                    moved = true,
                };
            }
            s.peekAt = new Vec3(d.pos);
            s.cover = new Vec3(d.pos);
            s.phase = "peek";
            s.peekT = t;
            s.left = Js.Round(Rr(world, SHOOT.burst));
            world.events.Add(new SimEvent { t = t, type = "shooter", phase = "peek" });
            return new ShooterOut { pose = SkeletonRules.POSES["aim"], yaw = faceYaw };
        }

        /// <summary>Dry: surrender, run or charge, by nerve.</summary>
        internal static ShooterOut OutOfAmmo(World world, Shooter s, double faceYaw)
        {
            var d = world.driver;
            d.shooter = null;
            if (s.nerve < 40)
            {
                DriverActions.DriverSay(world, "I'm out! Don't shoot!", true);
                DriverActions.DropGun(world);
                d.compliance = Math.Max(d.compliance, 80);
                d.intent = "comply";
                DriverActions.SetState(world, "hands_up");
                world.events.Add(new SimEvent { t = world.t, type = "shooter", phase = "surrender" });
            }
            else if (s.nerve < 70)
            {
                DriverActions.DriverSay(world, "I'm out! I'm out of here!", true);
                DriverActions.DropGun(world);
                d.intent = "flee";
                DriverActions.SetState(world, "flee");
                world.events.Add(new SimEvent { t = world.t, type = "flee" });
                world.events.Add(new SimEvent { t = world.t, type = "shooter", phase = "flee" });
            }
            else
            {
                DriverActions.DriverSay(world, "Screw it! Come here!", true);
                DriverActions.DropGun(world);
                d.intent = "fight";
                d.mood.anger = Math.Max(d.mood.anger, 90);
                DriverActions.SetState(world, "standing");
                world.events.Add(new SimEvent { t = world.t, type = "shooter", phase = "charge" });
            }
            return null;
        }

        /// <summary>Only one shooter holds the "may advance" token: the first one in cover.</summary>
        internal static bool MayAdvance(World world, Driver d)
        {
            var all = new List<Driver> { world.driver, Js.Spread(world.extras) };
            if (StyleOf(world, d) == "holdout") return false;
            var holder = all.Find(
                x => x.shooter != null
                && x.state == "armed"
                && x.shooter.phase != "peek"
                && !Js.Truthy(x.extra?.style)
            );
            return holder == null || holder == d || holder.shooter?.phase == "advance";
        }

        /// <summary>The gun is in his hand and he means it. The first round still waits for the tell.</summary>
        public static void Drawn(World world, Driver d, double i)
        {
            d.toldAt = world.t;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "reveal",
                    item = "gun",
                    si = i > 0 || Js.Truthy(world.si) ? i : (double?)null,
                }
            );
            // The one he has been holding all along is that same gun, not a second one.
            var big = BigOf(d.stage?.hold) ?? d.extra?.gun;
            if (Js.Truthy(big)) d.big = big;
            StageRules.EndDoing(world, d, false);
            if (d.stage != null) d.stage.hold = null;
            d.gunOut = true;
            d.state = "armed";
            d.t = 0;
            d.beatDone = true;
            d.fireCd = d.firstShot;
        }

        /// <summary>Holding a gun that everybody can see, without having aimed it at anyone yet (the stage's `hold`).</summary>
        public static bool HoldsGun(Driver d) => d.stage?.hold == "pistol" || Js.Truthy(BigOf(d.stage?.hold));

        /// <summary>The long gun a held thing is, if it is one.</summary>
        internal static string BigOf(string hold) => SharedSchemas.BIG_GUNS.Find(g => g == hold);

        /// <summary>A shootout call opens hot: every suspect who means to fight already has his gun out.</summary>
        public static void StartShootout(World world)
        {
            if (!Js.Same(world.incident.shootout, true) || world.opts.rideAlong == true) return;
            new List<Driver> { world.driver, Js.Spread(world.extras) }.ForAll(
                (d, i) =>
                {
                    if (d.intent != "fight") return;
                    Drawn(world, d, i);
                    d.exitAt = 0;
                }
            );
        }

        /// <summary>Everyone still on his feet who came to fight goes for it now (a call whose shootout comes `later`).</summary>
        public static void BreakOut(World world)
        {
            if (!Js.Truthy(world.incident.shootout) || world.opts.rideAlong == true) return;
            // It can be an extra's turn, and then `world.driver` is him.
            Suspects.AllSuspects(world).ForAll(
                (d, i) =>
                {
                    if (d.intent != "fight" || d.state != "standing" || d.beatDone || d.hp <= 0 || d.ragdoll != null)
                        return;
                    if (d.extra?.unarmed == true) return;
                    Drawn(world, d, i);
                }
            );
        }

        /// <summary>Once a tick on such a call: one gun out, or one round fired by anybody, and it is on.</summary>
        public static void UpdateBreakOut(World world)
        {
            if (!Js.Same(world.incident.shootout, "later")) return;
            var on = new List<Driver> { world.driver, Js.Spread(world.extras) }.Exists(d => d.gunOut);
            for (int i = world.events.Count - 1; !on
            && i >= 0
            && world.events[i].t >= world.t - Types.DT / 2; i--)
                on = world.events[i].type == "shot";
            if (on) BreakOut(world);
        }
    }
}
