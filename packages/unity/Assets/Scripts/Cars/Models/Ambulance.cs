using System;
using PaidLeave.Shapes;
using static PaidLeave.Shapes.Kit;
using static PaidLeave.Models.Body;

namespace PaidLeave.Models
{
    /// Medic 7.
    public static class Ambulance
    {
        /// Medic 7's shape: a van cab with a tall box on its back, hollow, fitted out inside, with two doors that
        /// swing. Built from the same bag of parts as the cars (`carKit.ts`), to the same level of detail. Vehicle
        /// frame: +x to the driver's side, +z forward; 5.9 m by 2.12 m, the footprint the rules give it
        /// (`AMBULANCE_HALF`), with its floor and its seats where the rules put the medics (`emsVan.ts`).
        const double FRONT = 2.0;
        const double REAR = -1.72;
        const double R = 0.4;
        const double SILL = 0.42;
        /// Half the width of the cab, and of the box.
        const double CW = 0.98;
        const double HW = 1.03;
        /// The box: its floor, its roof, its two ends.
        const double FLOOR = 0.56;
        const double TOP = 2.56;
        const double HEAD = 0.55;
        const double TAIL = -2.9;
        /// The back doors: where they hinge, how wide and tall they are.
        internal static readonly (double x, double z, double w, double lo, double hi) DOOR = (0.99, TAIL - 0.02, 0.98, 0.6, 2.4);
        /// The cab doors: hinged at the front, `w` long, and where their windows are along them. The rules' `HINGE` agrees.
        internal static readonly (double x, double z, double w, double lo, double hi, (double a, double b, double lo, double hi) win) CAB_DOOR = (CW, 1.47, 0.77, 0.64, 2.04, (0.08, 0.69, 1.36, 1.98));
        static readonly (double x0, double x1, double lo, double hi) WIN = (0.2, 0.8, 1.55, 2.15);

        /// A side profile (z, y) pushed out `w` across, about `x`, with rounded edges.
        static Solid Across(Outline s, double w, double round, double x = 0)
        {
            return Body.Across(s, w, round, 2, 8, x);
        }

        /// One side of the cab, with the doorway and the little window ahead of it cut out.
        static Outline CabSide()
        {
            var s = new Outline();
            s.MoveTo(HEAD, SILL);
            s.LineTo(FRONT - 0.48, SILL);
            s.Arc(FRONT, SILL, 0.48, Math.PI, 0, true);
            s.LineTo(2.84, SILL);
            s.CurveTo(2.9, SILL, 2.9, 0.55);
            s.LineTo(2.9, 1.02);
            s.CurveTo(2.88, 1.18, 2.7, 1.22);
            s.LineTo(2.08, 1.38);
            s.LineTo(1.62, 2.04);
            s.CurveTo(1.55, 2.14, 1.4, 2.14);
            s.LineTo(HEAD, 2.14);
            s.Close();
            var (_, z, w, lo, hi, _) = CAB_DOOR;
            s.Holes.Add(new Outline((z - w, lo), (z, lo), (z, hi), (z - w, hi)));
            s.Holes.Add(new Outline((1.54, 1.36), (1.9, 1.36), (1.54, 1.92)));
            return s;
        }
        /// The hood and everything under it, as wide as the cab.
        static Outline Nose()
        {
            var s = new Outline();
            s.MoveTo(FRONT - 0.04, 0.96);
            s.LineTo(FRONT - 0.04, 1.4);
            s.LineTo(2.1, 1.39);
            s.LineTo(2.7, 1.235);
            s.CurveTo(2.89, 1.19, 2.905, 1.02);
            s.LineTo(2.905, 0.5);
            s.LineTo(2.84, SILL);
            s.LineTo(FRONT + 0.48, SILL);
            s.Arc(FRONT, SILL, 0.48, 0, Math.PI / 2 + 0.05, false);
            s.Close();
            return s;
        }
        /// One long side of the box, cut away over the back wheel.
        static Outline BoxSide()
        {
            var s = new Outline();
            s.MoveTo(TAIL, 0.4);
            s.LineTo(REAR - 0.5, 0.4);
            s.Arc(REAR, 0.4, 0.5, Math.PI, 0, true);
            s.LineTo(HEAD, 0.4);
            s.LineTo(HEAD, TOP);
            s.LineTo(TAIL, TOP);
            s.Close();
            return s;
        }

