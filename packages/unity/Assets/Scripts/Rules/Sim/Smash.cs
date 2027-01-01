using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    /// <summary>A car that was run into, on its way: how fast over the ground (m/s), how fast it turns (rad/s), since when.</summary>
    public sealed class Shunt : ICopy
    {
        public double x;
        public double z;
        public double spin;
        public double at;
        /// <summary>It has come to rest: from then on whoever is in it only sits there for a moment.</summary>
        public double? still;
        /// <summary>Back to its lane: from (x0, z0) facing yaw0 to (x1, z1) facing yaw1, since `goes`, taking `secs`.</summary>
        public double? goes;
        public double secs;
        public double x0;
        public double z0;
        public double yaw0;
        public double x1;
        public double z1;
        public double yaw1;
        public double next;
        /// <summary>Only what can be copied is written down for a friend who joins (Runtime/Json.cs).</summary>
        public object Copy() => MemberwiseClone();
    }

    public sealed partial class Vehicle
    {
        /// <summary>With `Smash.On`: hit by another car, and not yet over it.</summary>
        public Shunt shunt;
    }

    /// <summary>
    /// Harder car crashes, written in C# only, and on unless the game is started with `--old-crashes` (Eric said yes to the clip, Jan 1).
    /// Here is the part of it that is a rule: a car that is run into gets shoved and spun, and takes along who and what is in its way,
    /// the next car too. What bends, breaks and comes off is for the eye, and follows from the dents (Cars/Cars.cs, Cars/Paint).
    /// </summary>
    public static class Smash
    {
        /// <summary>Everybody in a co-op call needs the same answer. Set before the first level is built.</summary>
        public static bool On;

        /// <summary>From here on (m/s) a hit shoves, and what the tyres do against it: sideways, along the car, and turning.</summary>
        internal const double FROM = 6;
        internal const double ACROSS = 7;
        internal const double ALONG = 5;
        internal const double TURNS = 2.6;
        internal const double MOST_SPIN = 3.4;

        /// <summary>Somebody who gets up beside a car does it clear of the metal: this far (m).</summary>
        internal const double UP = 0.4;

        internal static void Clear(World world, ref double x, ref double z)
        {
            foreach (var car in world.cars.Each())
            {
                var half = car.half ?? VehicleRules.CAR_HALF;
                double s = V8.Sin(car.yaw), c = V8.Cos(car.yaw), dx = x - car.pos.x, dz = z - car.pos.z;
                double ax = dx * c - dz * s, az = dx * s + dz * c;
                double ox = half.x + UP - Math.Abs(ax), oz = half.z + UP - Math.Abs(az);
                if (ox <= 0 || oz <= 0) continue;
                if (ox < oz) ax += ax < 0 ? -ox : ox;
                else az += az < 0 ? -oz : oz;
                x = car.pos.x + ax * c + az * s;
                z = car.pos.z - ax * s + az * c;
            }
        }

        /// <summary>So fast a crash makes people beside it stumble, and so fast it takes them off their feet (m/s).</summary>
        internal const double JUMP = 9;
        internal const double FELLS = 14;

        /// <summary>How long a driver in traffic sits there after it (s).</summary>
        internal const double SITS = 3.5;

        /// <summary>Its weight, an ordinary car being 1.</summary>
        internal static double Weight(Vehicle car)
        {
            var half = car.half ?? VehicleRules.CAR_HALF;
            return V8.Pow(half.x * half.z / (VehicleRules.CAR_HALF.x * VehicleRules.CAR_HALF.z), 2.2) * (car.suv == true ? 1.25 : 1);
        }

        /// <summary>
        /// Some cars stay where they are: the pursuit's go along their path, somebody is being dealt with at the stopped one, or loaded
        /// into the ambulance, and one may sit in the hole in the road.
        /// </summary>
        static bool Fast(Vehicle car) =>
            car.rail != null || car.window != null || car.loading == true || car.pit != null || car.hirail == true || Js.Truthy(car.by)
            || car.fuse != null && car.wreck != null || car.leaves != null && car.leaves.Exists(a => Math.Abs(a) > 0.05) || (car.rear ?? 0) > 0.05;

        /// <summary>`car` ran into `other` at that speed over the ground, there. What `car` keeps of its speed (0 to 1), or null: nothing was shoved.</summary>
        internal static double? Hit(World world, Vehicle other, Vec3 at, double vx, double vz, double weight)
        {
            if (!On || other == null || Fast(other)) return null;
            var v = V8.Hypot(vx, vz);
            if (v < FROM) return null;
            // Only what goes into it: a scrape along its side pushes little.
            double nx = other.pos.x - at.x, nz = other.pos.z - at.z;
            var mass = Weight(other);
            var share = weight / (weight + mass);
            var s = other.shunt ?? new Shunt();
            var (px, pz) = (vx * share * 1.2, vz * share * 1.2);
            if (other.shunt == null && Math.Abs(other.speed) > 0.1)
            {
                var way = other.yaw + (other.drift ?? 0);
                (s.x, s.z) = (V8.Sin(way) * other.speed, V8.Cos(way) * other.speed);
            }
            s.x += px;
            s.z += pz;
            // A push beside its middle turns it: the spot seen from the middle, across the push.
            var half = other.half ?? VehicleRules.CAR_HALF;
            var hard = (half.x * half.x + half.z * half.z) / 3;
            s.spin = Within(s.spin + (-nz * px + nx * pz) * 0.55 / hard, MOST_SPIN);
            (s.at, s.still) = (world.t, null);
            other.shunt = s;
            other.slide = null;
            return 1 - share;
        }

        /// <summary>
        /// Metal and glass fly where a car crashed hard: whoever stands right there is knocked over, and a few steps away they stumble back.
        /// (An officer only stumbles: nobody loses the game's controls to somebody else's crash.) Not through a wall.
        /// </summary>
        internal static void Near(World world, Vehicle car, Vec3 at, double speed)
        {
            if (!On || speed < JUMP) return;
            foreach (var p in CarHit.OnFoot(world))
            {
                double dx = p.pos.x - at.x, dz = p.pos.z - at.z;
                var d = V8.Hypot(dx, dz);
                if (d > 5 || d < 1e-3 || CarHit.Reeling(world, p.id) || CarHit.CrewOf(car, p.kind)) continue;
                // (Over the roofs of the cars.)
                if (!Raycast.LineOfSight(world, new Vec3 { x = car.pos.x, y = p.pos.y + 3, z = car.pos.z }, new Vec3(p.pos) { y = p.pos.y + 2 })) continue;
                // Away from the car, rather than along it.
                double ax = p.pos.x - car.pos.x, az = p.pos.z - car.pos.z;
                double sin = V8.Sin(car.yaw), cos = V8.Cos(car.yaw), side = ax * cos - az * sin < 0 ? -1 : 1;
                var dir = new XZ { x = dx / d + cos * side, z = dz / d - sin * side };
                var l = Js.Or(V8.Hypot(dir.x, dir.z), 1);
                (dir.x, dir.z) = (dir.x / l, dir.z / l);
                if (speed >= FELLS && d < 3.6 && p.kind != "officer")
                {
                    CarHit.BowlOver(world, p, dir, 3.2, "debris");
                    continue;
                }
                CarHit.Reel(world, p.id, dir, 3);
                CarHit.Startle(world, p);
            }
        }

        static double Within(double v, double most) => Math.Max(-most, Math.Min(most, v));
        static double Less(double v, double by) => Js.Sign(v) * Math.Max(0, Math.Abs(v) - by);

        /// <summary>One tick of a shoved car. True while it is being shoved: nobody steers it.</summary>
        internal static bool Shoved(World world, Vehicle car)
        {
            var s = car.shunt;
            if (s == null) return false;
            if (car.rail != null || car.loading == true || car.pit != null)
            {
                car.shunt = null;
                return false;
            }
            if (s.still is { } still)
            {
                car.speed = 0;
                car.drift = null;
                // Who plays has the wheel back at once.
                if (car.ai == null || car.ai.mode != "drive") car.shunt = null;
                else if (s.goes != null) Home(world, car, s);
                // (Every two seconds he looks whether there is a way back to the road.)
                else if (world.t >= still + SITS && (world.tick + car.id.Length) % 60 == 0) Way(world, car, s, still);
                return car.ai != null;
            }
            // The tyres: they let it roll on, and hold hard against going sideways.
            double sin = V8.Sin(car.yaw), cos = V8.Cos(car.yaw);
            var along = Less(s.x * sin + s.z * cos, ALONG * Types.DT);
            var across = Less(s.x * cos - s.z * sin, ACROSS * Types.DT);
            (s.x, s.z) = (along * sin + across * cos, along * cos - across * sin);
            s.spin = Less(s.spin, TURNS * Types.DT);
            var v = V8.Hypot(s.x, s.z);
            if (v < 0.4 && Math.Abs(s.spin) < 0.3 || world.t - s.at > 5)
            {
                (s.still, car.speed, car.drift, car.steer) = (world.t, 0, null, 0);
                return true;
            }
            var was = new StandUpWas { pos = new Vec3(car.pos), yaw = car.yaw };
            car.pos = new Vec3(car.pos) { x = car.pos.x + s.x * Types.DT, z = car.pos.z + s.z * Types.DT };
            car.yaw = SharedMath.WrapAngle(car.yaw + s.spin * Types.DT);
            if (VehicleRules.Hits(world, car)) Stopped(world, car, s, was, v);
            Show(car, s);
            Sweep(world, car, s);
            return true;
        }

        /// <summary>
        /// A driver in traffic looks for a way back to the lane: a curve from where the car stands to some way down its route, with nothing
        /// in it. If there is none the wreck stays, and is towed once nobody is about to see it: a car as good as new drives on.
        /// </summary>
        static void Way(World world, Vehicle car, Shunt s, double still)
        {
            var pts = world.level.routes?.Find(r => r.id == car.ai.route)?.points;
            if (pts == null) { car.shunt = null; return; }
            int n = pts.Count, leg = 0;
            double best = double.PositiveInfinity, at = 0;
            for (var i = 0; i < n; i++)
            {
                XZ a = pts[i], b = pts[(i + 1) % n];
                var l = Js.Or(V8.Hypot(b.x - a.x, b.z - a.z), 1);
                var k = Math.Max(0, Math.Min(l, ((car.pos.x - a.x) * (b.x - a.x) + (car.pos.z - a.z) * (b.z - a.z)) / l));
                var d = V8.Hypot(a.x + (b.x - a.x) * k / l - car.pos.x, a.z + (b.z - a.z) * k / l - car.pos.z);
                if (d >= best) continue;
                (best, leg, at) = (d, i, k);
            }
            // So far down the route from there: where, which way, and the point it goes to next.
            (double x, double z, double yaw, double next) Down(double far)
            {
                var (i, k) = (leg, at + far);
                for (var guard = 0; guard < n; guard++)
                {
                    XZ a = pts[i], b = pts[(i + 1) % n];
                    var l = Js.Or(V8.Hypot(b.x - a.x, b.z - a.z), 1);
                    if (k <= l) return (a.x + (b.x - a.x) * k / l, a.z + (b.z - a.z) * k / l, V8.Atan2(b.x - a.x, b.z - a.z), (i + 1) % n);
                    k -= l;
                    i = (i + 1) % n;
                }
                return (pts[i].x, pts[i].z, car.yaw, (i + 1) % n);
            }
            foreach (var far in new double[] { 8, 13, 19, 26 })
            {
                var to = Down(far);
                (s.x0, s.z0, s.yaw0) = (car.pos.x, car.pos.z, car.yaw);
                (s.x1, s.z1, s.yaw1, s.next) = (to.x, to.z, to.yaw, to.next);
                var free = true;
                var ghost = new Vehicle(car) { pos = new Vec3(car.pos) };
                var length = 0.0;
                for (var k = 1; k <= 24 && free; k++)
                {
                    var (x, z, yaw) = Along(s, k / 24.0);
                    length += V8.Hypot(x - ghost.pos.x, z - ghost.pos.z);
                    (ghost.pos.x, ghost.pos.z, ghost.yaw) = (x, z, yaw);
                    // (Where it stands it may touch what it was shoved against.)
                    free = k < 3 || !VehicleRules.Hits(world, ghost);
                }
                if (!free) continue;
                (s.goes, s.secs) = (world.t, length / 4.5 + 0.8);
                return;
            }
            if (world.t < still + 20) return;
            foreach (var far in new double[] { 30, 60, 90, 120 })
            {
                var to = Down(far);
                bool Near(Vec3 p, double d) => V8.Hypot(p.x - to.x, p.z - to.z) < d;
                if (world.officers.Exists(o => Near(o.pos, 45) || V8.Hypot(o.pos.x - car.pos.x, o.pos.z - car.pos.z) < 45)) continue;
                if (world.cars.Exists(c => c != car && Near(c.pos, 9))) continue;
                car.pos = new Vec3(car.pos) { x = to.x, z = to.z };
                (car.yaw, car.ai.next, car.dents, car.shunt, car.speed) = (to.yaw, to.next, null, null, 2);
                return;
            }
        }

        /// <summary>Where it is on its way back, `k` from 0 to 1: off the way it faces, and into the lane the way that runs.</summary>
        static (double x, double z, double yaw) Along(Shunt s, double k)
        {
            var l = Math.Max(5, V8.Hypot(s.x1 - s.x0, s.z1 - s.z0) * 1.1);
            double ax = V8.Sin(s.yaw0) * l, az = V8.Cos(s.yaw0) * l, bx = V8.Sin(s.yaw1) * l, bz = V8.Cos(s.yaw1) * l;
            double k2 = k * k, k3 = k2 * k;
            double At(double p, double m, double q, double o) => (2 * k3 - 3 * k2 + 1) * p + (k3 - 2 * k2 + k) * m + (3 * k2 - 2 * k3) * q + (k3 - k2) * o;
            double Goes(double p, double m, double q, double o) => (6 * k2 - 6 * k) * p + (3 * k2 - 4 * k + 1) * m + (6 * k - 6 * k2) * q + (3 * k2 - 2 * k) * o;
            return (At(s.x0, ax, s.x1, bx), At(s.z0, az, s.z1, bz), V8.Atan2(Goes(s.x0, ax, s.x1, bx), Goes(s.z0, az, s.z1, bz)));
        }

        static void Home(World world, Vehicle car, Shunt s)
        {
            var k = Math.Min(1, (world.t - s.goes.Value) / s.secs);
            // (Sets off gently.)
            var (x, z, yaw) = Along(s, k * k * (1.6 - 0.6 * k) );
            var ghost = new Vehicle(car) { pos = new Vec3(car.pos) { x = x, z = z }, yaw = yaw };
            var near = world.officers.Exists(o => o.alive && o.seated != true && MessRules.Gap(ghost, o.pos) < 0.6) || CarHit.OnFoot(world).Exists(p => MessRules.Gap(ghost, p.pos) < 0.4);
            if (near || world.t - s.goes > 1 && VehicleRules.Hits(world, ghost))
            {
                // Somebody is in the way by now: it waits, and looks again.
                (s.goes, s.still, car.speed) = (null, world.t, 0);
                return;
            }
            car.speed = V8.Hypot(x - car.pos.x, z - car.pos.z) / Types.DT;
            car.pos = ghost.pos;
            car.yaw = SharedMath.WrapAngle(yaw);
            if (k < 1) return;
            car.ai.next = s.next;
            (car.ai.off, car.ai.blockedT, car.shunt) = (null, null, null);
        }

        /// <summary>It was shoved into something itself.</summary>
        static void Stopped(World world, Vehicle car, Shunt s, StandUpWas was, double v)
        {
            // (`Touched` looks from the end the car goes to.)
            var fast = car.speed;
            car.speed = s.x * V8.Sin(car.yaw) + s.z * V8.Cos(car.yaw);
            var hit = VehicleRules.Touched(world, car);
            car.speed = fast;
            var yaw = car.yaw;
            (car.pos, car.yaw) = (was.pos, was.yaw);
            double nx = 0, nz = 0;
            if (hit != null)
            {
                (nx, nz) = (hit.at.x - car.pos.x, hit.at.z - car.pos.z);
                var l = Js.Or(V8.Hypot(nx, nz), 1);
                (nx, nz) = (nx / l, nz / l);
            }
            var into = hit == null ? v : Math.Max(0, s.x * nx + s.z * nz);
            if (hit != null && into > FROM)
            {
                world.events.Add(new SimEvent { t = world.t, type = "carCrash", speed = into, car = car.id, at = new Vec3(hit.at) });
                CarDents.DentAt(car, hit.at, into);
                Near(world, car, hit.at, into);
                if (hit.other != null && hit.other.rail == null) CarDents.DentAt(hit.other, hit.at, into);
            }
            // What went into it goes on into the next car, or comes back a little; what went past it stays.
            var left = -0.2;
            if (hit?.other != null && Hit(world, hit.other, hit.at, nx * into, nz * into, Weight(car)) is { } kept) left = kept * 0.6;
            s.x += nx * into * (left - 1);
            s.z += nz * into * (left - 1);
            if (hit == null) (s.x, s.z) = (0, 0);
            s.spin *= -0.3;
            // It may still have room to turn where it is.
            if (Math.Abs(s.spin) < 0.3) s.spin = 0;
        }

        /// <summary>For the picture, and for everything else that asks how fast a car is: it slides, with its wheels turning as far as they can.</summary>
        static void Show(Vehicle car, Shunt s)
        {
            var v = V8.Hypot(s.x, s.z);
            if (v < 0.05)
            {
                (car.speed, car.drift) = (0, null);
                return;
            }
            var drift = SharedMath.WrapAngle(V8.Atan2(s.x, s.z) - car.yaw);
            var back = Math.Abs(drift) > Math.PI / 2;
            if (back) drift = SharedMath.WrapAngle(drift + Math.PI);
            car.speed = back ? -v : v;
            car.drift = Math.Abs(drift) < VehicleRules.NO_SLIDE ? (double?)null : drift;
        }

        /// <summary>Whoever stands where it comes along goes with it.</summary>
        static void Sweep(World world, Vehicle car, Shunt s)
        {
            var v = V8.Hypot(s.x, s.z);
            if (v < 1.5) return;
            foreach (var p in CarHit.OnFoot(world))
            {
                if (MessRules.Gap(car, p.pos) > CarHit.CAR_HIT.person + 0.05) continue;
                double dx = p.pos.x - car.pos.x, dz = p.pos.z - car.pos.z;
                if (dx * s.x + dz * s.z < 0) continue;
                var dir = new XZ { x = s.x / v, z = s.z / v };
                if (v >= CarHit.CAR_HIT.hit)
                {
                    double side = dx * V8.Cos(car.yaw) - dz * V8.Sin(car.yaw) < 0 ? -1 : 1;
                    CarHit.ThrowPerson(world, car, p, true, side, v, dir, 0.5);
                }
                else CarHit.BowlOver(world, p, dir, Math.Max(2.5, v), "skid");
            }
        }
    }
}
