// From packages/sim/src/k9Bolt.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The K9 and gunfire. A shot near him and he drops whatever he was doing, runs to the police car (or
    /// back to where he started), and stays down there until it has been quiet for a while. What happens when
    /// one hits him is in `k9Hurt.ts`. If an officer's round goes right past him, whoever is watching has something to say
    /// about it, once a call. All dice here are made from the call's seed, never the call's own stream.
    /// </summary>
    public sealed partial class K9Bolt
    {
        /// <summary>The last shot he heard.</summary>
        public double shotAt;
        public double since;
        /// <summary>Where he is running to is reached (or he can't get any further).</summary>
        public bool? there;
        /// <summary>When the people watching speak up about the round that nearly got him.</summary>
        public double? booAt;
        /// <summary>Who among them says it, as soon as nobody else is talking.</summary>
        public string booer;
    }

    public sealed partial class Near3
    {
        public Walker w;
        public double m;
    }

    public static class K9BoltRules
    {
        internal const double RUN = 6;

        internal const double QUIET_S = 10;

        /// <summary>He settles where he is if the way there takes longer than this.</summary>
        internal const double RUN_S = 20;

        /// <summary>The most he may move in one tick, even when a wall pushes him.</summary>
        internal const double STEP_M = 0.35;

        /// <summary>A round this close to him is a close one, and how high up the middle of him is.</summary>
        internal const double CLOSE_M = 1;

        internal const double MIDDLE_M = 0.45;

        internal const double FAR_M = 80;

        internal const double BOO_S = 1.6;

        internal const double WATCH_M = 25;

        internal const double FILMERS = 3;

        /// <summary>Half a car, with room for a dog beside it.</summary>
        internal static readonly XZ CAR = new XZ { x = 1.35, z = 2.9 };

        public static readonly List<string> BOO_LINES = new List<string> {
            "Boo! You almost shot the dog!",
            "Hey! Hey! Watch the dog!",
            "That's a dog! You nearly shot a dog!",
            "Boo! I'm sending this to everybody.",
        };

        /// <summary>How near a round's line of flight came to a point.</summary>
        internal static double Passes(Vec3 from, Vec3 dir, Hit hit, Vec3 p)
        {
            var @long = hit != null
            && hit.p != null
                ? V8.Hypot(hit.p.x - from.x, hit.p.y - from.y, hit.p.z - from.z)
                : FAR_M;
            var v = new Vec3 { x = p.x - from.x, y = p.y - from.y, z = p.z - from.z };
            var t = Math.Min(@long, Math.Max(0, v.x * dir.x + v.y * dir.y + v.z * dir.z));
            return V8.Hypot(v.x - dir.x * t, v.y - dir.y * t, v.z - dir.z * t);
        }

        internal static bool CloseOne(SimEvent e, K9Unit k)
        {
            var p = new Vec3(k.dog.pos) { y = MIDDLE_M };
            return Js.Same(e.by, "officer") && new List<SimEventPellets> {
                new SimEventPellets { dir = (Vec3)e.dir, hit = (Hit)e.hit },
                Js.Spread(e.pellets ?? new List<SimEventPellets>()),
            }.Exists(r => Passes((Vec3)e.from, r.dir, r.hit, p) < CLOSE_M);
        }

        /// <summary>The way to the far side of the police car from the shot, else to where he started, else nowhere.</summary>
        internal static List<Vec3> WayOut(World world, Vec3 from)
        {
            var dog = world.k9.dog;
            var home = world.k9.home;
            var car = world.cars.FindAll(
                c => c.police
                && c.ai == null
                && c.ambulance != true
                && Math.Abs(c.speed) < 0.5
            ).SortJs((a, b) => SharedMath.Dist2d(a.pos, dog.pos) - SharedMath.Dist2d(b.pos, dog.pos)).At(0);
            var by = car?.pos ?? Points.PointAt(world, "patrolCar");
            // Inside the car (a moving one is not on the walking map).
            bool InCar(double x, double z)
            {
                if (car == null) return false;
                var dx = x - car.pos.x;
                var dz = z - car.pos.z;
                var s = V8.Sin(car.yaw);
                var c = V8.Cos(car.yaw);
                return Math.Abs(dx * c - dz * s) < CAR.x && Math.Abs(dx * s + dz * c) < CAR.z;
            }
            bool Clear(List<Vec3> path)
            {
                var a = dog.pos;
                foreach (var b in path.Each())
                {
                    var n = Math.Ceiling(SharedMath.Dist2d(a, b) / 0.3);
                    for (int i = 1; i <= n; i++)
                        if (InCar(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false;
                    a = b;
                }
                return true;
            }
            if (by != null)
            {
                var away = V8.Atan2(by.x - from.x, by.z - from.z);
                foreach (var r in new List<double> { 1.8, 2.4, 3.2 })
                {
                    foreach (var turn in new List<double> { 0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI })
                    {
                        var p = new Vec3 {
                            x = by.x + V8.Sin(away + turn) * r,
                            y = 0,
                            z = by.z + V8.Cos(away + turn) * r,
                        };
                        if (InCar(p.x, p.z) || !Nav.Walkable(world.level, p, p)) continue;
                        var path = Nav.FindPath(world.level, dog.pos, p);
                        if (path != null && Clear(path)) return path;
                    }
                }
            }
            return Nav.FindPath(world.level, dog.pos, home) ?? new List<Vec3>();
        }

        /// <summary>Whatever he was at is over. A man he was holding stays as he is.</summary>
        public static void DropAll(World world)
        {
            var k = world.k9;
            k.chase = null;
            k.sawRun = null;
            k.calm = null;
            k.petUntil = null;
            K9TrackRules.DropTrack(world);
            K9FindRules.DropFind(world);
        }

        /// <summary>The ones watching get their phones out, and the nearest of them is about to say something.</summary>
        public static string Boo(World world)
        {
            var k = world.k9;
            var at = new Vec3(k.dog.pos) { y = MIDDLE_M };
            var who = world.civilians.FindAll(
                c => CiviliansAi.CivActive(c)
                && c.hp > 0
                && c.fighter == null
                && SharedMath.Dist2d(c.pos, at) < WATCH_M
                && Raycast.LineOfSight(world, new Vec3(c.pos) { y = 1.5 }, at)
            ).SortJs((a, b) => SharedMath.Dist2d(a.pos, at) - SharedMath.Dist2d(b.pos, at)).At(0);
            var speaks = who != null ? !SceneRules.ScenePlaying(world) : (bool?)null;
            if (speaks == true) CiviliansAi.CivFilm(world, who);
            // Passers-by never speak: they stop, turn round and film it.
            var near = world.walkers.ConvertAll(
                w => new Near3 { w = w, m = SharedMath.Dist2d(w.pos, at) }
            ).FindAll(
                arg => arg.w.down != true
                && arg.w.post == null
                && arg.w.stop == null
                && arg.m >= Crowd.FILM_MIN
                && arg.m < WATCH_M
            ).SortJs((a, b) => a.m - b.m);
            foreach (var item in near.Slice(0, FILMERS))
            {
                var w = item.w;
                var home = w.react?.home;
                w.react = new Reaction {
                    mode = "film",
                    delay = 0,
                    t = 8,
                    then = 4,
                    speed = 3.6,
                    from = new XZ { x = at.x, z = at.z },
                    home = home != null ? home : null,
                };
                w.waitT = null;
                w.pose = null;
            }
            return speaks == true ? who.id : null;
        }

        /// <summary>The line itself, into the first gap in the talk (the radio may well be going). True once it is over with.</summary>
        public static bool BooLine(World world, string id, List<string> lines)
        {
            var f = world.floor;
            var c = world.civilians.Find(x => x.id == id);
            if (c != null && CiviliansAi.CivActive(c) && (f.now.talk != null || world.t < f.freeAt.talk)) return false;
            if (c == null || !CiviliansAi.CivActive(c)) return true;
            var text = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0xb00b00), 0)).Pick(lines);
            // A conversation that started in the meantime would swallow it: it goes in before their next word, which waits.
            var scene = SceneRules.ScenePlaying(world) ? world.scene : null;
            DialogueFloor.Say(
                world,
                new Line { type = "speak", who = "civilian", civ = c.id, text = text },
                scene != null ? new SayOpts { how = "cut" } : new SayOpts()
            );
            if (scene != null) scene.at = Math.Max(scene.at, (f.now.talk?.until ?? world.t) + 0.35);
            c.speakAt = Math.Max(c.speakAt, world.t + 6);
            return true;
        }

        /// <summary>Quiet for long enough: he gets up and goes back to his visit.</summary>
        internal static void BackToWork(World world)
        {
            var k = world.k9;
            var mission = world.mission;
            var driver = world.driver;
            k.bolt = null;
            k.path = new List<Vec3>();
            k.since = world.t;
            if (k.find != null) k.find.since = world.t;
            if (k.phase == "leaving")
            {
                k.path = Nav.FindPath(world.level, k.dog.pos, k.home) ?? new List<Vec3> { new Vec3(k.home) };
                k.dog.mode = "walk";
                return;
            }
            // On his way to the officer who called him: he carries on from here (k9Find.ts).
            if (k.toOfficer == true) return;
            // One that has been hit is done working for the day.
            var sniffing = k.hp == null && (k.phase == "approach" || k.phase == "sniff") && !K9CalmRules.IsCrisis(
                world
            );
            if (sniffing && !mission.ended && !driver.escaped && driver.hp > 0)
            {
                // He never got to finish his sniff: from the top.
                var start = K9.Ring(world)[0];
                k.path = new List<Vec3>(Nav.FindPath(world.level, k.dog.pos, start) ?? new List<Vec3>()) { start };
                k.phase = "approach";
                k.dog.mode = "walk";
                return;
            }
            k.phase = "result";
            k.dog.mode = "sit";
        }

        /// <summary>Off to the car, away from `from`; or, if he is on his way there already, he stays there longer.</summary>
        public static void StartBolt(World world, Vec3 from)
        {
            var k = world.k9;
            if (k.bolt == null)
            {
                DropAll(world);
                k.path = WayOut(world, from);
                k.dog.mode = "walk";
            }
            k.bolt = new K9Bolt(k.bolt ?? new K9Bolt { since = world.t }) { shotAt = world.t };
        }

        /// <summary>Listens for shots, and runs all of the above. True while he is hiding (his visit waits).</summary>
        public static bool UpdateBolt(World world)
        {
            var k = world.k9;
            var events = world.events;
            var i = k.heard ?? events.FindIndex(e => e.t >= world.t - Types.DT / 2);
            if (i < 0) i = events.Count;
            k.heard = events.Count;
            for (; i < events.Count; i++)
            {
                var e = events[(int)i];
                if (e.type != "shot" || k.bolt == null && SharedMath.Dist2d((Vec3)e.from, k.dog.pos) > Crowd.SHOT_RANGE)
                    continue;
                if (k.phase == "waiting")
                {
                    // Still in the car: he stays in it until it is quiet.
                    k.at = Math.Max(k.at, world.t + QUIET_S);
                    continue;
                }
                StartBolt(world, (Vec3)e.from);
                if (k.booed != true && !K9CalmRules.IsCrisis(world) && CloseOne(e, k))
                {
                    k.booed = true;
                    k.bolt.booAt = world.t + BOO_S;
                }
            }
            var b = k.bolt;
            if (b == null) return false;
            if (b.booAt != null && world.t >= b.booAt.Value)
            {
                b.booAt = null;
                b.booer = Boo(world);
            }
            if (Js.Truthy(b.booer) && BooLine(world, b.booer, BOO_LINES)) b.booer = null;
            if (world.t - b.shotAt > QUIET_S && (b.there == true || world.t - b.since > RUN_S))
            {
                BackToWork(world);
                return true;
            }
            if (b.there == true) return true;
            var p = k.dog.pos;
            var was = new Vec3(p);
            if (k.path.Count != 0 && world.t - b.since < RUN_S)
            {
                k.dog.yaw = WalkRules.WalkStep(world, p, k.path, Js.Truthy(k.lame) ? K9Hurt.K9_LAME : RUN, 0.25).yaw;
                var m = SharedMath.Dist2d(was, p);
                if (m > STEP_M)
                {
                    p.x = was.x + (p.x - was.x) * STEP_M / m;
                    p.z = was.z + (p.z - was.z) * STEP_M / m;
                }
                return true;
            }
            b.there = true;
            k.path = new List<Vec3>();
            k.dog.mode = "low";
            return true;
        }
    }
}
