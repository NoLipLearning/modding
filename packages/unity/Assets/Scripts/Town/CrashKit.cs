using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.PartKits;

namespace PaidLeave.Town
{
    public static partial class CrashKit
    {
        /// What the four chase endings are about: the gnomes out of the trunk, the flip-flop and the glass,
        /// the bag of nuggets and the headphones, the folder. And what three days of sleeping in a car leaves. Pieces and held things stand on the ground at
        /// the origin, facing +z.
        internal static readonly double H = Math.PI / 2;
        internal static readonly double BLUE = 0x2f5fa8;
        internal static readonly double GREEN = 0x3f7a3a;
        internal static readonly double RED = 0xc23028;
        internal static readonly double BEARD = 0xf0ece0;
        internal static readonly double SKIN = 0xe0a884;
        /// The same small spread every time.
        internal static double Jitter(double i, double k)
        {
            double v = V8.Sin(i * 91.7 + k * 263.3) * 43758.5453;
            return v - Math.Floor(v);
        }
        /// One garden gnome, 32 cm, put into `k` where `m` says. Few triangles: they come by the dozen.
        internal static void Gnome(PartKit k, Matrix4 m, double? coatIn = null)
        {
            var coat = coatIn ?? BLUE;
            PartKit Put(double hex, BufferGeometry g, double x, double y, double z) => k.Add(Paint(hex, 0.6), g.Translate(x, y, z).ApplyMatrix4(m), (0, 0, 0));
            Put(coat, new CylinderGeometry(0.05, 0.075, 0.13, 8), 0, 0.065, 0);
            Put(SKIN, new IcosahedronGeometry(0.05, 0), 0, 0.165, 0.005);
            Put(SKIN, new IcosahedronGeometry(0.014, 0), 0, 0.165, 0.057);
            Put(BEARD, new ConeGeometry(0.042, 0.1, 6).RotateX(Math.PI), 0, 0.115, 0.038);
            Put(RED, new ConeGeometry(0.058, 0.14, 8), 0, 0.25, -0.004);
        }
        internal static Matrix4 Upright(double x, double z, double ry) => new Matrix4().MakeRotationY(ry).SetPosition(x, 0, z);
        /// On its side: pointing anywhere along the ground, resting on the coat.
        internal static Matrix4 Lying(double x, double z, double ry) => new Matrix4().MakeRotationY(ry).Multiply(new Matrix4().MakeRotationX(H)).SetPosition(x, 0.075, z);
        internal static PartKit FlipFlop(PartKit k)
        {
            k.Box(0x1f9a8a, (0.1, 0.022, 0.27), (0, 0.012, 0));
            k.Tube(0x1f9a8a, (0.05, 0.05, 0.022), (0, 0.012, 0.13), (0, 0, 0), 10);
            k.Box(0xf2ead2, (0.088, 0.006, 0.26), (0, 0.026, 0.005));
            foreach (var s in new List<double> { -1, 1 })
                k.Box(0xe05a2a, (0.014, 0.012, 0.12), (s * 0.024, 0.045, 0.045), (0.25, -s * 0.42, 0));
            return k;
        }
        public static readonly Table<Func<Table<object>, SetView>> CRASH_PIECES = new Table<Func<Table<object>, SetView>> {
            // Fourteen gnomes over about 3 by 3 metres, most of them lying down. `params.mix` spreads them another way.
            ["gnomeSpill"] = p =>
            {
                var k = new PartKit();
                double mix = Js.Number(p["mix"] ?? 0) * 40;
                for (var i = 0; i < 14; i++)
                {
                    double a = i * 2.4 + mix;
                    double r = 0.35 + 1.25 * Math.Sqrt((i + 0.5) / 14);
                    double x = Math.Cos(a) * r + (Jitter(i + mix, 1) - 0.5) * 0.3;
                    double z = Math.Sin(a) * r + (Jitter(i + mix, 2) - 0.5) * 0.3;
                    double ry = Jitter(i + mix, 3) * 6.28;
                    Gnome(k, i % 4 == 0 ? Upright(x, z, ry) : Lying(x, z, ry), i % 3 == 1 ? GREEN : BLUE);
                }
                return k.Build("set:gnomeSpill");
            },
            // One gnome, standing.
            ["gnome"] = _ =>
            {
                var k = new PartKit();
                Gnome(k, Upright(0, 0, 0));
                return k.Build("set:gnome");
            },
            // Bits of a headlight and a window over about 2 metres of road.
            ["carGlass"] = _ =>
            {
                var k = new PartKit();
                var clear = Paint(0xb8d4dc, 0.25);
                var amber = Paint(0xd8782a, 0.3);
                for (var i = 0; i < 46; i++)
                {
                    double a = i * 2.4;
                    double r = 1.05 * Math.Sqrt((i + 0.5) / 46);
                    double s = 0.018 + 0.034 * Jitter(i, 4);
                    k.Add(i % 9 == 4 ? amber : clear, new ConeGeometry(s, s * 1.4, 3), (Math.Cos(a) * r, 0.022, Math.Sin(a) * r), (H * (0.8 + 0.3 * Jitter(i, 5)), Jitter(i, 6) * 6.28, 0));
                }
                return k.Build("set:carGlass");
            },
            // One flip-flop, the right way up.
            // In a stopped car (stand it on `suspectCar`): dealer balloons on the mirror, three days old.
            ["carBalloons"] = _ =>
            {
                var k = new PartKit();
                var all = new List<(double, double, double, double, double)> { (RED, -0.2, 1.33, 0.5, 0.105), (0xf4c430, 0.02, 1.2, 0.42, 0.088), (BLUE, -0.32, 1.17, 0.46, 0.078) };
                foreach (var (hex, x, y, z, r) in all)
                {
                    k.Add(Paint(hex, 0.35), new SphereGeometry(r, 10, 8).Scale(1, 0.86, 1), (x, y, z));
                    k.Add(Paint(hex, 0.35), new ConeGeometry(0.02, 0.03, 5), (x, y - r * 0.9, z));
                    var mirror = new Vector3(0, 1.46, 0.62);
                    var tie = new Vector3(x, y - r * 0.9, z);
                    var mid = mirror.Clone().Add(tie).MultiplyScalar(0.5);
                    var g = new CylinderGeometry(0.003, 0.003, mirror.DistanceTo(tie),
                        4).ApplyQuaternion(new Quaternion().SetFromUnitVectors(new Vector3(0, 1, 0), mirror.Clone().Sub(tie).Normalize()));
                    k.Add(Paint(BEARD, 0.7), g, (mid.x, mid.y, mid.z));
                }
                return k.Build("set:carBalloons");
            },
            // In a stopped car: a pillow and a blanket that has been slept under, on the back seat.
            ["carBed"] = _ =>
            {
                var k = new PartKit();
                // Something soft: a ball pressed flat.
                PartKit Soft(double hex, List<double> size, (double, double, double) at, (double, double, double) rot) => k.Add(Paint(hex, 0.9),
                    new SphereGeometry(0.5, 12, 8).Scale(size[0], size[1], size[2]), at, rot);
                Soft(0xf6f2e6, new List<double> { 0.5, 0.19, 0.42 }, (0.45, 1.13, -0.95), (0, 0.1, 0.14));
                Soft(0x7a4a6a, new List<double> { 0.95, 0.15, 0.56 }, (-0.2, 1.07, -0.93), (0, -0.08, 0.02));
                Soft(0x8f5a7e, new List<double> { 0.5, 0.22, 0.36 }, (-0.42, 1.12, -0.9), (0.1, 0.4, -0.1));
                Soft(0x7a4a6a, new List<double> { 0.42, 0.42, 0.07 }, (-0.34, 0.95, -0.66), (0.1, 0, 0.06));
                return k.Build("set:carBed");
            },
            // In a stopped car: a cup with a toothbrush in it, between the front seats.
            ["carToothbrush"] = _ => new PartKit().Tube(0xe9e2d3, (0.042, 0.034, 0.12), (0, 0.95, 0.05)).Box(0x2fb0a0, (0.014, 0.2, 0.012), (0.014, 1.06, 0.05), (0, 0, -0.16)).Box(0xffffff, (0.016, 0.045, 0.026), (0.03, 1.15, 0.062), (0, 0, -0.16)).Build("set:carToothbrush"), ["flipFlop"] = _ =>
            {
                var g = FlipFlop(new PartKit()).Build("set:flipFlop");
                g.scale.SetScalar(2.1);
                return g;
            } };
        /// Where its handles are gripped, above its bottom.
        public static readonly double BAG_HANDLE = 0.345;
        internal static PartKit GroceryBag(PartKit k)
        {
            var (W, H, D) = (0.205, 0.235, 0.125);
            var (KRAFT, SHADE, INSIDE, CORD) = ((double)0xb39674, (double)0x97795a, (double)0x6a5039, (double)0xa08058);
            // Four walls and a bottom, a little wider at the mouth, so you look into it.
            BoxGeometry Wall(double w)
            {
                var g = new BoxGeometry(w, H, 0.006, 1, 1, 1);
                var p = g.GetAttribute("position");
                for (var i = 0; i < p.count; i++)
                {
                    if (p.GetY(i) > 0)
                        p.SetX(i, p.GetX(i) * 1.05);
                }
                return g;
            }
            var paper = Paint(KRAFT, 0.35);
            k.Add(paper, Wall(W), (0, H / 2, D / 2 + 0.003), (0.03, 0, 0));
            k.Add(paper, Wall(W), (0, H / 2, -D / 2 - 0.003), (-0.03, 0, 0));
            // The sides are folded in down the middle, as these bags are.
            foreach (var s in new List<double> { -1, 1 })
            {
                foreach (var f in new List<double> { -1, 1 })
                    k.Add(Paint(f > 0 ? SHADE : KRAFT, 0.35), new BoxGeometry(0.006, H, D / 2 + 0.006), (s * (W / 2 - 0.006), H / 2, (f * D) / 4), (0, s * f * 0.22, -s * 0.024));
            }
            // Nothing shows through the folds.
            foreach (var s in new List<double> { -1, 1 })
                k.Box(SHADE, (0.004, H * 0.98, D), (s * (W / 2 - 0.014), H * 0.49, 0));
            k.Box(SHADE, (W, 0.008, D), (0, 0.004, 0));
            k.Box(INSIDE, (W * 0.96, 0.004, D * 0.94), (0, H * 0.8, 0));
            // The turned-over edge, a crease across the front, and the shop's green label.
            foreach (var s in new List<double> { -1, 1 })
            {
                k.Box(SHADE, (W * 1.055, 0.02, 0.005), (0, H - 0.012, s * (D / 2 + 0.01)));
                k.Box(SHADE, (W * 1.01, 0.003, 0.004), (0, 0.052, s * (D / 2 + 0.0045)), (0.03 * s, 0, 0));
                k.Tube(0x4a7f50, (0.044, 0.044, 0.004), (0, 0.128, s * (D / 2 + 0.0075)), (Math.PI / 2, 0, 0), 16);
                k.Tube(0xf6f2e6, (0.03, 0.03, 0.005), (0, 0.128, s * (D / 2 + 0.008)), (Math.PI / 2, 0, 0), 16);
                // Its handle: up from the paper, together where the hand is.
                double z = s * (D / 2 + 0.006);
                var loop = new CatmullRomCurve3(new List<Vector3> { new Vector3(-0.052, H - 0.03, z), new Vector3(-0.054, H + 0.02, z),
                    new Vector3(-0.05, BAG_HANDLE - 0.02, s * 0.018), new Vector3(-0.034, BAG_HANDLE, s * 0.007), new Vector3(0.034, BAG_HANDLE, s * 0.007),
                    new Vector3(0.05, BAG_HANDLE - 0.02, s * 0.018), new Vector3(0.054, H + 0.02, z), new Vector3(0.052, H - 0.03, z) });
                k.Add(Paint(CORD, 0.5), new TubeGeometry(loop, 26, 0.0062, 6), (0, 0, 0));
            }
            // The shopping: a baguette, a carton of milk, a bunch of greens and a box of nuggets.
            k.Add(Paint(0xd89a4a, 0.4), new CapsuleGeometry(0.021, 0.2, 4, 10), (-0.074, 0.232, 0.018), (0, 0, 0.16));
            foreach (var y in new List<double> { 0.25, 0.285, 0.32 })
                k.Box(0xf0cf94, (0.03, 0.007, 0.006), (-0.076 - (y - 0.232) * 0.16, y, 0.036), (0, 0, 0.6));
            k.Box(0xf4f6fa, (0.05, 0.13, 0.05), (0.056, 0.2, -0.018), (0, 0.2, 0));
            k.Box(0x3f7fd0, (0.052, 0.022, 0.052), (0.056, 0.247, -0.018), (0, 0.2, 0));
            k.Box(0xe8ecf4, (0.05, 0.026, 0.008), (0.056, 0.276, -0.018), (0, 0.2, 0));
            k.Box(0xd23a2a, (0.066, 0.07, 0.045), (0.018, 0.212, 0.03), (0.1, 0.1, 0.12));
            k.Box(0xf4c430, (0.04, 0.02, 0.046), (0.018, 0.228, 0.031), (0.1, 0.1, 0.12));
            foreach (var (x, y, z, r) in new List<(double, double, double, double)> { (-0.02, 0.25, -0.03, 0.3), (-0.045, 0.245, -0.036, 0.6),
                (0.006, 0.246, -0.036, -0.1), (-0.022, 0.262, -0.044, 0.1) })
                k.Add(Paint(0x6c9456, 0.6), new IcosahedronGeometry(0.026, 1).Scale(0.75, 1.2, 0.6), (x, y, z), (0, 0, r));
            return k;
        }
        public static readonly Table<Func<Group>> CRASH_HOLDS = new Table<Func<Group>> { ["flipFlop"] = () => FlipFlop(new PartKit()).Build("hold:flipFlop"),
            // A brown paper grocery bag, hanging from its two twisted handles, the shopping sticking out of the top.
            ["foodBag"] = () => GroceryBag(new PartKit()).Bake("hold:foodBag"),
            // A manila folder with neat tabs and papers in it.
            ["folder"] = () => new PartKit().Box(0xdcc07a, (0.3, 0.004, 0.22), (0.1, 0.002, 0)).Box(0xf6f2e6, (0.28, 0.012, 0.205), (0.1, 0.01, 0)).Box(0xdcc07a, (0.3, 0.004, 0.22), (0.1, 0.018, 0)).Box(0x2f5fa8, (0.05, 0.005, 0.02), (0.02, 0.01, -0.115)).Box(RED, (0.05, 0.005, 0.02), (0.09, 0.01, -0.115)).Box(GREEN, (0.05, 0.005, 0.02), (0.16, 0.01, -0.115)).Build("hold:folder"), ["gnome"] = () =>
            {
                var k = new PartKit();
                Gnome(k, Upright(0, 0, 0));
                return k.Build("hold:gnome");
            } };
        /// Big headphones pushed down round the neck: on the shoulders, the cups in front. In the chest's space.
        public static Group Headphones(BodyFit fit)
        {
            var k = new PartKit();
            double r = 0.17;
            // The band round the back of the neck, open at the front and hanging lower there.
            double MakeLine(double z) => BodyFits.NECK + 0.02 - 0.4 * z;
            var band = new TorusGeometry(r, 0.018, 7, 26, Math.PI * 1.25).RotateZ(-Math.PI * 0.125).RotateX(-H);
            var p = band.attributes["position"];
            for (var i = 0; i < p.count; i++)
                p.SetY(i, p.GetY(i) + MakeLine(p.GetZ(i)));
            k.Add(Paint(0x1c1c22, 0.4), Lay(fit, band, 0.02, v =>
                {
                    double a = Math.Atan2(v.x, v.z);
                    double z = Math.Cos(a) * r;
                    return v.Set(Math.Sin(a) * r, MakeLine(z), z);
            }), (0, 0, 0));
            foreach (var s in new List<double> { -1, 1 })
            {
                // A cup rests at the collar, under the jaw.
                var (x, y, z) = (s * 0.1, BodyFits.NECK - 0.03, 0.12);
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
