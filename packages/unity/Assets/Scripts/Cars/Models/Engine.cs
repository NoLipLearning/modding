using System;
using PaidLeave.Shapes;
using static PaidLeave.Shapes.Kit;
using static PaidLeave.Models.Body;

namespace PaidLeave.Models
{
    /// Engine 1.
    public static class Engine
    {
        /// Engine 1's shape: a flat-nosed cab, a pump panel, a body of roll-up lockers with the hose bed and
        /// ladders on top, a step at the back. Built from the same bag of parts as the cars (`carKit.ts`), to
        /// the same level of detail. Vehicle frame: +x to the driver's side, +z forward; 7.2 m by 2.3 m, which
        /// is the footprint the rules give it (`ENGINE_HALF`).
        const double FRONT = 2.2;
        const double REAR = -1.95;
        const double R = 0.5;
        const double SILL = 0.46;
        /// Half the width of the cab and the body.
        const double HW = 1.08;
        const double CAB_TOP = 2.42;
        /// Where the cab ends and the pump panel starts, and where that gives way to the lockers.
        const double CAB_BACK = 0.62;
        const double LOCKER = 0.02;
        const double TAIL = -3.42;
        const double DECK = 1.92;

        /// A side profile (z, y) pushed out `w` across, with rounded edges.
        static Solid Across(Outline s, double w, double round)
        {
            return Models.Body.Across(s, w, round, 3, 8);
        }

        static Solid Cab()
        {
            var s = new Outline();
            s.MoveTo(CAB_BACK, SILL);
            s.LineTo(FRONT - 0.6, SILL);
            s.Arc(FRONT, SILL, 0.6, Math.PI, 0, true);
            s.LineTo(3.3, SILL);
            s.CurveTo(3.42, SILL, 3.42, 0.6);
            s.LineTo(3.42, 1.3);
            // The windscreen leans back a little, under a brow.
            s.LineTo(3.3, 2.2);
            s.CurveTo(3.27, CAB_TOP, 3.02, CAB_TOP);
            s.LineTo(1.5, CAB_TOP);
            // A raised roof over the crew seats.
            s.CurveTo(1.38, CAB_TOP + 0.13, 1.2, CAB_TOP + 0.13);
            s.LineTo(CAB_BACK + 0.12, CAB_TOP + 0.13);
            s.CurveTo(CAB_BACK, CAB_TOP + 0.13, CAB_BACK, CAB_TOP);
            s.Close();
            return Across(s, HW * 2, 0.09);
        }

        static Solid Lockers()
        {
            var s = new Outline();
            s.MoveTo(LOCKER, SILL);
            s.LineTo(REAR + 0.62, SILL);
            s.Arc(REAR, SILL, 0.62, 0, Math.PI, false);
            s.LineTo(TAIL, SILL);
            s.LineTo(TAIL, DECK);
            s.LineTo(LOCKER, DECK);
            s.Close();
            return Across(s, HW * 2, 0.045);
        }

        static void Wheels(Kit k)
        {
            foreach (var s in Sides)
            {
                foreach (var (wz, wide) in new (double, double)[] { (FRONT, 0.32), (REAR, 0.5) })
                {
                    var x = s * (HW + 0.03 - wide / 2);
                    k.Axle(wz > 0 ? "F" : "B", R, wz, () =>
                    {
                        k.Cyl("rubber", R, wide, 22, x, R, wz);
                        // Tread shoulders, a deep bright rim, ten nuts and a hub.
                        k.Cyl("trim", R - 0.05, wide + 0.02, 22, x, R, wz);
                        var face = s * (HW + 0.045);
                        k.Cyl("chrome", 0.31, 0.03, 20, face, R, wz);
                        k.Cyl("dark", 0.24, 0.035, 20, face, R, wz);
                        k.Cyl("chrome", 0.13, 0.09, 12, face + s * 0.01, R, wz);
                        for (var i = 0; i < 10; i++)
                        {
                            var a = (i / 10.0) * Math.PI * 2;
                            k.Cyl("chrome", 0.022, 0.05, 6, face + s * 0.012, R + Math.Cos(a) * 0.19, wz + Math.Sin(a) * 0.19);
                        }
                        for (var i = 0; i < 5; i++)
                        {
                            var a = (i / 5.0) * Math.PI * 2 + 0.3;
                            k.Box("chrome", 0.03, 0.12, 0.07, face, R + Math.Cos(a) * 0.245, wz + Math.Sin(a) * 0.245, a);
                        }
                    });
                    // A polished lip round the arch, and a mudflap.
                    k.Put("chrome", Solid.Torus(0.6, 0.035, 6, 20, Math.PI), Place.Y(Math.PI / 2, s * (HW + 0.005), SILL, wz));
                    k.Box("rubber", 0.32, 0.34, 0.03, s * (HW - 0.2), 0.36, wz - 0.72);
                }
            }
            foreach (var wz in new double[] { FRONT, REAR }) k.Cyl("dark", 0.1, 1.7, 8, 0, R, wz);
        }

