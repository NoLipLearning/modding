// From packages/sim/src/raycast.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class RayHit
    {
        public string kind;
        public string id;
        public string zone;
        public double part;
        public Vec3 local;
        public Vec3 p;
        public Vec3 n;
        public double dist;
    }

    public sealed partial class RayHit2
    {
        public string kind;
        public Vec3 p;
        public Vec3 n;
        public double dist;
        public string tag;
        public string part;
        public PaneHit pane;
        /// <summary>An officer: where on them it landed, as for anybody else.</summary>
        public string zone;
        public double? limb;
        public Vec3 local;
    }

    public sealed partial class RayBoxResult
    {
        public double t;
        public Vec3 n;
    }

    /// <summary>What can stand in the way of a look: the world as it is, or a moment of a recording (`sight.ts`).</summary>
    public sealed partial class RaycastPlace
    {
        /// <summary>The incident site the call runs at (null when the level has no sites).</summary>
        public Site site;
        public List<DoorState> doors;
        public Level level;
        /// <summary>Drivable cars (the patrol car on a shift); empty on a story call.</summary>
        public List<Vehicle> cars;
        /// <summary>Broken windows of the cars parked about the place (see `carGlass.ts`).</summary>
        public Table<double?> glass;
    }

    public sealed partial class Met
    {
        public HitVolume v;
        public double t;
    }

    public sealed partial class MeetBodyResult
    {
        public string zone;
        public double part;
        public Vec3 local;
        public Vec3 p;
        public Vec3 n;
        public double dist;
    }

    public sealed partial class RaycastOpts
    {
        public bool? driver;
        public bool? civilians;
        public double? shooter;
        public bool? critters;
        /// <summary>
        /// Something fired: cars are their own shape with windows in it (`carGlass.ts`), not boxes. A list: it goes
        /// through glass, and the windows it went through are put on it. `stop`: whole glass stops it (tag `glass`).
        /// </summary>
        public object glass;
    }

    public static class Raycast
    {
        /// <summary>Which officer this hit, or -1.</summary>
        public static double CopHit(IBodyHitOrRayHitOrRayHit2 h) =>
            h?.kind == "world" && ((RayHit2)h).tag?.Starts("officer:") == true ? Js.Num(((RayHit2)h).tag.Slice(8)) : -1;

        /// <summary>The same hit as the rest of the game is told of it: on a person, with a place on their body.</summary>
        internal static Hit WorldHit(RayHit2 h) =>
            CopHit(h) >= 0
                ? new Hit { kind = "civilian", id = h.tag, zone = h.zone, part = h.limb, local = h.local, p = h.p, n = h.n }
                : new Hit { kind = "world", p = h.p, n = h.n, tag = h.tag };

        /// <summary>An officer on their feet, crouched or sat in a car, as far as a round is concerned.</summary>
        internal static Skeleton OfficerBody(World world, Officer o)
        {
            var sits = o.seated == true;
            var pose = SkeletonRules.POSES[sits ? "seated" : o.crouch ? "assist" : "idle"];
            return SkeletonRules.ForwardKinematics(
                pose,
                new Vec3 {
                    x = o.pos.x,
                    y = sits ? o.pos.y + (o.perch ?? 0) : SharedTerrain.HeightAt(world.level, o.pos.x, o.pos.z),
                    z = o.pos.z,
                },
                o.yaw + Math.PI
            );
        }

        internal static Vec3 At(Vec3 o, Vec3 d, double t) =>
            new Vec3 { x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t };

        /// <summary>Ray vs capsule (segment a-b, radius r). Returns distance or -1. (Inigo Quilez's formulation.)</summary>
        internal static double RayCapsule(Vec3 ro, Vec3 rd, Vec3 a, Vec3 b, double r)
        {
            // Thousands of these a second: the same sums as with `SharedMath`, in the same order, with nothing made.
            double bax = b.x - a.x, bay = b.y - a.y, baz = b.z - a.z;
            double oax = ro.x - a.x, oay = ro.y - a.y, oaz = ro.z - a.z;
            var baba = bax * bax + bay * bay + baz * baz;
            var bard = bax * rd.x + bay * rd.y + baz * rd.z;
            var baoa = bax * oax + bay * oay + baz * oaz;
            var rdoa = rd.x * oax + rd.y * oay + rd.z * oaz;
            var oaoa = oax * oax + oay * oay + oaz * oaz;
            var A = baba - bard * bard;
            var B = baba * rdoa - baoa * bard;
            var C = baba * oaoa - baoa * baoa - r * r * baba;
            var h = B * B - A * C;
            if (h >= 0 && A > 1e-9)
            {
                var t = (-B - Math.Sqrt(h)) / A;
                var y = baoa + t * bard;
                if (y > 0 && y < baba && t >= 0) return t;
            }
            for (var end = 0; end < 2; end++)
            {
                var cap = end == 0 ? a : b;
                double ocx = ro.x - cap.x, ocy = ro.y - cap.y, ocz = ro.z - cap.z;
                var bb = rd.x * ocx + rd.y * ocy + rd.z * ocz;
                var cc = ocx * ocx + ocy * ocy + ocz * ocz - r * r;
                var hh = bb * bb - cc;
                if (hh >= 0)
                {
                    var t = -bb - Math.Sqrt(hh);
                    if (t >= 0) return t;
                }
            }
            return -1;
        }

        /// <summary>Whether somebody's own head or trunk is between a camera and a point on them (the hand behind their back).</summary>
        public static bool OwnBodyHides(Skeleton s, Vec3 from, Vec3 to)
        {
            var d = SharedMath.Sub(to, from);
            var dist = V8.Hypot(d.x, d.y, d.z);
            if (dist < 1e-6) return false;
            var rd = SharedMath.Normalize(d);
            return SkeletonRules.HitVolumes(s).Exists(
                v =>
                {
                    if (v.rim == true || v.zone != "head" && v.zone != "torso") return false;
                    var t = RayCapsule(from, rd, v.a, v.b, v.r);
                    return t >= 0
                    && t < dist - 0.05;
                }
            );
        }

        internal static Vec3 ClosestOnSegment(Vec3 p, Vec3 a, Vec3 b)
        {
            var ab = SharedMath.Sub(b, a);
            var t = Math.Max(
                0,
                Math.Min(1, SharedMath.Dot(SharedMath.Sub(p, a), ab) / Js.Or(SharedMath.Dot(ab, ab), 1))
            );
            return At(a, ab, t);
        }

        /// <summary>Ray vs axis-aligned box (slab method). Returns distance and outward normal.</summary>
        public static RayBoxResult RayBox(Vec3 ro, Vec3 rd, Vec3 c, Vec3 h)
        {
            var tmin = -double.PositiveInfinity;
            var tmax = double.PositiveInfinity;
            var n = new Vec3 { x = 0, y = 0, z = 0 };
            foreach (var ax in new List<string> { "x", "y", "z" })
            {
                var lo = c[ax].Value - h[ax].Value;
                var hi = c[ax].Value + h[ax].Value;
                if (Math.Abs(rd[ax].Value) < 1e-12)
                {
                    if (ro[ax].Value < lo || ro[ax].Value > hi) return null;
                    continue;
                }
                var t1 = (lo - ro[ax].Value) / rd[ax].Value;
                var t2 = (hi - ro[ax].Value) / rd[ax].Value;
                double sign = -1;
                if (t1 > t2)
                {
                    (t1, t2) = (t2, t1);
                    sign = 1;
                }
                if (t1 > tmin)
                {
                    tmin = t1;
                    n = new Vec3 { x = 0, y = 0, z = 0 };
                    n[ax] = sign;
                }
                tmax = Math.Min(tmax, t2);
                if (tmin > tmax) return null;
            }
            return tmin >= 0 ? new RayBoxResult { t = tmin, n = n } : null;
        }

        /// <summary>`rayBox` when only the distance matters (sight lines): the same sums, nothing made. -1 is a miss.</summary>
        internal static double RayBoxDist(Vec3 ro, Vec3 rd, Vec3 c, Vec3 h)
        {
            var tmin = -double.PositiveInfinity;
            var tmax = double.PositiveInfinity;
            for (int k = 0; k < 3; k++)
            {
                var o = k == 0 ? ro.x : k == 1 ? ro.y : ro.z;
                var d = k == 0 ? rd.x : k == 1 ? rd.y : rd.z;
                var m = k == 0 ? c.x : k == 1 ? c.y : c.z;
                var e = k == 0 ? h.x : k == 1 ? h.y : h.z;
                var lo = m - e;
                var hi = m + e;
                if (Math.Abs(d) < 1e-12)
                {
                    if (o < lo || o > hi) return -1;
                    continue;
                }
                var a = (lo - o) / d;
                var b = (hi - o) / d;
                tmin = Math.Max(tmin, Math.Min(a, b));
                tmax = Math.Min(tmax, Math.Max(a, b));
                if (tmin > tmax) return -1;
            }
            return tmin >= 0 ? tmin : -1;
        }

        /// <summary>The driver's body: ragdoll frames while ragdolled, else the animated pose.</summary>
        public static Skeleton DriverSkeleton(World world)
        {
            return SuspectSkeleton(world.driver);
        }

        /// <summary>Any suspect's body (the main one or an extra).</summary>
        public static Skeleton SuspectSkeleton(Driver d)
        {
            return d.ragdoll != null
                ? RagdollSkeleton.RagdollSkeleton_(d.ragdoll)
                : SkeletonRules.ForwardKinematics(d.pose, d.pos, d.yaw);
        }

        /// <summary>The driver's body as recorded in a frame (replay).</summary>
        public static Skeleton DriverSkeletonFromFrame(SightRulesBody fd)
        {
            return fd.ragdoll != null
                ? RagdollSkeleton.RagdollSkeleton_(fd.ragdoll)
                : SkeletonRules.ForwardKinematics(fd.pose, fd.pos, fd.yaw);
        }

        /// <summary>Door panels are this tall (matches the rendered door).</summary>
        public const double DOOR_HEIGHT = 2.05;

        /// <summary>Ray vs a vertical panel standing on segment a-b (XZ), from y = 0 to `h`. Either face counts.</summary>
        internal static RayBoxResult RayPanel(Vec3 ro, Vec3 rd, Vec3 a, Vec3 b, double h)
        {
            var ex = b.x - a.x;
            var ez = b.z - a.z;
            var n = new Vec3 { x = -ez, y = 0, z = ex };
            var nl = V8.Hypot(n.x, n.z);
            if (nl < 1e-9) return null;
            n = new Vec3 { x = n.x / nl, y = 0, z = n.z / nl };
            var den = rd.x * n.x + rd.z * n.z;
            if (Math.Abs(den) < 1e-9) return null;
            var t = ((a.x - ro.x) * n.x + (a.z - ro.z) * n.z) / den;
            if (t < 0) return null;
            var p = At(ro, rd, t);
            if (p.y < 0 || p.y > h) return null;
            var k = ((p.x - a.x) * ex + (p.z - a.z) * ez) / (ex * ex + ez * ez);
            if (k < 0 || k > 1) return null;
            return new RayBoxResult { t = t, n = den > 0 ? new Vec3 { x = -n.x, y = 0, z = -n.z } : n };
        }

        /// <summary>A wall (or anything else solid that tall) between two points; doors are not looked at.</summary>
        public static bool WallBetween(IRaycastPlace world, Vec3 from, Vec3 to)
        {
            var d = SharedMath.Sub(to, from);
            var dist = V8.Hypot(d.x, d.y, d.z);
            if (dist < 1e-6) return false;
            var rd = SharedMath.Normalize(d);
            var solid = StopCar.GeometryNow((IGeometryNowWorld)world).colliders;
            return ColliderGrid.AnyBoxNearRay(
                solid,
                from,
                rd,
                dist,
                i =>
                {
                    var t = RayBoxDist(from, rd, solid[(int)i].center, solid[(int)i].half);
                    return t >= 0
                    && t < dist - 0.05;
                }
            );
        }

        /// <summary>
        /// True when nothing solid (walls, closed doors, furniture, cars) is between two points. People don't block.
        /// `glass`: cars are their own shape with windows to look through, not boxes.
        /// </summary>
        public static bool LineOfSight(IRaycastPlace world, Vec3 from, Vec3 to, bool glass = false)
        {
            var d = SharedMath.Sub(to, from);
            var dist = V8.Hypot(d.x, d.y, d.z);
            if (dist < 1e-6) return true;
            // What `raycast` finds without people in it, but it stops at the first thing in the way: this runs
            // hundreds of times a tick (what the bodycam has seen of every room), and most looks end at a wall.
            var rd = SharedMath.Normalize(d);
            var limit = dist - 0.05;
            var best = double.PositiveInfinity;
            var solid = StopCar.GeometryNow((IGeometryNowWorld)world).colliders;
            var cars = glass ? CarGlass.ThroughCars((ICarGlassPlace)world, solid, from, rd, dist) : null;
            if (cars?.metal != null && cars.metal.dist < limit) return false;
            var wall = ColliderGrid.AnyBoxNearRay(
                solid,
                from,
                rd,
                dist,
                i =>
                {
                    if (cars?.mine.Has(i) == true) return false;
                    var c = solid[(int)i];
                    var t = RayBoxDist(from, rd, c.center, c.half);
                    if (t >= 0 && t <= dist && t < best) best = t;
                    return best < limit;
                }
            );
            if (wall) return false;
            var doors = world.level.doors ?? new List<Door>();
            for (int i = 0; i < doors.Count; i++)
            {
                var def = doors[i];
                if (def.kind == "gate" || world.doors.At(i)?.off != null) continue;
                if (!Doors.DoorNearRay(def, from, rd, dist)) continue;
                var part1 = Doors.DoorSegment(def, world.doors.At(i)?.angle ?? 0);
                var a = part1[0];
                var b = part1[1];
                var r = RayPanel(from, rd, a, b, DOOR_HEIGHT);
                if (r != null && r.t <= dist && r.t < best) best = r.t;
                if (best < limit) return false;
            }
            if (world.level.terrain != null)
            {
                var t = RayHill(world.level, from, rd, Math.Min(dist, best));
                if (t >= 0) best = t;
            }
            else if (rd.y < -1e-9)
            {
                var t = ToGround(world.level, from, rd);
                if (t >= 0 && t <= dist && t < best) best = t;
            }
            if (best < limit) return false;
            if (Js.Truthy(world.level.hills?.Count))
            {
                var t = RayHumps(world.level, from, rd, Math.Min(dist, best));
                if (t >= 0) best = t;
            }
            return best >= limit;
        }

        /// <summary>How far down a ray the flat ground is, or the sea where that is what it comes down on.</summary>
        internal static double ToGround(Level level, Vec3 from, Vec3 rd)
        {
            var t = -from.y / rd.y;
            var drop = SharedTerrain.DropAt(level, from.x + rd.x * t, from.z + rd.z * t);
            return Js.Truthy(drop) ? (drop - from.y) / rd.y : t;
        }

        /// <summary>Which way the ground faces at a point of a level with hills.</summary>
        internal static Vec3 SlopeAt(Level level, double x, double z)
        {
            var e = 0.1;
            return SharedMath.Normalize(
                new Vec3 {
                    x = SharedTerrain.HeightAt(level, x - e, z) - SharedTerrain.HeightAt(level, x + e, z),
                    y = 2 * e,
                    z = SharedTerrain.HeightAt(level, x, z - e) - SharedTerrain.HeightAt(level, x, z + e),
                }
            );
        }

        /// <summary>How far along a ray it goes into a hilly ground, or -1: walked in short steps, then halved in on.</summary>
        internal static double RayHill(Level level, Vec3 origin, Vec3 rd, double max, double from = 0)
        {
            double Over(double t)
            {
                var p = At(origin, rd, t);
                return p.y - SharedTerrain.HeightAt(level, p.x, p.z);
            }
            if (Over(from) < 0) return -1;
            for (double lo = from; lo < max; lo += 0.25)
            {
                var hi = Math.Min(max, lo + 0.25);
                if (Over(hi) >= 0) continue;
                var a = lo;
                var b = hi;
                for (int i = 0; i < 12; i++)
                {
                    var m = (a + b) / 2;
                    if (Over(m) >= 0) a = m;
                    else b = m;
                }
                return a;
            }
            return -1;
        }

        /// <summary>
        /// The same for a flat level with little hills on it. The long march is only done where the ray passes low over one,
        /// because every look anybody takes across town comes through here.
        /// </summary>
        internal static double RayHumps(Level level, Vec3 origin, Vec3 rd, double max)
        {
            double best = -1;
            double top = 0;
            foreach (var k in level.hills) top += k.h;
            // Over the top of all of them from end to end, like most looks from one head to another.
            if (Math.Min(origin.y, origin.y + rd.y * max) > top + 1e-6) return -1;
            foreach (var k in level.hills.Each())
            {
                double a = 0;
                var b = best < 0 ? max : best;
                for (int axis = 0; axis < 3
                && a < b; axis++)
                {
                    var o = axis == 0 ? origin.x : axis == 1 ? origin.z : origin.y;
                    var d = axis == 0 ? rd.x : axis == 1 ? rd.z : rd.y;
                    var lo = axis == 0 ? k.x - k.rx : axis == 1 ? k.z - k.rz : -0.01;
                    var hi = axis == 0 ? k.x + k.rx : axis == 1 ? k.z + k.rz : top;
                    if (Math.Abs(d) < 1e-9)
                    {
                        if (o < lo || o > hi) b = -1;
                        continue;
                    }
                    var p = (lo - o) / d;
                    var q = (hi - o) / d;
                    a = Math.Max(a, Math.Min(p, q));
                    b = Math.Min(b, Math.Max(p, q));
                }
                if (a >= b) continue;
                var t = RayHill(level, origin, rd, b, a);
                if (t >= 0 && (best < 0 || t < best)) best = t;
            }
            return best;
        }

        /// <summary>A point `h` metres above the ground at `p`, for looking from or at somebody standing there.</summary>
        public static Vec3 Above(World world, XZ p, double h) =>
            new Vec3 { x = p.x, y = SharedTerrain.HeightAt(world.level, p.x, p.z) + h, z = p.z };

        /// <summary>
        /// The ray stays so far from a body that no part of it can be met: nobody reaches out five metres, big ones neither. Seen from above,
        /// so that a fall or a floor doesn't matter. Most people at a call are ruled out by it before their body is worked out at all.
        /// </summary>
        static bool GoesPast(Vec3 p, Vec3 origin, Vec3 rd, double far, double reach = 5)
        {
            if (p == null) return false;
            double x = p.x - origin.x, z = p.z - origin.z, flat = rd.x * rd.x + rd.z * rd.z;
            var t = flat > 1e-12 ? Math.Min(far, Math.Max(0, (x * rd.x + z * rd.z) / flat)) : 0;
            x -= rd.x * t;
            z -= rd.z * t;
            return x * x + z * z > reach * reach;
        }

        /// <summary>How far from the hips any part of somebody who lies there can be met: to the joint furthest off, and as thick as people get.</summary>
        static double Spread(Ragdoll rd)
        {
            var pos = rd.pos;
            var hips = (int)RagdollBody.P.pelvis * 3;
            double most = 0;
            for (var i = 0; i < pos.Length; i += 3)
            {
                double x = pos[i] - pos[hips], z = pos[i + 2] - pos[hips + 2];
                most = Math.Max(most, x * x + z * z);
            }
            return Math.Sqrt(most) + 0.8;
        }

        /// <summary>Where a ray meets one body no further off than `far`, or null. `skip` leaves out what is no longer there.</summary>
        public static MeetBodyResult MeetBody(
            Skeleton skel,
            bool big,
            Vec3 origin,
            Vec3 rd,
            double far,
            Func<HitVolume, bool> skip = null,
            List<HitVolume> volumes = null
        )
        {
            if (GoesPast(skel.hips?.p, origin, rd, far)) return null;
            skip ??= _1 => false;
            Met near = null;
            Met rim = null;
            var head = false;
            foreach (var v in volumes ?? SkeletonRules.HitVolumes(skel, big))
            {
                if (skip(v)) continue;
                var t = RayCapsule(origin, rd, v.a, v.b, v.r);
                if (t < 0) continue;
                if (v.rim == true) rim = new Met { v = v, t = t };
                else
                {
                    if (v.zone == "head") head = true;
                    if (near == null || t < near.t) near = new Met { v = v, t = t };
                }
            }
            // The rim counts only for a round that would miss the head itself.
            if (rim != null && !head && (near == null || rim.t < near.t)) near = rim;
            if (near == null || near.t >= far) return null;
            var v1 = near.v;
            var t1 = near.t;
            var p = At(origin, rd, t1);
            var j = skel[v1.pivot];
            return new MeetBodyResult {
                zone = v1.zone,
                part = v1.part,
                local = SkeletonRules.ApplyT(j.R, SharedMath.Sub(p, j.p)),
                p = p,
                n = SharedMath.Normalize(SharedMath.Sub(p, ClosestOnSegment(p, v1.a, v1.b))),
                dist = t1,
            };
        }

        /// <summary>The civilian id a hit on passer-by `i` (world.walkers[i]) carries.</summary>
        public static string WalkerId(double i) => $"walker:{Js.Str(i)}";

        /// <summary>The walker index a civilian id names, or -1 for a real civilian.</summary>
        public static double WalkerIndex(string id) => id.Starts("walker:") ? Js.Num(id.Slice(7)) : -1;

        /// Bodies worked out for several looks at one and the same moment (the camera's four every picture), or null: nobody may move meanwhile.
        [ThreadStatic] static Dictionary<object, (Skeleton, List<HitVolume>)> still;
        [ThreadStatic] static Dictionary<object, (Skeleton, List<HitVolume>)> spare;
        public static void HoldStill() { still = spare ??= new Dictionary<object, (Skeleton, List<HitVolume>)>(); still.Clear(); }
        public static void Move() { still?.Clear(); still = null; }

        /// <summary>A passer-by, a medic or a firefighter is out of the ray's way: seen before their whole body is worked out, for every ray anew.</summary>
        static bool Past(Ragdoll lies, Vec3 pos, Vec3 origin, Vec3 rd, double far, bool big) =>
            lies != null ? GoesPast(Bodies.PelvisOf(lies), origin, rd, far, big ? 5 : Spread(lies)) : GoesPast(pos, origin, rd, far);

        /// <summary>Somebody's body for a ray: the one that was worked out for the last ray, as long as everything holds still.</summary>
        static (Skeleton, List<HitVolume>) Held(object who, Ragdoll lies, bool big, Func<Skeleton> stands)
        {
            if (still != null && still.TryGetValue(who, out var had)) return had;
            var skel = lies != null ? RagdollSkeleton.RagdollSkeleton_(lies) : stands();
            if (still == null) return (skel, null);
            return still[who] = (skel, SkeletonRules.HitVolumes(skel, big));
        }

        /// <summary>Casts against the driver's body parts, the level's colliders and the ground plane (y = 0).</summary>
        public static IBodyHitOrRayHitOrRayHit2 Raycast_(
            World world,
            Vec3 origin,
            Vec3 dir,
            double maxDist,
            RaycastOpts opts = null
        )
        {
            opts ??= new RaycastOpts();
            var rd = SharedMath.Normalize(dir);
            var big = Trip.Tripping(world);
            IBodyHitOrRayHitOrRayHit2 best = null;
            // Every suspect on the call; `si` says which one was hit (0, the main one, is left off).
            var suspects = opts.driver == false
                ? new List<Driver>()
                : new List<Driver> { world.driver, Js.Spread(world.extras) };
            suspects.ForAll(
                (d, si) =>
                {
                    if (Js.Truthy(si) && d.escaped) return;
                    if (d.ragdoll == null && GoesPast(d.pos, origin, rd, best?.dist ?? maxDist)) return;
                    List<HitVolume> volumes = null;
                    Skeleton skel;
                    if (still != null && still.TryGetValue(d, out var had)) (skel, volumes) = had;
                    else
                    {
                        skel = SuspectSkeleton(d);
                        if (still != null) still[d] = (skel, volumes = SkeletonRules.HitVolumes(skel, big));
                    }
                    var h = MeetBody(
                        skel,
                        big,
                        origin,
                        rd,
                        best?.dist ?? maxDist,
                        v => d.lost != null
                        && Limbs.PartLost(d, v.part, v.hand ?? false),
                        volumes
                    );
                    if (h != null)
                    {
                        best = Js.Make(new BodyHit { kind = "driver" }, o1 =>
                        {
                            o1.Assign(h);
                            if (Js.Truthy(si)) {
                                o1.si = si;
                            }
                        });
                    }
                }
            );
            foreach (var c in opts.civilians == false ? new List<Civilian>() : world.civilians)
            {
                if (c.state == "gone") continue;
                // Somebody who lies out of the way: seen before their whole body is worked out, for every ray anew.
                var lies = world.bodies?[c.id]?.rd;
                if (lies != null && GoesPast(Bodies.PelvisOf(lies), origin, rd, best?.dist ?? maxDist, big ? 5 : Spread(lies))) continue;
                var limp = lies == null || still != null && still.ContainsKey(c) ? null : Bodies.BodyOf(world, c.id);
                // In a crowd (Mobs.cs, Protest.cs) that leaves too many: standing up, an ordinary body ends well within two metres.
                if (lies == null && GoesPast(c.pos, origin, rd, best?.dist ?? maxDist, !big && (c.mob != null || c.suit is { size: < 1.2 }) ? 2 : 5)) continue;
                List<HitVolume> volumes = null;
                Skeleton skel;
                if (still != null && still.TryGetValue(c, out var had)) (skel, volumes) = had;
                else
                {
                    skel = limp ?? SkeletonRules.ForwardKinematics(c.pose, c.pos, c.yaw);
                    if (still != null) still[c] = (skel, volumes = SkeletonRules.HitVolumes(skel, big));
                }
                var h = MeetBody(skel, big, origin, rd, best?.dist ?? maxDist, null, volumes);
                if (h != null)
                {
                    best = Js.Make(new RayHit { kind = "civilian", id = c.id }, o2 =>
                    {
                        o2.Assign(h);
                    });
                }
            }
            // Passers-by on the pavements: shootable too (playtest), reported as civilians with a walker id.
            if (opts.civilians != false)
            {
                world.walkers.ForAll(
                    (w, i) =>
                    {
                        var lies = world.bodies?[WalkerId(i)]?.rd;
                        if (w.down == true && lies == null || StreetStop.OffStreet(w)) return;
                        if (Past(lies, w.pos, origin, rd, best?.dist ?? maxDist, big)) return;
                        var (skel, volumes) = Held(w, lies, big, () => w.post != null
                            ? SkeletonRules.ForwardKinematics(
                                Residents.PostBody(world.level, w),
                                new Vec3(w.pos) { y = w.pos.y + (w.up ?? 0) },
                                w.yaw
                            )
                            : SkeletonRules.ForwardKinematics(SkeletonRules.POSES["idle"], w.pos, w.yaw));
                        var h = MeetBody(skel, big, origin, rd, best?.dist ?? maxDist, null, volumes);
                        if (h != null)
                        {
                            best = Js.Make(new RayHit { kind = "civilian", id = WalkerId(i) }, o3 =>
                            {
                                o3.Assign(h);
                            });
                        }
                    }
                );
            }
            // The ambulance crew: friendly fire is fire (playtest, Dec 10). Reported as civilians, id `medic:<i>`.
            if (opts.civilians != false)
            {
                (world.ems?.medics ?? new List<Medic>()).ForAll(
                    (m, i) =>
                    {
                        var lies = world.bodies?[$"medic:{Js.Str(i)}"]?.rd;
                        // Sat in the ambulance, only a shot that can get in through its windows finds them.
                        if (m.gone || m.seat != null && !Js.Truthy(opts.glass) || m.down == true && lies == null)
                            return;
                        if (Past(lies, m.pos, origin, rd, best?.dist ?? maxDist, big)) return;
                        var (skel, volumes) = Held(m, lies, big, () => SkeletonRules.ForwardKinematics(
                            m.pose,
                            Js.Truthy(m.up) ? new Vec3(m.pos) { y = m.pos.y + m.up.Value } : m.pos,
                            m.yaw
                        ));
                        var h = MeetBody(skel, big, origin, rd, best?.dist ?? maxDist, null, volumes);
                        if (h != null)
                        {
                            best = Js.Make(new RayHit { kind = "civilian", id = $"medic:{Js.Str(i)}" }, o4 =>
                            {
                                o4.Assign(h);
                            });
                        }
                    }
                );
            }
            // The fire department, the same way (id `fire:<i>`).
            if (opts.civilians != false)
            {
                (world.fireCrew?.men ?? new List<FireMan>()).ForAll(
                    (m, i) =>
                    {
                        var lies = world.bodies?[$"fire:{Js.Str(i)}"]?.rd;
                        if (m.gone || m.act == "down" && lies == null) return;
                        if (Past(lies, m.pos, origin, rd, best?.dist ?? maxDist, big)) return;
                        var (skel, volumes) = Held(m, lies, big, () => SkeletonRules.ForwardKinematics(
                            FireCrewPose.CrewPose(m.act, world.t - m.since, i),
                            new Vec3(m.pos) { y = m.pos.y + (m.up ?? 0) },
                            m.yaw
                        ));
                        var h = MeetBody(skel, big, origin, rd, best?.dist ?? maxDist, null, volumes);
                        if (h != null)
                        {
                            best = Js.Make(new RayHit { kind = "civilian", id = $"fire:{Js.Str(i)}" }, o5 =>
                            {
                                o5.Assign(h);
                            });
                        }
                    }
                );
            }
            // The K9 handler, the same way.
            var k9 = world.k9;
            if (opts.civilians != false && k9 != null && k9.phase != "waiting" && k9.phase != "gone")
            {
                var h = k9.handler;
                var skel = Bodies.BodyOf(world, Others.HANDLER) ?? SkeletonRules.ForwardKinematics(
                    SkeletonRules.POSES["idle"],
                    h.pos,
                    h.yaw
                );
                var met = MeetBody(skel, big, origin, rd, best?.dist ?? maxDist);
                if (met != null)
                {
                    best = Js.Make(new RayHit { kind = "civilian", id = Others.HANDLER }, o6 =>
                    {
                        o6.Assign(met);
                    });
                }
            }
            // Partners on a co-op call: a stray round can find one (plan O9). Only checked when the caller
            // says which officer fired; the hit is tagged `officer:<index>`.
            if (opts.shooter != null)
            {
                world.officers.ForAll(
                    (o, oi) =>
                    {
                        if (oi == opts.shooter
                            || o.away == true
                            || o.seated == true
                            && !Js.Truthy(opts.glass))
                            return;
                        // Their real body, like everybody else's: where a round lands is where the hole is. On the
                        // ground it is the limp body that is hit.
                        var who = $"officer:{Js.Str(oi)}";
                        var limp = o.seated == true ? null : Bodies.BodyOf(world, who);
                        if (!o.alive && limp == null) return;
                        var met = MeetBody(limp ?? OfficerBody(world, o), big, origin, rd, best?.dist ?? maxDist);
                        if (met == null) return;
                        best = new RayHit2 {
                            kind = "world",
                            p = met.p,
                            n = met.n,
                            dist = met.dist,
                            tag = who,
                            zone = met.zone,
                            limb = met.part,
                            local = met.local,
                        };
                    }
                );
            }
            // Raccoons and the K9 stop a round too: tagged `critter:<id>` and `k9`, and only for somebody pulling a trigger.
            var animals = opts.critters == true || opts.shooter != null;
            void Animal(string tag, AnimalHit h)
            {
                if (h == null || h.t > maxDist || best != null && h.t >= best.dist) return;
                best = new RayHit2 {
                    kind = "world",
                    p = At(origin, rd, h.t),
                    n = h.n,
                    dist = h.t,
                    tag = tag,
                    part = h.part,
                };
            }
            void Raccoon(Critter c, string stance)
            {
                Animal(
                    $"{CrittersRules.CRITTER_TAG}{Js.Str(c.id)}",
                    AnimalShape.HitAnimal(
                        RayCapsule,
                        origin,
                        rd,
                        AnimalShape.RACCOON[stance],
                        new HitAnimalAt(c) { y = SharedTerrain.HeightAt(world.level, c.x, c.z) + c.y }
                    )
                );
            }
            var dog = animals
            && world.k9 != null
            && world.k9.phase != "waiting"
            && world.k9.phase != "gone"
                ? world.k9
                : null;
            void Biscuit()
            {
                var pos = dog.dog.pos;
                var yaw = dog.dog.yaw;
                var mode = dog.dog.mode;
                var y = SharedTerrain.HeightAt(world.level, pos.x, pos.z);
                var place = new HitAnimalAt {
                    x = pos.x,
                    y = y + (dog.down?.y ?? 0),
                    z = pos.z,
                    yaw = yaw,
                    size = K9Hurt.DOG_SIZE,
                };
                Animal(
                    K9Hurt.K9_TAG,
                    AnimalShape.HitAnimal(RayCapsule, origin, rd, AnimalShape.DOG[K9Hurt.DogStance(mode)], place)
                );
            }
            if (animals)
                foreach (var c in world.critters?.list ?? new List<Critter>())
                    if (c.st != "dead" && !(c.st == "cling" && c.on == opts.shooter))
                        Raccoon(
                            c,
                            c.st == "down" ? "down" : c.st == "beg" || c.st == "cling" || c.st == "eat" ? "up" : "stand"
                        );
            if (dog != null && dog.down == null) Biscuit();
            if (animals)
            {
                foreach (var c in world.swarm?.list ?? new List<Drone>())
                {
                    var t = SwarmShape.MeetDrone(c, origin, rd);
                    if (t < 0 || t > maxDist || best != null && t >= best.dist) continue;
                    var n = new Vec3 { x = -rd.x, y = -rd.y, z = -rd.z };
                    best = new RayHit2 {
                        kind = "world",
                        p = At(origin, rd, t),
                        n = n,
                        dist = t,
                        tag = $"{SwarmShape.DRONE_TAG}{Js.Str(c.id)}",
                        part = "body",
                    };
                }
            }
            var solid = StopCar.GeometryNow(world).colliders;
            var cars = Js.Truthy(opts.glass) ? CarGlass.ThroughCars(world, solid, origin, rd, maxDist) : null;
            if (cars != null)
            {
                var pane = Js.Same(opts.glass, "stop") ? cars.panes.At(0) : null;
                var stop = (IThroughCarsResultMetal)pane ?? cars.metal;
                if (stop != null && (best == null || stop.dist < best.dist))
                    best = new RayHit2 {
                        kind = "world",
                        p = At(origin, rd, stop.dist),
                        n = stop.n,
                        dist = stop.dist,
                        tag = pane != null ? "glass" : "car",
                        pane = pane != null ? pane : null,
                    };
            }
            foreach (var i in ColliderGrid.BoxesNearRay(solid, origin, rd, maxDist))
            {
                if (cars?.mine.Has(i) == true) continue;
                var c = solid[(int)i];
                var r = RayBox(origin, rd, c.center, c.half);
                if (r == null || r.t > maxDist || best != null && r.t >= best.dist) continue;
                best = new RayHit2 { kind = "world", p = At(origin, rd, r.t), n = r.n, dist = r.t, tag = c.tag };
            }
            (world.level.doors ?? new List<Door>()).ForAll(
                (def, i) =>
                {
                    if (def.kind == "gate" || world.doors.At(i)?.off != null) return;
                    if (!Doors.DoorNearRay(def, origin, rd, maxDist)) return;
                    var part7 = Doors.DoorSegment(def, world.doors.At(i)?.angle ?? 0);
                    var a = part7[0];
                    var b = part7[1];
                    var r = RayPanel(origin, rd, a, b, DOOR_HEIGHT);
                    if (r == null || r.t > maxDist || best != null && r.t >= best.dist) return;
                    best = new RayHit2 {
                        kind = "world",
                        p = At(origin, rd, r.t),
                        n = r.n,
                        dist = r.t,
                        tag = $"door:{def.id}",
                    };
                }
            );
            if (world.level.terrain != null)
            {
                var t = RayHill(world.level, origin, rd, best != null ? Math.Min(maxDist, best.dist) : maxDist);
                if (t >= 0)
                {
                    var p = At(origin, rd, t);
                    best = new RayHit2 {
                        kind = "world",
                        p = p,
                        n = SlopeAt(world.level, p.x, p.z),
                        dist = t,
                        tag = "ground",
                    };
                }
            }
            else if (rd.y < -1e-9)
            {
                var t = ToGround(world.level, origin, rd);
                if (t >= 0 && t <= maxDist && (best == null || t < best.dist))
                    best = new RayHit2 {
                        kind = "world",
                        p = At(origin, rd, t),
                        n = new Vec3 { x = 0, y = 1, z = 0 },
                        dist = t,
                        tag = "ground",
                    };
            }
            if (Js.Truthy(world.level.hills?.Count))
            {
                var t = RayHumps(world.level, origin, rd, Math.Min(maxDist, best?.dist ?? maxDist));
                if (t >= 0)
                {
                    var p = At(origin, rd, t);
                    best = new RayHit2 {
                        kind = "world",
                        p = p,
                        n = SlopeAt(world.level, p.x, p.z),
                        dist = t,
                        tag = "ground",
                    };
                }
            }
            // A body on the ground takes a round that would have gone into the dirt. It never shields anybody.
            var end = best;
            if (animals
                && (end == null
                || end.kind == "world"
                && !Js.Truthy(end.part)
                && !((RayHit2)end).tag.Starts("officer:")))
            {
                foreach (var c in world.critters?.list ?? new List<Critter>())
                    if (c.st == "dead" && c.burst != true) Raccoon(c, "down");
                if (dog?.down != null) Biscuit();
            }
            if (cars != null && Js.IsList(opts.glass))
            {
                var far = best?.dist ?? maxDist;
                Js.ListOf<PaneHit>(opts.glass).AddAll(cars.panes.FindAll(p => p.dist < far));
            }
            return best;
        }
    }
}
