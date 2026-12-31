using System;
using PaidLeave.Shapes;
using static PaidLeave.Shapes.Kit;
using static PaidLeave.Models.Body;

namespace PaidLeave.Models
{
    /// The work truck.
    public static class Truck
    {
        /// The work truck of the $80 ticket stop: an old crew cab pickup (5.9 long, 2.0 wide, 1.95 high) with
        /// a tailgate somebody backed into something. Same rules as `carShapes.ts`: parts per material key,
        /// +x is the driver's side, +z is ahead, ground at 0, everything in the truck's own space.
        /// It is taller than the cars, so its seat is too: whoever drives it sits `TRUCK_SEAT_UP` higher.
        internal static readonly P3 TRUCK_DOOR = V(0.985, 0.62, 1.1);
        const double TRUCK_SEAT_UP = 0.2;

        const double BELT = 1.12;
        const double ROOF = 1.95;
        const double BPILLAR = -0.28;
        const double CAB_BACK = -1.28;
        const double WF = 1.92;
        const double WR = -1.92;
        const double ARCH = 0.5;
        static double jit(double a, double b)
        {
            var v = Math.Sin(a * 91.7 + b * 47.3) * 43758.5453;
            return v - Math.Floor(v) - 0.5;
        }

        /// The lower body: a side profile pulled across, hollow at the cab, open at the bed.
        static Solid Lower()
        {
            var s = new Outline();
            var bot = 0.5;
            // It stops short of the tailgate, which has room to be bent in.
            s.MoveTo(-2.58, 0.62);
            s.LineTo(WR - ARCH, 0.56);
            s.Arc(WR, 0.5, ARCH, Math.PI - 0.12, 0, true);
            s.LineTo(-0.3, bot);
            s.LineTo(0.03, 0.45);
            s.LineTo(1.12, 0.45);
            s.LineTo(1.15, bot);
            s.LineTo(WF - ARCH, bot);
            s.Arc(WF, 0.5, ARCH, Math.PI, 0.12, true);
            s.LineTo(2.9, 0.62);
            s.LineTo(2.9, 1.0);
            s.LineTo(2.84, 1.12);
            s.LineTo(2.6, 1.2);
            s.LineTo(1.6, 1.24);
            s.LineTo(1.36, 1.19);
            s.LineTo(1.12, BELT);
            s.LineTo(1.12, 0.5);
            s.LineTo(FOOTWELL.back, 0.5);
            s.LineTo(FOOTWELL.back, 0.62);
            s.LineTo(CAB_BACK + 0.06, 0.62);
            s.LineTo(CAB_BACK + 0.06, BELT);
            s.LineTo(CAB_BACK - 0.05, BELT);
            s.LineTo(CAB_BACK - 0.05, 1.02);
            s.LineTo(-2.58, 1.02);
            s.Close();
            return Lay(s, 1.88, 0.03, 0.03, 1, 6).Narrow(z => z > 0 ? 0.08 * Body.Smooth((z - 2.1) / 0.8) : 0);
        }

        /// A crumpled sheet facing -z, `w` by `h`: pushed in most towards the passenger's side, where the
        /// pole was.
        static Solid Crumple(double w, double h, double deep, double seed)
        {
            double Round(double v) => Math.Floor(v + 0.5);
            return Solid.Box(w, h, 0.06, 9, 5, 1).Bend(p =>
            {
                var k = Math.Exp(-Math.Pow((p.X + w * 0.24) / 0.42, 2)) * (0.65 + 0.5 * (p.Y / h + 0.5));
                return V(p.X, p.Y - 0.1 * k * (p.Y / h + 0.5), p.Z + deep * k + jit(Round(p.X * 50) + seed, Round(p.Y * 50)) * 0.2 * k);
            }).Smooth();
        }