        static void Nose(Kit k)
        {
            // The bumper sticks out with a tray of hose in it, polished, on black steel.
            k.Bumper(() =>
            {
                k.Box("chrome", 2.24, 0.26, 0.12, 0, 0.6, 3.54);
                foreach (var s in Sides) k.Box("chrome", 0.12, 0.26, 0.22, s * 1.06, 0.6, 3.44, 0, s * 0.35);
                k.Box("dark", 2.0, 0.1, 0.2, 0, 0.72, 3.45);
                k.Box("plate", 2.1, 0.025, 0.24, 0, 0.745, 3.46);
                for (var i = 0; i < 5; i++)
                    k.Box("hose", 0.6, 0.035, 0.05, -0.1 + (i % 2) * 0.03, 0.775, 3.37 + i * 0.045);
                // Tow eyes.
                foreach (var s in Sides)
                    k.Put("chrome", Solid.Torus(0.05, 0.018, 6, 12), Place.Y(Math.PI / 2, s * 0.6, 0.43, 3.56));
            });
            // Grille: a chrome surround, black behind, eight bright bars.
            k.Box("chrome", 1.06, 0.56, 0.05, 0, 1.06, 3.42);
            k.Box("dark", 0.96, 0.46, 0.05, 0, 1.06, 3.435);
            for (var i = 0; i < 8; i++) k.Box("chrome", 0.94, 0.02, 0.03, 0, 0.87 + i * 0.054, 3.465);
            k.Box("chrome", 0.03, 0.46, 0.035, 0, 1.06, 3.47);
            foreach (var s in Sides)
            {
                // Twin lamps in a polished box, an indicator over them, a red flasher under.
                k.Box("chrome", 0.42, 0.24, 0.06, s * 0.78, 1.0, 3.42);
                foreach (var x in new double[] { 0.68, 0.88 })
                {
                    k.Cyl("dark", 0.092, 0.05, 16, s * x, 1.0, 3.44, Math.PI / 2, 0, 0);
                    k.Cyl("head", 0.076, 0.06, 16, s * x, 1.0, 3.445, Math.PI / 2, 0, 0);
                }
                k.Box("chrome", 0.42, 0.14, 0.05, s * 0.78, 1.21, 3.42);
                k.Box("amber", 0.15, 0.08, 0.04, s * 0.88, 1.21, 3.445);
                k.Box("red", 0.15, 0.08, 0.04, s * 0.68, 1.21, 3.445);
            }
            // The old mechanical siren, and a bell somebody still polishes.
            k.Cyl("chrome", 0.13, 0.2, 18, -0.62, 0.89, 3.47, Math.PI / 2, 0, 0);
            k.Cyl("dark", 0.1, 0.21, 18, -0.62, 0.89, 3.475, Math.PI / 2, 0, 0);
            for (var i = 0; i < 6; i++) k.Box("chrome", 0.21, 0.014, 0.02, -0.62, 0.89, 3.585, 0, 0, (i * Math.PI) / 6);
            k.Put("gold", Solid.Lathe(new[] { new P2(0.13, 0), new P2(0.115, 0.03), new P2(0.085, 0.1), new P2(0.075, 0.16), new P2(0.04, 0.2), new P2(0, 0.21) }, 16), Place.Moved(0.62, 0.8, 3.48));
            k.Strut("chrome", V(0.62, 0.74, 3.36), V(0.62, 1.04, 3.42), 0.03, 0.03);
            // Windscreen in two panes, its frame, and three wipers of which two are the right way up.
            var lo = 1.42;
            var hi = 2.18;
            double z(double y) => 3.42 - ((y - 1.3) / 0.9) * 0.12;
            void pane(double x0, double x1) =>
                k.Quad("tint", V(x0, lo, z(lo) + 0.012), V(x1, lo, z(lo) + 0.012), V(x1, hi, z(hi) + 0.012), V(x0, hi, z(hi) + 0.012), V(0, 0.1, 1));
            k.Quad("trim", V(-1.0, lo - 0.05, z(lo - 0.05) + 0.006), V(1.0, lo - 0.05, z(lo - 0.05) + 0.006), V(1.0, hi + 0.04, z(hi + 0.04) + 0.006), V(-1.0, hi + 0.04, z(hi + 0.04) + 0.006), V(0, 0.1, 1));
            pane(-0.96, -0.025);
            pane(0.025, 0.96);
            k.Quad("glint", V(-0.86, lo + 0.1, z(lo) + 0.014), V(-0.7, lo + 0.1, z(lo) + 0.014), V(-0.36, hi - 0.08, z(hi) + 0.02), V(-0.52, hi - 0.08, z(hi) + 0.02), V(0, 0.1, 1));
            foreach (var (x, a) in new (double, double)[] { (-0.55, 0.9), (0.4, 0.9) })
            {
                k.Box("dark", 0.5, 0.018, 0.018, x, lo + 0.12, z(lo) + 0.03, 0, 0, a * 0.35);
                k.Cyl("dark", 0.025, 0.03, 8, x - 0.24, lo + 0.03, z(lo) + 0.03, Math.PI / 2, 0, 0);
            }
            k.Box("paint", 2.0, 0.07, 0.16, 0, 2.27, 3.36);
        }

