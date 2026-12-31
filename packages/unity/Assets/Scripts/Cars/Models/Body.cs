using System;
using PaidLeave.Shapes;

namespace PaidLeave.Models
{
    /// What the bodies of all vehicles share. Every vehicle in its own space: +x to the driver's side, +z ahead, the ground at 0.
    static class Body
    {
        /// The rules' own (sim: `CAR_ROOF`, `CAR_SEAT`): how high an ordinary car's roof is, and the seat its driver sits on.
        public const double CAR_ROOF = 1.78, CAR_SEAT = 0.49;

        /// Lower in front of the front seats, for shins to hang down: from `back` to `front`, metal and carpet.
        public static class FOOTWELL
        {
            public const double back = 0.06, front = 0.88, under = 0.25, metal = 0.3, top = 0.325;
        }
        /// Two pedals under the driver's soles, square to the shins; `z` is where the seat is.
        public static readonly (double x, double y, double z, double tilt)[] PEDALS = { (-0.115, 0.37, 0.445, 0.97), (0.115, 0.37, 0.445, 0.97) };
        /// The dark under a car, low where the footwell is.
        public static void Under(Kit k)
        {
            k.Box("dark", 1.4, 0.25, 2.05, 0, 0.275, -1.025);
            k.Box("dark", 1.4, 0.13, 2.05, 0, 0.215, 1.025);
        }

        public static double Smooth(double t)
        {
            var c = Math.Min(1, Math.Max(0, t));
            return c * c * (3 - 2 * c);
        }

        /// A side profile (z, y) pushed out `w` across, about `x`, its edges rounded by `round` in `steps` steps.
        public static Solid Across(Outline s, double w, double round, int steps, int fine, double x = 0) =>
            Lay(s, w - round * 2, round, round * 0.8, steps, fine).Move(Place.Moved(x, 0, 0));
        /// The same, `deep` across between its edges, which go in by `size`.
        public static Solid Lay(Outline s, double deep, double thick, double size, int steps, int fine) =>
            s.Push(deep, thick, size, -size, steps, fine).Move(Place.Moved(0, 0, -deep / 2)).Move(Place.Y(-Math.PI / 2));
        /// Drawn in towards the middle: by how much of its width at each z.
        public static Solid Narrow(this Solid s, Func<double, double> by) => s.Bend(p => new P3(p.X * (1 - by(p.Z)), p.Y, p.Z)).Smooth();
    }
}
