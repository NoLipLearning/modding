using System;
using System.Collections.Generic;
using PaidLeave.Shapes;
using static PaidLeave.Shapes.Kit;
using static PaidLeave.Models.Body;

namespace PaidLeave.Models
{
    /// Ordinary cars and the patrol sedan.
    public static class Traffic
    {
        /// The shapes of the car bodies. A body is the extruded side profile (wheel arches cut out, hood and
        /// trunk sloped, nose and tail pulled in), a hollow glass greenhouse on pillars, and the details
        /// (bumpers, grille, lamps, door seams, handles, mirrors, wheels). Parts are merged per material key
        /// and cached per body type, so every car of a type shares the same geometry.
        /// Visual only: the sim's footprint (about 1.82 x 4.7) is untouched and the front-door pivot and the
        /// simulation seat anchors stay where they were. Car frame: +x to the driver's side, +z forward.

        /// Where things are: the roof, the windscreen's foot and top (z), the back window's, the rear wheels (the front ones are at
        /// 1.45) and how big the arches are.
        sealed class Spec { public double roof, fb, ft, rb, rt, rw, archR; }
        static Spec Of(string type) => type switch
        {
            "hatch" => new Spec { roof = CAR_ROOF, fb = 0.95, ft = 0.7, rb = -2.08, rt = -1.88, rw = -1.45, archR = 0.385 },
            "patrolSuv" => new Spec { roof = Suv.SUV_ROOF, fb = 0.95, ft = 0.62, rb = -2.2, rt = -1.98, rw = -1.45, archR = 0.385 },
            "pickup" => new Spec { roof = CAR_ROOF, fb = 0.95, ft = 0.72, rb = -1.5, rt = -1.45, rw = -1.5, archR = 0.385 },
            _ => new Spec { roof = CAR_ROOF, fb = 0.95, ft = 0.7, rb = -1.62, rt = -1.28, rw = -1.45, archR = 0.385 },
        };

        const double BELT = 0.96;
        /// The metal floor under the front seats.
        const double CABIN_FLOOR = 0.4;
        /// The front door's hinge, as the sim and the traffic stop expect it.
        static readonly P3 DOOR_PIVOT = V(0.93, 0.62, 0.85);
        /// Where the B-pillar (and the front door's rear edge) is.
        const double BPILLAR = -0.3;

        /// The lower body: side profile extruded across, with a small chamfer, then the plan tapered.
        static Solid BodyGeo(string type)
        {
            var sp = Of(type);
            var s = new Outline();
            var bot = 0.36;
            s.MoveTo(-2.35, bot);
            s.LineTo(sp.rw - sp.archR, bot);
            s.Arc(sp.rw, bot, sp.archR, Math.PI, 0, true);
            s.LineTo(-0.3, bot);
            s.LineTo(0.03, FOOTWELL.under);
            s.LineTo(0.94, FOOTWELL.under);
            s.LineTo(0.97, bot);
            s.LineTo(1.45 - sp.archR, bot);
            s.Arc(1.45, bot, sp.archR, Math.PI, 0, true);
            s.LineTo(2.35, bot);
            s.LineTo(2.35, 0.66);
            s.LineTo(2.3, 0.84);
            s.LineTo(2.05, 0.9);
            s.LineTo(1.6, 0.94);
            s.LineTo(1.0, BELT);
            // Hollow from the pedals to the back seat, for everybody's legs.
            s.LineTo(0.88, BELT);
            s.LineTo(FOOTWELL.front, FOOTWELL.metal);
            s.LineTo(FOOTWELL.back, FOOTWELL.metal);
            s.LineTo(FOOTWELL.back, CABIN_FLOOR);
            s.LineTo(-0.72, CABIN_FLOOR);
            s.LineTo(-0.72, 0.505);
            s.LineTo(-0.986, 0.505);
            s.LineTo(-0.986, BELT);
            if (type == "sedan")
            {
                s.LineTo(-1.7, BELT);
                s.LineTo(-2.05, 0.98);
                s.LineTo(-2.3, 0.93);
                s.LineTo(-2.35, 0.74);
            }
            else if (type == "hatch")
            {
                s.LineTo(-2.2, BELT);
                s.LineTo(-2.33, 0.88);
                s.LineTo(-2.35, 0.74);
            }
            else
            {
                s.LineTo(-1.52, BELT);
                s.LineTo(-1.52, 0.86);
                s.LineTo(-2.35, 0.86);
            }
            s.LineTo(-2.35, bot);
            return Lay(s, 1.74, 0.03, 0.03, 1, 4).Narrow(z => (z > 0 ? 0.11 : 0.08) * Body.Smooth((Math.Abs(z) - 1.5) / 0.85));
        }