        /// One cab door on side `s`, from z0 (front) to z1: seams, window, handle, grab rail, step.
        static void CabDoor(Kit k, double s, double z0, double z1, double low)
        {
            var x = s * (HW + 0.004);
            var mid = (z0 + z1) / 2;
            var w = z0 - z1;
            foreach (var z in new double[] { z0, z1 }) k.Box("dark", 0.012, 2.2 - low, 0.016, x, (2.2 + low) / 2, z);
            k.Box("dark", 0.012, 0.016, w, x, low, mid);
            k.Box("dark", 0.012, 0.016, w, x, 2.2, mid);
            k.Box("trim", 0.02, 0.66, w - 0.12, x, 1.8, mid);
            k.Box("tint", 0.026, 0.58, w - 0.2, x, 1.8, mid);
            k.Quad("glint", V(x + s * 0.015, 1.54, mid + 0.14), V(x + s * 0.015, 1.54, mid + 0.04), V(x + s * 0.015, 2.06, mid - 0.16), V(x + s * 0.015, 2.06, mid - 0.06), V(s, 0, 0));
            k.Box("chrome", 0.05, 0.05, 0.16, x + s * 0.015, 1.36, z1 + 0.15);
            k.Box("dark", 0.02, 0.09, 0.2, x, 1.36, z1 + 0.15);
            // Grab rail behind the door, on two feet.
            k.Cyl("chrome", 0.018, 0.8, 8, x + s * 0.06, 1.55, z1 - 0.055, 0, 0, 0);
            foreach (var y in new double[] { 1.18, 1.92 }) k.Box("chrome", 0.07, 0.03, 0.03, x + s * 0.03, y, z1 - 0.055);
        }

        static void CabSides(Kit k)
        {
            foreach (var s in Sides)
            {
                CabDoor(k, s, 3.2, 2.18, 1.12);
                CabDoor(k, s, 1.5, 0.78, 0.62);
                // Steps under both doors, tread plate on top.
                k.Box("chrome", 0.18, 0.05, 0.56, s * (HW - 0.02), 0.36, 1.14);
                k.Box("plate", 0.2, 0.02, 0.56, s * (HW - 0.02), 0.39, 1.14);
                // Two big mirrors on arms.
                k.Strut("chrome", V(s * 1.06, 2.1, 3.2), V(s * 1.3, 2.05, 3.36), 0.025, 0.025);
                k.Strut("chrome", V(s * 1.06, 1.6, 3.24), V(s * 1.3, 1.7, 3.36), 0.025, 0.025);
                k.Box("trim", 0.2, 0.42, 0.07, s * 1.33, 1.88, 3.36, 0, s * -0.12);
                k.Box("glint", 0.17, 0.38, 0.01, s * 1.325, 1.88, 3.322, 0, s * -0.12);
                // Exhaust stack behind the cab on one side, a spotlight on the other.
                k.Box("gold", 0.012, 0.025, 2.5, s * (HW + 0.004), 1.245, 2.1);
                k.Box("white", 0.012, 0.13, 2.56, s * (HW + 0.002), 1.17, 2.02);
            }
            k.Cyl("chrome", 0.055, 1.0, 12, -0.98, 2.3, 0.52, 0, 0, 0);
            k.Cyl("dark", 0.045, 1.02, 12, -0.98, 2.3, 0.52, 0, 0, 0);
        }

