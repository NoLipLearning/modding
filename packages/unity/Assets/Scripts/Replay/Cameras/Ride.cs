using System;

namespace PaidLeave.Replay
{
    /// The car somebody sits in, as far as the camera cares (client/src/camera/ride.ts).
    public sealed class Ride
    {
        public double? speed;
        public double yaw;

        /// The car this officer sits in: the nearest one, as the frames do not say which.
        public static Ride Of(Frame f, Officer o)
        {
            if (o.seated != true) return null;
            Car best = null;
            var near = 2.4;
            if (f.cars != null)
                foreach (var c in f.cars)
                {
                    var d = Num.Hypot(c.pos.x - o.pos.x, c.pos.z - o.pos.z);
                    if (d < near) (near, best) = (d, c);
                }
            return best == null ? null : new Ride { speed = best.speed, yaw = best.yaw };
        }
    }

    /// `x`, `y`, `z`: how far the eye moves in the world (m).
    public struct RideOut { public double x, y, z, pitch, roll, fov; }

    /// What a car does to the camera of whoever sits in it. A seated officer has no speed of their own, so at 24 m/s the
    /// picture was as still as in a parked car. Drawn only: nothing here touches the rules.
    public sealed class RideFeel
    {
        /// Degrees the view widens by at top speed.
        public const double RideFov = 11;
        /// Speed (m/s) where it starts, and where it is all there.
        const double From = 6, Full = 21;
        /// Most the body slides across the seat (m), and most the head tips (rad), in a corner.
        public const double MaxSway = 0.07, MaxTip = 0.06;
        /// A change of speed this sudden (m/s²) is a crash, which has its own shove.
        const double Crash = 40;

        Ride last;
        double wide, time;
        /// Smoothed acceleration (m/s²): along the car, and toward its left.
        double along, lat;

        public void Reset() { last = null; wide = along = lat = time = 0; }

        /// `look`: which way the officer faces (a passenger looking out of the side feels a corner as a nod).
        public RideOut Update(Ride ride, double look, double dt, double comfort)
        {
            if (dt > 0)
            {
                time += dt;
                var both = ride != null && last != null;
                var acc = both ? ((ride.speed ?? double.NaN) - (last.speed ?? double.NaN)) / dt : 0;
                var turn = both ? Num.Wrap(ride.yaw - last.yaw) / dt : 0;
                last = ride == null ? null : new Ride { speed = ride.speed, yaw = ride.yaw };
                var speed = Math.Abs(ride?.speed ?? 0);
                wide = Num.Damp(wide, Num.Clamp((speed - From) / (Full - From), 0, 1), 2.5, dt);
                if (Math.Abs(acc) < Crash) along = Num.Damp(along, acc, 6, dt);
                lat = Num.Damp(lat, Num.Clamp((ride?.speed ?? 0) * turn, -25, 25), 6, dt);
            }
            var yaw = last?.yaw ?? 0;
            // Out of the corner, and back into the seat under throttle.
            var side = Num.Clamp(-lat * 0.006, -MaxSway, MaxSway) * comfort;
            var back = Num.Clamp(-along * 0.004, -0.04, 0.04) * comfort;
            double sin = Math.Sin(yaw), cos = Math.Cos(yaw);
            var tip = Num.Clamp(lat * 0.005, -MaxTip, MaxTip) * comfort;
            var nod = Num.Clamp(along * 0.003, -0.03, 0.03) * comfort;
            // The camera looks down -z and the car drives along +z, so straight ahead is half a turn off.
            var off = look - yaw - Math.PI;
            // The road under the wheels: two beats that never line up, so it does not read as a wobble.
            var shake = wide * 0.0035 * comfort;
            return new RideOut
            {
                x = cos * side + sin * back,
                y = (Math.Sin(time * 71) + Math.Sin(time * 47)) * shake,
                z = -sin * side + cos * back,
                pitch = nod * Math.Cos(off) + tip * Math.Sin(off) + Math.Sin(time * 59) * shake * 0.4,
                roll = -tip * Math.Cos(off) + nod * Math.Sin(off),
                fov = wide * RideFov * comfort,
            };
        }
    }
}