        static void Wheels(Kit k)
        {
            foreach (var s in Sides)
                foreach (var (wz, wide) in new (double, double)[] { (FRONT, 0.26), (REAR, 0.36) })
                {
                    var x = s * (HW - wide / 2);
                    var face = s * (HW + 0.005);
                    k.Axle(wz > 0 ? "F" : "B", R, wz, () =>
                    {
                        k.Cyl("rubber", R, wide, 20, x, R, wz);
                        k.Cyl("trim", R - 0.05, wide + 0.02, 20, x, R, wz);
                        k.Cyl("chrome", 0.25, 0.03, 18, face, R, wz);
                        k.Cyl("dark", 0.19, 0.035, 18, face, R, wz);
                        k.Cyl("chrome", 0.1, 0.07, 12, face + s * 0.01, R, wz);
                        for (var i = 0; i < 8; i++)
                        {
                            var a = (i / 8.0) * Math.PI * 2;
                            k.Cyl("chrome", 0.018, 0.045, 6, face + s * 0.01, R + Math.Cos(a) * 0.15, wz + Math.Sin(a) * 0.15);
                            k.Box("chrome", 0.028, 0.09, 0.05, face, R + Math.Cos(a) * 0.205, wz + Math.Sin(a) * 0.205, a);
                        }
                    });
                    k.Put("trim", Solid.Torus(wz > 0 ? 0.47 : 0.49, 0.028, 6, 18, Math.PI), Place.Y(Math.PI / 2, s * (wz > 0 ? CW + 0.005 : HW + 0.002), SILL, wz));
                    k.Box("rubber", 0.26, 0.28, 0.025, s * (HW - 0.18), 0.3, wz - 0.56);
                }
            foreach (var wz in new double[] { FRONT, REAR }) k.Cyl("dark", 0.08, 1.6, 8, 0, R, wz);
            k.Box("dark", 1.3, 0.16, 5.4, 0, 0.42, 0);
        }

        static void Front(Kit k)
        {
            k.Put("white", Across(Nose(), CW * 2 - 0.02, 0.05));
            // Bumper, a black valance, and the grille: a chrome surround with five bars.
            k.Bumper(() =>
            {
                k.Box("trim", 2.0, 0.2, 0.14, 0, 0.5, 2.88);
                k.Box("chrome", 2.02, 0.06, 0.12, 0, 0.6, 2.9);
            });
            k.Box("chrome", 0.98, 0.34, 0.04, 0, 0.86, 2.895);
            k.Box("dark", 0.9, 0.27, 0.04, 0, 0.86, 2.91);
            for (var i = 0; i < 5; i++) k.Box("chrome", 0.88, 0.022, 0.03, 0, 0.76 + i * 0.05, 2.93);
            foreach (var s in Sides)
            {
                k.Box("trim", 0.42, 0.28, 0.05, s * 0.74, 0.88, 2.895);
                k.Box("head", 0.3, 0.17, 0.05, s * 0.71, 0.9, 2.907);
                k.Box("amber", 0.06, 0.17, 0.05, s * 0.905, 0.9, 2.905);
                // Flashers in the grille.
                k.Box(s > 0 ? "red" : "white2", 0.16, 0.07, 0.03, s * 0.3, 0.86, 2.945);
                // Mirrors, big ones, on two arms each.
                k.Strut("trim", V(s * CW, 1.5, 1.78), V(s * 1.2, 1.52, 1.86), 0.025, 0.025);
                k.Strut("trim", V(s * CW, 1.76, 1.68), V(s * 1.2, 1.72, 1.84), 0.025, 0.025);
                k.Box("trim", 0.18, 0.32, 0.06, s * 1.22, 1.62, 1.87, 0, s * -0.12);
                k.Box("glint", 0.15, 0.28, 0.01, s * 1.215, 1.62, 1.836, 0, s * -0.12);
            }
            // Windscreen: a black frame, see-through glass, a streak of sky on it, two wipers.
            P3 at(double x, double y, double off) => V(x, y, 2.09 - ((y - 1.39) / 0.67) * 0.47 + off);
            void strip(double x0, double x1, double y0, double y1) =>
                k.Quad("trim", at(x0, y0, 0.004), at(x1, y0, 0.004), at(x1, y1, 0.004), at(x0, y1, 0.004), V(0, 0.5, 1));
            strip(-0.96, 0.96, 1.38, 1.43);
            strip(-0.96, 0.96, 2.0, 2.07);
            strip(-0.96, -0.9, 1.38, 2.07);
            strip(0.9, 0.96, 1.38, 2.07);
            k.Quad("glass", at(-0.9, 1.43, 0), at(0.9, 1.43, 0), at(0.9, 2.0, 0), at(-0.9, 2.0, 0), V(0, 0.5, 1));
            foreach (var x in new double[] { -0.5, 0.3 })
            {
                k.Strut("dark", at(x - 0.24, 1.42, 0.02), at(x + 0.22, 1.53, 0.02), 0.016, 0.016);
                k.Strut("dark", at(x - 0.02, 1.4, 0.02), at(x, 1.475, 0.02), 0.014, 0.014);
            }
        }

