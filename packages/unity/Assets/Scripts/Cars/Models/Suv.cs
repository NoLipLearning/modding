using System;
using PaidLeave.Shapes;
using static PaidLeave.Shapes.Kit;
using static PaidLeave.Models.Body;

namespace PaidLeave.Models
{
    /// The patrol SUV.
    public static class Suv
    {
        /// The dark patrol SUV (the $80 ticket stop): a rounded modern body on the patrol sedan's footprint.
        /// The front seats, dash, wheels and the front door's hinge are the sedan's, so whoever drives it
        /// sits and sees as before. Behind the cage it is hollow, with a hard bench, and the right rear door
        /// swings. Car frame: +x to the driver's side, +z forward.
        /// The right rear door's hinge (its front edge). It swings out to +1.15 rad.
        internal static readonly P3 SUV_REAR_DOOR = V(-0.93, 0.62, -0.32);
        /// Top of the back bench where a prisoner sits.
        const double SUV_BENCH = 0.5;
        internal const double SUV_ROOF = 1.82;
        /// Back end of the rear door.
        const double DOOR_Z = -1.32;
        const double BELT = 0.96;
        const double TOP = SUV_ROOF - 0.07;
        static readonly double[] WHEELS = { 1.45, -1.45 };
        /// How far out the side of the cabin is at a height: it leans in toward the roof.
        static double lean(double y) => 0.84 - ((y - BELT) / (SUV_ROOF - BELT)) * 0.12;

        /// A side profile (z, y) extruded `w` across with rounded edges, its ends drawn in by `ends`.
        static Solid Across(Outline s, double w, double round, double ends)
        {
            return Body.Across(s, w, round, 3, 6).Narrow(z => ends * (z > 0 ? 1 : 0.55) * Body.Smooth((Math.Abs(z) - 1.55) / 0.85));
        }

        /// The back wheels' arches, and how far forward and back the cabin is hollow.
        static readonly (double z, double r) ARCH = (-1.45, 0.39);
        static readonly (double front, double back) HOLLOW = (0.88, -1.58);
        const double BOTTOM = 0.36;

        /// Nose, bonnet and the flat floor back to the bench.
        static Solid FrontBody()
        {
            var s = new Outline();
            var bot = BOTTOM;
            s.MoveTo(-1.02, bot);
            s.LineTo(-0.3, bot);
            s.LineTo(0.03, FOOTWELL.under);
            s.LineTo(0.94, FOOTWELL.under);
            s.LineTo(0.97, bot);
            s.LineTo(1.45 - 0.39, bot);
            s.Arc(1.45, bot, 0.39, Math.PI, 0, true);
            s.LineTo(2.26, bot);
            // Nose: a rolled bumper, an upright grille face, a crowned bonnet.
            s.CurveTo(2.4, 0.4, 2.4, 0.56);
            s.LineTo(2.37, 0.82);
            s.CurveTo(2.34, 0.98, 2.14, 1.01);
            s.CurveTo(1.6, 1.06, 1.0, 1.05);
            s.LineTo(0.9, BELT);
            s.LineTo(HOLLOW.front, BELT);
            s.LineTo(HOLLOW.front, FOOTWELL.metal);
            s.LineTo(FOOTWELL.back, FOOTWELL.metal);
            s.LineTo(FOOTWELL.back, 0.4);
            s.LineTo(-1.02, 0.4);
            return Across(s, 1.82, 0.06, 0.17);
        }

        /// Everything behind the bench.
        static Solid BackBody()
        {
            var s = new Outline();
            s.MoveTo(-2.3, BOTTOM);
            s.LineTo(ARCH.z - ARCH.r, BOTTOM);
            s.Arc(ARCH.z, BOTTOM, ARCH.r, Math.PI, Math.Acos((HOLLOW.back - ARCH.z) / ARCH.r), true);
            s.LineTo(HOLLOW.back, BELT);
            s.LineTo(-2.24, BELT);
            s.CurveTo(-2.36, 0.94, -2.37, 0.8);
            s.LineTo(-2.38, 0.5);
            s.CurveTo(-2.38, 0.38, -2.3, BOTTOM);
            return Across(s, 1.82, 0.06, 0.17);
        }