        /// Everything that hangs on the front door (or sits where it would): panel, window, handle, mirror.
        static void DoorParts(Kit k, double s, P3 o, Spec sp, bool police)
        {
            double X(double lx) => o.X + s * lx;
            P3 P(double wx, double wy, double wz) =>
                V(X(wx - DOOR_PIVOT.X), o.Y + wy - DOOR_PIVOT.Y, o.Z + wz - DOOR_PIVOT.Z);
            var gy = sp.roof - 0.05;
            k.Box("door", 0.05, 0.6, 1.15, X(-0.005), o.Y + 0.04, o.Z - 0.575);
            k.Box("chrome", 0.03, 0.03, 0.17, X(0.04), o.Y + 0.22, o.Z - 0.95);
            k.Box("chrome", 0.02, 0.02, 1.12, X(0.015), o.Y + 0.35, o.Z - 0.575);
            k.Quad("glassDoor", P(0.8, 0.97, sp.fb), P(0.71, gy, sp.ft), P(0.71, gy, BPILLAR), P(0.8, 0.97, BPILLAR), V(s, 0.2, 0));
            // A frame round it, or the glass of an open door hangs in the air like a sheet of paper.
            var frame = new[] { P(0.8, 0.97, sp.fb), P(0.71, gy, sp.ft), P(0.71, gy, BPILLAR), P(0.8, 0.97, BPILLAR) };
            for (var i = 0; i < 3; i++) k.Strut("trim", frame[i], frame[i + 1], 0.03, 0.03);
            if (!police)
            {
                k.Box("lining", 0.065, 0.55, 1.14, X(-0.062), o.Y + 0.055, o.Z - 0.575);
                k.Box("lining", 0.104, 0.065, 0.62, X(-0.13), o.Y + 0.144, o.Z - 0.552);
                k.Box("chrome", 0.015, 0.026, 0.144, X(-0.104), o.Y + 0.242, o.Z - 0.371);
                k.Box("trim", 0.014, 0.037, 1.13, X(0.028), o.Y - 0.064, o.Z - 0.575);
            }
            // Mirror: stalk, housing and a bright back.
            k.Box("trim", 0.1, 0.03, 0.03, X(0.03), o.Y + 0.44, o.Z - 0.07);
            k.Box("door", 0.1, 0.09, 0.2, X(0.09), o.Y + 0.44, o.Z - 0.07);
            k.Box("chrome", 0.09, 0.07, 0.012, X(0.09), o.Y + 0.44, o.Z - 0.176);
        }