        static void Cab(Kit k)
        {
            foreach (var s in Sides)
            {
                k.Put("white", Across(CabSide(), 0.06, 0.012, s * (CW - 0.03)));
                var x = s * (CW + 0.002);
                // The little window ahead of the door, and the rubber round it. (The door itself: `cabDoor`.)
                k.Quad("tint2", V(s * (CW - 0.03), 1.36, 1.54), V(s * (CW - 0.03), 1.36, 1.9), V(s * (CW - 0.03), 1.9, 1.56), V(s * (CW - 0.03), 1.92, 1.54), V(s, 0, 0));
                k.Box("trim", 0.03, 0.03, 0.38, x - s * 0.01, 1.35, 1.72);
                // Round the doorway: a dark rubber, so an open door has a frame behind it.
                foreach (var z in new double[] { CAB_DOOR.z - 0.01, CAB_DOOR.z - CAB_DOOR.w + 0.01 })
                    k.Box("dark", 0.05, CAB_DOOR.hi - CAB_DOOR.lo, 0.02, s * (CW - 0.03), 1.34, z);
                foreach (var y in new double[] { CAB_DOOR.lo + 0.01, CAB_DOOR.hi - 0.01 })
                    k.Box("dark", 0.05, 0.02, CAB_DOOR.w, s * (CW - 0.03), y, CAB_DOOR.z - CAB_DOOR.w / 2);
                k.Box("plate", 0.2, 0.04, 0.72, s * (CW - 0.04), 0.4, 1.1);
                // Its two seats, high ones.
                var sx = s * 0.46;
                k.Box("dark", 0.46, 0.34, 0.44, sx, 0.68, 1.12);
                k.Box("seat", 0.5, 0.12, 0.5, sx, 0.85, 1.2);
                k.Box("seat", 0.48, 0.66, 0.11, sx, 1.22, 0.95, -0.1);
                k.Box("seat", 0.28, 0.18, 0.09, sx, 1.66, 0.9, -0.1);
            }
            // Roof, floor, and the wall behind with the way through to the back.
            k.Box("white", CW * 2 - 0.04, 0.06, 1.12, 0, 2.125, 1.08);
            k.Box("dark", CW * 2 - 0.1, 0.05, 1.5, 0, 0.5, 1.28);
            k.Box("trim", 1.84, 0.26, 0.3, 0, 1.22, 1.86);
            k.Box("dark", 1.8, 0.05, 0.24, 0, 1.36, 1.9);
            k.Box("dark", 1.8, 0.7, 0.06, 0, 0.85, 1.94);
            // The wheel, dials, a radio, a screen, and yesterday's coffee.
            k.Put("dark", Solid.Torus(0.17, 0.018, 6, 18), Place.X(0.42, 0.46, 1.31, 1.51));
            k.Strut("dark", V(0.46, 1.31, 1.52), V(0.46, 1.19, 1.77), 0.05, 0.05);
            k.Box("dark", 0.36, 0.03, 0.03, 0.46, 1.31, 1.52, 0.42);
            k.Box("clear", 0.26, 0.07, 0.01, 0.46, 1.27, 1.705);
            k.Box("dark", 0.26, 0.4, 0.4, 0, 1.0, 1.62);
            k.Box("screen", 0.2, 0.13, 0.012, 0, 1.33, 1.7, -0.3);
            for (var i = 0; i < 4; i++)
                k.Box(i % 2 != 0 ? "amber" : "screen", 0.03, 0.02, 0.01, -0.075 + i * 0.05, 1.2, 1.705);
            k.Cyl("white", 0.036, 0.11, 10, 0.06, 1.25, 1.5, 0, 0, 0);
            k.Cyl("stripe", 0.038, 0.03, 10, 0.06, 1.25, 1.5, 0, 0, 0);
        }

