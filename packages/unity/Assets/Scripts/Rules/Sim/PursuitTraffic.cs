// From packages/sim/src/pursuitTraffic.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class PursuitYieldResult
    {
        public XZ stopAt;
    }

    public static class PursuitTraffic
    {
        /// <summary>Traffic pulls over until it is this far from the middle of the road the chase is using (m).</summary>
        internal const double YIELD_AT = 3;

        /// <summary>Right against the kerb: when he is on their side of the road.</summary>
        internal const double KERB_AT = 4.6;

        internal static List<Vehicle> PursuitCars(World world) => world.cars.FindAll(c => c.rail != null);

        /// <summary>
        /// What ordinary traffic should do about the chase: pull in and stop at `stopAt` (it is beside the
        /// path and the chase is coming), `clear` (it is on the path: keep going until it is off it), or null.
        /// </summary>
        public static object PursuitYield(World world, Vehicle car)
        {
            var p = world.pursuit;
            if (p == null || p.phase == "coming" || p.phase == "over" || car.rail != null) return null;
            var point = PursuitRail.SpikePoints(world.level).Find(x => x.id == p.point);
            if (point == null) return null;
            var line = PursuitCars(world);
            // (Everybody standing still is only the end of it once they are braking for good.)
            if (line.Count == 0 || p.stop != null && line.TrueForAll(c => c.speed < 1)) return null;
            var rail = PursuitRail.RailOf(world.level, point);
            var head = Js.Max(line.ConvertAll(c => c.rail ?? 0));
            var tail = Js.Min(line.ConvertAll(c => c.rail ?? 0));
            // Only the stretch the chase has yet to cover (and a little behind its last car).
            var from = Math.Max(0, Math.Floor((tail - 12) / PursuitRail.DS));
            double to = rail.x.Length - 1;
            var near = double.PositiveInfinity;
            var at = from;
            for (double i = from; i <= to; i += 4)
            {
                var d = V8.Hypot(rail.x[(int)i] - car.pos.x, rail.z[(int)i] - car.pos.z);
                if (d < near)
                {
                    near = d;
                    at = i;
                }
            }
            if (near > 10) return null;
            var j = Math.Min(rail.x.Length - 1, at + 4);
            var k = Math.Max(0, at - 4);
            var along = V8.Atan2(rail.x[(int)j] - rail.x[(int)k], rail.z[(int)j] - rail.z[(int)k]);
            var parallel = Math.Abs(V8.Sin(car.yaw - along)) < 0.3;
            var fx = V8.Sin(car.yaw);
            var fz = V8.Cos(car.yaw);
            var ahead = 1 + Math.Abs(car.speed) * 0.9;
            if (!parallel)
            {
                // Turning or crossing: stop short of the road the chase is on, or (too close for that) carry on through.
                // (Only stop where the stopping distance still leaves it short of the chase's path.)
                if (near < ahead + 4.5) return "clear";
                var @short = new PursuitYieldResult {
                    stopAt = new XZ { x = car.pos.x + fx * ahead, z = car.pos.z + fz * ahead },
                };
                return @short;
            }
            // In its lane beside the chase: over to the kerb, away from the middle, and stop. The spot is
            // worked out from the road (not from the car's own heading, which is still crooked after a turn).
            var ax = V8.Sin(along);
            var az = V8.Cos(along);
            double sense = fx * ax + fz * az >= 0 ? 1 : -1;
            // Which side of the middle it is on (straddling the middle: its own left).
            var side = (car.pos.x - rail.x[(int)at]) * az - (car.pos.z - rail.z[(int)at]) * ax;
            if (Math.Abs(side) < 0.4) side = fz * az + fx * ax >= 0 ? 1 : -1;
            var sx = az * Js.Sign(side);
            var sz = -ax * Js.Sign(side);
            var go = (ahead + 5) * sense;
            // The point on the middle line level with the car, then forward and out to the kerb.
            var t = (car.pos.x - rail.x[(int)at]) * ax + (car.pos.z - rail.z[(int)at]) * az;
            var off = Math.Max(p.style == "wrong" && side > 0 ? KERB_AT : YIELD_AT, Math.Abs(side));
            var kerb = new PursuitYieldResult {
                stopAt = new XZ {
                    x = rail.x[(int)at] + ax * (t + go) + sx * off,
                    z = rail.z[(int)at] + az * (t + go) + sz * off,
                },
            };
            return kerb;
        }

        internal static List<XZ> BoxAxes(Vehicle c) =>
            new List<XZ> {
                new XZ { x = V8.Cos(c.yaw), z = -V8.Sin(c.yaw) },
                new XZ { x = V8.Sin(c.yaw), z = V8.Cos(c.yaw) },
            };

        /// <summary>Half the width of a car's footprint measured along `axis`.</summary>
        internal static double Reach(Vehicle c, XZ axis)
        {
            var part1 = BoxAxes(c);
            var r = part1[0];
            var f = part1[1];
            return VehicleRules.CAR_HALF.x * Math.Abs(
                r.x * axis.x + r.z * axis.z
            ) + VehicleRules.CAR_HALF.z * Math.Abs(f.x * axis.x + f.z * axis.z);
        }

        /// <summary>
        /// The last resort: a car that still ended up in the chase's way (stuck in a junction, mid-turn) is
        /// shunted sideways out of it, so nothing ever drives through anything. Returns how many were moved.
        /// </summary>
        public static double ShoveFromChase(World world)
        {
            double n = 0;
            foreach (var r in PursuitCars(world))
            {
                if (r.speed < 1) continue;
                var right = BoxAxes(r)[0];
                foreach (var c in world.cars.Each())
                {
                    if (c.rail != null) continue;
                    var dx = c.pos.x - r.pos.x;
                    var dz = c.pos.z - r.pos.z;
                    if (dx * dx + dz * dz > 36) continue;
                    var apart = new List<XZ> {
                        Js.Spread(BoxAxes(r)),
                        Js.Spread(BoxAxes(c)),
                    }.Exists(a => Math.Abs(dx * a.x + dz * a.z) >= Reach(r, a) + Reach(c, a));
                    if (apart) continue;
                    var side = dx * right.x + dz * right.z;
                    var push = (VehicleRules.CAR_HALF.x + Reach(c, right) - Math.Abs(side) + 0.05) * (side < 0
                        ? -1
                        : 1);
                    c.pos.x += right.x * push;
                    c.pos.z += right.z * push;
                    c.speed = 0;
                    if (PursuitTries.isOwnCar(c)) PursuitTries.NoteTry(world, "roadblock");
                    n += 1;
                }
            }
            return n;
        }
    }
}