        static void CarParts(Kit k, string type, bool police)
        {
            var sp = Of(type);
            double roof = sp.roof, fb = sp.fb, ft = sp.ft, rb = sp.rb, rt = sp.rt;
            var gy = roof - 0.05;
            var top = roof - 0.03;
            // Under the body, so the arches and the gap below the doors read as dark.
            Under(k);
            // Greenhouse: roof, pillars (the B-pillar blacked out), glass.
            k.Box("paint", 1.56, 0.07, ft - rt + 0.18, 0, roof - 0.035, (ft + rt) / 2);
            // Pressed up a little in the middle, or it is a slab. A patrol car has its number there.
            if (!police) k.Box("paint", 1.3, 0.02, ft - rt - 0.08, 0, roof + 0.008, (ft + rt) / 2);
            foreach (var s in Sides)
            {
                k.Strut("paint", V(s * 0.82, BELT, fb), V(s * 0.72, top, ft), 0.07, 0.07);
                k.Strut("paint", V(s * 0.82, BELT, rb), V(s * 0.72, top, rt), 0.1, 0.07);
                k.Strut("trim", V(s * 0.82, BELT, BPILLAR), V(s * 0.72, top, BPILLAR), 0.07, 0.07);
                k.Quad("glass", V(s * 0.8, 0.97, BPILLAR), V(s * 0.71, gy, BPILLAR), V(s * 0.71, gy, rt), V(s * 0.8, 0.97, rb), V(s, 0.2, 0));
            }
            k.Quad("glass", V(-0.8, 0.97, fb), V(0.8, 0.97, fb), V(0.71, gy, ft), V(-0.71, gy, ft), V(0, 0.5, 1));
            k.Quad("glass", V(-0.8, 0.97, rb), V(0.8, 0.97, rb), V(0.71, gy, rt), V(-0.71, gy, rt), V(0, 0.4, -1));
            k.Box("trim", 1.6, 0.04, 0.1, 0, 0.975, fb + 0.06);
            // Light on the windscreen (on the passenger's half, clear of the driver's face), and two wipers on it.
            P3 pane(double x, double u) =>
                V(x * (1 - 0.11 * u), 0.97 + (gy - 0.97) * u + 0.006, fb + (ft - fb) * u + 0.018);
            foreach (var (x, wide) in new (double, double)[] { (-0.62, 0.11), (-0.45, 0.045) })
                k.Quad("glint", pane(x, 0.12), pane(x + wide, 0.12), pane(x + wide + 0.26, 0.88), pane(x + 0.26, 0.88), V(0, 0.5, 1));
            // Thin lines are drawn flat: as rods they cost six times as much for the same picture.
            void line(P3 a, P3 b, P3 wide) =>
                k.Quad("trim", a, b, b + wide, a + wide, V(0, 1, 0.2));
            foreach (var x in new double[] { -0.6, 0.12 }) line(pane(x, 0.02), pane(x + 0.5, 0.13), V(0, 0.018, -0.008));
            // The gaps round the hood.
            foreach (var s in Sides) line(V(s * 0.7, 0.965, 1.12), V(s * 0.655, 0.908, 2.05), V(0.014, 0, 0));
            line(V(-0.655, 0.908, 2.043), V(0.655, 0.908, 2.043), V(0, 0, 0.014));
            if (type == "hatch")
            {
                // Cargo floor behind the back seat, a roof spoiler and a wiper.
                k.Box("trim", 1.5, 0.01, 0.8, 0, BELT + 0.006, -1.78);
                k.Box("paint", 1.5, 0.04, 0.2, 0, roof + 0.03, rt - 0.12);
                k.Box("trim", 0.2, 0.02, 0.02, 0, 1.3, rb - 0.03);
            }
            if (type == "pickup")
            {
                // The bed: floor, side walls, tailgate; a bulge on the hood.
                k.Quad("dark", V(-0.83, 0.885, -2.35), V(0.83, 0.885, -2.35), V(0.83, 0.885, -1.51), V(-0.83, 0.885, -1.51), V(0, 1, 0));
                // They follow the body's taper and come down over its rounded edge: a gap there drew a broken black line.
                foreach (var s in Sides) k.Box("paint", 0.1, 0.41, 0.84, s * 0.82, 1.035, -1.93, 0, s * 0.087, 0);
                k.Box("paint", 1.68, 0.41, 0.07, 0, 1.035, -2.33);
                k.Box("trim", 1.7, 0.04, 0.12, 0, 1.25, -2.33);
                k.Box("paint", 0.6, 0.07, 0.84, 0, 0.946, 1.58, 0.07);
                double low = 0.95, high = 1.05, back = rt - 0.09;
                k.Quad("trim", V(-0.85, low, back), V(0.85, low, back), V(0.85, high, back), V(-0.85, high, back), V(0, 0, -1));
                k.Quad("trim", V(-0.85, high, back), V(0.85, high, back), V(0.85, high, back + 0.04), V(-0.85, high, back + 0.04), V(0, 1, 0));
            }
            // Patrol cars retain the original solid body.
            // Bumpers (a straight middle and angled corners), grille, lamps.
            foreach (var z in new double[] { 2.3, -2.3 })
            {
                k.Box("bumper", 1.5, 0.22, 0.2, 0, 0.46, z);
                foreach (var s in Sides)
                    k.Box("bumper", 0.42, 0.24, 0.3, s * 0.79, 0.46, z * 0.955, 0, s * 0.5 * Math.Sign(z), 0);
                k.Box("dark", 1.4, 0.06, 0.1, 0, 0.35, z * 1.005);
            }
            k.Box("dark", 1.0, 0.17, 0.08, 0, 0.67, 2.35);
            if (!police) Trim.Civilian(k, type);
            // A pickup's lamps stand out past its tailgate, which hangs over their top half.
            var past = type == "pickup" ? 0.025 : 0;
            foreach (var s in Sides)
            {
                k.Box("dark", 0.42, 0.17, 0.05, s * 0.62, 0.745, 2.315);
                k.Box("head", 0.36, 0.13, 0.06, s * 0.62, 0.745, 2.33);
                k.Box("amber", 0.14, 0.07, 0.06, s * 0.68, 0.58, 2.33);
                k.Box("dark", 0.42, 0.18, 0.05, s * 0.6, 0.84, -2.31);
                k.Box("tail", 0.38, 0.14, 0.06, s * 0.6, 0.84, -2.33 - past);
                k.Box("amber", 0.14, 0.07, 0.06, s * 0.68, 0.7, -2.335);
                // Sills and wheel arch trim.
                k.Box("sill", 0.06, 0.1, 1.9, s * 0.915, 0.42, 0);
                foreach (var wz in new double[] { 1.45, sp.rw })
                {
                    var t = Solid.Torus(sp.archR + 0.015, 0.032, 4, 8, Math.PI);
                    k.Put("trim", t, Place.Y(Math.PI / 2, s * 0.9, 0.36, wz));
                }
            }
            k.Cyl("chrome", 0.04, 0.2, 6, 0.5, 0.3, -2.4, Math.PI / 2, 0, 0);
            // Doors: the rear door panel and the seams; the front door is separate (it can swing open).
            foreach (var s in Sides)
            {
                // The body's cut-out starts a little ahead of the door: closed, or its bulkhead shows as a dark strip.
                k.Box("paint", 0.03, 0.56, 0.08, s * 0.884, 0.68, 0.89);
                if (!police)
                {
                    k.Box("trim", 0.014, 0.037, 0.985, s * 0.958, 0.556, -0.81);
                    k.Box("lining", 0.06, 0.55, 0.988, s * 0.867, 0.674, -0.81);
                }
                k.Box("door", 0.05, 0.6, 1.0, s * 0.925, 0.66, -0.81);
                k.Box("chrome", 0.03, 0.03, 0.17, s * 0.96, 0.86, -1.15);
                k.Box("chrome", 0.02, 0.02, 1.0, s * 0.94, 0.97, -0.81);
                foreach (var z in new double[] { 0.85, BPILLAR, -1.32 }) k.Box("trim", 0.014, 0.6, 0.014, s * 0.952, 0.66, z);
            }
            // Wheels: tyre, rim, dark spokes and a bright cap, outer face only.
            void wheel(double s, double wz)
            {
                var wx = s * 0.84;
                k.Cyl("rubber", 0.34, 0.24, 16, wx, 0.34, wz);
                if (!police) { Trim.WheelFace(k, type, s, wz); return; }
                k.Cyl("rim", 0.22, 0.25, 10, wx + s * 0.005, 0.34, wz);
                for (var i = 0; i < 5; i++)
                    k.Box("trim", 0.02, 0.4, 0.045, wx + s * 0.13, 0.34, wz, (i * Math.PI) / 5, 0, 0);
                k.Cyl("chrome", 0.075, 0.03, 8, wx + s * 0.135, 0.34, wz);
            };
            foreach (var (key, z) in new (string, double)[] { ("F", 1.45), ("B", sp.rw) })
                k.Axle(key, 0.34, z, () => { foreach (var s in Sides) wheel(s, z); });
            if (police)
            {
                // Light bar (red on the driver's side, blue on the other), push bar, spotlight and antenna.
                k.Box("dark", 1.34, 0.05, 0.34, 0, roof + 0.025, -0.2);
                k.Box("dark", 1.3, 0.02, 0.3, 0, roof + 0.16, -0.2);
                foreach (var s in Sides)
                {
                    k.Box("dark", 0.06, 0.12, 0.36, s * 0.66, roof + 0.08, -0.2);
                    foreach (var x in new double[] { 0.22, 0.48 }) k.Box(s > 0 ? "red" : "blue", 0.24, 0.1, 0.28, s * x, roof + 0.1, -0.2);
                }
                k.Box("clear", 0.18, 0.1, 0.28, 0, roof + 0.1, -0.2);
                foreach (var s in Sides)
                {
                    k.Box(s > 0 ? "red" : "blue", 0.22, 0.05, 0.03, s * 0.3, 0.745, 2.385);
                    k.Box("push", 0.06, 0.5, 0.06, s * 0.4, 0.6, 2.46);
                    k.Box("push", 0.05, 0.05, 0.15, s * 0.4, 0.5, 2.4);
                }
                foreach (var y in new double[] { 0.45, 0.76 }) k.Box("push", 0.95, 0.06, 0.06, 0, y, 2.46);
                k.Cyl("trim", 0.05, 0.12, 8, 0.85, 1.2, 0.78, Math.PI / 2, 0, 0);
                k.Cyl("clear", 0.04, 0.02, 8, 0.85, 1.2, 0.85, Math.PI / 2, 0, 0);
                k.Cyl("trim", 0.012, 1.0, 5, 0.55, 1.47, -1.9, 0, 0, 0);
                k.Put("trim", Solid.Sphere(0.03, 5, 4), Place.Moved(0.55, 1.98, -1.9));
            }
        }

