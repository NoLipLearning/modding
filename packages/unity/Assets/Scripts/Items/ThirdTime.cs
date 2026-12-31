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

    /// As `render/thirdTimeKit.ts`.
    public static class ThirdTime
    {
        /// The small things to fetch in "Third Time Today": his napkins, his bag and a blanket.
        public const double H = Math.PI / 2;
        public const int WOOL = 0x4d5c74;
        public const int EDGE = 0xc9bfa4;

        /// The same blanket round somebody's shoulders, open at the front. In the spine's space.
        public static Group Blanket(BodyFit fit)
        {
            var k = new PartKit();
            double GAP = 1.5;
            /// One band of cloth, with folds that get deeper the lower it hangs.
            BufferGeometry Wrap(double top, double low, double h, double mid)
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
            k.Add(cloth, Swell(fit, Wrap(0.42, 0.46, 0.5, 0.2), 0.03, 0.12), (0, 0, 0));
            k.Add(cloth, Swell(fit, Wrap(0.34, 0.42, 0.13, 0.515), 0.03, 0.12), (0, 0, 0));
            k.Add(cloth, Swell(fit, Wrap(0.13, 0.34, 0.08, 0.62), 0.03, 0.12), (0, 0, 0));
            k.Add(hem, Swell(fit, Wrap(0.462, 0.464, 0.035, -0.04), 0.032, 0.12), (0, 0, 0));
            double back = Shove(fit, Patch(0, 0.5, -0.14, 0.2, 0.05), (0, 0, -1), 0.02);
            k.Tube(EDGE, (0.035, 0.035, 0.24), (0, 0.65, -0.13 - back), (0, 0, H), 10);
            return k.Build("wear:blanket");
        }

        public static readonly Table<Worn> THIRD_TIME_WEARS = new Table<Worn>
        {
            ["blanket"] = new Worn
            {
                on = "spine",
                make = Blanket,
            },
        };
    }
}
