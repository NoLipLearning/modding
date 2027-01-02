using System;
using PaidLeave.Shapes;
using static PaidLeave.Shapes.Kit;
using static PaidLeave.Models.Body;

namespace PaidLeave.Models
{
    /// What is in a car: the patrol car's cabin and trunk, and what townspeople leave lying about in theirs (their seats and
    /// dashboard are part of the car: Trim.cs). A material that is nothing but a colour is called by it: `#c4231c`.
    public static class Cabin
    {
        const double BELT = 0.96;

        static void Flat(Kit k, string key, double w, double h, double x, double y, double z) =>
            k.Put(key, Solid.Plane(w, h), Place.Y(Math.PI, x, y, z));

        /// The patrol car's, or the patrol SUV's: its floor stops at the cage, and what is behind that is in Suv.cs.
        public static void Patrol(Kit k, bool suv)
        {
            const double back = 1.51, well = FOOTWELL.back;
            // Floor, seat cushions and the backs of the front seats (with headrests).
            k.Box("carpet", 1.72, 0.02, back - 0.85 + well, 0, 0.415, (well + 0.85 - back) / 2);
            k.Box("carpet", 1.72, 0.1, 0.02, 0, 0.375, well + 0.01);
            k.Box("carpet", 1.72, 0.02, 0.8, 0, FOOTWELL.top - 0.01, 0.46);
            foreach (var s in Sides) k.Box("carpet", 0.02, 0.2, 0.8, s * 0.86, 0.415, 0.46);
            foreach (var p in PEDALS) k.Box("trim", 0.1, 0.13, 0.025, 0.4 + p.x, p.y, p.z - 0.15, p.tilt);
            k.Box("dash", 1.72, 0.65, 0.03, 0, 0.63, 0.86);
            if (!suv)
            {
                k.Box("carpet", 1.56, 0.01, 0.7, 0, BELT + 0.005, -1.0);
                k.Box("trim", 1.72, 0.55, 0.03, 0, 0.68, -0.68);
            }
            foreach (var x in new[] { 0.86, -0.86 }) k.Box("trim", 0.03, 0.55, back, x, 0.69, 0.85 - back / 2);
            foreach (var x in new[] { 0.4, -0.4 })
            {
                k.Box("seat", 0.5, 0.05, 0.5, x, CAR_SEAT - 0.025, -0.15);
                k.Box("seat", 0.5, 0.76, 0.12, x, 0.84, -0.46, -0.12);
                k.Box("seat", 0.26, 0.14, 0.1, x, 1.32, -0.54);
                foreach (var post in new[] { -0.07, 0.07 }) k.Box("chrome", 0.015, 0.06, 0.015, x + post, 1.24, -0.52);
            }
            // Back bench, its headrests and the shelf under the rear window.
            if (!suv)
            {
                k.Box("seat", 1.4, 0.05, 0.5, 0, BELT + 0.03, -0.95);
                k.Box("seat", 1.44, 0.42, 0.14, 0, 1.17, -1.24, -0.15);
                foreach (var x in new[] { 0.45, -0.45 }) k.Box("seat", 0.24, 0.12, 0.08, x, 1.42, -1.29);
                k.Box("trim", 1.5, 0.03, 0.12, 0, 1.38, -1.35);
            }
            // Dash: the long top, the gauge hood in front of the driver and the centre stack.
            k.Box("dash", 1.56, 0.1, 0.3, 0, BELT + 0.05, 0.73);
            k.Box("dash", 0.42, 0.07, 0.16, 0.4, 1.09, 0.66);
            Flat(k, "gauge", 0.34, 0.06, 0.4, 1.02, 0.575);
            Flat(k, "screen", 0.18, 0.07, 0, 1.0, 0.575);
            if (!SteeringGrip.On)
                foreach (var x in new[] { -0.55, 0.62 }) k.Box("chrome", 0.1, 0.04, 0.02, x, 1.02, 0.575);
            else
            {
                // Keep the dial faces and display in their recesses, pointing toward -Z.
                foreach (var side in Sides)
                {
                    k.Box("trim", .016, .09, .042, .4 + side * .18, 1.02, .564);
                    k.Box("trim", .014, .1, .044, side * .10, 1, .563);
                    k.Cyl("chrome", .016, .026, 10, side * .10, .924, .535, Math.PI / 2, 0, 0);
                }
                k.Box("trim", .375, .014, .046, .4, .977, .562);
                k.Box("dash", .24, .21, .29, 0, .858, .69);
                k.Box("trim", .22, .095, .025, 0, .90, .535);
                for (int i = -2; i <= 2; i++)
                    k.Box(i == 0 ? "#b42922" : "chrome", .023, .016, .013, i * .032, .878, .519);
                foreach (var x in new[] { -.68, -.25, .704 })
                {
                    k.Box("trim", .137, .068, .03, x, 1.01, .569);
                    for (int i = -1; i <= 1; i++)
                        k.Box("chrome", .112, .005, .015, x, 1.01 + i * .016, .548);
                }
            }
            // Console between the seats, with the shifter.
            k.Box("trim", 0.2, 0.55, 0.75, 0, 0.7, 0.05);
            k.Cyl("chrome", 0.012, 0.12, 6, 0, 1.03, 0.25, 0, 0, 0);
            k.Put("trim", Solid.Sphere(0.03, 8, 6), Place.Moved(0, 1.1, 0.25));
            // Steering wheel on its column, tilted toward the driver.
            var column = SteeringGrip.On ? Place.X(SteeringGrip.Tilt, SteeringGrip.X, SteeringGrip.Y, SteeringGrip.Z)
                : Place.X(0.42, 0.42, 0.89, 0.16);
            if (!SteeringGrip.On)
            {
                k.Put("trim", Solid.Torus(0.17, 0.018, 6, 18), column);
                k.Put("trim", Solid.Cylinder(0.045, 0.045, 0.05, 10), column * Place.X(Math.PI / 2));
                k.Put("trim", Solid.Box(0.32, 0.025, 0.015), column);
            }
            k.Put("trim", Solid.Cylinder(0.03, 0.03, 0.44, 8), column * Place.X(Math.PI / 2, 0, 0, 0.23));
            // Rear-view mirror on the windscreen, sun visors.
            k.Box("trim", 0.24, 0.07, 0.03, 0, CAR_ROOF - 0.19, 0.69);
            k.Box("chrome", 0.21, 0.05, 0.005, 0, CAR_ROOF - 0.19, 0.674);
            foreach (var x in new[] { 0.4, -0.4 }) k.Box("seat", 0.4, 0.015, 0.16, x, CAR_ROOF - 0.08, 0.62);

            // The cage between the front and back seats: a frame and a scuffed plexiglass window.
            var up = suv ? 0 : CAR_ROOF - 1.52;
            foreach (var x in new[] { -0.74, 0.74 }) k.Box("frame", 0.04, 0.52 + up, 0.04, x, 1.22 + up / 2, -0.66);
            k.Box("frame", 1.5, 0.04, 0.04, 0, 1.47 + up, -0.66);
            k.Box("frame", 1.5, 0.04, 0.04, 0, BELT + 0.04, -0.66);
            k.Box("plex", 1.44, 0.46 + up, 0.01, 0, 1.22 + up / 2, -0.66);
            // Laptop on its mount, turned to the driver, and the radio head on the dash.
            var mount = Place.Y(-0.55, 0.02, 1.16, 0.32);
            k.Put("frame", Solid.Cylinder(0.02, 0.02, 0.2, 6), mount * Place.Moved(0, -0.08, 0));
            k.Put("frame", Solid.Box(0.34, 0.025, 0.24), mount * Place.Moved(0, 0.03, 0));
            k.Put("frame", Solid.Box(0.34, 0.23, 0.02), mount * Place.X(0.25, 0, 0.14, 0.12));
            k.Put("mdt", Solid.Plane(0.3, 0.19), mount * Place.SetXYZ(0, 0.14, 0.105, 0.25, Math.PI, 0));
            k.Box("frame", 0.18, 0.05, 0.06, -0.25, 1.085, 0.66);
            Flat(k, "screen", 0.1, 0.025, -0.25, 1.085, 0.629);
            // A coffee, because of course.
            k.Put("#e9e2d3", Solid.Cylinder(0.04, 0.035, 0.14, 10), Place.Moved(0.02, 1.045, -0.22));
        }

