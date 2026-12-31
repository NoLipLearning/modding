// From packages/sim/src/points.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Points
    {
        /// <summary>The stopped car's id: its prop at the site, and the car itself on a call where it can leave.</summary>
        public const string STOP_CAR = "sedan";

        /// <summary>Something that comes through a call once (see `passing.ts`).</summary>
        public const string PASSING = "passing";

        /// <summary>Its prop: the place's own, or the map's.</summary>
        public static Prop ParkedCar(IParkedCarWorld world) =>
            world.site?.adds?.props?.Find(p => p.id == STOP_CAR) ?? world.level.props.Find(p => p.id == STOP_CAR);

        /// <summary>Points that belong to the stopped car, and go where it goes.</summary>
        internal static readonly List<string> ON_CAR = new List<string> {
            "suspectCar",
            "driverSeat",
            "driverStand",
            "driverDoor",
            "driverGround",
            "backSeat",
        };

        /// <summary>Points on the officer's patrol car, on a call where it is a real one (`stopCar`).</summary>
        internal static readonly List<string> ON_UNIT = new List<string> { "unitDoor", "unitSeat" };

        /// <summary>A named point: the call's site's own first, then the level's.</summary>
        public static Vec3 PointAt(IGeometryNowWorld world, string name)
        {
            var p = world.site?.points?[name] ?? world.level.points[name];
            var own = ON_UNIT.Contains(name);
            if (p == null || !own && !ON_CAR.Contains(name)) return p;
            var car = world.cars?.Find(c => c.id == (own ? "unit" : STOP_CAR));
            var parked = car != null ? ParkedCar((IParkedCarWorld)world) : null;
            // The officer's car starts out behind the stopped one, facing the same way.
            var from = own ? world.site?.points?["patrolCar"] ?? world.level.points["patrolCar"] : parked?.pos;
            if (car == null || from == null || parked == null) return p;
            // Where it is in the parked car's own frame, put back at wherever the car has got to.
            var turn = car.yaw - (parked.rotY ?? 0);
            var s = V8.Sin(turn);
            var c1 = V8.Cos(turn);
            var x = p.x - from.x;
            var z = p.z - from.z;
            return new Vec3 { x = car.pos.x + x * c1 + z * s, y = p.y, z = car.pos.z - x * s + z * c1 };
        }
    }
}
