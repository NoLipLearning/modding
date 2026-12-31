// From packages/sim/src/driver/wildcards.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Wildcard
    {
        public string id;
        /// <summary>When the tell started (-1: not yet).</summary>
        public double tellAt;
        /// <summary>When it fired (-1: not yet).</summary>
        public double firedAt;
        /// <summary>Seconds the officer has been looking away from him.</summary>
        public double away;
        /// <summary>secondGun: found in a search.</summary>
        public bool? found;
        /// <summary>tough: the free taser shrug has been decided.</summary>
        public bool? shrugRolled;
        /// <summary>friend: which bystander; runsForWeapon: where the bat lies (taken once he has it).</summary>
        public string civ;
        public Vec3 at;
        public bool? taken;
    }

    public sealed partial class Wild
    {
        public double chance;
        public double tell;
        public double near;
        public double away;
        /// <summary>Further than this counts as unwatched too (secondGun).</summary>
        public double far;
        public double toughArmor;
        public double shrug;
        /// <summary>friend: how fast he edges in (m/s), and how close behind you he jumps in.</summary>
        public double creep;
        public double jump;
        /// <summary>runsForWeapon: how far off the bat lies, and the officer standing this close to it guards it.</summary>
        public double batAt;
        public double guard;
    }

    public static class DriverWildcards
    {
        /// <summary>What a bystander shouts before creeping up behind the officer.</summary>
        public const string FRIEND_LINE = "That's my friend! Back off!";

        public static readonly Wild WILD = new Wild {
            chance = 0.3,
            tell = 3,
            near = 2,
            away = 1.5,
            far = 9,
            toughArmor = 2.5,
            shrug = 0.5,
            creep = 0.8,
            jump = 1.3,
            batAt = 5,
            guard = 1.4,
        };

        public static readonly Table<string> WILDCARD_TEXT = new Table<string> {
            ["fakeQuit"] = "He looked like he gave up, but one hand never came all the way up.",
            ["secondGun"] = "He had a second gun in an ankle holster.",
            ["tough"] = "He shrugged off hits that would drop most people.",
            ["playsDead"] = "He played dead. His chest never stopped moving.",
            ["friend"] = "His friend kept creeping up behind the officer.",
            ["runsForWeapon"] = "He kept looking at a bat on the ground.",
        };

        /// <summary>Someone who could turn out to be his friend: not a person with a part of their own in this call.</summary>
        internal static Civilian Stranger(World w) => w.civilians.Find(c => w.incident.stage?.people?[c.id] == null);

        /// <summary>Rolls this call's wildcard (own dice: other rolls are unchanged).</summary>
        public static void RollWildcard(World world)
        {
            var o = world.opts;
            if (!Js.Same(o.twists, "random") || o.rideAlong == true || o.horde == true) return;
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0x27d4eb2f), 0));
            if (rng.Next() >= WILD.chance) return;
            var intent = world.driver.intent;
            var crowd = Stranger(world) != null;
            var pool = intent == "fight"
                ? new List<string> {
                    "tough",
                    "fakeQuit",
                    "secondGun",
                    "playsDead",
                    "runsForWeapon",
                    Js.Spread(crowd ? new List<string> { "friend" } : new List<string>()),
                }
                : intent == "flee" ? new List<string> { "fakeQuit", "secondGun", "playsDead" } : new List<string>();
            if (pool.Count == 0) return;
            SetWildcard(world, pool[(int)Math.Floor(rng.Next() * pool.Count)]);
        }

        /// <summary>Sets a wildcard up (tests and the dev menu pin one).</summary>
        public static void SetWildcard(World world, string id)
        {
            world.wildcard = new Wildcard { id = id, tellAt = -1, firedAt = -1, away = 0 };
            if (id == "friend") world.wildcard.civ = Stranger(world)?.id;
        }

        /// <summary>True while he lies there faking it (he can be cuffed like this).</summary>
        public static bool PlayingDead(World w) =>
            w.wildcard?.id == "playsDead"
            && w.wildcard.tellAt >= 0
            && w.wildcard.firedAt < 0
            && w.driver.state == "down";

        /// <summary>combat.ts, on a hit that would knock him over: he drops "dead" instead (once).</summary>
        public static bool FakeDown(World world, Vec3 pos)
        {
            var wc = world.wildcard;
            if (wc == null || wc.id != "playsDead" || wc.tellAt >= 0 || Js.Truthy(world.si)) return false;
            var d = world.driver;
            d.phoneOut = false;
            DriverActions.SetState(world, "down");
            wc.tellAt = world.t;
            world.events.Add(Tag(world, "tell"));
            world.events.Add(
                new SimEvent { t = world.t, type = "down", pos = pos, dead = false, ragdoll = false, bleed = 0 }
            );
            return true;
        }

        internal static SimEvent Tag(World w, string phase) =>
            new SimEvent { t = w.t, type = "wildcard", id = w.wildcard.id, phase = phase };

        internal static void StartTell(World world, string line)
        {
            var wc = world.wildcard;
            wc.tellAt = world.t;
            world.events.Add(Tag(world, "tell"));
            DriverActions.DriverSay(world, line, true);
        }

        /// <summary>True once the tell has run long enough that the wildcard may fire.</summary>
        internal static bool Ripe(World w) => w.wildcard.tellAt >= 0 && w.t - w.wildcard.tellAt >= WILD.tell;

        /// <summary>Per tick, for the main suspect (after the twists).</summary>
        public static void UpdateWildcard(World world, double dt)
        {
            var wc = world.wildcard;
            if (wc == null || wc.firedAt >= 0 || Js.Truthy(world.si)) return;
            var d = world.driver;
            var o = world.officer;
            if (wc.id == "playsDead")
            {
                PlaysDead(world, dt);
                return;
            }
            if (wc.id == "friend")
            {
                Friend(world, dt);
                return;
            }
            if (wc.id == "runsForWeapon")
            {
                RunsForWeapon(world);
                return;
            }
            if (d.ragdolled || d.state == "down") return;
            // Is the officer watching him? (inside about 50 degrees of where he looks)
            var ang = V8.Atan2(-(d.pos.x - o.pos.x), -(d.pos.z - o.pos.z));
            var off = Math.Abs(V8.Atan2(V8.Sin(ang - o.yaw), V8.Cos(ang - o.yaw)));
            var dist = SharedMath.Dist2d(o.pos, d.pos);
            wc.away = off > 0.9 || dist > WILD.far ? wc.away + dt : 0;

            if (wc.id == "fakeQuit")
            {
                var giving = d.state == "hands_up"
                || d.state == "kneeling";
                if (wc.tellAt < 0)
                {
                    if (giving)
                        StartTell(
                            world,
                            world.rng.Pick(new List<string> { "Okay, okay...", "Fine. You got me.", "Easy, easy..." })
                        );
                    return;
                }
                if (!giving) return;
                // The tell, held the whole time: the left hand stays low at his waist, and he keeps glancing away.
                var p = d.pose.Slice();
                p.Put(6, 0.1);
                p.Put(7, 0.25);
                p.Put(8, -0.6);
                p.Put(5, (p.At(5) ?? 0) + V8.Sin(world.t * 1.7) * 0.7);
                d.pose = p;
                if (Ripe(world) && (dist < WILD.near && o.weapon == 0 || wc.away > WILD.away))
                {
                    Fire(world);
                    d.reachGun = true;
                    d.beatDone = true;
                    DriverActions.SetState(world, "reaching");
                    world.events.Add(new SimEvent { t = world.t, type = "reach" });
                    DriverActions.DriverSay(world, "Psych!", true);
                }
                return;
            }

            if (wc.id == "secondGun")
            {
                if (wc.tellAt < 0)
                {
                    // The tell starts once he has dropped his first weapon on order.
                    if (world.events.Exists(e => e.type == "drop" && !Js.Truthy(e.si)))
                        StartTell(world, world.rng.Pick(new List<string> { "That's all I got!", "See? I'm unarmed!" }));
                    return;
                }
                if (world.proc.searchedAt > wc.tellAt)
                {
                    wc.found = true;
                    wc.firedAt = world.t;
                    world.events.Add(Tag(world, "countered"));
                    return;
                }
                var can = d.state == "kneeling"
                || d.state == "standing"
                || d.state == "prone";
                if (can && Ripe(world) && wc.away > WILD.away)
                {
                    Fire(world);
                    d.reachGun = true;
                    d.beatDone = true;
                    DriverActions.SetState(world, "reaching");
                    world.events.Add(new SimEvent { t = world.t, type = "reach" });
                    DriverActions.DriverSay(world, "Backup piece, baby!", true);
                }
                return;
            }

            // tough: the tell is the first time he squares up out of the car.
            if (wc.tellAt < 0 && d.state == "standing")
            {
                StartTell(
                    world,
                    world.rng.Pick(
                        new List<string> { "I don't feel pain!", "Hit me! I dare you!", "I eat tasers for breakfast!" }
                    )
                );
                DriverMood.Bump(world, "anger", 20);
            }
        }

        /// <summary>Is the officer looking toward this spot (inside about 50 degrees)?</summary>
        internal static bool Watching(World world, XZ at)
        {
            var o = world.officer;
            var ang = V8.Atan2(-(at.x - o.pos.x), -(at.z - o.pos.z));
            return Math.Abs(V8.Atan2(V8.Sin(ang - o.yaw), V8.Cos(ang - o.yaw))) <= 0.9;
        }

        internal static void PlaysDead(World world, double dt)
        {
            var wc = world.wildcard;
            var d = world.driver;
            if (wc.tellAt < 0) return;
            if (d.state == "cuffed")
            {
                wc.firedAt = world.t;
                world.events.Add(Tag(world, "countered"));
                DriverActions.DriverSay(world, "Ow. Okay. I was resting.", true);
                return;
            }
            if (d.state != "down") return;
            // The tell: his chest keeps rising and falling (the client draws it), and no pool grows.
            d.bleed = 0;
            var p = d.pose.Slice();
            p.Put(2, (p.At(2) ?? 0) + V8.Sin(world.t * 2.6) * 0.09);
            d.pose = p;
            d.hp += dt * 0.8;
            var o = world.officer;
            wc.away = !Watching(world, d.pos) || SharedMath.Dist2d(o.pos, d.pos) > WILD.far ? wc.away + dt : 0;
            if (Ripe(world) && wc.away > WILD.away)
            {
                Fire(world);
                d.reachGun = true;
                d.beatDone = true;
                DriverActions.SetState(world, "reaching");
                world.events.Add(new SimEvent { t = world.t, type = "reach" });
                DriverActions.DriverSay(world, "Surprise, I'm alive!", true);
            }
        }

        internal static Civilian FriendOf(World w) => w.civilians.Find(c => c.id == w.wildcard.civ);

        internal static void Friend(World world, double dt)
        {
            var wc = world.wildcard;
            var c = FriendOf(world);
            var d = world.driver;
            if (c == null || c.state == "down" || c.state == "gone" || c.fighter != null) return;
            if (d.state == "cuffed" || d.state == "down") return;
            var o = world.officer;
            if (wc.tellAt < 0)
            {
                // Starts once the officer is out working his buddy.
                if (o.seated != true && SharedMath.Dist2d(o.pos, d.pos) < 8)
                {
                    wc.tellAt = world.t;
                    world.events.Add(Tag(world, "tell"));
                    CiviliansAi.CivSay(world, c, FRIEND_LINE, true);
                }
                return;
            }
            // An order given while looking at him sends him back.
            var ordered = false;
            for (int i = world.events.Count - 1; i >= 0
            && world.events[i].t > world.t - 0.05; i--)
                if (world.events[i].type == "cmd") ordered = true;
            if (ordered && Watching(world, c.pos) && SharedMath.Dist2d(o.pos, c.pos) < 10)
            {
                wc.firedAt = world.t;
                world.events.Add(Tag(world, "countered"));
                c.goal = null;
                c.path = new List<Vec3>();
                return;
            }
            // Edge toward a spot just behind the officer.
            var bx = o.pos.x + V8.Sin(o.yaw) * 1.1;
            var bz = o.pos.z + V8.Cos(o.yaw) * 1.1;
            var dx = bx - c.pos.x;
            var dz = bz - c.pos.z;
            var dl = V8.Hypot(dx, dz);
            if (dl > 0.2)
            {
                var next = new Vec3 {
                    x = c.pos.x + dx / dl * WILD.creep * dt,
                    y = c.pos.y,
                    z = c.pos.z + dz / dl * WILD.creep * dt,
                };
                if (Nav.Walkable(world.level, c.pos, next)) c.pos = next;
                c.yaw = V8.Atan2(-dx, -dz);
                c.goal = null;
                c.path = new List<Vec3>();
            }
            if (Ripe(world) && SharedMath.Dist2d(c.pos, o.pos) < WILD.jump && !Watching(world, c.pos))
            {
                Fire(world);
                JoinFight(world, c);
            }
        }

        internal static void RunsForWeapon(World world)
        {
            var wc = world.wildcard;
            var d = world.driver;
            var o = world.officer;
            if (wc.tellAt < 0)
            {
                if (d.state != "standing" || SharedMath.Dist2d(o.pos, d.pos) > 9) return;
                // The bat lies off to his side, away from the officer, on open ground.
                var ax = d.pos.x - o.pos.x;
                var az = d.pos.z - o.pos.z;
                var al = Js.Or(V8.Hypot(ax, az), 1);
                foreach (var s in new List<double> { 1, -1 })
                {
                    var at = new Vec3 {
                        x = d.pos.x + ax / al * 2 + -az / al * s * WILD.batAt,
                        y = 0,
                        z = d.pos.z + az / al * 2 + ax / al * s * WILD.batAt,
                    };
                    if (!Nav.Walkable(world.level, d.pos, at)) continue;
                    wc.at = at;
                    wc.tellAt = world.t;
                    world.events.Add(Tag(world, "tell"));
                    return;
                }
                return;
            }
            var at1 = wc.at;
            var down = d.state == "prone" || d.state == "cuffed" || d.state == "down" || d.state == "tased";
            if (wc.firedAt < 0)
            {
                if (down || SharedMath.Dist2d(o.pos, at1) < WILD.guard)
                {
                    wc.firedAt = world.t;
                    wc.taken = SharedMath.Dist2d(o.pos, at1) < WILD.guard;
                    world.events.Add(Tag(world, "countered"));
                    return;
                }
                // The tell: two long looks at the bat (head turned to it), then the bolt.
                var k = world.t - wc.tellAt;
                if (k > 0.5 && k < 1.2 || k > 1.9 && k < 2.6)
                {
                    var p = d.pose.Slice();
                    var ang = V8.Atan2(-(at1.x - d.pos.x), -(at1.z - d.pos.z));
                    p.Put(5, V8.Atan2(V8.Sin(ang - d.yaw), V8.Cos(ang - d.yaw)));
                    d.pose = p;
                }
                if (Ripe(world) && (d.state == "standing" || d.state == "hands_up"))
                {
                    Fire(world);
                    d.dashTo = at1;
                    d.beatDone = true;
                    DriverActions.SetState(world, "flee");
                    DriverActions.DriverSay(world, "Batter up!", true);
                }
                return;
            }
        }

        /// <summary>After the bolt: he picks the bat up and comes swinging, unless he is stopped first.</summary>
        public static void DashArrive(World world)
        {
            var d = world.driver;
            var wc = world.wildcard;
            if (d.dashTo == null || wc == null) return;
            var stopped = d.state != "flee";
            if (stopped || SharedMath.Dist2d(world.officer.pos, d.dashTo) < WILD.guard)
            {
                d.dashTo = null;
                if (!stopped) DriverActions.SetState(world, "standing");
                return;
            }
            if (SharedMath.Dist2d(d.pos, d.dashTo) > 0.7) return;
            d.dashTo = null;
            wc.taken = true;
            d.knifeOut = true;
            DriverActions.SetState(world, "armed");
            world.events.Add(new SimEvent { t = world.t, type = "reach" });
        }

        internal static void JoinFight(World world, Civilian c)
        {
            c.scared = true;
            world.events.Add(
                new SimEvent { t = world.t, type = "intervene", id = c.id, weapon = "fist", phase = "rush" }
            );
            Heat.MakeFighter(world, c, "fist");
        }

        internal static void Fire(World world)
        {
            world.wildcard.firedAt = world.t;
            world.events.Add(Tag(world, "fire"));
        }

        /// <summary>Body-hit damage after the tough guy's shrug (head hits pass through unchanged).</summary>
        public static double WildDamage(World world, string zone, double dmg)
        {
            var wc = world.wildcard;
            if (wc == null || wc.id != "tough" || Js.Truthy(world.si) || zone == "head") return dmg;
            return dmg / WILD.toughArmor;
        }

        /// <summary>True when the tough guy shrugs off this taser cycle (only ever the first, half the time).</summary>
        public static bool ShrugsTaser(World world)
        {
            var wc = world.wildcard;
            if (wc == null || wc.id != "tough" || Js.Truthy(world.si) || wc.shrugRolled == true) return false;
            wc.shrugRolled = true;
            if (world.driver.tasedCount > 0 || world.rng.Next() >= WILD.shrug) return false;
            if (wc.firedAt < 0) Fire(world);
            DriverActions.DriverSay(world, "Is that all you got?!", true);
            return true;
        }
    }
}