        static void LightBars(Kit k)
        {
            var y = CAB_TOP;
            var z = 2.75;
            k.Box("dark", 1.9, 0.06, 0.36, 0, y + 0.05, z);
            foreach (var s in Sides)
            {
                foreach (var (x, key) in new (double, string)[] { (0.22, "white2"), (0.5, "red"), (0.78, "red") })
                    k.Box(key, 0.25, 0.13, 0.3, s * x, y + 0.145, z);
                k.Box("trim", 0.02, 0.15, 0.32, s * 0.925, y + 0.145, z);
                // Horns on the roof.
                k.Cyl("chrome", 0.045, 0.5, 12, s * 0.36, y + 0.09, 2.2, Math.PI / 2, 0, 0);
                k.Put("chrome", Solid.Cylinder(0.1, 0.045, 0.14, 14, true), Place.X(Math.PI / 2, s * 0.36, y + 0.09, 2.5));
                // Beacons high on the back corners.
                k.Box("dark", 0.24, 0.05, 0.2, s * 0.9, DECK + 0.3, TAIL + 0.12);
                k.Cyl("red", 0.09, 0.14, 14, s * 0.9, DECK + 0.39, TAIL + 0.12, 0, 0, 0);
                k.Cyl("dark", 0.095, 0.02, 14, s * 0.9, DECK + 0.47, TAIL + 0.12, 0, 0, 0);
                // Small ones down the sides.
                foreach (var lz in new double[] { -0.55, -3.1 })
                {
                    k.Box("chrome", 0.02, 0.13, 0.24, s * (HW + 0.006), 1.8, lz);
                    k.Box(lz > -1 ? "red" : "white2", 0.03, 0.085, 0.19, s * (HW + 0.012), 1.8, lz);
                }
            }
            k.Box("dark", 1.9, 0.016, 0.3, 0, y + 0.22, z);
        }

        /// The pump: gauges, levers and outlets, on both sides.
        static void Pump(Kit k)
        {
            var mid = (CAB_BACK + LOCKER) / 2;
            var w = CAB_BACK - LOCKER;
            k.Box("dark", 1.9, 1.3, w, 0, 1.12, mid);
            k.Box("chrome", 2.06, 0.05, w, 0, 1.8, mid);
            k.Box("plate", 2.0, 0.03, w, 0, 1.84, mid);
            foreach (var s in Sides)
            {
                var x = s * 1.0;
                k.Box("chrome", 0.05, 1.26, w - 0.06, x, 1.12, mid);
                void g(string key, double r, double y, double z, double off) =>
                    k.Cyl(key, r, 0.03, 16, x + s * (0.03 + off), y, z);
                // Two big gauges, four small.
                foreach (var dz in new double[] { -0.13, 0.13 })
                {
                    g("trim", 0.1, 1.6, mid + dz, 0);
                    g("white", 0.082, 1.6, mid + dz, 0.006);
                    k.Box("red2", 0.012, 0.07, 0.012, x + s * 0.054, 1.62, mid + dz + 0.012, s * 0.5);
                }
                for (var i = 0; i < 4; i++)
                {
                    var dz = -0.195 + i * 0.13;
                    g("trim", 0.05, 1.4, mid + dz, 0);
                    g("white", 0.038, 1.4, mid + dz, 0.006);
                    // A row of pull handles with coloured ends.
                    k.Cyl("chrome", 0.012, 0.12, 6, x + s * 0.07, 1.24, mid + dz);
                    k.Cyl(new[] { "red2", "gold", "white", "hose" }[i], 0.028, 0.05, 10, x + s * 0.13, 1.24, mid + dz);
                }
                // Two outlets with caps on chains, and the big suction.
                foreach (var dz in new double[] { -0.14, 0.14 })
                {
                    k.Cyl("chrome", 0.07, 0.14, 14, x + s * 0.06, 1.02, mid + dz, 0, 0, Math.PI / 2 - s * 0.35);
                    k.Cyl("trim", 0.055, 0.15, 14, x + s * 0.07, 1.02, mid + dz, 0, 0, Math.PI / 2 - s * 0.35);
                    k.Cyl("chrome", 0.018, 0.09, 6, x + s * 0.06, 1.12, mid + dz, 0, 0, 0);
                }
                k.Cyl("chrome", 0.15, 0.16, 20, x + s * 0.07, 0.72, mid);
                k.Cyl("trim", 0.12, 0.17, 20, x + s * 0.075, 0.72, mid);
                for (var i = 0; i < 3; i++) k.Box("chrome", 0.03, 0.3, 0.03, x + s * 0.155, 0.72, mid, (i * Math.PI) / 3);
            }
        }

