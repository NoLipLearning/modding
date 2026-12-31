using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.PartKits;

namespace PaidLeave.Town
{
    using Side = PaidLeave.Three.Side;
    public static partial class ThirdTimeKit
    {
        /// The small things to fetch in "Third Time Today": his napkins, his bag and a blanket.
        internal static readonly double H = Math.PI / 2;
        internal static readonly double WOOL = 0x4d5c74;
        internal static readonly double FOLD = 0x44526a;
        internal static readonly double EDGE = 0xc9bfa4;
        /// Paper napkins with the same number written on each, fanned out on the floor.
        internal static Group WrittenNapkins()
        {
            var k = new PartKit();
            for (var i = 0; i < 5; i++)
            {
                double a = i * 0.55 - 0.9;
                var (x, z) = ((i - 2) * 0.13, Math.Cos(i * 1.9) * 0.13);
                double y = 0.008 + i * 0.006;
                k.Box(0xfaf8f2, (0.17, 0.005, 0.17), (x, y, z), (0, a, 0));
                k.Box(0xb9b3a2, (0.186, 0.003, 0.186), (x, y - 0.003, z), (0, a, 0));
                // Three rows of pen, each a few short strokes.
                for (var r = 0; r < 3; r++)
                {
                    for (var s = 0; s < 4; s++)
                    {
                        var p = new Vector3(-0.05 + s * 0.033, 0.0035, -0.045 + r * 0.045);
                        p.ApplyAxisAngle(new Vector3(0, 1, 0), a);
                        k.Box(0x27408a, (0.02, 0.002, 0.009), (x + p.x, y + p.y, z + p.z), (0, a, 0));
                    }
                }
            }
            return k.Build("set:writtenNapkins");
        }
        /// His blue backpack, standing on the ground.
        internal static Group PackDown()
        {
            var k = new PartKit();
            var (hex, dark) = ((double)0x2c4a7a, (double)0x1a2c4c);
            k.Box(hex, (0.36, 0.4, 0.2), (0, 0.2, 0));
            k.Tube(hex, (0.18, 0.18, 0.2), (0, 0.38, 0), (H, 0, 0), 12);
            k.Box(dark, (0.28, 0.17, 0.05), (0, 0.12, 0.11));
            k.Box(dark, (0.29, 0.02, 0.055), (0, 0.215, 0.11));
            k.Box(dark, (0.05, 0.02, 0.24), (-0.24, 0.012, 0.02), (0, 0.4, 0));
            k.Box(dark, (0.08, 0.03, 0.03), (0, 0.57, 0));
            return k.Build("set:packDown");
        }
        /// A blue wool blanket, folded, with its tag still on.
        internal static Group FoldedBlanket()
        {
            var k = new PartKit();
            for (var i = 0; i < 4; i++)
            {
                k.Box(i % 2 != 0 ? FOLD : WOOL, (0.44 - i * 0.008, 0.032, 0.32), (0, 0.018 + i * 0.034, 0));
                k.Tube(i % 2 != 0 ? FOLD : WOOL, (0.016, 0.016, 0.32), (0.22 - i * 0.004, 0.018 + i * 0.034, 0), (H, 0, 0), 8);
            }
            k.Box(EDGE, (0.05, 0.004, 0.32), (-0.14, 0.138, 0));
            k.Box(0xf4f1e8, (0.05, 0.003, 0.08), (0.1, 0.139, 0.17), (0.5, 0.2, 0));
            return k.Build("set:foldedBlanket");
        }
        /// The same blanket round somebody's shoulders, open at the front. In the spine's space.
        internal static Group Blanket(BodyFit fit)
        {
            var k = new PartKit();
            double GAP = 1.5;
            // One band of cloth, with folds that get deeper the lower it hangs.
            CylinderGeometry MakeWrap(double top, double low, double h, double mid)
            {
                var g = new CylinderGeometry(top, low, h, 44, 8, true, GAP / 2, Math.PI * 2 - GAP);
                g.Scale(1.12, 1, 0.9).Translate(0, mid, 0);
                var p = g.attributes["position"];
                for (var i = 0; i < p.count; i++)
                {
                    double deep = Math.Max(0, Math.Min(1, (0.45 - p.GetY(i)) / 0.5)) * 0.055;
                    double f = 1 + deep * Math.Sin(Math.Atan2(p.GetX(i), p.GetZ(i)) * 9);
                    p.SetXYZ(i, p.GetX(i) * f, p.GetY(i), p.GetZ(i) * f);
                }
                g.ComputeVertexNormals();
                return g;
            }
            var cloth = Paint(WOOL);
            cloth.side = Side.Double;
            var hem = Paint(EDGE);
            hem.side = Side.Double;
            k.Add(cloth, Swell(fit, MakeWrap(0.42, 0.46, 0.5, 0.2), 0.03, 0.12), (0, 0, 0));
            k.Add(cloth, Swell(fit, MakeWrap(0.34, 0.42, 0.13, 0.515), 0.03, 0.12), (0, 0, 0));
            k.Add(cloth, Swell(fit, MakeWrap(0.13, 0.34, 0.08, 0.62), 0.03, 0.12), (0, 0, 0));
            k.Add(hem, Swell(fit, MakeWrap(0.462, 0.464, 0.035, -0.04), 0.032, 0.12), (0, 0, 0));
            double back = Shove(fit, Patch(0, 0.5, -0.14, 0.2, 0.05), (0, 0, -1), 0.02);
            k.Tube(EDGE, (0.035, 0.035, 0.24), (0, 0.65, -0.13 - back), (0, 0, H), 10);
            return k.Build("wear:blanket");
        }
        public static readonly Table<Func<Group>> THIRD_TIME_PIECES = new Table<Func<Group>> { ["writtenNapkins"] = WrittenNapkins, ["packDown"] = PackDown, ["foldedBlanket"] = FoldedBlanket };
        public static readonly THIRDTIMEWEARS THIRD_TIME_WEARS = new THIRDTIMEWEARS { blanket = new ThirdTimeKitBlanket { on = "spine", make = Blanket } };
    }

    public sealed class ThirdTimeKitBlanket
    {
        public string on;
        public Func<BodyFit, Group> make;
    }

    public sealed class THIRDTIMEWEARS
    {
        public ThirdTimeKitBlanket blanket;
    }

}
