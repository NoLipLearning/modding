using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    public static partial class BrotherKit
    {
        /// What there is to find at 1180 Park Lane. Pieces stand on their base at the origin and face +z.
        internal static readonly double LEATHER = 0x5a4028;
        internal static readonly double SOLE = 0x24201c;
        public static readonly Table<Func<Table<object>, SetView>> BROTHER_PIECES = new Table<Func<Table<object>, SetView>> {
            // His work boots, side by side, one of them laced with something orange.
            ["workBoots"] = _ =>
            {
                var k = new PartKit();
                foreach (var (x, turn, lace) in new List<(double, double, double)> { (-0.13, 0.06, 0xd8c79a), (0.13, -0.16, 0xf08a24) })
                {
                    k.Box(SOLE, (0.13, 0.03, 0.33), (x, 0.015, 0), (0, turn, 0));
                    k.Box(LEATHER, (0.12, 0.08, 0.31), (x, 0.07, 0), (0, turn, 0));
                    k.Tube(LEATHER, (0.07, 0.07, 0.2), (x, 0.2, -0.08), (0, turn, 0), 12);
                    k.Tube(SOLE, (0.058, 0.058, 0.01), (x, 0.301, -0.08), (0, 0, 0), 12);
                    for (var i = 0; i < 4; i++)
                        k.Box(lace, (0.07, 0.012, 0.012), (x, 0.125 + i * 0.045, -0.002 - i * 0.004));
                }
                return k.Build("set:workBoots");
            },
            // A desk stapler, on its side, with a label on the bottom of it.
            ["stapler"] = _ => new PartKit().Box(0x2f4a63, (0.2, 0.022, 0.05), (0, 0.028, 0.03), (Math.PI / 2, 0, 0)).Box(0x2f4a63, (0.19, 0.03, 0.045), (0.005, 0.028, -0.015), (Math.PI / 2, 0.12, 0)).Box(0xb8bec8, (0.17, 0.012, 0.03), (0.005, 0.028, 0.008), (Math.PI / 2, 0.06, 0)).Box(0xf4f1e8, (0.09, 0.003, 0.028), (-0.02, 0.028, 0.0425), (Math.PI / 2, 0, 0)).Build("set:stapler"),
            // Two pots under a window with what is left of his tomatoes in them, tied to sticks.
            ["deadTomatoes"] = _ =>
            {
                var k = new PartKit();
                foreach (var (x, h, lean) in new List<(double, double, double)> { (-0.3, 0.8, 0.1), (0.28, 0.62, -0.16) })
                {
                    k.Tube(0xa8583a, (0.17, 0.125, 0.27), (x, 0.135, 0), (0, 0, 0), 14);
                    k.Tube(0x3a2a1e, (0.155, 0.155, 0.01), (x, 0.262, 0), (0, 0, 0), 14);
                    k.Tube(0xc7a86a, (0.01, 0.01, h), (x, 0.26 + h / 2, 0.02), (0, 0, 0), 6);
                    k.Tube(0x7a6a3c, (0.008, 0.013, h * 0.9), (x + 0.03, 0.25 + h * 0.45, 0), (0.05, 0, lean), 6);
                    for (var i = 0; i < 6; i++)
                    {
                        double a = i * 2.4;
                        k.Box(0x8a7440, (0.13, 0.008, 0.07), (x + Math.Cos(a) * 0.09, 0.36 + ((double)i / 6) * h * 0.7, Math.Sin(a) * 0.09), (0.3, a, -0.7));
                    }
                    k.Tube(0xb8432a, (0.028, 0.024, 0.045), (x + 0.08, 0.29, 0.09), (0.3, 0, 0.2), 10);
                }
                return k.Build("set:deadTomatoes");
            } };
    }
}