        static void Body(Kit k)
        {
            k.Put("paint", Lockers());
            void shutter(double s, double z0, double z1, double y0, double y1)
            {
                var x = s * (HW + 0.002);
                var mid = (z0 + z1) / 2;
                var w = z0 - z1;
                k.Box("chrome", 0.03, y1 - y0 + 0.06, w + 0.06, x, (y0 + y1) / 2, mid);
                var n = (int)Math.Floor((y1 - y0) / 0.075 + 0.5);
                for (var i = 0; i < n; i++)
                    k.Box("slat", 0.03, 0.062, w - 0.02, x + s * 0.008, y0 + ((i + 0.5) * (y1 - y0)) / n, mid);
                k.Box("trim", 0.05, 0.05, 0.2, x + s * 0.012, y0 + 0.07, mid);
            };
            foreach (var s in Sides)
            {
                shutter(s, -0.08, -1.18, 0.56, 1.62);
                shutter(s, -1.36, -2.54, 1.2, 1.62);
                shutter(s, -2.7, -3.34, 0.56, 1.62);
                // Rub rail and running-board lights.
                k.Box("chrome", 0.05, 0.05, 1.2, s * (HW + 0.01), 0.45, -0.62);
                k.Box("chrome", 0.05, 0.05, 0.7, s * (HW + 0.01), 0.45, -3.04);
                k.Box("white", 0.012, 0.13, 3.42, s * (HW + 0.002), 1.74, -1.7);
                k.Box("gold", 0.012, 0.025, 3.42, s * (HW + 0.004), 1.655, -1.7);
                // Deck rails on posts.
                k.Cyl("chrome", 0.022, 3.3, 8, s * 1.0, DECK + 0.26, -1.7, Math.PI / 2, 0, 0);
                for (var i = 0; i < 6; i++)
                    k.Cyl("chrome", 0.018, 0.26, 6, s * 1.0, DECK + 0.13, -0.1 - i * 0.64, 0, 0, 0);
            }
            k.Box("dark", 1.6, 0.3, 6.6, 0, 0.42, 0);
            // The hose bed: a black tray, and the hose folded in it back and forth, every layer a bit off.
            k.Box("trim", 1.3, 0.3, 3.1, 0.2, DECK + 0.1, -1.75);
            k.Box("dark", 1.2, 0.02, 3.0, 0.2, DECK + 0.255, -1.75);
            for (var j = 0; j < 3; j++)
                for (var i = 0; i < 7; i++)
                    k.Box(i > 3 ? "hose2" : "hose", 0.1, 0.07, 2.86 - ((i * 7 + j * 3) % 5) * 0.05, -0.3 + i * 0.165, DECK + 0.29 + j * 0.075, -1.72 - ((i * 3 + j * 5) % 4) * 0.03);
            for (var i = 0; i < 7; i++)
                k.Put(i > 3 ? "hose2" : "hose", Solid.Torus(0.075, 0.036, 6, 8, Math.PI), Place.Y(Math.PI / 2, -0.3 + i * 0.165, DECK + 0.365, -3.14) * Place.Z(Math.PI / 2));
        }

        /// A ladder of length `l` lying flat along z from its middle, rungs across.
        static void Ladder(Kit k, string key, double x, double y, double z, double l, double w, double tilt)
        {
            var s = Math.Sin(tilt);
            var c = Math.Cos(tilt);
            P3 at(double side, double d) => V(x + (side * w) / 2, y - s * d, z + c * d);
            foreach (var side in Sides) k.Strut(key, at(side, -l / 2), at(side, l / 2), 0.045, 0.085);
            var n = (int)Math.Floor(l / 0.3);
            for (var i = 0; i < n; i++)
            {
                var p = at(0, -l / 2 + 0.15 + (i * (l - 0.3)) / (n - 1));
                k.Cyl(key, 0.018, w, 6, p.X, p.Y, p.Z);
            }
        }