        /// The box, hollow: walls with a white face both ways.
        static void Shell(Kit k)
        {
            foreach (var s in Sides) k.Put("white", Across(BoxSide(), 0.06, 0.02, s * (HW - 0.03)));
            k.Box("white", HW * 2 - 0.02, 0.06, HEAD - TAIL, 0, TOP - 0.03, (HEAD + TAIL) / 2);
            k.Box("plate", HW * 2 - 0.1, 0.05, HEAD - TAIL - 0.04, 0, FLOOR - 0.025, (HEAD + TAIL) / 2);
            // The front wall, round the way through.
            k.Box("white", HW * 2 - 0.02, TOP - 2.1, 0.06, 0, (TOP + 2.1) / 2, HEAD - 0.03);
            foreach (var s in Sides) k.Box("white", 0.7, 1.6, 0.06, s * 0.67, 1.32, HEAD - 0.03);
            // The frame the back doors shut into.
            k.Box("white", HW * 2, TOP - DOOR.hi, 0.07, 0, (TOP + DOOR.hi) / 2, TAIL + 0.03);
            foreach (var s in Sides)
            {
                k.Box("chrome", 0.05, DOOR.hi - DOOR.lo, 0.05, s * (HW - 0.03), (DOOR.hi + DOOR.lo) / 2, TAIL + 0.02);
                var skin = s * (HW + 0.002);
                // Corner beading, a rub rail, lockers low down with their latches, vents up high.
                foreach (var z in new double[] { HEAD - 0.02, TAIL + 0.02 })
                    k.Box("chrome", 0.03, TOP - 0.44, 0.03, s * (HW - 0.008), (TOP + 0.4) / 2, z);
                k.Box("chrome", 0.03, 0.04, HEAD - TAIL, s * (HW - 0.005), TOP - 0.02, (HEAD + TAIL) / 2);
                k.Box("trim", 0.05, 0.06, 0.92, s * (HW + 0.003), 0.43, 0.06);
                void locker(double z0, double z1, double y0, double y1)
                {
                    var (m, w) = ((z0 + z1) / 2, z0 - z1);
                    foreach (var z in new double[] { z0, z1 }) k.Box("seam", 0.01, y1 - y0, 0.014, skin, (y0 + y1) / 2, z);
                    foreach (var y in new double[] { y0, y1 }) k.Box("seam", 0.01, 0.014, w, skin, y, m);
                    k.Box("chrome", 0.03, 0.06, 0.12, skin + s * 0.006, (y0 + y1) / 2 + 0.06, z1 + 0.14);
                };
                locker(0.46, -0.3, 0.52, 0.98);
                locker(-0.36, -1.14, 0.52, 0.98);
                locker(-2.3, -2.82, 0.52, 0.98);
                for (var i = 0; i < 4; i++) k.Box("seam", 0.014, 0.012, 0.3, skin, 2.2 + i * 0.035, 0.24);
            }
            // Somebody's side door, on the curb side.
            var x = -HW - 0.002;
            foreach (var z in new double[] { 0.42, -0.36 }) k.Box("seam", 0.01, 1.36, 0.014, x, 1.72, z);
            k.Box("seam", 0.01, 0.014, 0.78, x, 2.4, 0.03);
            k.Box("chrome", 0.04, 0.05, 0.16, x - 0.01, 1.07, -0.2);
        }

