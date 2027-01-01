using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Going back into the car for something. He used to bend over where he stood, metres from the car, with everybody
    /// saying he reached into it. Now he goes back to the open door and leans in through it, hands out of sight. Nowhere
    /// near a car his hand goes round to his waistband, and that is what it is called.
    /// </summary>
    public static class ReachIn
    {
        /// <summary>Further from the door than this (m) he does not go back for it.</summary>
        internal const double NEAR = 5;

        /// <summary>How quickly he goes (m/s), and the longest he tries (s).</summary>
        internal const double PACE = 2.6;
        internal const double TRIES = 4;

        /// <summary>Where he stands to lean in, as a share of the way from the seat to where he gets out.</summary>
        internal const double SILL = 0.72;

        /// <summary>The place to lean in from, or null when it is not the car he goes for.</summary>
        internal static Vec3 DoorWay(World world)
        {
            var d = world.driver;
            if (Js.Truthy(world.si) || d.waistGun || world.twistsFired.Contains("waistband")) return null;
            if (StopCar.StopCar_(world) == null && Points.ParkedCar(world) == null || StopCar.StopCarMoving(world)) return null;
            var seat = Points.PointAt(world, "driverSeat");
            var stand = Points.PointAt(world, "driverStand");
            if (seat == null || stand == null || SharedMath.Dist2d(d.pos, stand) > NEAR) return null;
            return new Vec3 {
                x = SharedMath.Lerp(seat.x, stand.x, SILL),
                y = 0,
                z = SharedMath.Lerp(seat.z, stand.z, SILL),
            };
        }

        /// <summary>The event for it; `how` is "car" when it is the car he goes for.</summary>
        public static SimEvent Event(World world) =>
            new SimEvent { t = world.t, type = "reach", how = DoorWay(world) != null ? "car" : null };

        /// <summary>He is at the door already, or there is no car in it.</summary>
        internal static bool There(World world)
        {
            var at = DoorWay(world);
            return at == null || SharedMath.Dist2d(world.driver.pos, at) < 0.15;
        }

        /// <summary>
        /// One tick of getting to the door; null once he is there (or gave up trying). The clock of the reach stays below
        /// nothing meanwhile, so what he takes out comes as long after the lean as it always did.
        /// </summary>
        internal static double? Going(World world, double prevT)
        {
            var d = world.driver;
            if (prevT == 0 && !There(world)) d.t = -TRIES;
            if (d.t >= 0) return null;
            var at = DoorWay(world);
            if (There(world))
            {
                d.t = 0;
                return null;
            }
            var stand = Points.PointAt(world, "driverStand");
            d.doorAngle = SharedMath.Damp(d.doorAngle, -1.05, 7, Types.DT);
            // On the wrong side of the open door: round its edge, not through it.
            var round = PersonalSpace.RoundDoorEdge(world, d.pos, at, true);
            if (round != null)
            {
                d.path = new List<Vec3>();
                return Step(d, round, PACE);
            }
            if (SharedMath.Dist2d(d.pos, stand) > 0.3 && SharedMath.Dist2d(d.pos, at) > SharedMath.Dist2d(stand, at) + 0.05)
                return DriverActions.Chase(world, stand, PACE);
            // The last step, in past the door.
            return Step(d, at, PACE * 0.6);
        }

        static double Step(Driver d, Vec3 to, double pace)
        {
            var (dx, dz) = (to.x - d.pos.x, to.z - d.pos.z);
            var far = Js.Or(V8.Hypot(dx, dz), 1);
            var step = Math.Min(far, pace * Types.DT);
            d.pos = new Vec3 { x = d.pos.x + dx / far * step, y = d.pos.y, z = d.pos.z + dz / far * step };
            return V8.Atan2(dx, dz);
        }
    }
}
