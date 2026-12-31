using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.WorkTrucks;

namespace PaidLeave.Town
{
    public static partial class StreetBuilt
    {
        /// Street props built here because the Blender ones did not hold together: a slide with floating rungs, a gas
        /// cage without gas, a bathtub without a hollow, a stop sign without the word. Same sizes, same way round.
        internal static readonly double BLUE = 0x2467c4;
        internal static readonly double YELLOW = 0xf0b81c;
        internal static readonly double STEEL = 0xb9c0c8;
        internal static readonly double DARK = 0x3a3f4a;
        internal static readonly double WHITE = 0xf2efe6;
        internal static Group Slide()
        {
            var t = new Truck();
            // A deck on four legs that reach it, with rails.
            t.Box(YELLOW, 0.62, 0.06, 0.6, -0.95, 1.5, 0);
            foreach (var s in new List<double> { -1, 1 })
            {
                foreach (var x in new List<double> { -1.22, -0.68 })
                    t.Span(BLUE, (x - 0.03, x + 0.03), (0, x < -1 ? 2.05 : 1.95), (s * 0.27 - 0.03, s * 0.27 + 0.03));
                t.Bar(BLUE, V(-1.22, 2.03, s * 0.27), V(-0.68, 1.93, s * 0.27), 0.05);
                t.Bar(BLUE, V(-1.22, 1.78, s * 0.27), V(-0.68, 1.76, s * 0.27), 0.035);
                // The ladder leans on the deck.
                t.Bar(BLUE, V(-1.5, 0, s * 0.22), V(-1.25, 1.52, s * 0.22), 0.05);
                // Sides of the chute, with the flat bit at the end that never helps.
                t.Bar(YELLOW, V(-0.66, 1.57, s * 0.25), V(0.72, 0.36, s * 0.25), 0.04, 0.16);
                t.Bar(YELLOW, V(0.7, 0.37, s * 0.25), V(1.05, 0.3, s * 0.25), 0.04, 0.16);
                t.Bar(BLUE, V(0.7, 0, s * 0.2), V(0.7, 0.3, s * 0.2), 0.05);
            }
            for (var i = 1; i < 6; i++)
                t.Box(BLUE, 0.05, 0.04, 0.44, -1.5 + (0.25 * i * 0.26) / 1.52, i * 0.26, 0);
            t.Bar(YELLOW, V(-0.68, 1.51, 0), V(0.72, 0.3, 0), 0.5, 0.04);
            t.Bar(YELLOW, V(0.7, 0.3, 0), V(1.05, 0.24, 0), 0.5, 0.04);
            return t.Build("prop:slide");
        }
        internal static Group PropaneCage()
        {
            var t = new Truck();
            t.Box(DARK, 1.2, 0.06, 0.7, 0, 0.05, 0);
            t.Box(DARK, 1.2, 0.04, 0.66, 0, 0.7, 0);
            t.Box(DARK, 1.22, 0.06, 0.72, 0, 1.37, 0);
            t.Box(DARK, 1.2, 1.34, 0.04, 0, 0.7, -0.33);
            foreach (var x in new List<double> { -0.58, 0, 0.58 })
                t.Box(DARK, 0.05, 1.34, 0.05, x, 0.7, 0.33);
            // Wire on the front and the sides, tanks behind it on two shelves.
            for (var i = 1; i < 12; i++)
            {
                if (i != 6)
                    t.Box(STEEL, 0.012, 1.3, 0.012, -0.6 + i * 0.1, 0.7, 0.335);
            }
            foreach (var y in new List<double> { 0.25, 0.47, 0.92, 1.15 })
                t.Box(STEEL, 1.16, 0.012, 0.012, 0, y, 0.335);
            foreach (var s in new List<double> { -1, 1 })
            {
                for (var i = 1; i < 6; i++)
                    t.Box(STEEL, 0.012, 1.3, 0.012, s * 0.59, 0.7, -0.33 + i * 0.11);
                foreach (var y in new List<double> { 0.25, 0.47, 0.92, 1.15 })
                    t.Box(STEEL, 0.012, 0.012, 0.64, s * 0.59, y, 0);
            }
            foreach (var x in new List<double> { -0.38, 0, 0.38 })
            {
                foreach (var y in new List<double> { 0.08, 0.72 })
                {
                    if (x == 0.38 && y > 0.5)
                        continue;
                    t.Rod(WHITE, 0.16, 0.32, x, y + 0.18, 0, 0, 0, 12);
                    t.Shape(WHITE, new CylinderGeometry(0.08, 0.16, 0.07, 12), x, y + 0.375, 0);
                    t.Rod(STEEL, 0.085, 0.08, x, y + 0.45, 0, 0, 0, 10);
                }
            }
            t.Box(YELLOW, 0.05, 0.12, 0.04, 0.06, 0.72, 0.37);
            t.Box(0xc81e1e, 0.5, 0.2, 0.02, -0.29, 1.22, 0.35);
            t.Sign("PROPANE", WHITE, 0.46, 0.15, -0.29, 1.22, 0.365, 1);
            return t.Build("prop:propane_cage");
        }
        internal static Group Bathtub()
        {
            var t = new Truck();
            var (hx, hz, top) = (0.8, 0.375, 0.55);
            double wall = 0.07;
            t.Span(WHITE, (-hx + 0.08, hx - 0.08), (0.02, 0.14), (-hz + 0.05, hz - 0.05));
            foreach (var s in new List<double> { -1, 1 })
            {
                t.Box(WHITE, hx * 2 - 0.04, top - 0.08, wall, 0, 0.3, s * (hz - 0.07), s * 0.08);
                t.Box(WHITE, wall, top - 0.08, hz * 2 - 0.1, s * (hx - 0.07), 0.3, 0, 0, 0, -s * 0.12);
                // The rolled edge.
                t.Box(WHITE, hx * 2, 0.05, 0.1, 0, top - 0.01, s * (hz - 0.05));
                t.Box(WHITE, 0.1, 0.05, hz * 2 - 0.2, s * (hx - 0.05), top - 0.01, 0);
                foreach (var x in new List<double> { -0.6, 0.6 })
                    t.Box(STEEL, 0.08, 0.08, 0.08, x, 0.04, s * 0.26);
            }
            t.Box(0x63b4d8, hx * 2 - 0.2, 0.02, hz * 2 - 0.18, 0, 0.42, 0);
            // Tap and two handles, on the edge.
            t.Box(STEEL, 0.05, 0.16, 0.05, 0.74, 0.62, 0);
            t.Box(STEEL, 0.18, 0.045, 0.05, 0.67, 0.69, 0);
            foreach (var s in new List<double> { -1, 1 })
                t.Box(STEEL, 0.05, 0.07, 0.07, 0.74, 0.58, s * 0.13);
            return t.Build("prop:bathtub");
        }
        internal static Group StopSign()
        {
            var t = new Truck();
            double eighth = Math.PI / 8;
            double quarter = Math.PI / 2;
            t.Rod(STEEL, 0.04, 2.3, 0, 1.15, 0);
            t.Shape(WHITE, new CylinderGeometry(0.4, 0.4, 0.03, 8, 1, false, eighth), 0, 2.3, 0.05, quarter);
            t.Shape(0xc01818, new CylinderGeometry(0.37, 0.37, 0.03, 8, 1, false, eighth), 0, 2.3, 0.06, quarter);
            t.Shape(STEEL, new CylinderGeometry(0.39, 0.39, 0.01, 8, 1, false, eighth), 0, 2.3, 0.032, quarter);
            t.Sign("STOP", WHITE, 0.62, 0.3, 0, 2.3, 0.082, 1);
            return t.Build("prop:stop_sign");
        }
        /// Whole props built in code, by the name the level files call them.
        public static readonly Table<Func<Group>> BUILT = new Table<Func<Group>> { ["slide"] = Slide, ["propane_cage"] = PropaneCage, ["bathtub"] = Bathtub, ["stop_sign"] = StopSign }
        .Merge(WORK_TRUCKS);
        /// What a Blender prop was missing.
        public static readonly Table<Func<Group>> EXTRAS = new Table<Func<Group>> { ["shopping_cart"] = () =>
            {
                var t = new Truck();
                foreach (var s in new List<double> { -1, 1 })
                    t.Bar(STEEL, V(s * 0.28, 0.93, -0.4), V(s * 0.28, 1.06, -0.55), 0.03);
                return t.Build("cartArms");
            } };
    }
}
