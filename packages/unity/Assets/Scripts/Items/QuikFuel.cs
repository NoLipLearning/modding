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
    /// As `render/quikFuelKit.ts`.
    public static class QuikFuel
    {
        public const int GUN = 0x23252a;

        /// A black pistol lying on its side: slide along +x, grip toward +z.
        public static PartKit Lying() =>
            new PartKit()
                .Box(GUN, (0.2, 0.034, 0.038), (0, 0.017, -0.03))
                .Box(0x3a3d44, (0.15, 0.03, 0.022), (-0.02, 0.016, -0.003))
                .Box(0x17181b, (0.052, 0.034, 0.125), (-0.062, 0.017, 0.055), (0, -0.16, 0))
                .Box(0x3a3d44, (0.05, 0.012, 0.03), (0.012, 0.016, 0.018));

        /// Held out by the grip, between a thumb and a finger.
        public static Group PinchedPistol() => Lying().Build("hold:pinchedPistol");

        /// The grip and the back of the slide, over the belt on the right of the belly.
        public static Group WaistGrip(BodyFit fit)
        {
            double z = 0.2 + Shove(fit, Patch(-0.1, 0.17, 0.2, 0.05, 0.16), (0, 0, 1), 0.02);
            return new PartKit()
                .Box(GUN, (0.055, 0.15, 0.05), (-0.1, 0.2, z), (-0.1, 0, 0.35))
                .Box(0x3a3d44, (0.057, 0.1, 0.03), (-0.102, 0.205, z + 0.015), (-0.1, 0, 0.35))
                .Box(GUN, (0.06, 0.06, 0.05), (-0.06, 0.11, z), (-0.1, 0, 0.35))
                .Build("wear:waistGrip");
        }
    }
}
