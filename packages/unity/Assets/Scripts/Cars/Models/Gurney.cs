using System;
using PaidLeave.Shapes;
using static PaidLeave.Shapes.Kit;

namespace PaidLeave.Models
{
    /// The stretcher. It is pushed from -z; the head end, with its pillow, goes first (+z).
    public static class Gurney
    {
        const double HALF_WIDE = 0.29, HALF = 0.95, LEG = 1.18;

        /// On the ground: a bright frame on four big casters, red brakes on two of them.
        public static void Base(Kit k)
        {
            foreach (var s in Sides)
            {
                k.Cyl("chrome", 0.018, 1.36, 8, s * 0.23, 0.15, 0, Math.PI / 2, 0, 0);
                foreach (var z in new[] { -0.68, 0.68 })
                {
                    k.Cyl("rubber", 0.075, 0.035, 14, s * 0.25, 0.075, z);
                    k.Cyl("chrome", 0.035, 0.045, 10, s * 0.25, 0.075, z);
                    k.Box("trim", 0.055, 0.07, 0.03, s * 0.245, 0.145, z);
                }
                k.Box("stripe", 0.05, 0.015, 0.09, s * 0.25, 0.16, -0.76, 0.3);
            }
            foreach (var z in new[] { -0.62, 0.62 }) k.Cyl("chrome", 0.016, 0.46, 8, 0, 0.15, z);
        }

        /// A yellow frame, a thick mattress with a sheet over the middle of it, the head end raised a touch, a pillow, rails,
        /// a push bar, a pocket with the paperwork, and a pole for the drip.
        public static void Bed(Kit k)
        {
            foreach (var s in Sides)
            {
                k.Cyl("amber2", 0.02, HALF * 2 - 0.06, 8, s * HALF_WIDE, -0.08, 0, Math.PI / 2, 0, 0);
                k.Cyl("chrome", 0.013, 0.86, 8, s * (HALF_WIDE + 0.035), 0.12, 0.02, Math.PI / 2, 0, 0);
                foreach (var z in new[] { -0.38, 0.02, 0.42 }) k.Cyl("chrome", 0.011, 0.2, 6, s * (HALF_WIDE + 0.035), 0.02, z, 0, 0, 0);
                k.Strut("trim", V(s * 0.24, -0.08, -0.85), V(s * 0.24, 0.1, -1.0), 0.03, 0.03);
            }
            foreach (var z in new[] { -HALF + 0.06, HALF - 0.04 }) k.Cyl("amber2", 0.02, HALF_WIDE * 2, 8, 0, -0.08, z);
            k.Cyl("trim", 0.022, 0.52, 10, 0, 0.1, -1.0);
            k.Box("pad", 0.56, 0.09, 1.28, 0, -0.045, -0.28);
            k.Box("pad", 0.56, 0.09, 0.62, 0, -0.012, 0.62, -0.12);
            k.Box("white", 0.575, 0.012, 1.0, 0, 0.003, -0.24);
            k.Box("white", 0.578, 0.07, 0.98, 0, -0.035, -0.24);
            k.Box("white", 0.4, 0.06, 0.24, 0, 0.05, 0.78, -0.12);
            k.Box("trim", 0.4, 0.14, 0.05, 0, -0.17, -0.86);
            k.Box("white", 0.3, 0.1, 0.03, 0.02, -0.11, -0.87, 0, 0, 0.06);
            k.Cyl("chrome", 0.011, 0.95, 6, HALF_WIDE + 0.03, 0.42, 0.84, 0, 0, 0);
            k.Box("chrome", 0.16, 0.014, 0.014, HALF_WIDE + 0.03, 0.89, 0.84);
        }

        /// The drip, on its pole whenever nobody is holding it up.
        public static void Drip(Kit k)
        {
            k.Box("glint", 0.09, 0.15, 0.03, HALF_WIDE - 0.03, 0.8, 0.84);
            k.Box("white", 0.06, 0.06, 0.032, HALF_WIDE - 0.03, 0.8, 0.84);
            k.Cyl("glint", 0.005, 0.72, 5, HALF_WIDE - 0.03, 0.4, 0.8, 0.09, 0, 0.12);
        }

        /// Two belts, over the chest and over the knees.
        public static void Belts(Kit k)
        {
            foreach (var (z, h) in new[] { (0.3, 0.3), (-0.42, 0.22) })
            {
                var at = new[] { -1, -0.92, -0.62, 0, 0.62, 0.92, 1 };
                P3 On(int i) => V(at[i] * HALF_WIDE, h * (1 - Math.Pow(Math.Abs(at[i]), 3.2)) - 0.06, z);
                for (var i = 1; i < at.Length; i++) k.Strut("stripe", On(i - 1), On(i), 0.012, 0.012);
                for (var i = 1; i < at.Length; i++)
                    k.Quad("stripe", On(i - 1).AtZ(z - 0.03), On(i).AtZ(z - 0.03), On(i).AtZ(z + 0.03), On(i - 1).AtZ(z + 0.03), V(0, 1, 0));
                k.Box("chrome", 0.07, 0.014, 0.075, 0.03, h - 0.055, z);
            }
        }

        /// One of its four legs, which cross in pairs.
        public static void Leg(Kit k) => k.Put("chrome", Solid.Box(0.028, 0.028, LEG));
    }
}