        /// Things left lying around in an ordinary car; which of them are in one, its number plate decides (carInterior.ts).
        public const int Things = 7;
        public static void Thing(Kit k, int which)
        {
            void It(string color, double w, double h, double d, double x, double y, double z, double yaw = 0) => k.Box(color, w, h, d, x, y, z, 0, yaw);
            switch (which)
            {
                // A coffee in the cup holder.
                case 0:
                    It("#e9e2d3", 0.08, 0.14, 0.08, 0, 0.94, 0.05);
                    It("#3a2a1c", 0.085, 0.02, 0.085, 0, 1.02, 0.05);
                    break;
                // Fast food bag and a drink on the passenger seat.
                case 1:
                    It("#b0803e", 0.24, 0.26, 0.15, -0.42, 0.62, 0.05, 0.3);
                    It("#c4231c", 0.1, 0.2, 0.1, -0.25, 0.59, 0.12);
                    break;
                // A parking ticket (or three) on the dash.
                case 2:
                    It("#f2e6a6", 0.2, 0.005, 0.12, -0.35, 1.062, 0.7, 0.2);
                    It("#f7f7f0", 0.2, 0.005, 0.12, -0.3, 1.068, 0.66, -0.15);
                    break;
                // A pine air freshener under the mirror.
                case 3:
                    It("#1f8c3a", 0.06, 0.1, 0.005, 0, 1.464, 0.68);
                    break;
                // Gym bag on the back seat.
                case 4:
                    It("#22303f", 0.55, 0.24, 0.26, 0.25, 1.149, -0.95, 0.15);
                    break;
                // Cardboard box and a jacket on the back seat.
                case 5:
                    It("#9b7a4e", 0.38, 0.3, 0.32, -0.35, 1.179, -0.95, -0.2);
                    It("#4b3d2e", 0.45, 0.06, 0.3, 0.35, 1.059, -0.95, 0.4);
                    break;
                // Empty cans on the passenger floor... and seat.
                case 6:
                    It("#c8c8c8", 0.065, 0.12, 0.065, -0.5, 0.55, 0.05);
                    It("#2a6fd1", 0.065, 0.12, 0.065, -0.33, 0.55, 0.0);
                    break;
            }
        }

