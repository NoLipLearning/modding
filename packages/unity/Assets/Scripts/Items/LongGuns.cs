using System;
using System.Collections.Generic;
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
    /// As `render/worldLongGuns.ts`.
    public static class LongGuns
    {
        public const double H = Math.PI / 2;
        public static MeshToonMaterial Steel() => Toon(0x4a505c, new ToonOpts { raw = true });
        public static MeshToonMaterial Black() => Toon(0x23262c, new ToonOpts { raw = true });
        public static MeshToonMaterial Wood() => Toon(0x9a5a2c, new ToonOpts { raw = true });
        public static MeshToonMaterial Brass() => Toon(0xd9a63a, new ToonOpts { raw = true });
        public static MeshToonMaterial Cloth() => Toon(0x5b6046, new ToonOpts { raw = true });
        /// Where the barrel ends.
        /// Where each barrel ends (its own z).
        public static readonly (double beanbag, double shotgun, double rifle, double lmg) TIP = (-0.5, -0.5, -0.52, -0.62);
        public static BufferGeometry Round(double r, double len, int seg = 10) => new CylinderGeometry(r, r, len, seg).RotateX(H);

        public static void Pump(Bag b, Material furniture)
        {
            var m = Steel(); var d = Black();
            b.Box(0.044, 0.062, 0.2, m, 0, -0.03, -0.05, 0, 0, 0, 0.008);
            b.Box(0.046, 0.022, 0.07, d, 0, -0.022, -0.06, 0, 0, 0, 0.003);
            b.Add(Round(0.0145, 0.38), m, 0, -0.008, -0.31);
            b.Add(Round(0.0135, 0.32), d, 0, -0.042, -0.29);
            b.Add(Round(0.019, 0.03), d, 0, -0.008, TIP.shotgun + 0.015);
            b.Box(0.05, 0.012, 0.02, d, 0, -0.024, -0.44, 0, 0, 0, 0.003);
            b.Box(0.01, 0.018, 0.012, Brass(), 0, 0.012, -0.47, 0, 0, 0, 0.002);
            // The pump, with its grooves.
            b.Add(Round(0.032, 0.15, 12), furniture, 0, -0.044, -0.28);
            for (var i = 0; i < 5; i++)
                b.Add(Round(0.0345, 0.008, 12), d, 0, -0.044, -0.336 + i * 0.028);
            // The stock, dropping to the shoulder, with a rubber end.
            b.Box(0.038, 0.13, 0.05, furniture, 0, -0.1, 0.035, -0.25, 0, 0, 0.012);
            b.Box(0.038, 0.06, 0.12, furniture, 0, -0.055, 0.1, 0.16, 0, 0, 0.012);
            b.Box(0.04, 0.095, 0.12, furniture, 0, -0.085, 0.2, 0.12, 0, 0, 0.014);
            b.Box(0.042, 0.105, 0.022, d, 0, -0.09, 0.268, 0.12, 0, 0, 0.006);
            b.Add(new TorusGeometry(0.026, 0.005, 5, 12).RotateY(H), d, 0, -0.078, -0.02);
        }

        /// Spare shells on the side of the receiver.
        public static void Shells(Bag b)
        {
            var red = Toon(0xc4302a, new ToonOpts { raw = true });
            for (var i = 0; i < 4; i++)
            {
                b.Add(new CylinderGeometry(0.0105, 0.0105, 0.044, 8), red, 0.031, -0.028, -0.115 + i * 0.028);
                b.Add(new CylinderGeometry(0.0115, 0.0115, 0.013, 8), Brass(), 0.031, -0.055, -0.115 + i * 0.028);
            }
        }

        public static void Carbine(Bag b)
        {
            var m = Steel(); var d = Black();
            b.Box(0.042, 0.06, 0.23, m, 0, -0.03, -0.07, 0, 0, 0, 0.007);
            b.Box(0.026, 0.014, 0.4, d, 0, 0.006, -0.16, 0, 0, 0, 0.002);
            for (var i = 0; i < 9; i++)
                b.Box(0.029, 0.008, 0.012, m, 0, 0.012, -0.33 + i * 0.042, 0, 0, 0, 0.002);
            // The fore-end with its slots, the barrel and the brake on the end of it.
            b.Box(0.05, 0.054, 0.19, d, 0, -0.024, -0.28, 0, 0, 0, 0.012);
            foreach (var s in new[] { -1, 1 })
                for (var i = 0; i < 4; i++)
                    b.Box(0.004, 0.014, 0.026, m, s * 0.0252, -0.02, -0.345 + i * 0.043, 0, 0, 0, 0.001);
            b.Add(Round(0.012, 0.16), m, 0, -0.014, -0.43);
            b.Add(Round(0.02, 0.055), d, 0, -0.014, TIP.rifle + 0.028);
            // A grip under the front, for the other hand.
            b.Box(0.03, 0.075, 0.034, d, 0, -0.082, -0.3, 0.12, 0, 0, 0.01);
            // Two magazines taped together, the second one upside down.
            b.Box(0.028, 0.1, 0.056, d, 0, -0.1, -0.11, 0.2, 0, 0, 0.006);
            b.Box(0.028, 0.08, 0.052, d, 0, -0.172, -0.127, 0.42, 0, 0, 0.006);
            b.Box(0.034, 0.022, 0.062, Toon(0xbfae7a, new ToonOpts { raw = true }), 0, -0.13, -0.116, 0.25, 0, 0, 0.003);
            // The sight.
            b.Box(0.034, 0.012, 0.06, d, 0, 0.02, -0.09, 0, 0, 0, 0.003);
            b.Add(new TorusGeometry(0.021, 0.006, 6, 14), d, 0, 0.046, -0.09);
            b.Box(0.034, 0.13, 0.046, d, 0, -0.1, 0.032, -0.22, 0, 0, 0.01);
            b.Add(new TorusGeometry(0.024, 0.005, 5, 12).RotateY(H), d, 0, -0.075, -0.012);
            // The folding stock.
            b.Add(Round(0.015, 0.16), m, 0, -0.02, 0.12);
            b.Box(0.036, 0.034, 0.1, d, 0, -0.026, 0.17, 0, 0, 0, 0.01);
            b.Box(0.036, 0.12, 0.028, d, 0, -0.066, 0.22, 0.06, 0, 0, 0.01);
            b.Box(0.026, 0.02, 0.09, d, 0, -0.105, 0.18, -0.35, 0, 0, 0.006);
        }

        /// Belt-fed, out of a box that has "PROPERTY OF" sprayed over. Far too much gun for a credit union.
        public static void BeltFed(Bag b)
        {
            var m = Steel(); var d = Black();
            b.Box(0.062, 0.08, 0.29, m, 0, -0.026, -0.1, 0, 0, 0, 0.01);
            b.Box(0.068, 0.022, 0.16, d, 0, 0.022, -0.11, 0, 0, 0, 0.008);
            // The barrel in its jacket of holes, with a flared end.
            b.Add(Round(0.026, 0.2, 12), d, 0, -0.012, -0.34);
            for (var i = 0; i < 4; i++)
                b.Add(Round(0.029, 0.014, 12), m, 0, -0.012, -0.265 - i * 0.05);
            b.Add(Round(0.015, 0.2), m, 0, -0.012, -0.5);
            b.Add(new CylinderGeometry(0.018, 0.031, 0.06, 12).RotateX(H), d, 0, -0.012, TIP.lmg + 0.03);
            b.Box(0.012, 0.045, 0.014, m, 0, 0.022, -0.43, 0, 0, 0, 0.003);
            // The carry handle, and the two legs folded back along the barrel.
            b.Box(0.018, 0.05, 0.014, m, 0, 0.044, -0.21, 0, 0, 0, 0.003);
            b.Box(0.026, 0.022, 0.12, Wood(), 0, 0.075, -0.19, 0, 0, 0, 0.009);
            foreach (var s in new[] { -1, 1 })
                b.Add(Round(0.008, 0.24, 6), d, s * 0.034, -0.046, -0.36, 0, s * 0.05);
            // The box of rounds and the belt coming up out of it.
            b.Box(0.1, 0.12, 0.14, Cloth(), 0.012, -0.135, -0.13, 0, 0, 0, 0.012);
            b.Box(0.104, 0.018, 0.144, d, 0.012, -0.076, -0.13, 0, 0, 0, 0.005);
            for (var i = 0; i < 9; i++)
            {
                double a = (i / 8.0) * 2.5;
                b.Add(new CylinderGeometry(0.0035, 0.0085, 0.062, 6).RotateX(-H), Brass(), 0.05 + 0.032 * Math.Sin(a), -0.035 - 0.034 * Math.Cos(a) + 0.002, -0.13);
            }
            b.Box(0.036, 0.13, 0.05, d, 0, -0.1, 0.032, -0.22, 0, 0, 0.011);
            b.Add(new TorusGeometry(0.026, 0.006, 5, 12).RotateY(H), d, 0, -0.082, -0.014);
            b.Box(0.044, 0.05, 0.13, Wood(), 0, -0.035, 0.1, 0.1, 0, 0, 0.012);
            b.Box(0.046, 0.115, 0.12, Wood(), 0, -0.065, 0.19, 0.1, 0, 0, 0.018);
            b.Box(0.05, 0.125, 0.02, d, 0, -0.07, 0.256, 0.1, 0, 0, 0.006);
        }

        /// One long gun.
        public static Group BuildWorldLongGun(string id = "shotgun")
        {
            var group = new Group();
            var b = new Bag();
            if (id == "rifle")
                Carbine(b);
            else if (id == "lmg")
                BeltFed(b);
            else
            {
                Pump(b, id == "beanbag" ? Toon(0xf57b18, new ToonOpts { raw = true }) : Wood());
                if (id == "shotgun")
                    Shells(b);
            }
            b.Build(group);
            return group;
        }

        /// The same gun lying on its side, as things in a hand and on the ground are built: barrel along +x, grip toward +z.
        public static Group LyingLongGun(string id, string name)
        {
            var g = BuildWorldLongGun(id);
            g.name = name;
            g.quaternion.SetFromRotationMatrix(new Matrix4().MakeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, -1), new Vector3(-1, 0, 0)));
            g.position.y = 0.03;
            var @out = new Group();
            @out.name = name;
            @out.Add(g);
            return @out;
        }
    }
}