        /// What hangs on a front door, `s` = 1 for the driver's side; `o` is where its hinge is.
        public static void TruckDoor(Kit k, double s, P3 o)
        {
            double X(double wx) => o.X + s * (wx - TRUCK_DOOR.X);
            double Y(double wy) => o.Y + wy - TRUCK_DOOR.Y;
            double Z(double wz) => o.Z + wz - TRUCK_DOOR.Z;
            P3 P(double wx, double wy, double wz) => V(X(wx), Y(wy), Z(wz));
            var len = 1.1 - BPILLAR - 0.02;
            var mid = (1.1 + BPILLAR) / 2;
            k.Box("door", 0.055, 0.58, len, X(0.972), Y(0.83), Z(mid));
            k.Box("primer", 0.02, 0.055, len, X(1.004), Y(0.72), Z(mid));
            k.Box("chrome", 0.035, 0.045, 0.2, X(1.01), Y(1.0), Z(-0.13));
            k.Box("trim", 0.03, 0.025, len, X(0.985), Y(1.125), Z(mid));
            k.Box("lining", 0.05, 0.5, len - 0.03, X(0.92), Y(0.87), Z(mid));
            k.Box("lining", 0.1, 0.06, 0.6, X(0.87), Y(1.0), Z(0.3));
            k.Box("chrome", 0.015, 0.03, 0.13, X(0.888), Y(1.07), Z(0.72));
            // The window frame goes with the door, and the black rain visor over it.
            k.Strut("door", P(0.95, BELT, 1.06), P(0.79, 1.84, 0.62), 0.05, 0.05);
            k.Strut("door", P(0.79, 1.84, 0.62), P(0.79, 1.84, BPILLAR + 0.03), 0.05, 0.05);
            k.Strut("door", P(0.95, BELT, BPILLAR + 0.03), P(0.79, 1.84, BPILLAR + 0.03), 0.05, 0.05);
            k.Strut("trim", P(0.85, 1.79, 0.7), P(0.84, 1.83, BPILLAR + 0.04), 0.075, 0.02);
            // The big towing mirror.
            k.Box("trim", 0.16, 0.05, 0.05, X(1.05), Y(1.22), Z(0.94));
            k.Box("trim", 0.2, 0.3, 0.1, X(1.17), Y(1.31), Z(0.95));
            k.Box("chrome", 0.16, 0.25, 0.012, X(1.17), Y(1.31), Z(0.894));
            k.Quad("glassDoor", P(0.945, BELT, 1.02), P(0.8, 1.82, 0.6), P(0.8, 1.82, BPILLAR + 0.05), P(0.945, BELT, BPILLAR + 0.05), V(s, 0.2, 0));
        }

        public static void TruckParts(Kit k)
        {
            k.Put("paint", Lower());
            // The dark under it, low where the footwell is.
            k.Box("dark", 1.5, 0.22, 2.5, 0, 0.5, -1.25);
            k.Box("dark", 1.5, 0.1, 1.12, 0, 0.42, 0.56);
            k.Box("dark", 1.5, 0.22, 1.38, 0, 0.5, 1.81);
            Cab(k);
            Bed(k);
            Nose(k);
            Inside(k);
            foreach (var s in Sides)
            {
                // Side steps, and the sills over them.
                k.Cyl("trim", 0.05, 2.5, 8, s * 1.0, 0.42, -0.05, Math.PI / 2, 0, 0);
                foreach (var z in new double[] { -0.95, 0.85 }) k.Box("trim", 0.2, 0.04, 0.05, s * 0.9, 0.46, z);
                k.Box("sill", 0.05, 0.07, 2.35, s * 0.955, 0.54, -0.06);
                foreach (var wz in new double[] { WF, WR })
                {
                    k.Put("trim", Solid.Torus(ARCH + 0.01, 0.035, 4, 10, Math.PI), Place.Y(Math.PI / 2, s * 0.96, 0.5, wz));
                    k.Axle(wz == WF ? "F" : "B", 0.42, wz, () =>
                    {
                        k.Cyl("rubber", 0.42, 0.27, 18, s * 0.86, 0.42, wz);
                        k.Cyl("dark", 0.29, 0.275, 14, s * 0.862, 0.42, wz);
                        k.Cyl("rim", 0.09, 0.3, 8, s * 0.862, 0.42, wz);
                        for (var i = 0; i < 6; i++)
                        {
                            var a = (i * Math.PI) / 3;
                            k.Box("rim", 0.03, 0.2, 0.09, s * 0.99, 0.42 + Math.Cos(a) * 0.17, wz + Math.Sin(a) * 0.17, a);
                        }
                        k.Put("rim", Solid.Torus(0.275, 0.025, 4, 16), Place.Y(Math.PI / 2, s * 0.99, 0.42, wz));
                    });
                }
            }
        }

