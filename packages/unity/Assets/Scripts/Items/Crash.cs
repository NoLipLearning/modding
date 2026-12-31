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
    /// As `render/crashKit.ts`.
    public static class Crash
    {
        /// What the four chase endings are about: the gnomes out of the trunk, the flip-flop and the glass,
        /// the bag of nuggets and the headphones, the folder. And what three days of sleeping in a car leaves. Pieces and held things stand on the ground at
        /// the origin, facing +z.
        public const double H = Math.PI / 2;
        public const int BLUE = 0x2f5fa8;
        public const int GREEN = 0x3f7a3a;
        public const int RED = 0xc23028;
        public const int BEARD = 0xf0ece0;
        public const int SKIN = 0xe0a884;

        /// One garden gnome, 32 cm, put into `k` where `m` says. Few triangles: they come by the dozen.
        public static void Gnome(PartKit k, Matrix4 m, int coat = BLUE)
        {
            PartKit Put(int hex, BufferGeometry g, double x, double y, double z) => k.Add(Paint(hex, 0.6), g.Translate(x, y, z).ApplyMatrix4(m), (0, 0, 0));
            Put(coat, new CylinderGeometry(0.05, 0.075, 0.13, 8), 0, 0.065, 0);
            Put(SKIN, new IcosahedronGeometry(0.05, 0), 0, 0.165, 0.005);
            Put(SKIN, new IcosahedronGeometry(0.014, 0), 0, 0.165, 0.057);
            Put(BEARD, new ConeGeometry(0.042, 0.1, 6).RotateX(Math.PI), 0, 0.115, 0.038);
            Put(RED, new ConeGeometry(0.058, 0.14, 8), 0, 0.25, -0.004);
        }

        public static Matrix4 Upright(double x, double z, double ry) => new Matrix4().MakeRotationY(ry).SetPosition(x, 0, z);

        public static PartKit FlipFlop(PartKit k)
        {
            k.Box(0x1f9a8a, (0.1, 0.022, 0.27), (0, 0.012, 0));
            k.Tube(0x1f9a8a, (0.05, 0.05, 0.022), (0, 0.012, 0.13), (0, 0, 0), 10);
            k.Box(0xf2ead2, (0.088, 0.006, 0.26), (0, 0.026, 0.005));
            foreach (var s in new[] { -1, 1 })
                k.Box(0xe05a2a, (0.014, 0.012, 0.12), (s * 0.024, 0.045, 0.045), (0.25, -s * 0.42, 0));
            return k;
        }

        /// Where its handles are gripped, above its bottom.
        public const double BAG_HANDLE = 0.345;

        public static PartKit GroceryBag(PartKit k)
        {
            double W = 0.205, H = 0.235, D = 0.125;
            int KRAFT = 0xb39674, SHADE = 0x97795a, INSIDE = 0x6a5039, CORD = 0xa08058;
            // Four walls and a bottom, a little wider at the mouth, so you look into it.
            BufferGeometry Wall(double w)
            {
                var g = new BoxGeometry(w, H, 0.006, 1, 1, 1);
                var p = g.GetAttribute("position");
                for (var i = 0; i < p.count; i++)
                    if (p.GetY(i) > 0)
                        p.SetX(i, p.GetX(i) * 1.05);
                return g;
            }
            var paper = Paint(KRAFT, 0.35);
            k.Add(paper, Wall(W), (0, H / 2, D / 2 + 0.003), (0.03, 0, 0));
            k.Add(paper, Wall(W), (0, H / 2, -D / 2 - 0.003), (-0.03, 0, 0));
            // The sides are folded in down the middle, as these bags are.
            foreach (var s in new[] { -1, 1 })
                foreach (var f in new[] { -1, 1 })
                    k.Add(Paint(f > 0 ? SHADE : KRAFT, 0.35), new BoxGeometry(0.006, H, D / 2 + 0.006), (s * (W / 2 - 0.006), H / 2, (f * D) / 4), (0, s * f * 0.22, -s * 0.024));
            // Nothing shows through the folds.
            foreach (var s in new[] { -1, 1 })
                k.Box(SHADE, (0.004, H * 0.98, D), (s * (W / 2 - 0.014), H * 0.49, 0));
            k.Box(SHADE, (W, 0.008, D), (0, 0.004, 0));
            k.Box(INSIDE, (W * 0.96, 0.004, D * 0.94), (0, H * 0.8, 0));
            // The turned-over edge, a crease across the front, and the shop's green label.
            foreach (var s in new[] { -1, 1 })
            {
                k.Box(SHADE, (W * 1.055, 0.02, 0.005), (0, H - 0.012, s * (D / 2 + 0.01)));
                k.Box(SHADE, (W * 1.01, 0.003, 0.004), (0, 0.052, s * (D / 2 + 0.0045)), (0.03 * s, 0, 0));
                k.Tube(0x4a7f50, (0.044, 0.044, 0.004), (0, 0.128, s * (D / 2 + 0.0075)), (Math.PI / 2, 0, 0), 16);
                k.Tube(0xf6f2e6, (0.03, 0.03, 0.005), (0, 0.128, s * (D / 2 + 0.008)), (Math.PI / 2, 0, 0), 16);
                // Its handle: up from the paper, together where the hand is.
                double z = s * (D / 2 + 0.006);
                var loop = new CatmullRomCurve3(new (double, double, double)[] { (-0.052, H - 0.03, z), (-0.054, H + 0.02, z), (-0.05, BAG_HANDLE - 0.02, s * 0.018), (-0.034, BAG_HANDLE, s * 0.007), (0.034, BAG_HANDLE, s * 0.007), (0.05, BAG_HANDLE - 0.02, s * 0.018), (0.054, H + 0.02, z), (0.052, H - 0.03, z) }.Map(p => new Vector3((p).Item1, (p).Item2, (p).Item3)));
                k.Add(Paint(CORD, 0.5), new TubeGeometry(loop, 26, 0.0062, 6), (0, 0, 0));
            }
            // The shopping: a baguette, a carton of milk, a bunch of greens and a box of nuggets.
            k.Add(Paint(0xd89a4a, 0.4), new CapsuleGeometry(0.021, 0.2, 4, 10), (-0.074, 0.232, 0.018), (0, 0, 0.16));
            foreach (var y in new[] { 0.25, 0.285, 0.32 })
                k.Box(0xf0cf94, (0.03, 0.007, 0.006), (-0.076 - (y - 0.232) * 0.16, y, 0.036), (0, 0, 0.6));
            k.Box(0xf4f6fa, (0.05, 0.13, 0.05), (0.056, 0.2, -0.018), (0, 0.2, 0));
            k.Box(0x3f7fd0, (0.052, 0.022, 0.052), (0.056, 0.247, -0.018), (0, 0.2, 0));
            k.Box(0xe8ecf4, (0.05, 0.026, 0.008), (0.056, 0.276, -0.018), (0, 0.2, 0));
            k.Box(0xd23a2a, (0.066, 0.07, 0.045), (0.018, 0.212, 0.03), (0.1, 0.1, 0.12));
            k.Box(0xf4c430, (0.04, 0.02, 0.046), (0.018, 0.228, 0.031), (0.1, 0.1, 0.12));
            foreach (var (x, y, z, r) in new (double, double, double, double)[] { (-0.02, 0.25, -0.03, 0.3), (-0.045, 0.245, -0.036, 0.6), (0.006, 0.246, -0.036, -0.1), (-0.022, 0.262, -0.044, 0.1) })
                k.Add(Paint(0x6c9456, 0.6), new IcosahedronGeometry(0.026, 1).Scale(0.75, 1.2, 0.6), (x, y, z), (0, 0, r));
            return k;
        }

        public static readonly Table<Func<Group>> CRASH_HOLDS = new Table<Func<Group>>
        {
            ["flipFlop"] = () => FlipFlop(new PartKit()).Build("hold:flipFlop"),
            /// A brown paper grocery bag, hanging from its two twisted handles, the shopping sticking out of the top.
            ["foodBag"] = () => GroceryBag(new PartKit()).Bake("hold:foodBag"),
            /// A manila folder with neat tabs and papers in it.
            ["folder"] = () =>
                new PartKit()
                    .Box(0xdcc07a, (0.3, 0.004, 0.22), (0.1, 0.002, 0))
                    .Box(0xf6f2e6, (0.28, 0.012, 0.205), (0.1, 0.01, 0))
                    .Box(0xdcc07a, (0.3, 0.004, 0.22), (0.1, 0.018, 0))
                    .Box(0x2f5fa8, (0.05, 0.005, 0.02), (0.02, 0.01, -0.115))
                    .Box(RED, (0.05, 0.005, 0.02), (0.09, 0.01, -0.115))
                    .Box(GREEN, (0.05, 0.005, 0.02), (0.16, 0.01, -0.115))
                    .Build("hold:folder"),
            ["gnome"] = () =>
            {
                var k = new PartKit();
                Gnome(k, Upright(0, 0, 0));
                return k.Build("hold:gnome");
            },
        };

        /// Big headphones pushed down round the neck: on the shoulders, the cups in front. In the chest's space.
        public static Group Headphones(BodyFit fit)
        {
            var k = new PartKit();
            double r = 0.17;
            // The band round the back of the neck, open at the front and hanging lower there.
            double Line(double z) => People.Rig.NeckY + 0.02 - 0.4 * z;
            var band = new TorusGeometry(r, 0.018, 7, 26, Math.PI * 1.25).RotateZ(-Math.PI * 0.125).RotateX(-H);
            var p = band.attributes["position"];
            for (var i = 0; i < p.count; i++)
                p.SetY(i, p.GetY(i) + Line(p.GetZ(i)));
            k.Add(Paint(0x1c1c22, 0.4), Lay(fit, band, 0.02, v =>
            {
                double a = Math.Atan2(v.x, v.z);
                double z = Math.Cos(a) * r;
                return v.Set(Math.Sin(a) * r, Line(z), z);
            }), (0, 0, 0));
            foreach (var s in new[] { -1, 1 })
            {
                // A cup rests at the collar, under the jaw.
                double x = s * 0.1, y = People.Rig.NeckY - 0.03, z = 0.12;
                double @out = z + Shove(fit, Patch(x, y, z, 0.07, 0.07), (0, 0, 1), 0.012);
                (double, double, double) turn = (H - 0.25, 0, -s * 0.5);
                k.Tube(0x1c1c22, (0.056, 0.056, 0.044), (x, y, @out), turn, 14);
                k.Tube(0xc23028, (0.046, 0.046, 0.048), (x, y, @out), turn, 14);
                k.Tube(0x2e2e36, (0.036, 0.036, 0.052), (x, y, @out), turn, 14);
            }
            return k.Build("wear:headphones");
        }
    }
}
