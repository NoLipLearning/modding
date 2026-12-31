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
using Js = PaidLeave.Town.Js;

namespace PaidLeave.Items
{
    /// As `render/setOddball.ts`.
    public static class Oddball
    {
        /// Props for the oddball and story calls: the bake sale, the evidence slot, the pier, the motel, the
        /// flamingos, the wedding by the pond, the film set, unit thirteen. Each stands on the ground at the
        /// origin facing +z; things for a table top are lifted with `off.y`.
        public const double H = Math.PI / 2;
        public const int DARK = 0x24262c;
        public const int PAPER = 0xf2eee2;

        /// For a hand, resting on its base at the origin.
        public static readonly Table<Func<Group>> ODDBALL_HOLDS = new Table<Func<Group>>
        {
            ["mic"] = () =>
                new PartKit()
                    .Tube(DARK, (0.026, 0.02, 0.17), (0, 0.085, 0))
                    .Add(Paint(0xb8bcc8, 0.3), new SphereGeometry(0.038, 10, 8), (0, 0.195, 0))
                    .Build("hold:mic"),
            ["cookie"] = () =>
                new PartKit()
                    .Tube(0xb87a3a, (0.07, 0.07, 0.022), (0, 0.07, 0), (H, 0, 0), 14)
                    .Box(0x3a2010, (0.018, 0.018, 0.026), (0.02, 0.09, 0))
                    .Box(0x3a2010, (0.018, 0.018, 0.026), (-0.025, 0.06, 0))
                    .Box(0x3a2010, (0.018, 0.018, 0.026), (0.015, 0.045, 0))
                    .Build("hold:cookie"),
            /// A bag's worth of evidence, with a bite out of it.
            ["peach"] = () =>
                new PartKit()
                    .Add(Paint(0xf0924a, 0.2), new IcosahedronGeometry(0.055, 1), (0, 0.055, 0))
                    .Add(Paint(0xf6d08a, 0.2), new IcosahedronGeometry(0.03, 1), (0.035, 0.07, 0.02))
                    .Build("hold:peach"),
            /// The cup he brought from home. It is a bowl.
            ["hugeMug"] = () =>
                new PartKit()
                    .Tube(0xe8e2d0, (0.12, 0.1, 0.19), (0, 0.095, 0), null, 16)
                    .Tube(0x3a2010, (0.108, 0.108, 0.006), (0, 0.189, 0), null, 16)
                    .Box(0xe8e2d0, (0.09, 0.024, 0.03), (0.15, 0.165, 0))
                    .Box(0xe8e2d0, (0.09, 0.024, 0.03), (0.15, 0.025, 0))
                    .Tube(0xe8e2d0, (0.017, 0.017, 0.164), (0.19, 0.095, 0), null, 10)
                    .Build("hold:hugeMug"),
            ["laundryBag"] = () =>
                new PartKit()
                    .Add(Paint(0x4a78a8), new SphereGeometry(0.24, 10, 8).Scale(1, 1.15, 0.85), (0, 0.27, 0))
                    .Tube(0x4a78a8, (0.09, 0.05, 0.1), (0, 0.57, 0))
                    .Box(PAPER, (0.16, 0.08, 0.01), (0, 0.28, 0.205))
                    .Box(0x3f8a48, (0.1, 0.06, 0.05), (0.03, 0.62, 0.02), (0, 0.3, 0.4))
                    .Build("hold:laundryBag"),
        };

        /// Worn round the neck: Dutch's brace, for a back that is broken on paper.
        /// A foam collar, in the neck's space: a stiff ring that sits on whatever collar and shoulders are there.
        public static Group NeckBrace(BodyFit fit)
        {
            double r = 0.165, y = 0.035, h = 0.13;
            var spots = Js.From(16, (_, i) => (i / 16.0) * Math.PI * 2);
            var ring = new CylinderGeometry(r - 0.01, r + 0.005, h, 32, 5).Translate(0, y, 0.01);
            // The same way out all the way up at each side, or it would drape like a scarf.
            var outAt = spots.Map(a => Shove(fit, new[] { -0.4, -0.2, 0.0, 0.2, 0.4 }.Map(k => (Math.Sin(a) * r, y + k * h, Math.Cos(a) * r + 0.01)), (Math.Sin(a), 0, Math.Cos(a)), 0.008));
            double At(double a)
            {
                double f = ((a / (Math.PI * 2) + 1) % 1) * 16;
                double i = Math.Floor(f);
                return Math.Min(0.08, outAt[(int)(i % 16)] + (outAt[(int)((i + 1) % 16)] - outAt[(int)(i % 16)]) * (f - i));
            }
            var p = ring.attributes["position"];
            for (var i = 0; i < p.count; i++)
            {
                double x = p.GetX(i), z = p.GetZ(i) - 0.01;
                if (Js.Hypot(x, z) < 0.01)
                    continue;
                double a = Math.Atan2(x, z);
                p.SetX(i, x + Math.Sin(a) * At(a));
                p.SetZ(i, z + 0.01 + Math.Cos(a) * At(a));
            }
            ring.ComputeVertexNormals();
            return new PartKit()
                .Add(Paint(PAPER), ring, (0, 0, 0))
                .Box(0x9ab4d0, (0.1, 0.03, 0.02), (0, y, r + 0.01 + At(0)))
                .Build("wear:neckBrace");
        }

        /// A work badge on a cord, in the chest's space: the cord lies on the body, the badge hangs in front of it.
        public static Group Lanyard(BodyFit fit)
        {
            double y = People.Rig.NeckY;
            double @out = Shove(fit, Patch(0, y - 0.34, 0.2, 0.11, 0.14), (0, 0, 1), 0.012);
            var k = new PartKit();
            foreach (var s in new[] { -1, 1 })
                k.Add(Paint(0x2f5aa0), Strap(fit, (0.018, 0.34, 0.012), (s * 0.055, y - 0.13, 0.19), (-0.1, 0, s * 0.32)), (0, 0, 0));
            return k
                .Box(PAPER, (0.11, 0.14, 0.012), (0, y - 0.34, 0.206 + @out))
                .Box(0xd9a07a, (0.045, 0.05, 0.014), (0, y - 0.325, 0.208 + @out))
                .Build("wear:lanyard");
        }
    }
}
