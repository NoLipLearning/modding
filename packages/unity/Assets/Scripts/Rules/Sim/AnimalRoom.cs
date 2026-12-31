// From packages/sim/src/animalRoom.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Long
    {
        /// <summary>How far from its middle each round piece of it is, along the way it faces, and how thick it is there (m).</summary>
        public double far;
        public double r;
    }

    public static class AnimalRoom
    {
        /// <summary>How much room somebody on their feet takes up on the ground.</summary>
        internal const double PERSON_R = 0.24;

        internal static XZ Ahead(XZ p, double yaw, double far) =>
            new XZ { x = p.x + V8.Sin(yaw) * far, z = p.z + V8.Cos(yaw) * far };

        /// <summary>The cars of a call are not among the level's walls. A moving one is somebody else's business.</summary>
        internal static void OffCars(World world, XZ p, double r)
        {
            foreach (var car in world.cars.Each())
            {
                if (Math.Abs(car.speed) > 0.5 || V8.Hypot(p.x - car.pos.x, p.z - car.pos.z) > 5) continue;
                var part1 = RagdollCarSolid.CarSolid(car);
                var low = part1.low;
                var @long = part1.@long;
                var s = V8.Sin(car.yaw);
                var c = V8.Cos(car.yaw);
                var dx = p.x - car.pos.x;
                var dz = p.z - car.pos.z;
                var x = dx * c - dz * s;
                var z = dx * s + dz * c;
                var inX = low + r - Math.Abs(x);
                var inZ = @long + r - Math.Abs(z);
                if (inX <= 0 || inZ <= 0) continue;
                if (inX < inZ) x += x < 0 ? -inX : inX;
                else z += z < 0 ? -inZ : inZ;
                p.x = car.pos.x + x * c + z * s;
                p.z = car.pos.z - x * s + z * c;
            }
        }

        /// <summary>What still stands in the way of something this far off the ground: the walls, not the cars (see `animalToss.ts`).</summary>
        public static List<IAabb> WallsOver(World world, XZ p, double up) =>
            StopCar.GeometryNow(world).colliders.FindAll(
                b => !(b.tag == "car"
                && world.cars.Exists(c => V8.Hypot(c.pos.x - b.center.x, c.pos.z - b.center.z) < 0.6))
                && Math.Abs(b.center.x - p.x) < b.half.x + 1.2
                && Math.Abs(b.center.z - p.z) < b.half.z + 1.2
                && b.center.y + b.half.y > up
                && b.center.y - b.half.y < up + 0.3
            ).ConvertAll(
                arg => (IAabb)new Aabb {
                    minX = arg.center.x - arg.half.x,
                    maxX = arg.center.x + arg.half.x,
                    minZ = arg.center.z - arg.half.z,
                    maxZ = arg.center.z + arg.half.z,
                }
            );

        /// <summary>Out of the walls, the furniture and the parked cars. True when it was in one.</summary>
        public static bool OffThings(World world, XZ p, double yaw, List<Long> body, double up = 0)
        {
            var near = Js.Truthy(up)
                ? WallsOver(world, p, up)
                : ColliderGrid.SolidsNearPoint(StopCar.GeometryNow(world).solids, p.x, p.z, 1.2);
            var was = new XZ { x = p.x, z = p.z };
            foreach (var item in body.Each())
            {
                var far = item.far;
                var r = item.r;
                var at = Ahead(p, yaw, far);
                var @out = new Vec3 { x = at.x, y = 0, z = at.z };
                Player.Collide(@out, r, near, world.level.bounds);
                if (!Js.Truthy(up)) OffCars(world, @out, r);
                p.x += @out.x - at.x;
                p.z += @out.z - at.z;
            }
            return V8.Hypot(p.x - was.x, p.z - was.z) > 1e-4;
        }

        /// <summary>Everybody on their feet in the call.</summary>
        public static List<Vec3> OnTheirFeet(World world)
        {
            return new List<ICivilianOrDriverOrOfficer>(world.officers.FindAll(
                o => o.alive
                && o.away != true
                && o.seated != true
                && o.down == null
            ).ConvertAll<ICivilianOrDriverOrOfficer>(x1 => x1)) {
                Js.Spread(new List<Driver> {
                    world.driver,
                    Js.Spread(world.extras),
                }.FindAll(
                    d => d.hp > 0
                    && d.ragdoll == null
                    && !d.escaped
                    && d.state != "in_car"
                ).ConvertAll<ICivilianOrDriverOrOfficer>(x2 => x2)),
                Js.Spread(world.civilians.FindAll(
                    c => c.hp > 0
                    && c.state != "gone"
                    && c.state != "down"
                ).ConvertAll<ICivilianOrDriverOrOfficer>(x3 => x3)),
            }.ConvertAll(p => p.pos);
        }

        /// <summary>Round people's legs, not through them.</summary>
        public static void OffPeople(List<Vec3> people, XZ p, double yaw, List<Long> body)
        {
            foreach (var o in people.Each())
            {
                if (Math.Abs(o.x - p.x) > 1.2 || Math.Abs(o.z - p.z) > 1.2) continue;
                foreach (var item in body.Each())
                {
                    var far = item.far;
                    var r = item.r;
                    var at = Ahead(p, yaw, far);
                    var dx = at.x - o.x;
                    var dz = at.z - o.z;
                    var d = V8.Hypot(dx, dz);
                    var gap = PERSON_R + r - d;
                    if (gap <= 0) continue;
                    var part1 = d > 1e-5 ? new List<object> { dx / d, dz / d } : new List<object> { 1d, 0d };
                    var x = part1[0];
                    var z = part1[1];
                    p.x += (double)x * gap;
                    p.z += (double)z * gap;
                }
            }
        }
    }
}
