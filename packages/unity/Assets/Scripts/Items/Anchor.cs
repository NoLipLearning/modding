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
    /// As `render/anchorKit.ts`.
    public static class Anchor
    {
        public const int NAPKIN = 0xf4f0e6;

        /// A bar napkin tucked into his collar, front and centre, so it reads as a minister's. In the chest's space.
        public static Group NapkinCollar(BodyFit fit)
        {
            (double, double, double) at = (0.01, People.Rig.NeckY - 0.12, 0.19);
            return new PartKit()
                .Add(Paint(NAPKIN), Strap(fit, (0.17, 0.2, 0.014), at, (-0.1, 0, 0.07)), (0, 0, 0))
                .Add(Paint(0xd8d2c2), Strap(fit, (0.02, 0.2, 0.018), at, (-0.1, 0, 0.07)), (0, 0, 0))
                .Build("wear:napkinCollar");
        }
    }
}
