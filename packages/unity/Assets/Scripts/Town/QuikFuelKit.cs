using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.BodyFits;

namespace PaidLeave.Town
{
    public static partial class QuikFuelKit
    {
        /// The man at the Quik Fuel counter: a five and a pack of gum he is still trying to pay for, the grip
        /// sticking out of his waistband, and the pistol once it is on the counter next to the gum.
        internal static readonly double BILL = 0x8fb087;
        internal static readonly double GUN = 0x23252a;
        /// A black pistol lying on its side: slide along +x, grip toward +z.
        internal static PartKit Lying() => new PartKit().Box(GUN, (0.2, 0.034, 0.038), (0, 0.017, -0.03)).Box(0x3a3d44, (0.15, 0.03, 0.022),
            (-0.02, 0.016, -0.003)).Box(0x17181b, (0.052, 0.034, 0.125), (-0.062, 0.017, 0.055), (0, -0.16, 0)).Box(0x3a3d44, (0.05, 0.012, 0.03), (0.012, 0.016, 0.018));
        public static readonly Table<Func<Table<object>, SetView>> QUIK_FUEL_PIECES = new Table<Func<Table<object>, SetView>> { ["gumAndFive"] = _ => new PartKit().Box(BILL, (0.156, 0.005, 0.067), (-0.07, 0.004, 0.01), (0, 0.22, 0)).Box(0x55754e, (0.045, 0.006, 0.04), (-0.07, 0.0045, 0.01), (0, 0.22, 0)).Box(0xe9f0e2, (0.02, 0.0065, 0.02), (-0.13, 0.0045, 0.03), (0, 0.22, 0)).Box(0x2f8fd0, (0.085, 0.018, 0.045), (0.08, 0.009, -0.01), (0, -0.3, 0)).Box(0xf4f6f8, (0.05, 0.019, 0.02), (0.08, 0.0095, -0.01), (0, -0.3, 0)).Build("set:gumAndFive"), ["counterPistol"] = _ => Lying().Build("set:counterPistol") };
        /// Held out by the grip, between a thumb and a finger.
        public static Group PinchedPistol() => Lying().Build("hold:pinchedPistol");
        /// The grip and the back of the slide, over the belt on the right of the belly.
        public static Group WaistGrip(BodyFit fit)
        {
            double z = 0.2 + Shove(fit, Patch(-0.1, 0.17, 0.2, 0.05, 0.16), (0, 0, 1), 0.02);
            return new PartKit().Box(GUN, (0.055, 0.15, 0.05), (-0.1, 0.2, z), (-0.1, 0, 0.35)).Box(0x3a3d44, (0.057, 0.1, 0.03), (-0.102, 0.205, z + 0.015),
                (-0.1, 0, 0.35)).Box(GUN, (0.06, 0.06, 0.05), (-0.06, 0.11, z), (-0.1, 0, 0.35)).Build("wear:waistGrip");
        }
    }
}
