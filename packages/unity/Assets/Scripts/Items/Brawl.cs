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
    /// As `render/brawlKit.ts`.
    public static class Brawl
    {
        /// What a bar fight is fought with (sim `driver/pile.ts`): the trophy fish off the wall, a folding chair, a traffic
        /// cone; the hats that end up on the wrong heads; and the shoe somebody loses. Held things stand on the end they
        /// are held by.
        public static BufferGeometry Ball(double r, double sx, double sy, double sz) => new SphereGeometry(r, 16, 12).Scale(sx, sy, sz);

        public const double H = Math.PI / 2;

        public static readonly Table<Func<Group>> BRAWL_HOLDS = new Table<Func<Group>>
        {
            ["bigFish"] = () =>
            {
                var k = new PartKit()
                    .Add(Paint(0x6f93a6, 0.35), Ball(0.1, 0.55, 2.5, 1), (0, 0.34, 0))
                    .Add(Paint(0xe8e4d4, 0.35), Ball(0.09, 0.56, 2.35, 0.9), (0, 0.345, 0.026))
                    // Tail, back fin, belly fin.
                    .Add(Paint(0x4b6d80), new ConeGeometry(0.085, 0.13, 4).Scale(0.2, 1, 1), (0, 0.045, 0))
                    .Add(Paint(0x4b6d80), new ConeGeometry(0.06, 0.13, 4).Scale(0.2, 1, 1), (0, 0.36, -0.115), (-0.7, 0, 0))
                    .Add(Paint(0x4b6d80), new ConeGeometry(0.04, 0.08, 4).Scale(0.2, 1, 1), (0, 0.27, 0.105), (2.4, 0, 0))
                    .Add(Paint(0xb0665c), new TorusGeometry(0.02, 0.008, 6, 12), (0, 0.588, 0.008), (H, 0, 0));
                foreach (var x in new[] { -1, 1 })
                    k.Add(Paint(0xffffff, 0.3), Ball(0.021, 1, 1, 1), (x * 0.043, 0.5, 0)).Add(Paint(0x111111, 0.4), Ball(0.012, 1, 1, 1), (x * 0.058, 0.505, 0.004));
                return k.Build("hold:bigFish");
            },
            ["foldingChair"] = () =>
            {
                var k = new PartKit();
                foreach (var x in new[] { -0.17, 0.17 })
                    foreach (var z in new[] { 0.0, 0.045 })
                        k.Tube(0x9aa3ad, (0.013, 0.013, 0.78), (x, 0.38, z), (0, 0, 0), 8);
                return k
                    .Box(0xb5452f, (0.35, 0.3, 0.028), (0, 0.4, 0.03))
                    .Box(0xb5452f, (0.35, 0.17, 0.028), (0, 0.68, 0))
                    .Tube(0x9aa3ad, (0.016, 0.016, 0.36), (0, 0.03, 0.02), (0, 0, H), 8)
                    .Build("hold:foldingChair");
            },
            /// By the tip, the foot of it swung at people.
            ["trafficCone"] = () =>
                new PartKit()
                    .Tube(0xf0641e, (0.13, 0.026, 0.5), (0, 0.25, 0), (0, 0, 0), 18)
                    .Tube(0xf4f2ea, (0.112, 0.09, 0.1), (0, 0.36, 0), (0, 0, 0), 18)
                    .Box(0xd8541a, (0.3, 0.035, 0.3), (0, 0.51, 0))
                    .Build("hold:trafficCone"),
            /// Only ever lying on the floor.
            ["lostShoe"] = () =>
                new PartKit()
                    .Box(0xf0eee6, (0.085, 0.022, 0.22), (0, 0.011, 0))
                    .Add(Paint(0x26262a), Ball(0.05, 0.82, 0.8, 1.15), (0, 0.03, 0.055))
                    .Tube(0x26262a, (0.036, 0.042, 0.07), (0, 0.055, -0.055), (0, 0, 0), 12)
                    .Tube(0x0c0c0e, (0.029, 0.029, 0.004), (0, 0.0905, -0.055), (0, 0, 0), 12)
                    .Box(0xf4f2ea, (0.05, 0.006, 0.05), (0, 0.071, 0.02), (0.5, 0, 0))
                    .Build("hold:lostShoe"),
        };

        /// Tipped like every other hat, and the height its edge sits at.
        public static readonly double TIP = -Math.Atan(HatLine.EDGE_DROP);
        public static readonly double EDGE = HatLine.EDGE_Y + HatLine.BAND_MID - HatLine.EDGE_DROP * HatLine.EDGE_Z;
        public static BufferGeometry Dome() => new SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, H);
        public static BufferGeometry On(BufferGeometry geo, double h, double room = 0.008) => geo.Scale(Outfits.HAT.w + room, h, Outfits.HAT.d + room);

        public static readonly Table<Worn> BRAWL_WEARS = new Table<Worn>
        {
            /// Fishing hat: a soft brim that hangs, and a lure in the band.
            ["hat:bucket"] = new Worn
            {
                on = "head",
                make = _ =>
                    new PartKit()
                        .Add(Paint(0x8a8a5a), On(Dome(), 0.125), (0, EDGE, Outfits.HAT.z), (TIP, 0, 0))
                        .Add(Paint(0x7a7a4c), On(new CylinderGeometry(1.0, 1.42, 1, 24, 1, true), 0.05), (0, EDGE - 0.018, Outfits.HAT.z), (TIP, 0, 0))
                        .Add(Paint(0x5a5a36), On(new CylinderGeometry(1, 1.02, 1, 24, 1, true), 0.024, 0.012), (0, EDGE + 0.016, Outfits.HAT.z), (TIP, 0, 0))
                        .Add(Paint(0xe04a2a, 0.3), Ball(0.014, 0.8, 1.8, 0.8), (0.09, EDGE + 0.03, Outfits.HAT.z + 0.09))
                        .Build("wear:hat:bucket"),
            },
            /// A paper party hat.
            ["hat:party"] = new Worn
            {
                on = "head",
                make = _ =>
                    new PartKit()
                        .Tube(0x3aa0d8, (0.004, 0.075, 0.2), (0, Outfits.HAT.top + 0.06, Outfits.HAT.z), (TIP, 0, 0), 20)
                        .Tube(0xf4d23a, (0.033, 0.045, 0.03), (0, Outfits.HAT.top + 0.055, Outfits.HAT.z), (TIP, 0, 0), 20)
                        .Add(Paint(0xf05a8a), Ball(0.022, 1, 1, 1), (0, Outfits.HAT.top + 0.165, Outfits.HAT.z - 0.105 * HatLine.EDGE_DROP))
                        .Build("wear:hat:party"),
            },
            /// A road worker's hard hat.
            ["hat:hard"] = new Worn
            {
                on = "head",
                make = _ =>
                    new PartKit()
                        .Add(Paint(0xf2c21a, 0.3), On(Dome(), 0.135, 0.014), (0, EDGE, Outfits.HAT.z), (TIP, 0, 0))
                        .Add(Paint(0xf2c21a, 0.3), On(new CylinderGeometry(1.08, 1.12, 1, 24), 0.012, 0.014), (0, EDGE, Outfits.HAT.z + 0.012), (TIP, 0, 0))
                        .Add(Paint(0xd8a812, 0.3), new BoxGeometry(0.03, 0.02, 0.2), (0, EDGE + 0.128, Outfits.HAT.z - 0.01), (TIP, 0, 0))
                        .Build("wear:hat:hard"),
            },
            /// The cone was a hat all along.
            ["coneHat"] = new Worn
            {
                on = "head",
                make = _ =>
                    new PartKit()
                        .Tube(0xf0641e, (0.026, 0.14, 0.44), (0, EDGE + 0.22, Outfits.HAT.z), (TIP, 0, 0), 20)
                        .Tube(0xf4f2ea, (0.089, 0.112, 0.09), (0, EDGE + 0.16, Outfits.HAT.z + 0.06 * HatLine.EDGE_DROP), (TIP, 0, 0), 20)
                        .Box(0xd8541a, (0.34, 0.03, 0.34), (0, EDGE, Outfits.HAT.z), (TIP, 0, 0))
                        .Build("wear:coneHat"),
            },
        };

        /// Whatever sits on the hair and presses it flat.
        public static bool PRESSES(string k) =>
            k == "headlamp" || k == "hat:bucket" || k == "hat:hard" || k == "coneHat" || k == "partyHat";

        /// Things that stand on end in a hand lie on the floor: how far up the middle of them is then.
        public static readonly Table<double> LIES = new Table<double> { ["bigFish"] = 0.055, ["foldingChair"] = 0.03, ["trafficCone"] = 0.13 };
    }
}
