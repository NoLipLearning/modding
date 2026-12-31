using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    public static partial class SlumpKit
    {
        /// What is lying in the slumped driver's car, which says what is wrong with him before he can: burnt
        /// foil, an open bottle or an insulin pen. These are built where they lie, for a piece that stands
        /// `at` `suspectCar`. And the officer's first aid bag.
        internal static readonly double H = Math.PI / 2;
        /// Top of the passenger seat, and where on it.
        internal static readonly double SEAT = 0.857;
        internal static readonly double X = -0.36;
        public static readonly Table<Func<Group>> SLUMP_PIECES = new Table<Func<Group>> {
            // A square of burnt foil, a cut straw and a lighter.
            ["carFoil"] = () =>
            {
                var k = new PartKit();
                k.Box(0xd4d8dc, (0.2, 0.004, 0.16), (X, SEAT, -0.05), (0, 0.35, 0.03));
                k.Box(0xe6eaee, (0.1, 0.004, 0.15), (X + 0.08, SEAT + 0.012, -0.03), (0, 0.35, 0.28));
                foreach (var (x, z, s) in new List<(double, double, double)> { (-0.03, 0.0, 0.05), (0.01, 0.03, 0.035), (-0.05, 0.05, 0.025) })
                    k.Tube(0x2a1c12, (s, s, 0.003), (X + x, SEAT + 0.005, -0.06 + z), (0, 0, 0), 8);
                k.Tube(0xf2f2ee, (0.006, 0.006, 0.1), (X + 0.04, SEAT + 0.015, 0.09), (H, 0, 0.7), 6);
                k.Box(0x2a7ad0, (0.026, 0.018, 0.08), (X - 0.15, SEAT + 0.01, 0.06), (0, -0.5, 0));
                k.Box(0xc8ccd2, (0.026, 0.018, 0.018), (X - 0.127, SEAT + 0.01, 0.103), (0, -0.5, 0));
                return k.Build("set:carFoil");
            },
            // Whiskey, a third left, lying on its side with the cap off.
            ["carBottle"] = () =>
            {
                var k = new PartKit();
                (double, double, double) rot = (H, 0, 0.5);
                var along = new Vector3(0, 1, 0).ApplyEuler(new Euler(rot.Item1, rot.Item2, rot.Item3));
                (double, double, double) At(double d, double y = 0) => (X + along.x * d, SEAT + 0.045 + y, -0.06 + along.z * d);
                k.Tube(0xa85a18, (0.043, 0.043, 0.19), At(0), rot, 10);
                k.Tube(0xf0e6c8, (0.045, 0.045, 0.09), At(-0.01), rot, 10);
                k.Tube(0x1c1c1c, (0.0455, 0.0455, 0.022), At(0.0), rot, 10);
                k.Tube(0xa85a18, (0.016, 0.034, 0.05), At(0.12), rot, 8);
                k.Tube(0xa85a18, (0.015, 0.015, 0.06), At(0.17), rot, 8);
                k.Tube(0x1c1c1c, (0.018, 0.018, 0.02), (X + 0.17, SEAT + 0.01, 0.1), (0, 0, 0), 8);
                return k.Build("set:carBottle");
            },
            // An insulin pen with its cap beside it, and the little meter.
            ["carInsulin"] = () =>
            {
                var k = new PartKit();
                (double, double, double) rot = (H, 0, -0.6);
                var along = new Vector3(0, 1, 0).ApplyEuler(new Euler(rot.Item1, rot.Item2, rot.Item3));
                (double, double, double) At(double d) => (X + along.x * d, SEAT + 0.014, -0.02 + along.z * d);
                k.Tube(0x2f6fc0, (0.013, 0.013, 0.12), At(0), rot, 8);
                k.Tube(0xf4f4f0, (0.0115, 0.0115, 0.05), At(0.085), rot, 8);
                k.Tube(0xf08a24, (0.014, 0.014, 0.022), At(-0.07), rot, 8);
                k.Tube(0x2f6fc0, (0.014, 0.014, 0.06), (X + 0.1, SEAT + 0.015, 0.08), (H, 0, 0.9), 8);
                k.Box(0xf4f4f0, (0.065, 0.02, 0.1), (X - 0.12, SEAT + 0.012, -0.08), (0, 0.3, 0));
                k.Box(0x9ec8a8, (0.045, 0.006, 0.04), (X - 0.125, SEAT + 0.024, -0.065), (0, 0.3, 0));
                return k.Build("set:carInsulin");
            },
            // The officer's first aid bag, open on the ground.
            ["aidBag"] = () =>
            {
                var k = new PartKit();
                k.Box(0xd8401c, (0.42, 0.2, 0.24), (0, 0.1, 0));
                k.Box(0xb83214, (0.42, 0.03, 0.24), (0, 0.26, -0.2), (-1.15, 0, 0));
                k.Box(0x2a1410, (0.38, 0.01, 0.2), (0, 0.202, 0));
                k.Box(0xf4f4f0, (0.13, 0.044, 0.004), (0, 0.11, 0.122));
                k.Box(0xf4f4f0, (0.044, 0.13, 0.004), (0, 0.11, 0.122));
                k.Box(0xf0ece0, (0.1, 0.05, 0.12), (-0.1, 0.22, 0.01), (0, 0.2, 0));
                k.Box(0x3a78c0, (0.09, 0.05, 0.1), (0.08, 0.22, 0), (0, -0.3, 0));
                return k.Build("set:aidBag");
            } };
    }
}