        /// What is in the back: a bench, cupboards, oxygen, a heart monitor, a light.
        static void Inside(Kit k)
        {
            var back = TAIL + 0.45;
            // The bench over one wheel, with belts nobody has done up.
            k.Box("white", 0.5, 0.38, 2.4, -0.74, FLOOR + 0.19, -1.3);
            k.Box("pad", 0.5, 0.1, 2.36, -0.74, 0.99, -1.3);
            k.Box("pad", 0.07, 0.4, 2.36, -0.95, 1.36, -1.3);
            foreach (var z in new double[] { -0.7, -1.9 }) k.Box("amber2", 0.5, 0.012, 0.06, -0.74, 1.045, z);
            // Cupboards down the other side: a counter, drawers, then glass doors up top.
            k.Box("white", 0.4, 0.68, 2.5, 0.78, FLOOR + 0.34, -0.95);
            k.Box("counter", 0.44, 0.04, 2.5, 0.77, 1.26, -0.95);
            for (var i = 0; i < 4; i++)
            {
                var z = 0.0 - i * 0.6;
                foreach (var y in new double[] { 0.76, 1.08 })
                {
                    k.Box("seam", 0.01, 0.26, 0.54, 0.577, y, z);
                    k.Box("white", 0.012, 0.245, 0.525, 0.573, y, z);
                    k.Box("chrome", 0.02, 0.02, 0.14, 0.562, y + 0.07, z);
                }
                k.Box("trim", 0.01, 0.4, 0.55, 0.655, 2.12, z);
                k.Box("tint", 0.012, 0.34, 0.49, 0.65, 2.12, z);
                for (var j = 0; j < 4; j++) k.Box(new[] { "stripe", "pad", "amber2", "white" }[(i + j) % 4], 0.012, 0.12 + ((i * 3 + j) % 3) * 0.03, 0.08, 0.642, 2.02, z - 0.17 + j * 0.115);
            }
            k.Box("white", 0.32, 0.48, 2.5, 0.82, 2.12, -0.95);
            // The monitor, a line still going across it.
            k.Box("amber2", 0.2, 0.26, 0.34, 0.8, 1.42, -1.1);
            k.Box("screen", 0.012, 0.15, 0.24, 0.694, 1.45, -1.1);
            for (var i = 0; i < 5; i++)
                k.Box("trace", 0.012, i == 2 ? 0.09 : 0.012, i == 2 ? 0.012 : 0.05, 0.688, 1.45, -1.2 + i * 0.05);
            // Oxygen, a sharps bin, gloves, a roll of paper.
            foreach (var z in new double[] { back - 0.06, back + 0.14 })
            {
                k.Cyl("oxygen", 0.075, 0.72, 14, 0.82, 0.95, z - 0.2, 0, 0, 0);
                k.Cyl("chrome", 0.03, 0.1, 8, 0.82, 1.35, z - 0.2, 0, 0, 0);
            }
            k.Box("stripe", 0.16, 0.2, 0.16, 0.78, 1.38, -0.3);
            k.Box("white", 0.17, 0.03, 0.17, 0.78, 1.49, -0.3);
            k.Box("pad", 0.12, 0.08, 0.22, 0.8, 1.32, 0.05);
            // Overhead: two strips of light, a yellow rail to hang on to, hooks for the drip.
            foreach (var x in new double[] { -0.35, 0.35 }) k.Box("lamp", 0.16, 0.02, 2.4, x, TOP - 0.07, -1.2);
            k.Cyl("amber2", 0.02, 2.8, 8, 0, TOP - 0.16, -1.2, Math.PI / 2, 0, 0);
            foreach (var z in new double[] { 0, -2.4 }) k.Cyl("chrome", 0.014, 0.12, 6, 0, TOP - 0.1, z, 0, 0, 0);
            // The track the stretcher rolls in on.
            foreach (var x in new double[] { -0.24, 0.24 }) k.Box("chrome", 0.04, 0.012, 2.4, x, FLOOR + 0.006, -1.6);
        }