        /// The metal over one back wheel, beside the bench: whoever sits there is between the two.
        static Solid Fender(double side)
        {
            var s = new Outline();
            var to = HOLLOW.back - 0.07;
            s.MoveTo(-1.02, BOTTOM);
            s.LineTo(-1.02, BELT - 0.002);
            s.LineTo(to, BELT - 0.002);
            s.Arc(ARCH.z, BOTTOM, ARCH.r + 0.002, Math.Acos((to - ARCH.z) / ARCH.r), 0, true);
            return Across(s, 0.25, 0.004, 0).Move(Place.Moved(side * 0.783, 0, 0));
        }

        /// The roof: a thick shell, bowed front to back, hanging over the tailgate.
        static Solid Roof()
        {
            var s = new Outline();
            s.MoveTo(0.66, TOP - 0.02);
            s.CurveTo(0.3, SUV_ROOF - 0.005, -0.4, SUV_ROOF);
            s.CurveTo(-1.4, SUV_ROOF, -2.18, SUV_ROOF - 0.05);
            s.LineTo(-2.16, TOP - 0.045);
            s.LineTo(0.66, TOP - 0.045);
            return Across(s, 1.56, 0.05, 0.03);
        }

        /// A flat panel on the cabin's side from (z0 at the belt, z1 at the roof) back to (z2 roof, z3 belt).
        static void Side(Kit k, string key, double s, double[] z, double off = 0)
        {
            var y0 = BELT;
            var y1 = TOP - 0.03;
            var x0 = s * (lean(y0) + off);
            var x1 = s * (lean(y1) + off);
            k.Quad(key, V(x0, y0, z[0]), V(x1, y1, z[1]), V(x1, y1, z[2]), V(x0, y0, z[3]), V(s, 0.2, 0));
            // The inside face, so it is as solid from the back seat.
            if (key != "tint2")
                k.Quad("dark", V(x0 - s * 0.05, y0, z[0]), V(x1 - s * 0.05, y1, z[1]), V(x1 - s * 0.05, y1, z[2]), V(x0 - s * 0.05, y0, z[3]), V(-s, -0.2, 0));
        }

        /// A rear door about its hinge at `o`, on side `s` (+1 the driver's).
        public static void SuvRearDoor(Kit k, double s, P3 o)
        {
            double X(double wx) => o.X + s * (wx - 0.93);
            double Y(double wy) => o.Y + wy - 0.62;
            double Z(double wz) => o.Z + wz + 0.32;
            var mid = (-0.32 + DOOR_Z) / 2;
            var len = -0.32 - DOOR_Z;
            k.Box("door", 0.05, 0.6, len, X(0.925), Y(0.66), Z(mid));
            k.Box("dark", 0.07, 0.56, len - 0.03, X(0.87), Y(0.68), Z(mid));
            k.Box("dark", 0.03, 0.09, 0.5, X(0.83), Y(0.78), Z(mid));
            k.Box("trim", 0.02, 0.035, 0.18, X(0.96), Y(0.86), Z(DOOR_Z + 0.17));
            P3 at(double y, double z) => V(X(lean(y)), Y(y), Z(z));
            var top = TOP - 0.06;
            // A thick frame, then glass so dark you only just see who is in there.
            k.Strut("dark", at(BELT - 0.02, -0.375), at(top, -0.375), 0.1, 0.07);
            k.Strut("dark", at(BELT - 0.02, DOOR_Z + 0.05), at(top, DOOR_Z + 0.05), 0.12, 0.07);
            k.Strut("dark", at(top, -0.33), at(top, DOOR_Z), 0.07, 0.1);
            k.Strut("trim", V(X(0.88), Y(BELT), Z(-0.33)), V(X(0.88), Y(BELT), Z(DOOR_Z)), 0.1, 0.06);
            k.Quad("tint2", at(BELT, -0.36), at(top, -0.36), at(top, DOOR_Z + 0.03), at(BELT, DOOR_Z + 0.03), V(s, 0.2, 0));
            k.Quad("tint2", at(BELT, -0.36), at(top, -0.36), at(top, DOOR_Z + 0.03), at(BELT, DOOR_Z + 0.03), V(-s, -0.2, 0));
        }

