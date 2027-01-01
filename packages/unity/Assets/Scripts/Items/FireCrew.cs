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

    /// As `render/fireCrewKit.ts`.
    public static class FireCrew
    {
        /// What the fire department carries and wears, and who they are. Used by `carryKit.ts` and `fireDepartment.ts`.
        public const double H = Math.PI / 2;
        public const int RED = 0xc22a20;
        public const int STEEL = 0xb8bec6;
        public const int BRASS = 0xc99a3a;
        public const int WOOD = 0xd8a24a;
        /// Paint you can see the inside of.
        public static MeshToonMaterial Both(int hex) => Toon(hex, new ToonOpts { side = Side.Double, emissive = hex, emissiveIntensity = 0.15 });

        /// Things in the right fist: +z points out along the arm, +y is up when the forearm is level.
        public static readonly Table<Func<Group>> FIRE_HOLDS = new Table<Func<Group>>
        {
            /// The end of a fire hose: a brass coupling, a fat barrel with a grip, and a wide lip.
            ["fireNozzle"] = () =>
                new PartKit()
                    .Tube(0xe8d9a8, (0.042, 0.042, 0.3), (0, -0.03, -0.2), (H - 0.25, 0, 0), 12)
                    .Add(Paint(BRASS, 0.35), new CylinderGeometry(0.052, 0.052, 0.06, 12), (0, 0, -0.03), (H, 0, 0))
                    .Tube(0x1c1c20, (0.046, 0.05, 0.17), (0, 0, 0.08), (H, 0, 0), 12)
                    .Tube(RED, (0.053, 0.053, 0.03), (0, 0, 0.13), (H, 0, 0), 12)
                    .Add(Paint(STEEL, 0.35), new CylinderGeometry(0.06, 0.044, 0.1, 14), (0, 0, 0.21), (H, 0, 0))
                    .Tube(0x101214, (0.046, 0.046, 0.012), (0, 0, 0.258), (H, 0, 0), 12)
                    .Tube(0x1c1c20, (0.024, 0.026, 0.14), (0, -0.09, 0.04), (0.25, 0, 0), 10)
                    .Box(0xf0c020, (0.075, 0.014, 0.014), (0, 0.065, 0.02))
                    .Box(0xf0c020, (0.014, 0.05, 0.014), (-0.03, 0.04, 0.02))
                    .Box(0xf0c020, (0.014, 0.05, 0.014), (0.03, 0.04, 0.02))
                    .Build("hold:fireNozzle"),
            /// A red bucket with FIRE on it in spirit: a white band, a wire handle. Hangs between both hands.
            ["bucket"] = () =>
            {
                var k = new PartKit();
                k.Add(Both(RED), new CylinderGeometry(0.17, 0.125, 0.27, 16, 1, true), (0.2, -0.13, 0.06));
                k.Tube(RED, (0.127, 0.125, 0.014), (0.2, -0.258, 0.06), (0, 0, 0), 16);
                k.Add(Paint(0xf2efe6, 0.1), new CylinderGeometry(0.163, 0.152, 0.07, 16, 1, true), (0.2, -0.1, 0.06));
                k.Add(Paint(STEEL, 0.35), new TorusGeometry(0.172, 0.009, 6, 18), (0.2, 0.005, 0.06), (H, 0, 0));
                k.Add(Paint(STEEL, 0.35), new TorusGeometry(0.172, 0.006, 5, 14, Math.PI), (0.2, 0.005, 0.06));
                k.Add(Paint(0x6fb0d0, 0.3), new CircleGeometry(0.155, 16), (0.2, -0.04, 0.06), (-H, 0, 0));
                return k.Build("hold:bucket");
            },
            /// A fire axe: long yellow handle, red head with a pick on the back and a bright edge.
            ["fireAxe"] = () =>
                new PartKit()
                    .Tube(WOOD, (0.017, 0.02, 0.72), (0.02, 0.17, 0), (0, 0, 0), 10)
                    .Tube(0x1c1c20, (0.023, 0.024, 0.2), (0.02, -0.08, 0), (0, 0, 0), 10)
                    .Box(RED, (0.035, 0.1, 0.12), (0.02, 0.49, 0.02))
                    .Add(Paint(RED, 0.2), new CylinderGeometry(0.105, 0.105, 0.028, 3), (0.02, 0.49, 0.1), (0, H * 2, H))
                    .Add(Paint(0xdfe4ea, 0.4), new BoxGeometry(0.014, 0.19, 0.022), (0.02, 0.49, 0.155))
                    .Add(Paint(STEEL, 0.35), new ConeGeometry(0.03, 0.14, 6), (0.02, 0.49, -0.1), (-H, 0, 0))
                    .Build("hold:fireAxe"),
            /// A megaphone, its mouth away from the holder's.
            ["megaphone"] = () =>
                new PartKit()
                    .Add(Both(0xf0ece0), new CylinderGeometry(0.045, 0.13, 0.25, 16, 1, true), (0.03, -0.17, 0.06))
                    .Add(Both(RED), new CylinderGeometry(0.13, 0.142, 0.035, 16, 1, true), (0.03, -0.31, 0.06))
                    .Tube(RED, (0.05, 0.047, 0.09), (0.03, -0.01, 0.06), (0, 0, 0), 14)
                    .Tube(0x1c1c20, (0.035, 0.03, 0.03), (0.03, 0.045, 0.06), (0, 0, 0), 14)
                    .Tube(0x3a3c42, (0.04, 0.04, 0.02), (0.03, -0.26, 0.06), (0, 0, 0), 12)
                    // Its handle, along the back of it.
                    .Tube(0x1c1c20, (0.018, 0.018, 0.15), (0.03, -0.045, -0.07), (0, 0, 0), 10)
                    .Box(0x1c1c20, (0.026, 0.02, 0.1), (0.03, 0.025, -0.03))
                    .Box(0x1c1c20, (0.026, 0.02, 0.1), (0.03, -0.115, -0.03))
                    .Add(Shine(0xff4030, 1.4), new SphereGeometry(0.009, 6, 5), (0.03, 0.01, 0.112))
                    .Build("hold:megaphone"),
        };

        /// One shoulder strap of something on the back: down the chest, over the shoulder, round the side.
        public static void Harness(PartKit k, BodyFit fit, int hex, double s, double x, double back)
        {
            PartKit Add((double, double, double) size, (double, double, double) at, (double, double, double) rot = default) => k.Add(Paint(hex), Strap(fit, size, at, rot), (0, 0, 0));
            Add((0.055, 0.36, 0.02), (s * x, 0.33, 0.155));
            double from = back - 0.18;
            Add((0.055, 0.02, 0.16 - from), (s * x, 0.51, (0.16 + from) / 2));
            Add((0.02, 0.04, 0.15 - from), (s * (x + 0.06), 0.15, (0.15 + from) / 2));
        }

        /// A yellow air bottle on a black frame, straps over the coat, a gauge on the chest.
        public static Group AirTank(BodyFit fit)
        {
            var k = new PartKit();
            int black = 0x1c1c20;
            // The bottle as one piece, clear of the back; the straps lie on the coat.
            double b = -Shove(fit, Patch(0, 0.3, -0.168, 0.24, 0.42), (0, 0, -1));
            k.Box(black, (0.24, 0.42, 0.035), (0, 0.3, b - 0.185));
            k.Tube(0xe8b81e, (0.08, 0.08, 0.36), (0, 0.29, b - 0.27), (0, 0, 0), 16);
            k.Add(Paint(0xe8b81e, 0.15), new SphereGeometry(0.08, 14, 8), (0, 0.47, b - 0.27));
            k.Add(Paint(0xe8b81e, 0.15), new SphereGeometry(0.08, 14, 8), (0, 0.11, b - 0.27));
            k.Tube(0xdfe4ea, (0.082, 0.082, 0.05), (0, 0.35, b - 0.27), (0, 0, 0), 16);
            k.Add(Paint(STEEL, 0.35), new CylinderGeometry(0.022, 0.026, 0.06, 10), (0, 0.04, b - 0.27));
            foreach (var y in new[] { 0.2, 0.4 })
                k.Box(black, (0.19, 0.03, 0.02), (0, y, b - 0.352));
            foreach (var s in new[] { -1, 1 })
            {
                Harness(k, fit, black, s, 0.13, b);
                k.Add(Paint(STEEL), Strap(fit, (0.055, 0.036, 0.034), (s * 0.13, 0.27, 0.165)), (0, 0, 0));
            }
            double g = Shove(fit, Patch(0.13, 0.2, 0.165, 0.05, 0.05), (0, 0, 1), 0.02);
            k.Tube(black, (0.03, 0.03, 0.02), (0.13, 0.2, g + 0.178), (H, 0, 0), 12);
            k.Tube(0xf4f4ee, (0.023, 0.023, 0.008), (0.13, 0.2, g + 0.19), (H, 0, 0), 12);
            return k.Build("wear:airTank");
        }
    }
}