        static void Outside(Kit k)
        {
            void lamp(string key, double w, double x, double y, double z)
            {
                k.Box("trim", w + 0.04, 0.17, 0.06, x, y, z);
                k.Box(key, w, 0.13, 0.09, x, y, z);
            };
            foreach (var s in Sides)
            {
                // Along the front of the box over the cab, and over the back doors.
                lamp("red", 0.36, s * 0.76, TOP - 0.12, HEAD + 0.02);
                lamp("white2", 0.28, s * 0.36, TOP - 0.12, HEAD + 0.02);
                lamp("red", 0.3, s * 0.8, TOP - 0.08, TAIL - 0.02);
                lamp("white2", 0.24, s * 0.42, TOP - 0.08, TAIL - 0.02);
                foreach (var z in new double[] { 0.3, -2.68 })
                {
                    k.Box("trim", 0.03, 0.17, 0.3, s * (HW + 0.004), TOP - 0.14, z);
                    k.Box("red", 0.05, 0.13, 0.25, s * (HW + 0.006), TOP - 0.14, z);
                }
                k.Box("clear", 0.03, 0.09, 0.2, s * (HW + 0.004), TOP - 0.13, -1.2);
                // Tail lamps, in a stack beside the doors.
                k.Box("chrome", 0.05, 0.42, 0.05, s * 1.02, 0.86, TAIL - 0.015);
                k.Box("tail", 0.24, 0.1, 0.05, s * 0.84, 0.48, TAIL - 0.02);
                k.Box("amber", 0.1, 0.1, 0.05, s * 0.64, 0.48, TAIL - 0.02);
            }
            lamp("amber", 0.24, 0, TOP - 0.08, TAIL - 0.02);
            // The step at the back, and what is on the roof.
            k.Bumper(() =>
            {
                k.Box("chrome", 2.0, 0.06, 0.2, 0, 0.36, TAIL + 0.03);
                k.Box("plate", 1.9, 0.02, 0.2, 0, 0.395, TAIL + 0.03);
            });
            k.Box("chrome", 0.32, 0.12, 0.02, 0, 0.48, TAIL - 0.04);
            k.Box("white", 0.7, 0.14, 0.8, 0, TOP + 0.05, -0.8);
            for (var i = 0; i < 5; i++) k.Box("seam", 0.6, 0.012, 0.03, 0, TOP + 0.122, -0.5 - i * 0.14);
            k.Cyl("dark", 0.008, 0.6, 5, 0.6, TOP + 0.3, -0.1, 0, 0, 0);
            k.Cyl("dark", 0.008, 0.45, 5, -0.6, TOP + 0.22, -2.2, 0, 0, 0);
            // The siren's two horns on the cab roof.
            foreach (var s in Sides)
                k.Put("chrome", Solid.Cylinder(0.09, 0.04, 0.2, 14), Place.X(Math.PI / 2, s * 0.62, 2.23, 1.3));
        }

        public static void AmbulanceParts(Kit k)
        {
            Wheels(k);
            Front(k);
            Cab(k);
            Shell(k);
            Inside(k);
            Outside(k);
        }

