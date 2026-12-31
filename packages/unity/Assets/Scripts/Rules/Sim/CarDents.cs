// From packages/sim/src/carDents.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Heavy
    {
        public double from;
        public double share;
    }

    public static class CarDents
    {
        /// <summary>Most dents one car carries, and how near (m) and how deep (together) a spot can be hit again.</summary>
        internal const double MOST = 6;

        internal const double SAME = 0.8;

        internal const double FULL = 1;

        /// <summary>The body the dents are drawn on: half its width and length.</summary>
        internal static readonly XZ BODY = new XZ { x = 0.95, z = 2.4 };

        /// <summary>A truck this long or longer is heavy: the same bump goes this much less deep into it.</summary>
        internal static readonly Heavy HEAVY = new Heavy { from = 2.8, share = 0.7 };

        /// <summary>A dent in a car's bodywork: where on it (its left, its front), and how deep (0 to 1).</summary>
        public static void Bend(Vehicle car, double x, double z, double deep)
        {
            car.dents = new List<VehicleDents>(car.dents ?? new List<VehicleDents>()) {
                new VehicleDents { x = x, z = z, deep = deep },
            }.Slice(-MOST);
        }

        /// <summary>How deep a hit at this speed (m/s) goes: nothing at a crawl, a crumpled end near top speed.</summary>
        public static double DentDepth(double speed) => Math.Min(1, Math.Max(0, (Math.Abs(speed) - 4) / 16));

        /// <summary>
        /// The car hit something at `at` (world) doing `speed`. The same corner run into again goes a little
        /// deeper, but never past fully crumpled, so ramming one wall for a minute doesn't fold the car up.
        /// </summary>
        public static void DentAt(Vehicle car, Vec3 at, double speed)
        {
            // (The railway's truck is drawn from other parts.)
            if (car.hirail == true) return;
            var big = car.half != null && car.half.z >= HEAVY.from;
            var body = big ? car.half : BODY;
            var s = V8.Sin(car.yaw);
            var c = V8.Cos(car.yaw);
            var dx = at.x - car.pos.x;
            var dz = at.z - car.pos.z;
            var x = dx * c - dz * s;
            var z = dx * s + dz * c;
            // Out to the side or the end it is nearest to.
            if (Math.Abs(x) / body.x > Math.Abs(z) / body.z) x = Js.Sign(x) * body.x;
            else z = Js.Sign(Js.Or(z, 1)) * body.z;
            x = Math.Max(-body.x, Math.Min(body.x, x));
            z = Math.Max(-body.z, Math.Min(body.z, z));
            var there = (car.dents ?? new List<VehicleDents>()).FindAll(
                d => V8.Hypot(d.x - x, d.z - z) < SAME
            ).Reduce(0d, (n, d) => n + d.deep);
            var deep = Math.Min(DentDepth(speed) * (big ? HEAVY.share : 1), FULL - there);
            if (deep < 0.08 || (car.dents?.Count ?? 0) >= MOST) return;
            Bend(car, Js.Round(x * 100) / 100, Js.Round(z * 100) / 100, Js.Round(deep * 100) / 100);
        }
    }
}
