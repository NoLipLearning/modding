// From packages/sim/src/driver/headedOff.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ExitsResult
    {
        public Vec3 m;
        public Vec3 @out;
    }

    public sealed partial class There
    {
        public Officer o;
        public double i;
    }

    public static class DriverHeadedOff
    {
        /// <summary>An officer this far off when he bolts is not who he is running from: he has forgotten about that one.</summary>
        internal const double FORGOTTEN_M = 6;

        /// <summary>How near that officer has to be, and how squarely in his way, for him to try to stop.</summary>
        internal const double MEET_M = 2.8;

        internal const double AHEAD = 0.35;

        /// <summary>How far outside a door he makes for, and how far off it Unit 14 stands to watch it.</summary>
        internal const double OUTSIDE_M = 1.6;

        internal const double WATCH_M = 2;

        /// <summary>The doors he can leave by, each with the way out of it.</summary>
        internal static List<ExitsResult> Exits(World world)
        {
            var from = world.driver.pos;
            return (world.incident.waysOut ?? new List<string>()).FlatMap(
                id =>
                {
                    // Every house in town has a door called that: his is the nearest.
                    var def = (world.level.doors ?? new List<Door>()).FindAll(
                        x => x.id == id
                        || x.id.Ends($":{id}")
                    ).SortJs((x, y) => SharedMath.Dist2d(x.hinge, from) - SharedMath.Dist2d(y.hinge, from)).At(0);
                    if (def == null) return new List<ExitsResult>();
                    var part1 = Doors.DoorSegment(def, 0);
                    var a = part1[0];
                    var b = part1[1];
                    var m = new Vec3 { x = (a.x + b.x) / 2, y = 0, z = (a.z + b.z) / 2 };
                    var across = new Vec3 { x = V8.Sin(def.rotY), y = 0, z = V8.Cos(def.rotY) };
                    double side = (from.x - m.x) * across.x + (from.z - m.z) * across.z > 0 ? -1 : 1;
                    return new List<ExitsResult> {
                        new ExitsResult { m = m, @out = new Vec3 { x = across.x * side, y = 0, z = across.z * side } },
                    };
                }
            );
        }

        internal static Vec3 StepOut(ExitsResult e, double far) =>
            new Vec3 { x = e.m.x + e.@out.x * far, y = 0, z = e.m.z + e.@out.z * far };

        internal static ExitsResult Furthest(List<ExitsResult> all, Vec3 from) =>
            all.Reduce((a, b) => SharedMath.Dist2d(b.m, from) > SharedMath.Dist2d(a.m, from) ? b : a);

        /// <summary>Where he is making for first: out of the door that the officer nearest to him is not at.</summary>
        public static Vec3 WayOut(World world)
        {
            var d = world.driver;
            if (d.extra != null) return null;
            if (d.wayOutKnown != true)
            {
                d.wayOutKnown = true;
                var all = Exits(world);
                var near = world.officers.FindAll(
                    o => o.alive
                    && o.away != true
                    && o.ai == null
                ).SortJs((a, b) => SharedMath.Dist2d(a.pos, d.pos) - SharedMath.Dist2d(b.pos, d.pos)).At(0);
                d.wayOut = all.Count < 2 || near == null ? null : StepOut(Furthest(all, near.pos), OUTSIDE_M);
            }
            if (d.wayOut != null && SharedMath.Dist2d(d.pos, d.wayOut) < 0.7) d.wayOut = null;
            return d.wayOut;
        }

        /// <summary>He is running for the door this officer stands outside of, and does not know it.</summary>
        public static bool AmbushAt(World world, Vec3 at)
        {
            var d = world.driver;
            return d.wayOut != null && d.metOne != true && SharedMath.Dist2d(at, d.wayOut) < MEET_M;
        }

        /// <summary>You take one door, Unit 14 takes the other: where he stands to watch it while the man is still inside.</summary>
        public static Vec3 DoorToWatch(World world, Vec3 lead)
        {
            var d = world.driver;
            if (d.fledOnce
                || d.escaped
                || world.mission.ended
                || !new List<string> { "standing", "holding" }.Contains(d.state))
                return null;
            var all = Exits(world);
            if (all.Count < 2) return null;
            var e = Furthest(all, lead);
            return StepOut(e, WATCH_M);
        }

        /// <summary>
        /// One officer at the front door, one at the back (Eric, Dec 25). Somebody running from one officer comes
        /// round the corner straight at another who was nowhere near when he set off. True once per suspect: after
        /// that he knows. Unit 14 counts, so it works for an officer who came alone. A real call runs as it happened.
        /// </summary>
        public static bool HeadedOff(World world)
        {
            var d = world.driver;
            if (world.incident.real != null || world.horde != null || d.metOne == true) return false;
            var there = world.officers.Map((o, i) => new There { o = o, i = i }).FindAll(
                arg => arg.o.alive
                && arg.o.down == null
                && arg.o.away != true
            );
            Vec3 Chest(Vec3 p) => new Vec3 { x = p.x, y = p.y + SkeletonRules.CHEST_Y, z = p.z };
            bool Sees(Officer o) => Raycast.LineOfSight(world, Chest(d.pos), Chest(o.pos));
            if (d.forgot == null || d.t < 0.05)
                d.forgot = there.FindAll(
                    arg => SharedMath.Dist2d(arg.o.pos, d.pos) > FORGOTTEN_M
                    || !Sees(arg.o)
                ).ConvertAll(arg => arg.i);
            var next = d.path.At(0);
            if (next == null) return false;
            var run = Js.Or(V8.Hypot(next.x - d.pos.x, next.z - d.pos.z), 1);
            return there.Exists(
                arg =>
                {
                    if (arg.o.seated == true || !d.forgot.Contains(arg.i)) return false;
                    var far = SharedMath.Dist2d(arg.o.pos, d.pos);
                    if (far > MEET_M) return false;
                    var dot = (arg.o.pos.x - d.pos.x) * (next.x - d.pos.x) + (arg.o.pos.z - d.pos.z) * (next.z - d.pos.z);
                    if (dot / (run * Js.Or(far, 1)) < AHEAD) return false;
                    if (!Sees(arg.o)) return false;
                    d.metOne = true;
                    return true;
                }
            );
        }
    }
}