        /// One cab door, hung from its front edge at the origin and running back from it; `s` is the side it is on.
        public static void CabDoor(Kit k, int s)
        {
            var (_, _, w, lo, hi, win) = CAB_DOOR;
            var shape = new Outline();
            var gap = 0.008;
            shape.MoveTo(-w + gap, lo + gap);
            shape.LineTo(-gap, lo + gap);
            shape.LineTo(-gap, hi - gap);
            shape.LineTo(-w + gap, hi - gap);
            shape.Close();
            shape.Holes.Add(new Outline((-win.b, win.lo), (-win.a, win.lo), (-win.a, win.hi), (-win.b, win.hi)));
            k.Put("white", Across(shape, 0.055, 0.012, -s * 0.029));
            var mid = -(win.a + win.b) / 2;
            var len = win.b - win.a;
            var x = -s * 0.03;
            k.Quad("tint2", V(x, win.lo, -win.b), V(x, win.lo, -win.a), V(x, win.hi, -win.a), V(x, win.hi, -win.b), V(s, 0, 0));
            foreach (var y in new double[] { win.lo, win.hi }) k.Box("trim", 0.066, 0.026, len + 0.03, x, y, mid);
            foreach (var z in new double[] { -win.a, -win.b }) k.Box("trim", 0.066, win.hi - win.lo, 0.026, x, (win.lo + win.hi) / 2, z);
            // Outside a handle; inside a dark card, an armrest, a pocket with a clipboard in it.
            k.Box("chrome", 0.035, 0.04, 0.16, s * 0.014, 1.24, -0.61);
            k.Box("dark", 0.012, 0.62, w - 0.1, -s * 0.062, 1.0, -w / 2);
            k.Box("trim", 0.07, 0.05, 0.4, -s * 0.095, 1.16, -0.4);
            k.Box("trim", 0.05, 0.16, 0.46, -s * 0.085, 0.79, -0.4);
            k.Box("white", 0.012, 0.18, 0.14, -s * 0.085, 0.9, -0.32);
        }

        /// One back door, hung from its hinge at the origin; `s` is the side it hangs on. It runs toward -s.
        public static void BackDoor(Kit k, int s)
        {
            double g(double x) => -s * x;
            var h = DOOR.hi - DOOR.lo;
            void piece(double x0, double x1, double y0, double y1) =>
                k.Box("white", x1 - x0, y1 - y0, 0.05, g((x0 + x1) / 2), (y0 + y1) / 2, 0);
            piece(0.01, WIN.x0, DOOR.lo, DOOR.hi);
            piece(WIN.x1, DOOR.w, DOOR.lo, DOOR.hi);
            piece(WIN.x0, WIN.x1, DOOR.lo, WIN.lo);
            piece(WIN.x0, WIN.x1, WIN.hi, DOOR.hi);
            var (cx, cy) = ((WIN.x0 + WIN.x1) / 2, (WIN.lo + WIN.hi) / 2);
            k.Box("glass", WIN.x1 - WIN.x0, WIN.hi - WIN.lo, 0.012, g(cx), cy, 0);
            foreach (var y in new double[] { WIN.lo, WIN.hi }) k.Box("trim", WIN.x1 - WIN.x0 + 0.05, 0.035, 0.065, g(cx), y, 0);
            foreach (var x in new double[] { WIN.x0, WIN.x1 }) k.Box("trim", 0.035, WIN.hi - WIN.lo, 0.065, g(x), cy, 0);
            // The edge they meet at, a long bright handle, hinges, and a grey panel and a grab bar inside.
            k.Box("trim", 0.02, h, 0.055, g(DOOR.w - 0.006), DOOR.lo + h / 2, 0);
            k.Box("chrome", 0.05, 0.32, 0.05, g(DOOR.w - 0.1), 1.42, -0.045);
            foreach (var y in new double[] { 0.8, 1.5, 2.2 }) k.Cyl("chrome", 0.022, 0.14, 8, g(0.005), y, -0.028, 0, 0, 0);
            k.Box("counter", DOOR.w - 0.2, 0.8, 0.012, g(DOOR.w / 2), 1.08, 0.03);
            k.Box("amber2", 0.6, 0.035, 0.05, g(DOOR.w / 2), 1.36, 0.055);
        }

    }
}