        static void Face(Kit k)
        {
            // Grille and lower intake in one dark mouth, slats, and lamps that wrap round the corners.
            k.Box("dark", 1.02, 0.25, 0.05, 0, 0.77, 2.37, -0.1);
            foreach (var y in new double[] { 0.7, 0.77, 0.84 }) k.Box("chrome", 0.98, 0.016, 0.03, 0, y, 2.4 - (y - 0.7) * 0.1);
            k.Box("dark", 1.2, 0.12, 0.05, 0, 0.49, 2.385);
            k.Box("trim", 1.5, 0.05, 0.1, 0, 0.39, 2.33);
            foreach (var s in Sides)
            {
                k.Box("dark", 0.34, 0.17, 0.06, s * 0.64, 0.835, 2.3, -0.12, s * 0.38);
                k.Box("head", 0.34, 0.095, 0.06, s * 0.64, 0.875, 2.345, -0.12, s * 0.42);
                k.Box("clear", 0.32, 0.025, 0.06, s * 0.64, 0.79, 2.36, -0.12, s * 0.38);
                k.Box("amber", 0.14, 0.045, 0.06, s * 0.7, 0.785, 2.3, 0, s * 0.38);
                k.Box("clear", 0.11, 0.05, 0.04, s * 0.66, 0.5, 2.335, 0, s * 0.38);
                // Two creases down the bonnet.
                k.Strut("paint", V(s * 0.5, 1.048, 1.05), V(s * 0.42, 1.012, 2.1), 0.05, 0.03);
                // Tail lamps, high on the corners.
                k.Box("tail", 0.2, 0.24, 0.06, s * 0.73, 0.86, -2.31, 0, s * 0.3);
                k.Box("amber", 0.12, 0.05, 0.05, s * 0.72, 0.69, -2.335, 0, s * 0.2);
                k.Box("trim", 0.07, 0.1, 2.0, s * 0.9, 0.4, 0);
                foreach (var wz in WHEELS)
                    k.Put("trim", Solid.Torus(0.44, 0.04, 5, 14, Math.PI), Place.Y(Math.PI / 2, s * 0.89, 0.36, wz));
            }
            k.Bumper(() => k.Box("trim", 1.5, 0.16, 0.08, 0, 0.45, -2.36));
            // Twin tailpipes, as far back as the patrol sedan's bumper guard.
            foreach (var s in Sides) k.Box("chrome", 0.1, 0.06, 0.16, s * 0.5, 0.36, -2.42);
            // Push bar.
            k.Bumper(() =>
            {
                foreach (var s in Sides)
                {
                    k.Box("push", 0.06, 0.52, 0.06, s * 0.36, 0.64, 2.47);
                    k.Box("push", 0.05, 0.05, 0.12, s * 0.36, 0.5, 2.42);
                    k.Box(s > 0 ? "red" : "blue", 0.2, 0.045, 0.03, s * 0.2, 0.7, 2.47);
                }
                foreach (var y in new double[] { 0.46, 0.88 }) k.Box("push", 0.8, 0.055, 0.055, 0, y, 2.47);
            });
        }

        static void Wheels(Kit k)
        {
            // Black steel wheels with a small bright cap.
            foreach (var s in Sides)
                foreach (var wz in WHEELS)
                {
                    k.Axle(wz > 0 ? "F" : "B", 0.36, wz, () =>
                    {
                        k.Cyl("rubber", 0.36, 0.24, 18, s * 0.84, 0.36, wz);
                        k.Cyl("trim", 0.24, 0.25, 14, s * 0.845, 0.36, wz);
                        for (var i = 0; i < 5; i++) k.Box("dark", 0.02, 0.4, 0.05, s * 0.97, 0.36, wz, (i * Math.PI) / 5);
                        k.Cyl("rim", 0.07, 0.03, 10, s * 0.975, 0.36, wz);
                    });
                }
        }

        static void LightBar(Kit k)
        {
            var y = SUV_ROOF;
            k.Box("dark", 1.24, 0.05, 0.3, 0, y + 0.025, -0.2);
            foreach (var s in Sides)
                foreach (var x in new double[] { 0.2, 0.44 }) k.Box(s > 0 ? "red" : "blue", 0.22, 0.09, 0.25, s * x, y + 0.09, -0.2);
            k.Box("clear", 0.16, 0.09, 0.25, 0, y + 0.09, -0.2);
            k.Box("dark", 1.2, 0.015, 0.26, 0, y + 0.142, -0.2);
            k.Cyl("trim", 0.012, 0.5, 5, 0.5, y + 0.2, -1.8, 0, 0, 0);
        }

