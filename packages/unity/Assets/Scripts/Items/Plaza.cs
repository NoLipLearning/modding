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

namespace PaidLeave.Items
{
    /// As `render/plazaKit.ts`.
    public static class Plaza
    {
        /// What the two in the drone call took, and the bag it is falling out of. Each stands or lies on the ground at 0.
        public const int PINK = 0xd98a9c;
        public const int TEAL = 0x4fa3a5;
        public const int CREAM = 0xefe6d2;

        /// A towel rolled up, end on: a spiral you can see, with a paper band.
        public static Group TowelRoll()
        {
            var k = new PartKit();
            k.Tube(TEAL, (0.075, 0.075, 0.34), (0, 0.076, 0), (0, 0.3, Math.PI / 2), 14);
            k.Tube(CREAM, (0.0765, 0.0765, 0.09), (0, 0.076, 0), (0, 0.3, Math.PI / 2), 14);
            foreach (var s in new[] { -1, 1 })
                foreach (var r in new[] { 0.052, 0.03 })
                    k.Add(Paint(r > 0.04 ? 0x3d8385 : 0x6fbcbe), new TorusGeometry(r, 0.006, 5, 14), (s * 0.171 * Math.Cos(0.3), 0.076, -s * 0.171 * Math.Sin(0.3)), (0, 0.3 + Math.PI / 2, 0));
            return k.Build("hold:towelRoll");
        }

        public static readonly Table<Func<Group>> PLAZA_HOLDS = new Table<Func<Group>>
        {
            ["towelRoll"] = TowelRoll,
            /// A big bottle on its side, pump and all, and what came out of it.
            ["shampoo"] = () =>
                new PartKit()
                    .Add(Paint(PINK, 0.3), new CircleGeometry(0.11, 14).Scale(1.3, 0.8, 1), (0.24, 0.012, 0.04), (-Math.PI / 2, 0, 0))
                    .Tube(0x8a4fa0, (0.05, 0.05, 0.2), (0, 0.052, 0), (0, 0, Math.PI / 2), 12)
                    .Tube(CREAM, (0.051, 0.051, 0.09), (-0.02, 0.052, 0), (0, 0, Math.PI / 2), 12)
                    .Tube(0xf4f4f0, (0.02, 0.026, 0.04), (0.12, 0.052, 0), (0, 0, -Math.PI / 2), 8)
                    .Box(0xf4f4f0, (0.05, 0.016, 0.05), (0.155, 0.056, 0.02))
                    .Build("hold:shampoo"),
            ["candleJar"] = () =>
                new PartKit()
                    .Tube(0xe8d9a8, (0.05, 0.05, 0.085), (0, 0.044, 0), (0, 0, 0), 14)
                    .Tube(0x9aa4a8, (0.053, 0.053, 0.022), (0, 0.097, 0), (0, 0, 0), 14)
                    .Box(0x6b7f4a, (0.06, 0.05, 0.004), (0, 0.044, 0.05))
                    .Build("hold:candleJar"),
            ["slipperPair"] = () =>
            {
                var k = new PartKit();
                foreach (var (x, ry) in new (double, double)[] { (-0.07, 0.25), (0.09, -0.4) })
                    k.Add(Paint(CREAM), new CylinderGeometry(0.05, 0.05, 0.022, 14).Scale(1, 1, 2.5), (x, 0.012, 0), (0, ry, 0))
                        .Add(Paint(PINK, 0.3), new SphereGeometry(0.055, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).Scale(1, 0.9, 1.1), (x + Math.Sin(ry) * 0.05, 0.02, Math.Cos(ry) * 0.05), (0, ry, 0));
                return k.Build("hold:slipperPair");
            },
            /// A net that missed, or that somebody got out of: a heap of cord with its four weights.
            ["droneNet"] = () =>
            {
                var k = new PartKit();
                for (var i = 0; i < 14; i++)
                    k.Add(Paint(0xcfc8ae, 0.3), new TorusGeometry(0.07 + (i % 4) * 0.045, 0.006, 4, 14).Scale(1, 0.6 + (i % 3) * 0.3, 1), (Math.Sin(i * 2.4) * 0.18, 0.012 + i * 0.006, Math.Cos(i * 2.4) * 0.18), (Math.PI / 2 + Math.Sin(i * 5) * 0.12, 0, i));
                foreach (var (x, z) in new (double, double)[] { (-0.32, 0.2), (0.27, 0.22), (0.2, -0.3), (-0.16, -0.29) })
                    k.Tube(0xc23a34, (0.022, 0.022, 0.05), (x, 0.022, z), (Math.PI / 2, 0, x * 4), 8);
                return k.Build("hold:droneNet");
            },
            /// A white shop bag stuffed far too full, held by its two loops (at 0.345, like the paper bag).
            ["lootBag"] = () =>
            {
                var k = new PartKit();
                var sack = new SphereGeometry(0.15, 12, 9).Scale(0.95, 0.95, 0.72);
                var p = sack.GetAttribute("position");
                // Bulges where the corners of things press out.
                for (var i = 0; i < p.count; i++)
                {
                    double s = 1 + 0.09 * Math.Sin(p.GetX(i) * 41 + p.GetY(i) * 23) * Math.Cos(p.GetZ(i) * 37);
                    p.SetXYZ(i, p.GetX(i) * s, p.GetY(i) * s, p.GetZ(i) * s);
                }
                sack.ComputeVertexNormals();
                k.Add(Paint(0xeef0ee, 0.3), sack, (0, 0.145, 0));
                k.Box(0xc23a34, (0.12, 0.07, 0.004), (0, 0.15, 0.112));
                k.Tube(TEAL, (0.045, 0.045, 0.2), (-0.05, 0.27, 0.01), (0.2, 0, 0.35), 10);
                k.Tube(PINK, (0.04, 0.04, 0.18), (0.06, 0.265, -0.015), (-0.2, 0, -0.4), 10);
                foreach (var z in new[] { -0.035, 0.035 })
                    k.Add(Paint(0xe2e5e3, 0.3), new TorusGeometry(0.075, 0.009, 5, 12, Math.PI), (0, 0.27, z * 0.6));
                return k.Build("hold:lootBag");
            },
        };
    }
}
