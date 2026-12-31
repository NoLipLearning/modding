using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    public static partial class PondKit
    {
        /// The man by the pond (person in crisis): a park bench at his back, and a closed work box cutter.
        internal static readonly double WOOD = 0x7a5a3a;
        internal static readonly double IRON = 0x2a2c30;
        /// Lying along +x, shut.
        internal static PartKit Cutter() => new PartKit().Box(0xc8882a, (0.14, 0.018, 0.03), (0.02, 0.01, 0)).Box(0x3a3d44, (0.03, 0.02, 0.026),
            (0.095, 0.01, 0)).Box(0x3a3d44, (0.03, 0.006, 0.012), (0.03, 0.021, 0));
        public static readonly Table<Func<Table<object>, SetView>> POND_PIECES = new Table<Func<Table<object>, SetView>> { ["parkBench"] = _ =>
            {
                var k = new PartKit();
                for (var i = 0; i < 3; i++)
                    k.Box(WOOD, (1.6, 0.035, 0.12), (0, 0.44, -0.14 + i * 0.14));
                for (var i = 0; i < 2; i++)
                    k.Box(WOOD, (1.6, 0.12, 0.03), (0, 0.6 + i * 0.16, -0.25), (-0.14, 0, 0));
                foreach (var s in new List<double> { -1, 1 })
                {
                    k.Box(IRON, (0.05, 0.44, 0.05), (s * 0.66, 0.22, 0.12));
                    k.Box(IRON, (0.05, 0.84, 0.05), (s * 0.66, 0.42, -0.22), (-0.08, 0, 0));
                    k.Box(IRON, (0.05, 0.04, 0.4), (s * 0.66, 0.41, -0.04));
                }
                return k.Build("set:parkBench");
            }, ["boxCutterDown"] = _ => Cutter().Build("set:boxCutterDown") };
        public static Group BoxCutter()
        {
            var g = Cutter().Build("hold:boxCutter");
            // A little over life size: his hands are too.
            g.scale.SetScalar(1.7);
            return g;
        }
    }
}