        static void Back(Kit k)
        {
            k.Box("dark", 1.7, 0.02, 0.36, 0, 0.415, -0.85);
            foreach (var s in Sides) k.Box("chrome", 0.1, 0.02, 0.36, s * 0.87, 0.43, -0.85);
            // The bench: one moulded shell, dished for two.
            k.Box("trim", 1.32, 0.03, 0.62, 0, 0.44, -1.31);
            foreach (var s in Sides)
            {
                k.Box("seat", 0.6, 0.05, 0.44, s * 0.33, SUV_BENCH - 0.025, -1.23, 0.06);
                k.Box("seat", 0.6, 0.98, 0.09, s * 0.33, 0.98, -1.5, -0.1);
                k.Box("seat", 0.3, 0.14, 0.08, s * 0.38, 1.54, -1.55);
                k.Strut("dark", V(s * 0.7, 1.5, -1.46), V(s * 0.16, 0.54, -1.4), 0.045, 0.012);
                k.Box("chrome", 0.05, 0.03, 0.07, s * 0.16, 0.54, -1.38);
            }
            // The cage: a solid plate from floor to belt, clear above it, and a solid header up to the roof.
            k.Box("dark", 1.62, 0.58, 0.04, 0, 0.7, -0.69);
            k.Box("dark", 1.46, 0.2, 0.04, 0, TOP - 0.13, -0.67);
            k.Box("dark", 0.1, 0.72, 0.05, 0, 1.3, -0.68);
            // Behind the bench: closed from the seat back to the roof, so no daylight comes through.
            k.Box("dark", 1.56, 0.02, 0.66, 0, BELT + 0.012, -1.9);
        }

        /// Everything but the two front doors and the right rear one.
        public static void SuvParts(Kit k)
        {
            k.Put("paint", FrontBody());
            k.Put("paint", BackBody());
            foreach (var s in Sides) k.Put("paint", Fender(s));
            Under(k);
            k.Put("paint", Roof());
            k.Box("dark", 1.4, 0.03, 2.5, 0, TOP - 0.09, -0.72);
            foreach (var s in Sides)
            {
                // Windscreen pillar, the wide post between the doors, and a solid rear quarter.
                k.Strut("paint", V(s * 0.83, BELT, 0.98), V(s * 0.735, TOP - 0.02, 0.6), 0.07, 0.08);
                k.Strut("paint", V(s * 0.8, 1.03, 1.4), V(s * 0.72, TOP - 0.02, 0.6), 0.07, 0.08);
                // The gap between them, filled on both faces.
                foreach (var to in new double[] { s, -s })
                    k.Quad("dark", V(s * 0.83, BELT, 0.98), V(s * 0.8, BELT, 1.4), V(s * 0.735, TOP - 0.02, 0.6), V(s * 0.735, TOP - 0.03, 0.6), V(to, 0.2, 0));
                Side(k, "trim", s, new[] { -0.24, -0.24, -0.36, -0.36 }, 0.005);
                Side(k, "paint", s, new[] { DOOR_Z + 0.04, DOOR_Z + 0.04, -1.54, -1.54 }, 0.01);
                Side(k, "tint", s, new[] { -1.52, -1.52, -1.92, -2.02 });
                Side(k, "paint", s, new[] { -2.0, -1.9, -2.14, -2.27 }, 0.01);
                k.Box("trim", 0.035, 0.04, 1.9, s * 0.66, SUV_ROOF + 0.02, -0.95);
                foreach (var z in new double[] { 0.85, -0.3, DOOR_Z }) k.Box("trim", 0.014, 0.56, 0.014, s * 0.952, 0.66, z);
            }
            SuvRearDoor(k, 1, V(0.93, 0.62, -0.32));
            // Windscreen, and a tailgate with a dark window and a lip over it.
            var x0 = 0.81;
            var x1 = 0.71;
            k.Quad("glass", V(-x0, 1.03, 1.4), V(x0, 1.03, 1.4), V(x1, TOP - 0.05, 0.6), V(-x1, TOP - 0.05, 0.6), V(0, 0.5, 1));
            k.Quad("tint", V(-x0, BELT, -2.27), V(x0, BELT, -2.27), V(x1, TOP - 0.04, -2.12), V(-x1, TOP - 0.04, -2.12), V(0, 0.3, -1));
            k.Quad("tint", V(-x0, BELT, -2.25), V(x0, BELT, -2.25), V(x1, TOP - 0.04, -2.1), V(-x1, TOP - 0.04, -2.1), V(0, -0.3, 1));
            k.Box("trim", 1.5, 0.03, 0.12, 0, 1.045, 1.42);
            k.Box("paint", 1.36, 0.035, 0.2, 0, SUV_ROOF - 0.045, -2.24);
            k.Box("tail", 0.36, 0.025, 0.02, 0, SUV_ROOF - 0.05, -2.345);
            Face(k);
            Wheels(k);
            LightBar(k);
            Back(k);
        }
    }
}
