using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    public static partial class CivicKit
    {
        internal static readonly JsSet<string> names = new JsSet<string>(new List<string> { "TOWN HALL", "MAIN ST CLINIC", "CEDAR SCHOOL", "POST OFFICE",
            "PUBLIC LIBRARY", "FIRE & EMS", "PUBLIC WORKS" });
        /// Thin facade parts stay on the outer walls. Only the overhead canopies reach out over the walk.
        public static bool CivicFront(Batch b, BatchFrame f, double w, double h, string name, string sub, Material trim, double glow, Material glass, Action<string,
            double, double, double, BatchFrame, double, double, double> board, double door)
        {
            if (!Js.Truthy(name) || !names.Has(name))
                return false;
            var ivory = Toon(0xf4e3bf);
            var black = Toon(0x142533);
            var steel = Toon(0x92a0a8);
            var yellow = Toon(0xefad41);
            var red = Toon(0xbf442f);
            void Block(Material m, double x, double y, double z, double depth, double height, double width) => b.Box(m, depth, height, width, x, y, z, f);
            void WindowAt(double z, double y, double width, double height)
            {
                Block(trim, 0.04, y, z, 0.11, height + 0.16, width + 0.14);
                var dim = (name == "CEDAR SCHOOL" && (y > 4 || z < 0 || z > 5)) || (y > 4 && z < 0);
                Block(dim ? (Material)Toon(0x314250) : glass, 0.102, y, z, 0.03, height, width);
                Block(trim, 0.13, y + height * 0.24, z, 0.045, 0.055, width);
                Block(trim, 0.13, y, z, 0.04, height, 0.06);
                Block(ivory, 0.115, y - height / 2 - 0.08, z, 0.18, 0.1, width + 0.28);
            }
            void Entrance(double z, double width = 1.8)
            {
                // The hinged door and clear glazing come from the playable interior.
                Block(trim, 0.47, 2.59, z, 1.19, 0.14, width + 0.95);
                Block(ivory, 0.98, 2.506, z, 0.1, 0.03, width + 0.75);
            }
            var garage = name == "FIRE & EMS" || name == "PUBLIC WORKS";
            if (garage)
            {
                var fire = name == "FIRE & EMS";
                double span = w * 0.298;
                foreach (var j in new List<double> { -1, 1 })
                {
                    Block(black, 0.18, 3.81, j * (w / 2 - 0.29), 0.18, 0.4, 0.34);
                    Block(ivory, 0.278, 3.81, j * (w / 2 - 0.29), 0.025, 0.28, 0.228);
                }
                foreach (var (i, z) in new List<double> { -w * 0.277, w * 0.064 }.Entries())
                {
                    Block(black, 0.05, 1.88, z, 0.12, 3.76, span + 0.23);
                    Block(fire ? red : steel, 0.126, 1.83, z, 0.05, 3.65, span);
                    for (var row = 1; row < 8; row++)
                        Block(trim, 0.162, row * 0.46, z, 0.02, 0.026, span);
                    foreach (var j in new List<double> { -1, 0, 1 })
                        Block(black, 0.181, 2.07, z + j * span * 0.31, 0.04, 0.375, span * 0.285);
                    foreach (var side in new List<double> { -1, 1 })
                        Block(yellow, 0.19, 0.46, z + side * (span / 2 + 0.11), 0.18, 0.91, 0.115);
                    foreach (var side in new List<double> { -1, 1 })
                        Block(yellow, 1.32, 0.014, z + side * span * 0.48, 2.29, 0.007, 0.088);
                    board(fire ? new List<string> { "ENGINE 1", "MEDIC 1" }[(int)i] : new List<string> { "FLEET", "SERVICE" }[(int)i], 0xffefbb, span * 0.78, 0.39, f, 0.13, 3.28, z);
                }
                Entrance(door, 1.22);
                board(name, glow, w * 0.77, 0.96, f, 0.15, 4.98, 0);
                board(sub ?? "SERVICE", 0xffefcc, w * 0.46, 0.44, f, 0.15, 4.19, 0);
                Block(ivory, 0.08, 5.91, 0, 0.23, 0.135, w + 0.16);
                if (fire)
                {
                    double z = w * 0.33;
                    Block(trim, -1.35, h + 0.79, z, 2.9, 2.5, 2.56);
                    Block(ivory, -1.35, h + 2.1, z, 3.19, 0.22, 2.87);
                    for (var i = 0; i < 4; i++)
                        Block(black, 0.126, h + 0.61 + i * 0.31, z, 0.12, 0.18, 2.1);
                }
                else
                {
                    foreach (var side in new List<double> { -1, 1 })
                        Block(yellow, 0.145, 4.19, side * w * 0.37, 0.08, 0.15, w * 0.18);
                }
                return true;
            }
            if (name == "POST OFFICE")
            {
                Entrance(door, 1.04);
                for (var j = 0; j < 3; j++)
                {
                    Block(j == 1 ? red : ivory, 0.147, 1.44, -1.28 + j * 0.544, 0.108, 0.306, 0.47);
                    Block(trim, 0.205, 1.44, -1.28 + j * 0.544, 0.02, 0.3, 0.065);
                }
                Block(red, 0.09, 2.924, 0, 0.22, 0.135, w);
                board(name, glow, w - 0.19, 0.81, f, 0.15, 3.52, 0);
                foreach (var z in new List<double> { -1.02, 1.02 })
                    WindowAt(z, 5.29, 1.14, 1.54);
                Block(steel, 0.18, 0.21, -0.76, 0.15, 0.42, 0.82);
                Block(trim, 0.185, 0.78, -0.76, 0.16, 0.72, 1.04);
                Block(steel, 0.28, 1.05, -0.76, 0.055, 0.08, 0.86);
                Block(black, 0.29, 0.967, -0.76, 0.055, 0.071, 0.81);
                board("LETTERS", 0xf9e8bd, 0.84, 0.221, f, 0.237, 0.714, -0.76);
                return true;
            }
            var hall = name == "TOWN HALL";
            var school = name == "CEDAR SCHOOL";
            var clinic = name == "MAIN ST CLINIC";
            Entrance(door, school ? 2.7 : 2.0);
            foreach (var z in SharedOpenUp.ShopWindows(w, door))
                Block(trim, 0.08, 0.64, z, 0.16, 0.1, 2.74);
            double count = school ? 3 : 2;
            foreach (var side in new List<double> { -1, 1 })
            {
                double span = (w / 2 - 2.1) / count;
                for (var j = 0; j < count; j++)
                {
                    double z = side * (1.86 + (j + 0.5) * span);
                    if (school || hall)
                        WindowAt(z, 5.75, span - 0.55, 1.56);
                    if (name == "PUBLIC LIBRARY")
                    {
                        for (var r = 0; r < 2; r++)
                        {
                            Block(trim, 0.152, 0.79 + 0.5 * r, z, 0.122, 0.054, span - 0.48);
                            for (var i = 0; i < 8; i++)
                            {
                                double bh = 0.254 + 0.063 * ((i + j + r) % 3);
                                Block(new List<Material> { red, trim, yellow, black }[(i + j + r) % 4], 0.159, 0.828 + 0.5 * r + bh / 2, z + (i - 3.5) * 0.177, 0.069, bh, 0.145);
                            }
                        }
                    }
                }
                Block(ivory, 0.087, h / 2, side * (w / 2 - 0.18), 0.22, h, 0.27);
            }
            Block(trim, 0.074, 2.77, 0, 0.23, 0.135, w);
            board(name, glow, Math.Min(8.7, w * 0.65), 0.858, f, hall ? 0.418 : 0.185, 3.94, 0);
            board(sub ?? "INFORMATION", 0xffedc2, Math.Min(7.9, w * 0.615), 0.445, f, hall ? 0.418 : 0.185, 3.205, 0);
            if (hall || school)
            {
                Block(trim, 0.061, 4.56, 0, 0.22, 0.15, w);
                if (hall)
                {
                    foreach (var side in new List<double> { -1, 1 })
                    {
                        Block(ivory, 0.16, 3.42, 1.55 * side, 0.31, 6.84, 0.36);
                        Block(trim, 0.17, 6.83, 1.55 * side, 0.38, 0.17, 0.56);
                    }
                    Block(ivory, 0.115, 7.1, 0, 0.47, 0.27, 4.22);
                    Block(trim, 0.166, 5.68, 0, 0.16, 1.47, 1.47);
                    for (int i = -1; i <= 1; i++)
                        Block(ivory, 0.27, 5.69, i * 0.36, 0.075, 1.06, 0.16);
                }
                else
                {
                    for (var j = 0; j < 12; j++)
                    {
                        double a = (j * Math.PI) / 6;
                        Block(black, 0.237, 5.79 + 0.674 * Math.Cos(a), 0.674 * Math.Sin(a), 0.034, 0.058, 0.058);
                    }
                    var dial = new CylinderGeometry(0.8, 0.8, 0.12, 16);
                    b.Add(ivory, dial, 0.158, 5.79, 0, new AddOptions { frame = f, rz = Math.PI / 2 });
                    Block(black, 0.24, 6.05, 0, 0.055, 0.58, 0.069);
                    b.Add(black, new BoxGeometry(0.056, 0.095, 0.48), 0.239, 5.688, 0.196, new AddOptions { frame = f, rx = 0.5 });
                }
            }
            else if (clinic)
            {
                var green = Toon(0x12855f);
                foreach (var side in new List<double> { -1, 1 })
                {
                    Block(ivory, 0.152, 1.38, side * 4.08, 0.06, 0.488, 4.12);
                    Block(green, 0.194, 1.18, side * 4.08, 0.03, 0.054, 4.12);
                }
                board("RX", 0x94ffac, 0.84, 0.49, f, 0.244, 1.41, 2.63);
                foreach (var side in new List<double> { -1, 1 })
                {
                    Block(ivory, 0.122, 3.73, side * 5.24, 0.174, 1.37, 1.37);
                    Block(green, 0.22, 3.73, side * 5.24, 0.04, 1.1, 0.37);
                    Block(green, 0.222, 3.73, side * 5.24, 0.04, 0.37, 1.1);
                }
            }
            else
            {
                board("BOOK RETURN", glow, 1.37, 0.31, f, 0.178, 1.19, 1.86);
                Block(black, 0.178, 0.884, 1.86, 0.14, 0.173, 1.08);
            }
            return true;
        }
    }
}