        static void Cab(Kit k)
        {
            var top = ROOF - 0.05;
            k.Box("paint", 1.56, 0.07, 1.86, 0, ROOF - 0.035, -0.28);
            foreach (var s in Sides)
            {
                // The roof's rolled edge, the windscreen pillar, the middle post and the back corner.
                k.Strut("paint", V(s * 0.8, ROOF - 0.07, 0.64), V(s * 0.8, ROOF - 0.07, -1.2), 0.1, 0.08);
                k.Strut("paint", V(s * 0.93, 1.15, 1.2), V(s * 0.78, top, 0.64), 0.07, 0.07);
                k.Strut("trim", V(s * 0.93, 0.62, BPILLAR), V(s * 0.93, BELT, BPILLAR), 0.09, 0.05);
                k.Strut("paint", V(s * 0.93, BELT, BPILLAR), V(s * 0.79, top, BPILLAR), 0.1, 0.06);
                k.Strut("paint", V(s * 0.92, BELT, CAB_BACK + 0.02), V(s * 0.79, top, -1.17), 0.17, 0.08);
                // The back door: panel, handle, dark glass in a black frame.
                var z = (BPILLAR + CAB_BACK) / 2 - 0.01;
                var len = BPILLAR - CAB_BACK - 0.05;
                k.Box("door", 0.055, 0.58, len, s * 0.972, 0.83, z);
                k.Box("primer", 0.02, 0.055, len, s * 1.004, 0.72, z);
                k.Box("chrome", 0.035, 0.045, 0.2, s * 1.01, 1.0, CAB_BACK + 0.2);
                k.Box("lining", 0.04, 0.5, len, s * 0.92, 0.87, z);
                k.Box("trim", 0.03, 0.025, len, s * 0.985, 1.125, z);
                k.Quad("tint", V(s * 0.945, BELT, BPILLAR - 0.06), V(s * 0.815, 1.84, BPILLAR - 0.06), V(s * 0.815, 1.84, -1.1), V(s * 0.945, BELT, -1.18), V(s, 0.2, 0));
            }
            k.Quad("glass", V(-0.9, 1.17, 1.21), V(0.9, 1.17, 1.21), V(0.76, top, 0.66), V(-0.76, top, 0.66), V(0, 0.5, 1));
            k.Quad("tint", V(-0.86, 1.16, -1.29), V(0.86, 1.16, -1.29), V(0.76, 1.85, -1.2), V(-0.76, 1.85, -1.2), V(0, 0.2, -1));
            k.Box("trim", 1.75, 0.05, 0.1, 0, 1.18, 1.26);
            k.Box("tail", 0.4, 0.03, 0.03, 0, ROOF - 0.02, -1.215);
        }

        static void Bed(Kit k)
        {
            var z0 = CAB_BACK - 0.08;
            var len = z0 + 2.9;
            k.Box("dark", 1.8, 0.04, len, 0, 1.04, (z0 - 2.9) / 2);
            k.Box("paint", 1.86, 0.3, 0.06, 0, 1.18, z0 - 0.02);
            // Driver's side whole; the passenger's in grey primer, bent in at the back.
            k.Box("paint", 0.11, 0.32, len, 0.915, 1.18, (z0 - 2.9) / 2);
            k.Box("trim", 0.14, 0.03, len, 0.91, 1.355, (z0 - 2.9) / 2);
            k.Box("primer", 0.11, 0.32, 0.95, -0.915, 1.18, z0 - 0.475);
            k.Box("trim", 0.14, 0.03, 0.95, -0.91, 1.355, z0 - 0.475);
            k.Strut("primer", V(-0.915, 1.18, z0 - 0.93), V(-0.8, 1.15, -2.82), 0.1, 0.3);
            k.Strut("trim", V(-0.91, 1.355, z0 - 0.93), V(-0.76, 1.29, -2.8), 0.13, 0.03);
            k.Box("paint", 0.11, 0.42, 0.36, 0.915, 0.82, -2.74);
            k.Box("primer", 0.1, 0.42, 0.34, -0.87, 0.8, -2.7, 0.08, 0.32, 0.12);
            k.Box("dark", 1.7, 0.03, 0.3, 0, 0.66, -2.72);
            // The tailgate, folded in, held shut with an orange ratchet strap.
            k.Put("paint", Crumple(1.66, 0.64, 0.34, 3), Place.Moved(0, 1.0, -2.92));
            k.Put("strap", Crumple(1.68, 0.045, 0.12, 3), Place.Moved(0, 1.12, -2.97));
            k.Box("strap", 0.05, 0.05, 0.3, 0.84, 1.13, -2.84);
            k.Box("dark", 0.24, 0.05, 0.03, 0.12, 1.2, -2.98);
            // Bumper: bent down on the same side.
            k.Box("chrome", 1.15, 0.2, 0.16, 0.38, 0.62, -2.98);
            k.Box("chrome", 0.8, 0.2, 0.15, -0.56, 0.55, -2.93, 0, -0.16, 0.17);
            k.Box("trim", 0.4, 0.03, 0.12, 0, 0.73, -2.98);
            // The light that works, and the one this is all about: a hole, a bulb, red tape.
            k.Box("tail", 0.12, 0.42, 0.07, 0.895, 1.0, -2.92);
            k.Box("clear", 0.122, 0.09, 0.072, 0.895, 0.87, -2.922);
            k.Box("dark", 0.13, 0.4, 0.05, -0.86, 0.98, -2.86, 0, 0, 0.1);
            k.Box("tape", 0.17, 0.07, 0.012, -0.85, 1.08, -2.9, 0, 0, 0.5);
            k.Box("tape", 0.17, 0.07, 0.012, -0.86, 0.95, -2.902, 0, 0, -0.35);
            k.Box("tape", 0.05, 0.17, 0.01, -0.83, 0.79, -2.9, 0.1, 0, 0.15);
            // What rides in the back: a spare, a feed bucket, a length of pipe.
            k.Cyl("rubber", 0.36, 0.2, 14, -0.35, 1.17, -1.85, 0, 0, 0.12);
            k.Cyl("rim", 0.17, 0.21, 10, -0.35, 1.175, -1.85, 0, 0, 0.12);
            k.Cyl("primer", 0.14, 0.28, 10, 0.55, 1.2, -1.65, 0, 0, 0);
            k.Cyl("primer", 0.03, 1.35, 6, 0.3, 1.1, -2.1, Math.PI / 2, 0.1, 0);
        }

