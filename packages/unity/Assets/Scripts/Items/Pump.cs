using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

using static PaidLeave.Items.Bits;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.Items
{
    /// As `render/pumpCallKit.ts`.
    public static class Pump
    {
        /// The two calls about pump three: four crumpled dollars on a shop counter, and a man with a binder
        /// who has locked himself to the pump. Pieces and held things stand at the origin, facing +z.
        public const double H = Math.PI / 2;
        public const int CABLE = 0x2b6fd0;

        /// Lying along z, its top up.
        public static PartKit HotDog(PartKit k)
        {
            double Y = 0.05;
            CatmullRomCurve3 Line(List<(double, double, double)> pts) => new CatmullRomCurve3(pts.Map(p => new Vector3(p.Item1, p.Item2, p.Item3)));
            // The bun: a base and two soft sides, paler where it was cut open.
            foreach (var s in new[] { -1, 1 })
            {
                k.Add(Paint(0xd9964a, 0.45), new CapsuleGeometry(0.03, 0.17, 6, 12).Scale(0.86, 1, 1.12), (s * 0.029, Y + 0.01, 0), (H, 0, 0));
                k.Add(Paint(0xf6dfae, 0.3), new CapsuleGeometry(0.022, 0.168, 4, 10), (s * 0.0215, Y + 0.021, 0), (H, 0, 0));
            }
            k.Add(Paint(0xc98440, 0.45), new CapsuleGeometry(0.03, 0.165, 6, 12), (0, Y - 0.014, 0), (H, 0, 0));
            // The sausage, curling up at its ends, with the marks of the grill on it.
            var dog = Line(new List<(double, double, double)> { (0, Y + 0.03, -0.142), (0, Y + 0.022, -0.09), (0, Y + 0.019, 0), (0, Y + 0.022, 0.09), (0, Y + 0.03, 0.142) });
            var skin = Paint(0xb8452a, 0.7);
            k.Add(skin, new TubeGeometry(dog, 16, 0.0215, 12), (0, 0, 0));
            foreach (var z in new[] { -0.142, 0.142 })
            {
                k.Add(skin, new SphereGeometry(0.0215, 12, 8), (0, Y + 0.03, z));
                k.Add(Paint(0x7c2a1a, 0.4), new SphereGeometry(0.006, 6, 5), (0, Y + 0.031, z * 1.15));
            }
            foreach (var z in new[] { -0.126, -0.112, 0.112, 0.126 })
                k.Add(Paint(0x6e2416, 0.4), new TorusGeometry(0.0212, 0.0022, 5, 14), (0, Y + 0.027, z), (0, 0.3, 0));
            // Mustard, squeezed on in a wave.
            var wave = Js.From(23, (_, i) =>
            {
                double x = 0.0125 * (i % 2 != 0 ? 1 : -1);
                return (x, Y + 0.0385 + Math.Pow(Math.Abs(i / 11.0 - 1), 2) * 0.007, -0.115 + i * 0.01045);
            });
            k.Add(Paint(0xf5c21c, 0.8), new TubeGeometry(Line(wave), 88, 0.0052, 6), (0, 0, 0));
            // The paper: white with red checks, folded up round the end it is held by.
            double FROM = -0.125, LONG = 0.15, N = 12, ROWS = 6;
            for (var r = 0; r < ROWS; r++)
                for (var i = 0; i < N; i++)
                {
                    double step = (Math.PI * 1.24) / N;
                    var g = new CylinderGeometry(0.0605, 0.0605, LONG / ROWS, 1, 1, true, -Math.PI * 0.62 + i * step, step).Scale(1, 1, 0.86);
                    var inside = g.Clone();
                    System.Array.Reverse(inside.index.array);
                    foreach (var side in new[] { g, inside })
                        k.Add(Paint((r + i) % 2 != 0 ? 0xd23a2a : 0xfbf8f0, 0.2), side, (0, Y + 0.006, FROM + (r + 0.5) * (LONG / ROWS)), (H, 0, 0));
                }
            return k;
        }

        public static readonly Table<Func<Group>> PUMP_HOLDS = new Table<Func<Group>>
        {
            /// A gas station hot dog in its checked paper: a split bun, a sausage longer than it, mustard on top.
            ["hotDog"] = () => HotDog(new PartKit()).Bake("hold:hotDog"),
        };

        /// The bike lock's near half: round his waist, with the lock itself on the hip. In the hips' own space.
        public static Group BikeLock(BodyFit fit)
        {
            var k = new PartKit();
            // Round the belly and the belt, however wide they are.
            var cable = new TorusGeometry(0.27, 0.032, 7, 28)
                .Scale(1.12, 1, 1)
                .RotateX(H)
                .Translate(0, 0.1, 0.01);
            k.Add(Paint(CABLE, 0.35), Lay(fit, cable, 0.036, p =>
            {
                double a = Math.Atan2(p.x / 1.12, p.z - 0.01);
                return p.Set(Math.Sin(a) * 0.27 * 1.12, 0.1, Math.Cos(a) * 0.27 + 0.01);
            }), (0, 0, 0));
            double z = 0.27 + Shove(fit, Patch(0.12, 0.09, 0.27, 0.15, 0.13), (0, 0, 1), 0.05);
            k.Box(0x23262c, (0.15, 0.13, 0.08), (0.12, 0.09, z), (0, 0.35, 0));
            k.Box(0xd8b040, (0.045, 0.045, 0.012), (0.135, 0.09, z + 0.042), (0, 0.35, 0));
            return k.Build("wear:bikeLock");
        }
    }
}
