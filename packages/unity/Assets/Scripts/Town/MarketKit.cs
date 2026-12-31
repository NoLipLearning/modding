using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    public static partial class MarketKit
    {
        /// Footprints come from the town file. Both skyline pieces sit on solid shop roofs.
        public static void BuildMarket(Level level, Batch b)
        {
            foreach (var item in level.landmarks ?? new List<LevelLandmarks>())
            {
                if (item.at == null || !new List<string> { "marketClock", "marketCart", "marketTank", "laundryDisplay" }.Has(item.kind))
                    continue;
                var x = item.at.x;
                var z = item.at.z;
                double wood = 0x945738;
                double dark = 0x233c43;
                double gold = 0xe3a440;
                double green = 0x297168;
                double light = 0xffeaba;
                void Box(double c, double w, double h, double d, double u, double y, double v) => b.Box(Toon(c), w, h, d, x + u, y, z + v);
                void Drum(double c, double top, double @base, double h, double y) => b.Add(Toon(c), new CylinderGeometry(top, @base, h, 16), x, y, z);
                if (item.kind == "laundryDisplay")
                {
                    // Four shallow display washers sit within the two 2.6 m shop window frames.
                    foreach (var center in new List<double> { -4.8, 4.8 })
                    {
                        foreach (var k in new List<double> { -0.59, 0.59 })
                        {
                            double u = center + k;
                            Box(0xdceae3, 1.13, 1.48, 0.075, u, 1.48, -0.122);
                            Box(dark, 0.96, 0.21, 0.035, u, 2.04, -0.18);
                            Box(gold, 0.18, 0.09, 0.025, u + 0.33, 2.04, -0.205);
                            foreach (var (r, d, c) in new List<(double, double, double)> { (0.47, 0.19, green), (0.38, 0.24, dark), (0.29, 0.28, 0x557888) })
                                b.Add(Toon(c), new CylinderGeometry(r, r, 0.06, 16), x + u, 1.37, z - d, new AddOptions { rx = Math.PI / 2 });
                        }
                    }
                }
                else if (item.kind == "marketClock")
                {
                    Box(0xa54832, 4.4, 7.6, 4.4, 0, 10.7, 0);
                    foreach (var y in new List<double> { 7.2, 9.3, 14.2 })
                        Box(light, 4.9, 0.32, 4.9, 0, y, 0);
                    foreach (var side in new List<double> { -1, 1 })
                    {
                        foreach (var k in new List<double> { -1, 1 })
                            Box(0xe0985e, 0.3, 5, 0.3, k * 2.1, 11.8, side * 2.1);
                        foreach (var axis in new List<double> { 0, 1 })
                        {
                            void Face(double u, double y, double r, double h, double c, double offset)
                            {
                                double d = side * offset;
                                b.Add(Toon(c), new CylinderGeometry(r, r, h, 24), x + (axis != 0 ? d : u), y, z + (axis != 0 ? u : d),
                                    axis != 0 ? new AddOptions { rz = Math.PI / 2 } : new AddOptions { rx = Math.PI / 2 });
                            }
                            Face(0, 11.83, 1.9, 0.22, dark, 2.23);
                            Face(0, 11.83, 1.69, 0.12, light, 2.37);
                            for (var i = 0; i < 12; i++)
                            {
                                double a = (i * Math.PI) / 6;
                                Face(Math.Sin(a) * 1.44, 11.83 + Math.Cos(a) * 1.44, 0.095, 0.05, dark, 2.46);
                            }
                            Box(dark, 0.12, 1.22, 0.12, axis != 0 ? side * 2.51 : 0, 12.38, axis != 0 ? 0 : side * 2.51);
                            Box(dark, axis != 0 ? 0.12 : 0.95, 0.15, axis != 0 ? 0.95 : 0.12, axis != 0 ? side * 2.51 : side * 0.45, 11.83, axis != 0 ? -side * 0.45 : side * 2.51);
                            Face(0, 11.83, 0.18, 0.12, gold, 2.58);
                        }
                    }
                    b.Add(Toon(green), new ConeGeometry(3.85, 3.6, 4), x, 16.14, z, new AddOptions { ry = Math.PI / 4 });
                    Drum(gold, 0.12, 0.12, 1.5, 18.35);
                    Drum(gold, 0.28, 0.28, 0.36, 19);
                }
                else if (item.kind == "marketTank")
                {
                    foreach (var a in new List<double> { -2, 2 })
                    {
                        foreach (var v in new List<double> { -2, 2 })
                            Box(dark, 0.38, 5, 0.38, a, 7.6, v);
                    }
                    Drum(dark, 3.9, 3.9, 0.45, 10);
                    Drum(0xbb593b, 3.45, 3.45, 6, 13.1);
                    foreach (var y in new List<double> { 10.45, 12.25, 13.95, 15.85 })
                        Drum(light, 3.51, 3.51, 0.19, y);
                    Drum(green, 0.1, 3.95, 1.75, 16.95);
                    Drum(gold, 0.22, 0.22, 1, 18);
                }
                else
                {
                    Box(wood, 3.2, 0.86, 1.6, 0, 0.54, 0);
                    Box(dark, 3.28, 0.13, 1.68, 0, 1, 0);
                    foreach (var u in new List<double> { -1.45, 1.45 })
                    {
                        foreach (var v in new List<double> { -0.65, 0.65 })
                            Box(dark, 0.09, 2.45, 0.09, u, 1.26, v);
                    }
                    for (int k = -4; k <= 4; k++)
                    {
                        double c = k % 2 != 0 ? light : (item.color ?? green);
                        foreach (var s in new List<double> { -1, 1 })
                        {
                            b.Add(Toon(c), new BoxGeometry(0.4, 0.09, 1.15), x + 0.4 * k, 2.54, z + 0.52 * s, new AddOptions { rx = s * 0.37 });
                            Box(c, 0.4, 0.24, 0.06, 0.4 * k, 2.24, s * 1.05);
                        }
                    }
                    for (int k = -1; k <= 1; k++)
                    {
                        Box(0xc8884e, 0.91, 0.19, 1.29, k, 1.1, 0);
                        for (int i = -1; i <= 1; i++)
                        {
                            for (int j = -2; j <= 2; j++)
                                b.Add(Toon(new List<double> { 0xde4f2a, 0x8cb851, 0xffbb35 }[k + 1]), new IcosahedronGeometry(0.155, 0), x + k + i * 0.265,
                                    1.22 + ((i + j) % 2) * 0.036, z + j * 0.245);
                        }
                    }
                }
            }
        }
    }

    public sealed class MarketKitThing
    {
        public double? rz;
        public double? rx;
    }

}