        static void Topside(Kit k)
        {
            // The big ladder on the curb side, up on brackets with its tip over the cab, and a wooden one inside it.
            Ladder(k, "chrome", -0.76, DECK + 0.42, -1.45, 3.7, 0.42, 0);
            Ladder(k, "wood", -0.76, DECK + 0.52, -1.75, 3.0, 0.34, 0);
            foreach (var z in new double[] { -0.3, -2.7 })
            {
                k.Box("trim", 0.52, 0.05, 0.08, -0.76, DECK + 0.36, z);
                foreach (var s in Sides) k.Box("trim", 0.05, 0.4, 0.08, -0.76 + s * 0.25, DECK + 0.2, z);
            }
            // The deck gun over the pump.
            k.Cyl("trim", 0.13, 0.12, 14, 0.25, 1.92, 0.32, 0, 0, 0);
            k.Cyl("chrome", 0.07, 0.3, 12, 0.25, 2.08, 0.32, 0, 0, 0);
            k.Strut("chrome", V(0.25, 2.2, 0.25), V(0.25, 2.62, 0.62), 0.12, 0.12);
            k.Strut("gold", V(0.25, 2.6, 0.6), V(0.25, 2.74, 0.72), 0.15, 0.15);
            k.Put("red2", Solid.Torus(0.11, 0.018, 6, 16), Place.Y(Math.PI / 2, 0.4, 2.2, 0.3));
            // Buckets hung off the back rail: they have been told about these.
            foreach (var x in new double[] { 0.15, 0.42 }) Bucket(k, x, DECK + 0.42, TAIL - 0.02);
        }

        /// A steel bucket hanging by its handle.
        static void Bucket(Kit k, double x, double y, double z)
        {
            k.Put("slat", Solid.Cylinder(0.12, 0.09, 0.2, 14, true), Place.Moved(x, y - 0.28, z - 0.12));
            k.Cyl("trim", 0.09, 0.01, 14, x, y - 0.375, z - 0.12, 0, 0, 0);
            k.Put("trim", Solid.Torus(0.12, 0.008, 5, 12, Math.PI), Place.Moved(x, y - 0.18, z - 0.12));
            k.Cyl("trim", 0.015, 0.14, 6, x, y - 0.06, z - 0.07, Math.PI / 2, 0, 0);
        }

        static void Rear(Kit k)
        {
            var z = TAIL - 0.04;
            // Tailboard, tread plate, two grab rails, lamp stacks.
            k.Bumper(() =>
            {
                k.Box("chrome", 2.2, 0.09, 0.34, 0, 0.44, TAIL - 0.02);
                k.Box("plate", 2.16, 0.02, 0.32, 0, 0.495, TAIL - 0.02);
            });
            foreach (var s in Sides)
            {
                k.Cyl("chrome", 0.02, 1.1, 8, s * 0.72, 1.3, z - 0.08, 0, 0, 0);
                foreach (var y in new double[] { 0.8, 1.8 }) k.Box("chrome", 0.03, 0.03, 0.09, s * 0.72, y, z - 0.04);
                k.Box("chrome", 0.22, 0.5, 0.04, s * 0.92, 0.86, z);
                k.Box("tail", 0.17, 0.13, 0.05, s * 0.92, 1.02, z - 0.005);
                k.Box("amber", 0.17, 0.13, 0.05, s * 0.92, 0.865, z - 0.005);
                k.Box("clear", 0.17, 0.11, 0.05, s * 0.92, 0.715, z - 0.005);
                k.Box("dark", 0.5, 0.12, 0.05, s * 0.5, 0.33, z);
            }
            k.Box("chrome", 0.34, 0.18, 0.02, 0, 0.6, z - 0.005);
        }

        /// Everything that is not lettering.
        public static void EngineParts(Kit k)
        {
            k.Put("paint", Cab());
            k.Box("white", 2.0, 0.03, 1.5, 0, CAB_TOP + 0.006, 2.35);
            Nose(k);
            CabSides(k);
            LightBars(k);
            Pump(k);
            Body(k);
            Topside(k);
            Rear(k);
            Wheels(k);
        }
    }
}