        /// The patrol car's trunk lid, about its hinge at the back window. Its back edge comes down over the tail, which slopes away
        /// under it. `unit`: the car's number on it.
        public static void Lid(Kit k)
        {
            k.Box("paint", 1.58, 0.04, 0.72, 0, 0.02, -0.36);
            k.Box("paint", 1.5, 0.1, 0.04, 0, -0.03, -0.7);
            k.Put("unit", Solid.Plane(0.36, 0.36), Place.Set(0, 0.042, -0.38, -Math.PI / 2, Math.PI, 0));
        }
        /// What is under it: a dark liner, so that it reads as a hole and not as paint, two cones, the first-aid bag, red with a white
        /// cross, and the donuts. Evidence, technically.
        public static void Trunk(Kit k)
        {
            const double y = 0.992 + 0.01;
            k.Box("#15161a", 1.5, 0.012, 0.66, 0, y, -1.97);
            foreach (var x in new[] { 0.45, 0.62 }) k.Put("#ff6a1a", Solid.Cylinder(0, 0.08, 0.3, 8), Place.Z(Math.PI / 2, x, y + 0.08, -2.12));
            k.Box("#c4202a", 0.34, 0.18, 0.22, 0.48, y + 0.09, -1.83);
            k.Box("#ffffff", 0.12, 0.004, 0.035, 0.48, y + 0.182, -1.83);
            k.Box("#ffffff", 0.035, 0.004, 0.12, 0.48, y + 0.182, -1.83);
            k.Box("#f3a6c6", 0.38, 0.08, 0.3, -0.45, y + 0.04, -2.17, 0, 0.15);
        }
        /// One of its two spike strips, folded up.
        public static void Strip(Kit k)
        {
            k.Box("#2a2a2a", 0.95, 0.05, 0.1, 0, 0, 0);
            for (var i = 0; i < 6; i++) k.Box("#e8c21a", 0.06, 0.03, 0.11, -0.4 + i * 0.16, 0.035, 0);
        }

        /// What slides about on the dashboard, each about its own foot.
        public static void Paper(Kit k) => k.Box("#9c935f", 0.14, 0.004, 0.1, 0, 0.002, 0);
        public static void Cup(Kit k)
        {
            k.Put("#86603c", Solid.Cylinder(0.036, 0.028, 0.1, 12), Place.Moved(0, 0.05, 0));
            k.Put("#2e2119", Solid.Cylinder(0.039, 0.039, 0.014, 12), Place.Moved(0, 0.105, 0));
        }
        public static void Donut(Kit k)
        {
            Solid Ring() => Solid.Torus(0.034, 0.02, 8, 16).Move(Place.X(Math.PI / 2));
            k.Put("#c98a45", Ring(), Place.Moved(0, 0.02, 0));
            k.Put("icing", Ring().Stretch(1.02, 0.8, 1.02), Place.Moved(0, 0.028, 0));
        }

        /// Under a car: dark, and lower under the footwell so that it doesn't lie over the floor in there.
        public static void Chassis(Kit k)
        {
            k.Box("dark", 1.62, 0.2, 2.05, 0, 0.27, -1.025);
            k.Box("dark", 1.62, 0.11, 1, 0, 0.225, 0.5);
            k.Box("dark", 1.62, 0.2, 1.05, 0, 0.27, 1.525);
        }
    }
}