        /// A car of a kind ("sedan", "hatch", "pickup", "workTruck", "patrolSuv"), put together. Under `F:` and `B:` its wheels, under
        /// `L:` and `R:` its front doors, shut (the left one is there twice: `Door` hangs open).
        public static Built Whole(string type, bool police, out List<Axle> axles)
        {
            var k = new Kit();
            if (type == "workTruck") Truck.TruckParts(k);
            else if (type == "patrolSuv") Suv.SuvParts(k);
            else
            {
                CarParts(k, type, police);
                k.Put("paint", BodyGeo(type));
            }
            axles = k.Axles;
            var all = k.Build();
            var at = Hinge(type);
            foreach (var s in Sides)
            {
                var door = Door(type, police, s, V(s * at.X, at.Y, at.Z));
                foreach (var key in door.Keys) all.Add((s < 0 ? "L:" : "R:") + key, door[key]);
            }
            return all;
        }
        public static P3 Hinge(string type) => type == "workTruck" ? Truck.TRUCK_DOOR : DOOR_PIVOT;
        /// A front door on side `s` (1 the driver's), about its hinge at `at`.
        public static Built Door(string type, bool police, int s, P3 at)
        {
            var k = new Kit();
            if (type == "workTruck") Truck.TruckDoor(k, s, at);
            else DoorParts(k, s, at, Of(type), police);
            return k.Build();
        }
    }
}
