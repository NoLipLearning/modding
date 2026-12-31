// From packages/sim/src/passing.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Passing
    {
        /// <summary>
        /// Something that comes through once and is gone (`passing` in an incident file): the rail truck at the
        /// crossing. A scene sends it (`{ "pass": true }`). It keeps to its line, never runs anybody over, and
        /// waits for whoever is standing in its way.
        /// </summary>
        internal const double PULL = 1.2;

        internal const double BRAKE = 6;

        public static void SendPassing(World world)
        {
            var def = world.incident.passing;
            if (def == null || world.cars.Exists(c => c.id == Points.PASSING)) return;
            var from = def.from;
            var to = def.to;
            world.cars.Add(
                new Vehicle(VehicleRules.NewCar(
                    Points.PASSING,
                    new Vec3 { x = from.x, y = 0, z = from.z },
                    V8.Atan2(to.x - from.x, to.z - from.z),
                    false
                )) { speed = def.top, rail = 0, hirail = true }
            );
        }

        public static void UpdatePassing(World world)
        {
            var def = world.incident.passing;
            var car = def != null ? world.cars.Find(c => c.id == Points.PASSING) : null;
            if (car == null) return;
            var total = V8.Hypot(def.to.x - def.from.x, def.to.z - def.from.z);
            var room = Math.Max(0, Math.Min(StopCar.PeopleAhead(world, car), StopCar.RoomAhead(world, car)));
            var want = Math.Min(def.top, Math.Sqrt(2 * BRAKE * room));
            car.speed = want < car.speed ? want : Math.Min(want, car.speed + PULL * Types.DT);
            var step = Math.Min(car.speed * Types.DT, room);
            car.rail = (car.rail ?? 0) + step;
            car.pos = new Vec3 {
                x = car.pos.x + V8.Sin(car.yaw) * step,
                y = 0,
                z = car.pos.z + V8.Cos(car.yaw) * step,
            };
            if (car.rail.Value >= def.clear) StopCar.Raise(world, "passed");
            if (car.rail.Value >= total) world.cars = world.cars.FindAll(c => c != car);
        }
    }
}
