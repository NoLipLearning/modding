using System;
using System.Collections.Generic;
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
    /// As `render/pondKit.ts`.
    public static class Pond
    {
        /// Lying along +x, shut.
        public static PartKit Cutter() =>
            new PartKit()
                .Box(0xc8882a, (0.14, 0.018, 0.03), (0.02, 0.01, 0))
                .Box(0x3a3d44, (0.03, 0.02, 0.026), (0.095, 0.01, 0))
                .Box(0x3a3d44, (0.03, 0.006, 0.012), (0.03, 0.021, 0));

        public static Group BoxCutter()
        {
            var g = Cutter().Build("hold:boxCutter");
            // A little over life size: his hands are too.
            g.scale.SetScalar(1.7);
            return g;
        }
    }
}