        static void Nose(Kit k)
        {
            k.Box("dark", 1.15, 0.3, 0.05, 0, 0.96, 2.92);
            foreach (var y in new double[] { 0.87, 0.96, 1.05 }) k.Box("trim", 1.1, 0.03, 0.03, 0, y, 2.955);
            k.Box("paint", 1.18, 0.06, 0.05, 0, 1.13, 2.9);
            k.Box("chrome", 1.86, 0.22, 0.17, 0, 0.62, 2.92);
            k.Box("dark", 0.9, 0.09, 0.02, 0, 0.62, 3.01);
            k.Box("paint", 0.9, 0.035, 0.9, 0, 1.24, 2.05);
            foreach (var s in Sides)
            {
                k.Box("head", 0.29, 0.2, 0.06, s * 0.73, 1.0, 2.905);
                k.Box("amber", 0.29, 0.06, 0.06, s * 0.73, 0.86, 2.905);
                // Brush guard: two hoops and three bars.
                k.Box("push", 0.05, 0.62, 0.06, s * 0.36, 0.88, 3.06);
                k.Box("push", 0.05, 0.05, 0.16, s * 0.36, 0.62, 3.0);
                foreach (var y in new double[] { 0.84, 1.1 }) k.Box("push", 0.045, 0.045, 0.3, s * 0.86, y, 2.97, 0, s * 0.2);
                k.Box("push", 0.045, 0.3, 0.045, s * 0.86, 0.97, 3.05);
            }
            foreach (var y in new double[] { 0.84, 1.1 }) k.Box("push", 1.72, 0.05, 0.05, 0, y, 3.07);
        }

