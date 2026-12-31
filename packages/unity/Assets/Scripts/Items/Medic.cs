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
    using Side = PaidLeave.Three.Side;

    /// As `render/medicKit.ts`.
    public static class Medic
    {
        /// What the ambulance crew carries, puts on people and leaves on the ground. What they have in their hand is
        /// named in the frame (`medicHolds` in sim/src/emsPose.ts); the bag, the mask, the bandage and the sheet
        /// come from `Frame.ems`.
        public const double H = Math.PI / 2;
        public const int RED = 0xc4231a;
        public const int STEEL = 0xb8bec6;

        public static MeshToonMaterial Clear(int hex, double opacity) =>
            Toon(hex, new ToonOpts { transparent = true, opacity = opacity, side = Side.Double, emissive = hex, emissiveIntensity = 0.12 });

        /// A red bag with a white star on it, standing on its base with its handles up.
        public static PartKit Bag(PartKit k, double y)
        {
            k.Box(RED, (0.2, 0.26, 0.44), (0, y, 0));
            k.Box(0x9c1a13, (0.21, 0.03, 0.45), (0, y + 0.08, 0));
            foreach (var z in new[] { -0.14, 0.14 })
                k.Box(0xe8e6da, (0.206, 0.262, 0.03), (0, y, z));
            foreach (var s in new[] { -1, 1 })
            {
                k.Box(0x9c1a13, (0.05, 0.15, 0.24), (s * 0.115, y - 0.04, 0));
                foreach (var a in new[] { 0, 1, 2 })
                    k.Box(0xffffff, (0.006, 0.12, 0.03), (s * 0.143, y - 0.03, 0), ((a * Math.PI) / 3, 0, 0));
            }
            return k;
        }

        /// A sticky pad: white, with its picture of where it goes.
        public static PartKit Pad(PartKit k, (double, double, double) t1, double turn)
        {
            var (x, y, z) = t1;
            return k
                .Box(0xf4f2ea, (0.1, 0.135, 0.012), (x, y, z), (0, 0, turn))
                .Box(0xe0671c, (0.055, 0.085, 0.016), (x, y, z), (0, 0, turn));
        }

        /// Things in the right hand: +z points out along the arm, +y is up when the forearm is level (grips.ts has the hold).
        public static readonly Table<Func<Group>> MEDIC_HOLDS = new Table<Func<Group>>
        {
            ["penlight"] = () =>
                new PartKit()
                    .Tube(0x2a2d34, (0.013, 0.013, 0.13), (0, 0.03, 0.05), (H, 0, 0), 8)
                    .Tube(STEEL, (0.016, 0.014, 0.03), (0, 0.03, 0.12), (H, 0, 0), 8)
                    .Add(Shine(0xfff6d8, 4), new SphereGeometry(0.013, 8, 6), (0, 0.03, 0.137))
                    .Add(Clear(0xfff6d8, 0.16), new CylinderGeometry(0.09, 0.012, 0.3, 12, 1, true), (0, 0.03, 0.29), (H, 0, 0))
                    .Build("hold:penlight"),
            ["gauze"] = () =>
                new PartKit()
                    .Tube(0xf4f1e6, (0.048, 0.048, 0.07), (0, 0.0, 0.06), (0, 0, H), 14)
                    .Tube(0xcfcabb, (0.018, 0.018, 0.074), (0, 0.0, 0.06), (0, 0, H), 10)
                    .Box(0xf4f1e6, (0.068, 0.006, 0.15), (0, -0.05, 0.12), (0.35, 0, 0))
                    .Build("hold:gauze"),
            ["narcan"] = () =>
                new PartKit()
                    .Box(0xf6f6f2, (0.06, 0.03, 0.045), (0, 0.02, 0.06))
                    .Tube(0xf6f6f2, (0.011, 0.018, 0.09), (0, 0.02, 0.12), (H, 0, 0), 10)
                    .Tube(0xd83a8a, (0.02, 0.02, 0.035), (0, 0.02, 0.025), (H, 0, 0), 10)
                    .Build("hold:narcan"),
            /// The bag they breathe for you with: between both hands, its mask away from them.
            ["bagMask"] = () =>
                new PartKit()
                    .Add(Paint(0x7a4fa8, 0.2), new SphereGeometry(0.1, 16, 10).Scale(0.85, 0.85, 1.25), (0.14, 0.02, 0.02))
                    .Tube(0xd8dce2, (0.026, 0.026, 0.07), (0.14, 0.02, 0.17), (H, 0, 0), 10)
                    .Add(Clear(0xbfe4f0, 0.5), new CylinderGeometry(0.075, 0.03, 0.07, 14, 1, true), (0.14, 0.02, 0.24), (H, 0, 0))
                    .Add(Paint(0x5aa0c8, 0.2), new TorusGeometry(0.074, 0.013, 6, 16), (0.14, 0.02, 0.275))
                    .Tube(0x9adfb0, (0.007, 0.007, 0.24), (0.14, -0.08, -0.12), (0.5, 0, 0), 5)
                    .Build("hold:bagMask"),
            /// One of the sticky pads of the defibrillator, its wire trailing.
            ["defibPad"] = () =>
                Pad(new PartKit(), (0.02, -0.02, 0.1), 0)
                    .Tube(0x2a2d34, (0.005, 0.005, 0.22), (0.17, -0.01, 0.105), (0.05, 0, H - 0.25), 5)
                    .Build("hold:defibPad"),
            /// The oxygen mask, on its way to somebody's face.
            ["oxygen"] = () =>
                new PartKit()
                    .Add(Clear(0xc4e8d4, 0.6), new SphereGeometry(0.075, 14, 10, 0, 7, 0, H).RotateX(-H), (0.1, -0.02, 0.1))
                    .Tube(0x3f9a5c, (0.018, 0.022, 0.04), (0.1, -0.02, 0.02), (H, 0, 0), 10)
                    .Tube(0xd6e6ee, (0.006, 0.006, 0.36), (0.1, 0.14, -0.08), (-0.45, 0, 0), 5)
                    .Build("hold:oxygen"),
            /// The sheet, still folded, across both hands.
            ["sheet"] = () =>
                new PartKit()
                    .Box(0xf1efe8, (0.46, 0.036, 0.24), (0.16, 0.003, 0.1))
                    .Box(0xdedbd0, (0.47, 0.006, 0.245), (0.16, 0.008, 0.1))
                    .Box(0xf1efe8, (0.44, 0.2, 0.02), (0.16, -0.1, 0.2), (0.12, 0, 0))
                    .Build("hold:sheet"),
            ["medicBoard"] = () =>
            {
                var k = new PartKit();
                (double, double, double) tilt = (-0.3, 0, 0);
                k.Box(0x3a4048, (0.23, 0.012, 0.31), (0.05, 0.05, 0.13), tilt);
                k.Box(0xf6f3e8, (0.2, 0.006, 0.27), (0.05, 0.06, 0.125), tilt);
                k.Box(STEEL, (0.09, 0.02, 0.025), (0.05, 0.105, 0.265), tilt);
                for (var i = 0; i < 6; i++)
                    k.Box(i != 0 ? 0x8a9098 : RED, (i % 3 != 0 ? 0.15 : 0.11, 0.003, 0.008), (0.045, 0.034 + i * 0.012, 0.03 + i * 0.037), tilt);
                return k.Build("hold:medicBoard");
            },
            /// A bag of fluid held up by its corner, its line hanging down.
            ["drip"] = () =>
            {
                var g = new PartKit()
                    .Add(Clear(0xcfe6f2, 0.7), new BoxGeometry(0.14, 0.045, 0.22), (0, -0.17, 0.0))
                    .Box(0xf6f6f2, (0.1, 0.05, 0.07), (0, -0.17, 0.01))
                    .Box(0x2f5fa8, (0.08, 0.052, 0.018), (0, -0.17, 0.01))
                    .Tube(0x2a2d34, (0.02, 0.02, 0.2), (0, -0.09, 0.11), (0, 0, 0), 8)
                    .Tube(0x2f5fa8, (0.045, 0.045, 0.03), (0, 0.005, 0.11), (0, 0, 0), 10)
                    .Tube(0xe8eef2, (0.012, 0.012, 0.06), (0, -0.17, -0.14), (H, 0, 0), 6)
                    .Tube(0xd6e6ee, (0.006, 0.006, 0.44), (0, -0.196, -0.37), (H + 0.12, 0, 0), 5)
                    .Build("hold:drip");
                // Built lying along the arm: stood up, it hangs from its hook, which lies along +x.
                foreach (var c in g.children)
                {
                    (((Mesh)c)).geometry.RotateX(-H).RotateY(-H);
                }
                return g;
            },
            /// The jump bag, hanging from the fist at their side.
            ["jumpBag"] = () =>
            {
                var k = Bag(new PartKit(), -0.27);
                foreach (var s in new[] { -1, 1 })
                    k.Add(Paint(0x1c1c20), new TorusGeometry(0.11, 0.012, 5, 12, Math.PI), (s * 0.01, -0.13, 0), (0, H, 0));
                k.Tube(0x1c1c20, (0.026, 0.026, 0.2), (0, -0.024, 0), (H, 0, 0), 8);
                // The wrap's rubber ends, where the thumb rests.
                foreach (var z in new[] { -0.085, 0.085 })
                    k.Tube(0x3a3e46, (0.045, 0.045, 0.03), (0, -0.024, z), (H, 0, 0), 10);
                var g = k.Build("hold:jumpBag");
                // Its long way, and its handles, along +x.
                foreach (var c in g.children)
                {
                    (((Mesh)c)).geometry.RotateY(H);
                }
                return g;
            },
        };
    }
}
