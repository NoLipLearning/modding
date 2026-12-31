// From packages/sim/src/pursuitCrash.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The crash (trunk and spikes plan, step K4). The runner always ends up in a building. Once its
    /// tyres are gone, or it has got past the strip and run on a couple of blocks, it leaves the road
    /// along a spin-out path: one smooth curve from where it is to a crash target written into the
    /// level, fishtailing as it goes. It is not free physics, so both co-op players see the same crash.
    ///
    /// A target is only used when the whole curve to it is clear of other buildings and of every
    /// officer, so the car never goes through a wall on the way and never lands on anybody.
    /// </summary>
    public sealed partial class CrashTarget
    {
        public string id;
        public string name;
        public XZ at;
        public XZ into;
        public double? depth;
        public string line;
    }

    public sealed partial class CrashPlan
    {
        public string target;
        public double t0;
        public double dur;
        public double x0;
        public double z0;
        public double yaw0;
        public double x3;
        public double z3;
        public double yaw3;
        public double v0;
        public double wob;
    }

    public sealed partial class CurveResult
    {
        public double x;
        public double z;
        public double tx;
        public double tz;
    }

    public sealed partial class Found2
    {
        public CrashPlan plan;
        public double ahead;
    }

    public sealed partial class Pose
    {
        public double x;
        public double z;
        public double yaw;
        public double speed;
        public bool done;
    }

    public static class PursuitCrash
    {
        /// <summary>The level's crash targets (none on a level without them).</summary>
        public static List<CrashTarget> CrashTargets(Level level) => level.crashTargets ?? new List<CrashTarget>();

        /// <summary>How far into the front the nose ends up, unless the target says otherwise (m).</summary>
        internal const double DEPTH = 1;

        /// <summary>Speed at the wall (m/s; about 32 km/h, after scrubbing most of it off on its rims).</summary>
        public const double IMPACT_SPEED = 9;

        /// <summary>How far ahead a target has to be to be reachable, and how far is too far (m).</summary>
        internal const double MIN_AHEAD = 14;

        internal const double MAX_AHEAD = 78;

        /// <summary>Nobody on foot is ever nearer the car's path than this (m, from the car's centre line).</summary>
        public const double CRASH_CLEAR = 2.4;

        internal const double STEPS = 32;

        internal static readonly WeakMap<object, List<IAabb>> walls = new WeakMap<object, List<IAabb>>();

        /// <summary>Everything solid enough to stop a car: buildings, houses, parked cars, skips.</summary>
        internal static List<IAabb> Obstacles(Level level)
        {
            var list = walls.Get(level);
            if (list == null)
            {
                list = new List<IAabb>(level.solids.FindAll(
                    s => Math.Min(s.maxX - s.minX, s.maxZ - s.minZ) >= 1
                    && (s.maxX - s.minX) * (s.maxZ - s.minZ) >= 3
                )) { Js.Spread((level.buildings ?? new List<Building>()).ConvertAll(b => b.area)) };
                walls.Set(level, list);
            }
            return list;
        }

        /// <summary>Whether a car-sized box at this pose overlaps an axis-aligned box.</summary>
        internal static bool CarHits(double x, double z, double yaw, IAabb b, double pad)
        {
            var s = V8.Sin(yaw);
            var c = V8.Cos(yaw);
            var hx = VehicleRules.CAR_HALF.x + pad;
            var hz = VehicleRules.CAR_HALF.z + pad;
            // The world axes.
            var ex = Math.Abs(c) * hx + Math.Abs(s) * hz;
            var ez = Math.Abs(s) * hx + Math.Abs(c) * hz;
            if (x + ex <= b.minX || x - ex >= b.maxX || z + ez <= b.minZ || z - ez >= b.maxZ) return false;
            // The car's own axes.
            var bx = (b.minX + b.maxX) / 2 - x;
            var bz = (b.minZ + b.maxZ) / 2 - z;
            var bw = (b.maxX - b.minX) / 2;
            var bd = (b.maxZ - b.minZ) / 2;
            if (Math.Abs(bx * c - bz * s) >= hx + bw * Math.Abs(c) + bd * Math.Abs(s)) return false;
            if (Math.Abs(bx * s + bz * c) >= hz + bw * Math.Abs(s) + bd * Math.Abs(c)) return false;
            return true;
        }

        /// <summary>The point and direction `u` (0 to 1) of the way along a plan's curve.</summary>
        internal static CurveResult Curve(CrashPlan p, double u)
        {
            var L = V8.Hypot(p.x3 - p.x0, p.z3 - p.z0);
            var x1 = p.x0 + V8.Sin(p.yaw0) * L * 0.45;
            var z1 = p.z0 + V8.Cos(p.yaw0) * L * 0.45;
            var x2 = p.x3 - V8.Sin(p.yaw3) * L * 0.35;
            var z2 = p.z3 - V8.Cos(p.yaw3) * L * 0.35;
            var v = 1 - u;
            var a = v * v * v;
            var b = 3 * v * v * u;
            var c = 3 * v * u * u;
            var d = u * u * u;
            return new CurveResult {
                x = a * p.x0 + b * x1 + c * x2 + d * p.x3,
                z = a * p.z0 + b * z1 + c * z2 + d * p.z3,
                tx = 3 * v * v * (x1 - p.x0) + 6 * v * u * (x2 - x1) + 3 * u * u * (p.x3 - x2),
                tz = 3 * v * v * (z1 - p.z0) + 6 * v * u * (z2 - z1) + 3 * u * u * (p.z3 - z2),
            };
        }

        /// <summary>Distance along the curve at each of `STEPS` equal steps of `u`.</summary>
        internal static List<double> Lengths(CrashPlan p)
        {
            var @out = new List<double> { 0 };
            var last = Curve(p, 0);
            for (int i = 1; i <= STEPS; i++)
            {
                var q = Curve(p, i / STEPS);
                @out.Add(@out[i - 1] + V8.Hypot(q.x - last.x, q.z - last.z));
                last = q;
            }
            return @out;
        }

        /// <summary>A whole number from a seed and a salt (the pursuit's own dice, not the world's).</summary>
        internal static double Dice(double seed, double salt, double n)
        {
            var h = Js.Ushr(Js.Xor32(seed, Js.Imul(salt + 1, 2654435761d)), 0);
            h = Js.Imul(Js.Xor32(h, Js.Ushr(h, 16)), 2246822507d);
            h = Js.Imul(Js.Xor32(h, Js.Ushr(h, 13)), 3266489909d);
            return Js.Ushr(Js.Xor32(h, Js.Ushr(h, 16)), 0) % n;
        }

        /// <summary>
        /// Picks a crash target the car can reach from where it is now, and the curve to it. Null when
        /// nothing ahead is reachable yet (the car carries on along the road and asks again).
        /// </summary>
        public static CrashPlan PlanCrash(World world, Pursuit p, Vehicle car)
        {
            var all = CrashTargets(world.level);
            var fx = V8.Sin(car.yaw);
            var fz = V8.Cos(car.yaw);
            var found = new List<Found2>();
            foreach (var t in all.Each())
            {
                var dx = t.at.x - car.pos.x;
                var dz = t.at.z - car.pos.z;
                var ahead = dx * fx + dz * fz;
                var lat = Math.Abs(dx * fz - dz * fx);
                if (ahead < MIN_AHEAD || ahead > MAX_AHEAD || lat > ahead * 0.9 + 3) continue;
                // It arrives turned partly into the wall and partly the way it was going.
                var ix = t.into.x * 0.85 + fx * 0.55;
                var iz = t.into.z * 0.85 + fz * 0.55;
                var il = Js.Or(V8.Hypot(ix, iz), 1);
                ix /= il;
                iz /= il;
                // Coming at the wall from behind it is no good.
                if (ix * t.into.x + iz * t.into.z < 0.5) continue;
                var back = VehicleRules.CAR_HALF.z - (t.depth ?? DEPTH);
                var v0 = Math.Max(car.speed, IMPACT_SPEED + 1);
                var plan = new CrashPlan {
                    target = t.id,
                    t0 = world.t,
                    dur = 0,
                    x0 = car.pos.x,
                    z0 = car.pos.z,
                    yaw0 = car.yaw,
                    x3 = t.at.x - ix * back,
                    z3 = t.at.z - iz * back,
                    yaw3 = V8.Atan2(ix, iz),
                    v0 = v0,
                    wob = Js.Truthy(Dice(p.seed, 22, 2)) ? 1 : -1,
                };
                var len = Lengths(plan)[(int)STEPS];
                plan.dur = len / ((v0 + IMPACT_SPEED) / 2);
                if (Clear(world, plan, t)) found.Add(new Found2 { plan = plan, ahead = ahead });
            }
            if (found.Count == 0) return null;
            // One of the nearer ones, so it happens in front of whoever laid the strip.
            var nearest = Js.Min(found.ConvertAll(f => f.ahead));
            var near = found.FindAll(f => f.ahead <= nearest + 22);
            return near[(int)Dice(p.seed, 21, near.Count)].plan;
        }

        /// <summary>Whether the whole curve misses every other building and every officer.</summary>
        internal static bool Clear(World world, CrashPlan plan, CrashTarget t)
        {
            bool Own(IAabb b)
            {
                // The front it is aimed at (and whatever stands right behind that front).
                var px = t.at.x + t.into.x * 0.6;
                var pz = t.at.z + t.into.z * 0.6;
                if (px > b.minX && px < b.maxX && pz > b.minZ && pz < b.maxZ) return true;
                var nx = Math.Max(b.minX, Math.Min(t.at.x, b.maxX));
                var nz = Math.Max(b.minZ, Math.Min(t.at.z, b.maxZ));
                return V8.Hypot(nx - t.at.x, nz - t.at.z) < 0.3;
            }
            var boxes = Obstacles(world.level).FindAll(b => !Own(b));
            for (int i = 0; i <= STEPS * 2; i++)
            {
                var q = Curve(plan, i / (STEPS * 2));
                var yaw = V8.Atan2(q.tx, q.tz);
                foreach (var b in boxes.Each()) if (CarHits(q.x, q.z, yaw, b, 0.3)) return false;
                foreach (var o in world.officers)
                {
                    if (o.seated == true) continue;
                    var ox = o.pos.x - q.x;
                    var oz = o.pos.z - q.z;
                    var s = V8.Sin(yaw);
                    var c = V8.Cos(yaw);
                    // Measured from the car's footprint, not its middle.
                    var side = Math.Max(0, Math.Abs(ox * c - oz * s) - VehicleRules.CAR_HALF.x);
                    var along = Math.Max(0, Math.Abs(ox * s + oz * c) - VehicleRules.CAR_HALF.z);
                    if (V8.Hypot(side, along) < CRASH_CLEAR - VehicleRules.CAR_HALF.x) return false;
                }
            }
            return true;
        }

        /// <summary>Where the car is `dt` seconds into its spin-out. `done` once it is in the wall.</summary>
        public static Pose CrashPose(CrashPlan plan, double dt)
        {
            var tt = Math.Max(0, Math.Min(plan.dur, dt));
            var table = Lengths(plan);
            var len = table[(int)STEPS];
            var dist = Math.Min(len, plan.v0 * tt + (IMPACT_SPEED - plan.v0) / (2 * plan.dur) * tt * tt);
            double i = 1;
            while (i < STEPS && table[(int)i] < dist) i++;
            var span = Js.Or(table[(int)i] - table[(int)(i - 1)], 1);
            var u = (i - 1 + (dist - table[(int)(i - 1)]) / span) / STEPS;
            var q = Curve(plan, u);
            var k = tt / plan.dur;
            // Fishtailing: wide swings at first, settling as it runs out of road.
            var tail = plan.wob * V8.Sin(tt * 7.5) * (0.42 * (1 - k) + 0.08) * Math.Min(1, tt * 3);
            return new Pose {
                x = q.x,
                z = q.z,
                yaw = V8.Atan2(q.tx, q.tz) + tail * (1 - k * k),
                speed = plan.v0 + (IMPACT_SPEED - plan.v0) * k,
                done = dt >= plan.dur,
            };
        }
    }
}