        static void Inside(Kit k)
        {
            var up = TRUCK_SEAT_UP;
            k.Box("lining", 1.8, 0.03, 1.28, 0, 0.65, -0.58);
            k.Box("lining", 1.8, 0.14, 0.02, 0, 0.59, FOOTWELL.back + 0.01);
            k.Box("lining", 1.8, 0.025, 1.04, 0, FOOTWELL.top - 0.0125 + up, 0.58);
            k.Box("lining", 1.8, 0.64, 0.05, 0, 0.83, 1.1);
            foreach (var s in Sides) k.Box("lining", 0.02, 0.2, 1.04, s * 0.9, 0.62, 0.58);
            foreach (var p in PEDALS) k.Box("lining", 0.1, 0.13, 0.025, 0.42 + p.x, p.y + up, 0.15 + p.z, p.tilt);
            k.Box("dark", 1.6, 0.02, 1.8, 0, 1.905, -0.28);
            // Dash: long flat top, hood over the dials, vents and radio.
            k.Box("lining", 1.74, 0.3, 0.32, 0, 1.05, 0.96);
            k.Box("primer", 1.7, 0.03, 0.025, 0, 1.03, 0.795);
            k.Box("lining", 0.46, 0.13, 0.2, 0.42, 1.25, 0.9);
            Trim.Face(k, Solid.Plane(0.38, 0.12), 0.42, 1.25, 0.795, Math.PI, 0, 170, 256, 132);
            Trim.Face(k, Solid.Plane(0.28, 0.12), 0, 1.12, 0.795, Math.PI, 256, 170, 256, 132);
            Trim.Face(k, Solid.Plane(0.24, 0.07), 0, 0.98, 0.795, Math.PI, 256, 302, 256, 95);
            foreach (var x in new double[] { -0.65, -0.25, 0.77 })
                Trim.Face(k, Solid.Plane(0.15, 0.08), x, 1.12, 0.795, Math.PI, 0, 302, 256, 95);
            // Steering wheel and column.
            k.Put("lining", Solid.Torus(0.17, 0.018, 6, 18), Place.X(0.42, 0.42, 1.09, 0.46));
            k.Box("lining", 0.32, 0.03, 0.028, 0.42, 1.09, 0.46, 0.42);
            k.Box("lining", 0.13, 0.11, 0.07, 0.42, 1.08, 0.46, 0.42);
            k.Box("lining", 0.07, 0.07, 0.4, 0.42, 1.0, 0.67, 0.42);
            k.Box("chrome", 0.16, 0.014, 0.014, 0.53, 1.06, 0.56, 0, 0.3);
            // Two seats, with the seat's top at the height the driver sits.
            foreach (var s in Sides)
            {
                var x = s * 0.42;
                k.Box("lining", 0.54, 0.06, 0.56, x, CAR_SEAT - 0.04 + up, 0.15);
                k.Box("lining", 0.46, 0.16, 0.4, x, 0.38 + up, 0.05);
                k.Box("fabric", 0.4, 0.03, 0.48, x, CAR_SEAT - 0.012 + up, 0.17);
                k.Box("lining", 0.54, 0.76, 0.14, x, 0.84 + up, -0.18, -0.12);
                k.Box("fabric", 0.38, 0.64, 0.04, x, 0.84 + up, -0.1, -0.12);
                k.Box("lining", 0.28, 0.16, 0.12, x, 1.3 + up, -0.25);
                k.Box("buckle", 0.045, 0.07, 0.06, s * 0.15, CAR_SEAT + 0.04 + up, 0.0);
                k.Box("fabric", 0.44, 0.02, 0.18, x, 1.83, 0.52);
                k.Box("lining", 0.26, 0.14, 0.1, s * 0.48, 1.5, -1.11);
            }
            // The console, open, and what the licence is under: months of it.
            k.Box("lining", 0.26, 0.42, 0.78, 0, 0.86, 0.2);
            k.Box("dark", 0.21, 0.02, 0.5, 0, 1.075, 0.14);
            for (var i = 0; i < 13; i++)
                k.Box(i % 4 == 1 ? "tape" : i % 5 == 3 ? "strap" : "paper", 0.13 + 0.05 * jit(i, 1), 0.006, 0.2 + 0.06 * jit(i, 2), 0.1 * jit(i, 3), 1.09 + i * 0.008, 0.14 + 0.36 * jit(i, 4), 0.3 * jit(i, 5), 3 * jit(i, 6), 0.5 * jit(i, 7));
            k.Cyl("paper", 0.042, 0.15, 10, 0, 1.13, 0.5, 0, 0, 0);
            k.Box("paper", 0.24, 0.006, 0.17, -0.5, 1.21, 0.95, 0, 0.3);
            k.Box("strap", 0.2, 0.006, 0.12, -0.3, 1.215, 0.98, 0, -0.2);
            k.Box("lining", 0.05, 0.22, 0.04, 0, 1.18, 0.68, -0.3);
            k.Box("lining", 0.26, 0.08, 0.035, 0, 1.72, 0.76);
            k.Box("chrome", 0.23, 0.06, 0.007, 0, 1.72, 0.74);
            // Back seat, and a feed sack on it.
            k.Box("lining", 1.6, 0.3, 0.46, 0, 0.72 + up, -0.92);
            k.Box("fabric", 1.56, 0.03, 0.42, 0, 0.88 + up, -0.9);
            k.Box("fabric", 1.58, 0.44, 0.1, 0, 1.12 + up, -1.14, -0.1);
            k.Box("paper", 0.42, 0.2, 0.3, -0.42, 1.18, -0.86, 0.1, 0.3, 0.1);
        }
    }
}
