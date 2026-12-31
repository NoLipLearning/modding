using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.StreetKit;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    public static partial class TownStreets
    {
        // Fixed street details join the existing tiled geometry. No per-frame work.
        public static void AddTownStreets(Batch b, Func<string, string, string, string, double, double, Material> plate)
        {
            void Box(double x, double y, double z, double w, double h, double d, double c, double ry = 0) => b.Box(Toon(c), w, h, d, x, y, z, null, ry);
            void Label(double x, double y, double z, double w, double h, string t, string bg, string fg, double ry = Math.PI)
            {
                b.Add(plate(t, t, bg, fg, 256, Js.Round((256 * h) / w)), new PlaneGeometry(w, h), x, y, z, new AddOptions { ry = ry });
            }
            void Shrub(double x, double y, double z, double r, double c) => b.Add(Toon(c), new DodecahedronGeometry(r, 0).Scale(1, 1, 0.86), x, y, z);
            void Tree(double x, double z, double k)
            {
                Box(x, 1.4 * k, z, 0.28 * k, 2.8 * k, 0.28 * k, 0x6b4935);
                foreach (var (dx, dy, c) in new List<(double, double, double)> { (-1, 3, 0x517c35), (0.75, 3.25, 0x698e37), (0, 4.42, 0x85a449) })
                    Shrub(x + dx * k, dy * k, z, 1.65 * k, c);
            }
            double white = 0xfff2cd;
            double steel = 0x495561;
            double wood = 0xb18656;
            double amber = 0xffaf25;
            // Main at Cedar. Keep the parking buffer on the curb side.
            for (double z = 69; z < 75; z += 1.1)
                Box(5, 0.022, z, 0.11, 0.012, 0.66, white);
            Box(5.38, 0.022, 75, 1.15, 0.012, 0.11, white);
            Box(6.48, 1.24, 72, 0.065, 2.48, 0.065, steel);
            Label(6.48, 2.28, 71.96, 0.74, 0.47, "NO PARKING", "#fff9e4", "#ac311f");
            Label(6.48, 2.28, 72.04, 0.74, 0.47, "NO PARKING", "#fff9e4", "#ac311f", 0);
            // Cedar Street front yards.
            Tree(14, 70, 0.84);
            Tree(40, 70, 0.89);
            Tree(55, 71, 1.1);
            foreach (var x in new List<double> { 17, 33, 49 })
                AddMailbox(b, new BatchFrame { x = x, y = 0, z = 68.7, ry = Math.PI }, x == 17 ? 0x344357 : 0x782f23);
            for (double x = 19.7; x < 21.2; x += 0.43)
                Box(x, 0.48, 69, 0.23, 0.95, 0.1, white);
            foreach (var y in new List<double> { 0.29, 0.69 })
                Box(20.39, y, 69.02, 1.65, 0.105, 0.1, white);
            for (var i = 0; i < 3; i++)
            {
                double x = 19.7 + i * 0.58;
                Shrub(x, 0.35, 70, 0.57, i % 2 != 0 ? 0x49783b : 0x658732);
                Shrub(x, 0.4, 68.69, 0.155, i % 3 != 0 ? 0xffaa33 : 0xf65450);
            }
            for (var i = 0; i < 3; i++)
                Shrub(14.5 + i * 0.6, 0.34, 72.7, 0.58, 0x618536);
            // North Main turnaround.
            foreach (var x in new List<double> { -9, -6.8, -4.8, 4.7, 7.5, 10 })
                Tree(x, 110, 1.1 + ((x * x) % 3) * 0.16);
            for (var i = 0; i < 44; i++)
                Shrub(-12 + i * 0.55, 0.48, 110.25 + Math.Cos(i) * 0.5, 0.51 + (i % 4) * 0.16, new List<double> { 0x475f2e, 0x73914b, 0x314c30 }[i % 3]);
            foreach (var x in new List<double> { -9, 9 })
            {
                Box(x, 0.45, 107.45, 8, 0.18, 0.22, wood);
                for (int j = -3; j <= 3; j += 2)
                    Box(x + j, 0.36, 107.45, 0.17, 0.72, 0.18, wood);
            }
            foreach (var x in new List<double> { 6.2, -6.2 })
            {
                Box(x, 1.28, 105, 0.075, 2.56, 0.075, steel);
                Label(x, 2.24, 104.92, 1.45, 0.65, "ROAD ENDS", "#f7bd35", "#282018");
            }
            for (var i = 0; i < 5; i++)
                Box(4, 0.027, 102 + i * 1.12, 1.42, 0.015, 0.13, amber, -0.52);
            // Mill Lane loading pad, on the verge outside the roadway.
            for (var i = 0; i < 6; i++)
            {
                double y = 0.1 + i * 0.2;
                foreach (var j in new List<double> { -0.51, 0, 0.51 })
                    Box(-47 + j, y, -48.67, 0.12, 0.16, 1.12, wood);
                for (var k = 0; k < 6; k++)
                    Box(-47, y + 0.084, -49.17 + 0.2 * k, 1.27, 0.048, 0.16, 0xc49a68);
            }
            for (var i = 0; i < 3; i++)
                AddBin(b, new BatchFrame { x = -43 + i * 1.15, y = 0, z = -48.7, ry = Math.PI }, 0x345460, true);
            for (var i = 0; i < 11; i++)
                Box(-48 + i * 0.68, 0.027, -49.48, 0.1, 0.015, 0.95, amber, -0.58);
            foreach (var x in new List<double> { -48.2, -40.65 })
            {
                Box(x, 0.48, -49.45, 0.16, 0.96, 0.16, amber);
                Box(x, 0.78, -49.45, 0.18, 0.13, 0.18, steel);
            }
            Box(-43.3, 1.17, -47.86, 0.09, 2.34, 0.09, steel);
            Label(-43.3, 2.17, -47.86, 1.83, 0.51, "LOADING ONLY", "#873621", "#ffebcd", -2.2);
            for (var i = 0; i < 10; i++)
                Shrub(-48 + i * 0.69, 0.28, -46.8 + Math.Sin(i) * 0.26, 0.35 + (i % 3) * 0.11, 0x4c752e);
            // Main approaches Oak and Alder. Heading +Z, the right lane is at negative X.
            foreach (var direction in new List<double> { -1, 1 })
            {
                double x = -direction * 3;
                Box(-direction * 5.63, 0.025, -direction * 11.95, 0.105, 0.014, 6, white);
                Box(x, 0.026, -direction * 11.62, 0.22, 0.018, 1.86, white);
                foreach (var j in new List<double> { -1, 1 })
                    Box(x + j * 0.256, 0.027, -direction * 11.05, 0.235, 0.02, 0.98, white, -direction * j * 0.64);
            }
        }
    }
}
