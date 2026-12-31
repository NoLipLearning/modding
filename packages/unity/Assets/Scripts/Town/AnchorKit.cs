using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.PartKits;

namespace PaidLeave.Town
{
    public static partial class AnchorKit
    {
        /// The wedding at The Anchor: a coat rack he has already married to somebody, two coasters and a basket
        /// of wings, the wall of regulars, and the game nobody will let the patron watch. Pieces stand at the
        /// origin facing +z; the ones for a table or a wall are lifted with `off.y`.
        internal static readonly double H = Math.PI / 2;
        internal static readonly double WOOD = 0x3a2418;
        internal static readonly double NAPKIN = 0xf4f0e6;
        public static readonly Table<Func<Table<object>, SetView>> ANCHOR_PIECES = new Table<Func<Table<object>, SetView>> {
            // A coat stand in a brown coat, with a bar napkin for a veil.
            ["coatRack"] = _ =>
            {
                var k = new PartKit().Tube(WOOD, (0.035, 0.045, 1.72), (0, 0.88, 0)).Tube(WOOD, (0.05, 0.05, 0.05), (0, 1.76, 0));
                for (var i = 0; i < 4; i++)
                {
                    double a = i * H + 0.4;
                    k.Box(WOOD, (0.05, 0.05, 0.34), (Math.Sin(a) * 0.15, 0.05, Math.Cos(a) * 0.15), (0.12, a, 0));
                    k.Box(WOOD, (0.03, 0.03, 0.2), (Math.Sin(a) * 0.1, 1.6, Math.Cos(a) * 0.1), (-0.6, a, 0));
                }
                double COAT = 0x8a6238;
                k.Tube(COAT, (0.13, 0.25, 0.86), (0, 1.1, 0.02), (0, 0, 0), 12).Tube(COAT, (0.05, 0.13, 0.1), (0, 1.56, 0.02), (0, 0, 0), 12).Tube(COAT,
                    (0.065, 0.055, 0.62), (0.25, 1.18, 0.02), (0, 0, 0.16)).Tube(COAT, (0.065, 0.055, 0.62), (-0.25, 1.18, 0.02), (0, 0, -0.16)).Box(0x5e4022, (0.02, 0.84, 0.02),
                    (0, 1.1, 0.24), (-0.14, 0, 0));
                // The veil: one napkin over the knob, hanging down at the sides and back.
                k.Box(NAPKIN, (0.24, 0.012, 0.24), (0, 1.795, 0), (0, 0.3, 0));
                for (var i = 0; i < 3; i++)
                {
                    double a = 0.3 + (i + 1) * H;
                    k.Box(NAPKIN, (0.24, 0.16, 0.012), (Math.Sin(a) * 0.135, 1.72, Math.Cos(a) * 0.135), (-0.18, a, 0));
                }
                return k.Build("set:coatRack");
            },
            // For a table top: a coaster in front of each of them, and half a basket of wings.
            ["weddingTable"] = _ =>
            {
                var k = new PartKit();
                foreach (var s in new List<double> { -1, 1 })
                {
                    k.Tube(0xe8dcc0, (0.055, 0.055, 0.008), (s * 0.34, 0.004, 0.1), (0, 0, 0), 14);
                    k.Tube(0x9a2c28, (0.032, 0.032, 0.01), (s * 0.34, 0.005, 0.1), (0, 0, 0), 12);
                }
                k.Tube(0xb8342a, (0.13, 0.1, 0.05), (-0.1, 0.025, -0.06), (0, 0, 0), 14);
                for (var i = 0; i < 6; i++)
                {
                    double a = i * 1.05;
                    k.Tube(0xc06a22, (0.018, 0.028, 0.085), (-0.1 + Math.Cos(a) * 0.055, 0.06, -0.06 + Math.Sin(a) * 0.055), (1.2, a, 0), 8);
                }
                for (var i = 0; i < 3; i++)
                    k.Tube(NAPKIN, (0.008, 0.011, 0.07), (0.1 + i * 0.05, 0.01, -0.08 + i * 0.03), (H, i * 1.3, 0), 6);
                return k.Build("set:weddingTable");
            },
            // Twenty years of regulars, for a wall: a dozen small frames hung by someone in a hurry.
            ["regularsWall"] = _ =>
            {
                var k = new PartKit();
                var skins = new List<double> { 0xd9a07a, 0x9a6a48 };
                for (var i = 0; i < 12; i++)
                {
                    double x = -0.78 + (i % 4) * 0.52;
                    double y = 0.17 + Math.Floor((double)i / 4) * 0.36;
                    double tilt = Math.Sin(i * 4.7) * 0.07;
                    k.Box(0x20140d, (0.4, 0.3, 0.02), (x, y, 0.01), (0, 0, tilt));
                    k.Box(0xd8ceb4, (0.34, 0.24, 0.022), (x, y, 0.012), (0, 0, tilt));
                    // Two or three heads in each, never quite in the middle.
                    for (var j = 0; j < 2 + (i % 2); j++)
                    {
                        double hx = x - 0.09 + j * 0.085 + 0.02 * Math.Sin(i * 3 + j);
                        double hy = y + 0.015 + 0.02 * Math.Sin(i + j * 2);
                        k.Box(0x3a4a66, (0.07, 0.08, 0.006), (hx, hy - 0.07, 0.025));
                        k.Tube(skins[(i + j) % 2], (0.029, 0.029, 0.008), (hx, hy, 0.026), (H, 0, 0), 10);
                    }
                }
                return k.Build("set:regularsWall");
            },
            // The game, on a bracket: hang it with its bottom at `off.y`.
            ["barTv"] = _ =>
            {
                var group = new PartKit().Box(0x14161a, (1.24, 0.74, 0.07), (0, 0.37, 0.12)).Box(0x2a2d33, (0.2, 0.2, 0.09), (0, 0.4, 0.045)).Add(Shine(0x2f8a45, 0.9),
                    new BoxGeometry(1.16, 0.66, 0.01), (0, 0.37, 0.156)).Add(Shine(0xf0f4ff, 0.9), new BoxGeometry(0.012, 0.52, 0.004), (-0.1, 0.34, 0.163)).Add(Shine(0xf0f4ff, 0.9),
                    new BoxGeometry(0.34, 0.07, 0.004), (-0.36, 0.63, 0.163)).Build("set:barTv", false);
                var players = new PartKit();
                for (var i = 0; i < 10; i++)
                    players.Add(Shine(i % 2 != 0 ? 0xe8e8f0 : 0xd84a3a, 1), new BoxGeometry(0.028, 0.045, 0.004), (-0.4 + ((i * 0.37) % 0.8), 0.14 + ((i * 0.23) % 0.42), 0.164));
                var team = players.Build("set:barTv:team", false);
                group.Add(team);
                return new SetView { group = group, update = (_set, _since, t) =>
                    {
                        team.position.x = 0.1 * Math.Sin(t * 0.7);
                        team.position.y = 0.03 * Math.Sin(t * 1.9);
                    } };
            } };
        /// A bar napkin tucked into his collar, front and centre, so it reads as a minister's. In the chest's space.
        public static Group NapkinCollar(BodyFit fit)
        {
            (double, double, double) at = (0.01, BodyFits.NECK - 0.12, 0.19);
            return new PartKit().Add(Paint(NAPKIN), Strap(fit, (0.17, 0.2, 0.014), at, (-0.1, 0, 0.07)), (0, 0, 0)).Add(Paint(0xd8d2c2),
                Strap(fit, (0.02, 0.2, 0.018), at, (-0.1, 0, 0.07)), (0, 0, 0)).Build("wear:napkinCollar");
        }
    }

    public sealed class AnchorKitThing
    {
        public double spineY;
        public double neckY;
        public double shoulderX;
        public double shoulderY;
        public double upperArm;
        public double foreArm;
        public double hipX;
        public double hipY;
        public double thigh;
        public double shin;
        public double footZ;
        /// Head centre above the neck joint.
        public double headY;
    }

}
