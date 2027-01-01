using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    /// <summary>A car that was run into, on its way: how fast over the ground (m/s), how fast it turns (rad/s), since when.</summary>
    public sealed class Shunt
    {
        public double x;
        public double z;
        public double spin;
        public double at;
        /// <summary>It has come to rest: from then on whoever is in it only sits there for a moment.</summary>
        public double? still;
    }

    public sealed partial class Vehicle
    {
        /// <summary>With `Smash.On`: hit by another car, and not yet over it.</summary>
        public Shunt shunt;
    }

    /// <summary>
    /// Harder car crashes, written in C# only, and off unless the game is started with `--crumple`: Eric sees a clip first.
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
                if (car.ai != null && world.t < still + SITS) return true;
                car.shunt = null;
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
