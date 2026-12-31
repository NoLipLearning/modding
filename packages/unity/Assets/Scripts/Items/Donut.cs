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
    /// As `render/donutKit.ts`.
    public static class Donut
    {
        /// The hat, standing on its rim: striped cardboard, a pompom, and the elastic that went.
        public static PartKit Hat(PartKit k, double y = 0, double z = 0)
        {
            PartKit At(double r1, double r2, double h, double up, double c) => k.Tube(c, (r1, r2, h), (0, y + up, z), (0, 0, 0), 18);
            // Every band ends where the next begins, so the cone is one cone.
            double Wide(double up) => 0.105 * (1 - up / 0.3);
            var bands = new[] { 0xff5fa8, 0xffe45c, 0x38b6e0, 0xff5fa8, 0xffe45c };
            for (var i = 0; i < bands.Length; i++)
            {
                var c = bands[i];
                At(Wide((i + 1) * 0.05), Wide(i * 0.05), 0.05, i * 0.05 + 0.025, c);
            }
            k.Add(Paint(0xffffff), new IcosahedronGeometry(0.034, 1), (0, y + 0.262, z));
            return k;
        }

        public static readonly Table<Worn> DONUT_WEARS = new Table<Worn>
        {
            ["partyHat"] = new Worn
            {
                on = "head",
                make = _ =>
                    Hat(new PartKit(), HatLine.EDGE_Y + HatLine.BAND_MID - HatLine.EDGE_DROP * HatLine.EDGE_Z + 0.06, Outfits.HAT.z).Build("wear:partyHat"),
            },
        };
    }
}
