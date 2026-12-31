using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.PartKits;

namespace PaidLeave.Town
{
    public static partial class PumpCallKit
    {
        /// The two calls about pump three: four crumpled dollars on a shop counter, and a man with a binder
        /// who has locked himself to the pump. Pieces and held things stand at the origin, facing +z.
        internal static readonly double H = Math.PI / 2;
        internal static readonly double BILL = 0x8fb087;
        internal static readonly double PAPER = 0xf6f2e6;
        internal static readonly double COPPER = 0xb8733a;
        internal static readonly double STEEL = 0x9aa0a8;
        internal static readonly double CABLE = 0x2b6fd0;
        /// The same small spread every time.
        internal static double Jitter(double i, double k)
        {
            double v = V8.Sin(i * 77.3 + k * 191.9) * 43758.5453;
            return v - Math.Floor(v);
        }
        public static readonly Table<Func<Table<object>, SetView>> PUMP_PIECES = new Table<Func<Table<object>, SetView>> {
            // Four one-dollar bills that have been in a fist.
            ["crumpledOnes"] = _ =>
            {
                var k = new PartKit();
                for (var i = 0; i < 4; i++)
                {
                    (double, double, double) at = (-0.15 + i * 0.1, 0.018 + (i % 2) * 0.008, (Jitter(i, 1) - 0.5) * 0.12);
                    double ry = Jitter(i, 2) * 3;
                    k.Box(BILL, (0.15, 0.006, 0.07), at, (0.16, ry, 0.12));
                    k.Box(BILL, (0.075, 0.006, 0.07), (at.Item1, at.Item2 + 0.014, at.Item3), (-0.2, ry, -0.55));
                    k.Box(0x55754e, (0.04, 0.007, 0.035), (at.Item1, at.Item2 + 0.003, at.Item3), (0.16, ry, 0.12));
                }
                return k.Build("set:crumpledOnes");
            },
            // A dime and two pennies.
            ["twelveCents"] = _ => new PartKit().Tube(0xc8ccd4, (0.02, 0.02, 0.006), (0, 0.003, 0), (0, 0, 0), 12).Tube(COPPER, (0.022, 0.022, 0.006), (0.06, 0.003, 0.02), (0, 0, 0), 12).Tube(COPPER, (0.022, 0.022, 0.006), (0.035, 0.003, -0.045), (0, 0, 0), 12).Build("set:twelveCents"),
            // The take-a-penny dish.
            ["pennyDish"] = _ => new PartKit().Tube(0xc23028, (0.085, 0.06, 0.035), (0, 0.018, 0), (0, 0, 0), 14).Tube(0x7a1c18, (0.07, 0.07, 0.004), (0, 0.036, 0), (0, 0, 0), 14).Box(PAPER, (0.13, 0.075, 0.004), (0, 0.075, -0.075), (-0.15, 0, 0)).Build("set:pennyDish"),
            // A fat ring binder, open on the ground, with receipts taped to every page.
            ["binderOpen"] = _ =>
            {
                var k = new PartKit();
                k.Box(0x26304a, (0.86, 0.02, 0.52), (0, 0.01, 0));
                foreach (var s in new List<double> { -1, 1 })
                {
                    k.Box(PAPER, (0.38, 0.07 - s * 0.02, 0.47), (s * 0.215, 0.05, 0), (0, 0, s * 0.05));
                    for (var i = 0; i < 6; i++)
                        k.Box(i % 3 == 1 ? 0xf4e08a : 0xdfe6ee, (0.1, 0.006, 0.16), (s * 0.215 + ((i % 3) - 1) * 0.12, 0.094 - s * 0.01, i < 3 ? -0.11 : 0.11),
                            (0, (Jitter(i, s + 4) - 0.5) * 0.25, s * 0.05));
                }
                foreach (var z in new List<double> { -0.15, 0, 0.15 })
                    k.Add(Paint(STEEL), new TorusGeometry(0.045, 0.007, 5, 10), (0, 0.07, z));
                return k.Build("set:binderOpen");
            },
            // Receipts that have got away, over about 3 metres of ground.
            ["receipts"] = _ =>
            {
                var k = new PartKit();
                for (var i = 0; i < 16; i++)
                {
                    double a = i * 2.4;
                    double r = 0.4 + 1.3 * Math.Sqrt((i + 0.5) / 16);
                    k.Box(PAPER, (0.075, 0.005, 0.15 + Jitter(i, 3) * 0.1), (Math.Cos(a) * r, 0.012 + Jitter(i, 1) * 0.012, Math.Sin(a) * r),
                        ((Jitter(i, 5) - 0.5) * 0.25, Jitter(i, 2) * 6, 0));
                }
                return k.Build("set:receipts");
            },
            // The bike lock's far half: a cable round a petrol pump (1 by 0.7 metres) at waist height.
            ["pumpLock"] = _ =>
            {
                var k = new PartKit();
                double y = 0.72;
                foreach (var z in new List<double> { -0.39, 0.39 })
                    k.Tube(CABLE, (0.028, 0.028, 1.08), (0, y, z), (0, 0, H), 8);
                foreach (var x in new List<double> { -0.54, 0.54 })
                    k.Tube(CABLE, (0.028, 0.028, 0.78), (x, y, 0), (H, 0, 0), 8);
                return k.Build("set:pumpLock");
            },
            // One big old sneaker, and a small key beside it.
            ["sneaker"] = _ => new PartKit().Box(0xe8e4da, (0.24, 0.06, 0.52), (0, 0.03, 0)).Add(Paint(0x9aa4ae, 0.4), new SphereGeometry(0.5, 10, 8).Scale(0.23, 0.26, 0.3), (0, 0.13, 0.09)).Add(Paint(0x9aa4ae, 0.4), new SphereGeometry(0.5, 10, 8).Scale(0.22, 0.4, 0.28), (0, 0.18, -0.11)).Box(0x23262c, (0.13, 0.02, 0.13), (0, 0.3, -0.11)).Box(0xd8b040, (0.03, 0.012, 0.1), (0.24, 0.01, 0.05), (0, 0.5, 0)).Build("set:sneaker") };
        /// Lying along z, its top up.
        internal static PartKit HotDog(PartKit k)
        {
            double Y = 0.05;
            CatmullRomCurve3 MakeLine(List<(double, double, double)> pts) => new CatmullRomCurve3(pts.Map(p => new Vector3(p.Item1, p.Item2, p.Item3)));
            // The bun: a base and two soft sides, paler where it was cut open.
            foreach (var s in new List<double> { -1, 1 })
            {
                k.Add(Paint(0xd9964a, 0.45), new CapsuleGeometry(0.03, 0.17, 6, 12).Scale(0.86, 1, 1.12), (s * 0.029, Y + 0.01, 0), (H, 0, 0));
                k.Add(Paint(0xf6dfae, 0.3), new CapsuleGeometry(0.022, 0.168, 4, 10), (s * 0.0215, Y + 0.021, 0), (H, 0, 0));
            }
            k.Add(Paint(0xc98440, 0.45), new CapsuleGeometry(0.03, 0.165, 6, 12), (0, Y - 0.014, 0), (H, 0, 0));
            // The sausage, curling up at its ends, with the marks of the grill on it.
            var dog = MakeLine(new List<(double, double, double)> { (0, Y + 0.03, -0.142), (0, Y + 0.022, -0.09), (0, Y + 0.019, 0), (0, Y + 0.022, 0.09), (0, Y + 0.03, 0.142) });
            var skin = Paint(0xb8452a, 0.7);
            k.Add(skin, new TubeGeometry(dog, 16, 0.0215, 12), (0, 0, 0));
            foreach (var z in new List<double> { -0.142, 0.142 })
            {
                k.Add(skin, new SphereGeometry(0.0215, 12, 8), (0, Y + 0.03, z));
                k.Add(Paint(0x7c2a1a, 0.4), new SphereGeometry(0.006, 6, 5), (0, Y + 0.031, z * 1.15));
            }
            foreach (var z in new List<double> { -0.126, -0.112, 0.112, 0.126 })
                k.Add(Paint(0x6e2416, 0.4), new TorusGeometry(0.0212, 0.0022, 5, 14), (0, Y + 0.027, z), (0, 0.3, 0));
            // Mustard, squeezed on in a wave.
            var wave = Js.From(23, (_, i) =>
                {
                    double x = 0.0125 * (i % 2 != 0 ? 1 : -1);
                    return (x, Y + 0.0385 + Math.Pow(Math.Abs(i / 11 - 1), 2) * 0.007, -0.115 + i * 0.01045);
            });
            k.Add(Paint(0xf5c21c, 0.8), new TubeGeometry(MakeLine(wave), 88, 0.0052, 6), (0, 0, 0));
            // The paper: white with red checks, folded up round the end it is held by.
            var (FROM, LONG, N, ROWS) = (-0.125, 0.15, 12.0, 6.0);
            for (var r = 0; r < ROWS; r++)
            {
                for (var i = 0; i < N; i++)
                {
                    double step = (Math.PI * 1.24) / N;
                    var g = new CylinderGeometry(0.0605, 0.0605, LONG / ROWS, 1, 1, true, -Math.PI * 0.62 + i * step, step).Scale(1, 1, 0.86);
                    var inside = g.Clone();
                    Array.Reverse(inside.index.array);
                    foreach (var side in new[] { g, inside })
                        k.Add(Paint((r + i) % 2 != 0 ? 0xd23a2a : 0xfbf8f0, 0.2), side, (0, Y + 0.006, FROM + (r + 0.5) * (LONG / ROWS)), (H, 0, 0));
                }
            }
            return k;
        }
        public static readonly Table<Func<Group>> PUMP_HOLDS = new Table<Func<Group>> {
            // A gas station hot dog in its checked paper: a split bun, a sausage longer than it, mustard on top.
            ["hotDog"] = () => HotDog(new PartKit()).Bake("hold:hotDog") };
        /// The bike lock's near half: round his waist, with the lock itself on the hip. In the hips' own space.
        public static Group BikeLock(BodyFit fit)
        {
            var k = new PartKit();
            // Round the belly and the belt, however wide they are.
            var cable = new TorusGeometry(0.27, 0.032, 7, 28).Scale(1.12, 1, 1).RotateX(H).Translate(0, 0.1, 0.01);
            k.Add(Paint(CABLE, 0.35), Lay(fit, cable, 0.036, p =>
                {
                    double a = Math.Atan2(p.x / 1.12, p.z - 0.01);
                    return p.Set(Math.Sin(a) * 0.27 * 1.12, 0.1, Math.Cos(a) * 0.27 + 0.01);
            }), (0, 0, 0));
            double z = 0.27 + Shove(fit, Patch(0.12, 0.09, 0.27, 0.15, 0.13), (0, 0, 1), 0.05);
            k.Box(0x23262c, (0.15, 0.13, 0.08), (0.12, 0.09, z), (0, 0.35, 0));
            k.Box(0xd8b040, (0.045, 0.045, 0.012), (0.135, 0.09, z + 0.042), (0, 0.35, 0));
            return k.Build("wear:bikeLock");
        }
    }
}
